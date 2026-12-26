const db = require('../config/db');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { logAuditEvent } = require('../utils/auditLogger');

const VALID_SCOPES = new Set(['year', 'faculty', 'subject']);

function toSafeFilename(str) {
    return String(str || 'archive')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'archive';
}

function toMysqlDate(val) {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
        return val.trim();
    }
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
}

function toMysqlDatetime(val) {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(val.trim())) {
        return val.trim();
    }
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 19).replace('T', ' ');
}

function stripPasswordHashes(snapshot) {
    const cloned = JSON.parse(JSON.stringify(snapshot));
    if (cloned.data) {
        if (Array.isArray(cloned.data.students)) {
            cloned.data.students = cloned.data.students.map(({ password_hash, ...rest }) => rest);
        }
        if (cloned.data.faculty && typeof cloned.data.faculty === 'object') {
            const { password_hash, ...rest } = cloned.data.faculty;
            cloned.data.faculty = rest;
        }
    }
    return cloned;
}

/**
 * Builds a complete, department-verified snapshot for a Year, Faculty, or Subject.
 */
async function buildScopedSnapshot(connection, dept, scope, target, includePasswordHash = false) {
    if (!VALID_SCOPES.has(scope)) {
        return { errorStatus: 400, errorMessage: 'Invalid scope. Expected year, faculty, or subject.' };
    }

    const userCols = includePasswordHash
        ? 'user_id, name, email, password_hash, role, roll_number, department, class, semester, academic_year, must_change_password, token_version'
        : 'user_id, name, email, role, roll_number, department, class, semester, academic_year, must_change_password';

    if (scope === 'year') {
        const year = Number(target);
        if (!Number.isInteger(year) || year < 1 || year > 4) {
            return { errorStatus: 400, errorMessage: 'Valid academic year (1 to 4) is required.' };
        }

        const [students] = await connection.execute(
            `SELECT ${userCols} FROM Users
             WHERE role = 'student' AND COALESCE(department, 'IT') = ? AND academic_year = ?
             ORDER BY roll_number ASC, user_id ASC`,
            [dept, year]
        );
        const [subjects] = await connection.execute(
            `SELECT s.*, u.email AS faculty_email, u.name AS faculty_name
             FROM Subjects s
             LEFT JOIN Users u ON s.faculty_id = u.user_id
             WHERE COALESCE(s.department, 'IT') = ? AND s.academic_year = ?
             ORDER BY s.course_code ASC`,
            [dept, year]
        );

        const studentIds = students.map(s => Number(s.user_id));
        const subjectIds = subjects.map(s => Number(s.subject_id));

        let studentProfiles = [];
        if (studentIds.length > 0) {
            const ph = studentIds.map(() => '?').join(',');
            [studentProfiles] = await connection.query(
                `SELECT student_id, phone, parent_name, parent_phone, address,
                        DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS date_of_birth, blood_group
                 FROM Student_Profiles WHERE student_id IN (${ph})`,
                studentIds
            );
        }

        let facultySubjects = [];
        if (subjectIds.length > 0) {
            const ph = subjectIds.map(() => '?').join(',');
            [facultySubjects] = await connection.query(
                `SELECT fs.faculty_id, fs.subject_id, u.email AS faculty_email, u.name AS faculty_name, s.course_code
                 FROM faculty_subjects fs
                 LEFT JOIN Users u ON fs.faculty_id = u.user_id
                 LEFT JOIN Subjects s ON fs.subject_id = s.subject_id
                 WHERE fs.subject_id IN (${ph})`,
                subjectIds
            );
        }

        let enrollments = [];
        let attendanceRecords = [];
        let internalMarks = [];
        let assignments = [];
        let assignmentSubmissions = [];

        if (studentIds.length > 0 || subjectIds.length > 0) {
            const stuPh = studentIds.length > 0 ? studentIds.map(() => '?').join(',') : 'NULL';
            const subPh = subjectIds.length > 0 ? subjectIds.map(() => '?').join(',') : 'NULL';
            const combinedParams = [...studentIds, ...subjectIds];

            [enrollments] = await connection.query(
                `SELECT e.student_id, e.subject_id, u.roll_number, u.email AS student_email, s.course_code
                 FROM Enrollments e
                 LEFT JOIN Users u ON e.student_id = u.user_id
                 LEFT JOIN Subjects s ON e.subject_id = s.subject_id
                 WHERE e.student_id IN (${stuPh}) OR e.subject_id IN (${subPh})`,
                combinedParams
            );

            [attendanceRecords] = await connection.query(
                `SELECT a.student_id, a.subject_id, DATE_FORMAT(a.date, '%Y-%m-%d') AS date, a.status,
                        u.roll_number, u.email AS student_email, s.course_code
                 FROM Attendance_Records a
                 LEFT JOIN Users u ON a.student_id = u.user_id
                 LEFT JOIN Subjects s ON a.subject_id = s.subject_id
                 WHERE a.student_id IN (${stuPh}) OR a.subject_id IN (${subPh})
                 ORDER BY a.date ASC`,
                combinedParams
            );

            [internalMarks] = await connection.query(
                `SELECT m.student_id, m.subject_id, m.ct1, m.ct2, m.ta,
                        u.roll_number, u.email AS student_email, s.course_code
                 FROM Marks m
                 LEFT JOIN Users u ON m.student_id = u.user_id
                 LEFT JOIN Subjects s ON m.subject_id = s.subject_id
                 WHERE m.student_id IN (${stuPh}) OR m.subject_id IN (${subPh})`,
                combinedParams
            );

            if (subjectIds.length > 0) {
                [assignments] = await connection.query(
                    `SELECT a.assignment_id, a.subject_id, a.faculty_id, a.title, a.description,
                            DATE_FORMAT(a.due_date, '%Y-%m-%d %H:%i:%s') AS due_date,
                            a.file_url, a.file_name, a.status,
                            DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
                            s.course_code, u.email AS faculty_email
                     FROM Assignments a
                     LEFT JOIN Subjects s ON a.subject_id = s.subject_id
                     LEFT JOIN Users u ON a.faculty_id = u.user_id
                     WHERE a.subject_id IN (${subPh})`,
                    subjectIds
                );
            }

            const assignmentIds = assignments.map(a => Number(a.assignment_id));
            const asgnPh = assignmentIds.length > 0 ? assignmentIds.map(() => '?').join(',') : 'NULL';
            if (assignmentIds.length > 0 || studentIds.length > 0) {
                [assignmentSubmissions] = await connection.query(
                    `SELECT sub.assignment_id, sub.student_id, sub.status,
                            DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i:%s') AS submission_date,
                            sub.remarks, u.roll_number, u.email AS student_email
                     FROM Assignment_Submissions sub
                     LEFT JOIN Users u ON sub.student_id = u.user_id
                     WHERE sub.assignment_id IN (${asgnPh}) OR sub.student_id IN (${stuPh})`,
                    [...assignmentIds, ...studentIds]
                );
            }
        }

        const counts = {
            students: students.length,
            subjects: subjects.length,
            faculty_links: facultySubjects.length,
            enrollments: enrollments.length,
            attendance_records: attendanceRecords.length,
            internal_marks: internalMarks.length,
            assignments: assignments.length,
            assignment_submissions: assignmentSubmissions.length
        };

        return {
            scope_type: 'year',
            scope_key: String(year),
            title: `Year ${year} (${dept})`,
            department: dept,
            export_timestamp: new Date().toISOString(),
            schema_version: '3.0.0',
            counts,
            data: {
                year,
                students,
                student_profiles: studentProfiles,
                subjects,
                faculty_subjects: facultySubjects,
                enrollments,
                attendance_records: attendanceRecords,
                internal_marks: internalMarks,
                assignments,
                assignment_submissions: assignmentSubmissions
            }
        };
    }

    if (scope === 'faculty') {
        const facultyId = Number(target);
        if (!Number.isInteger(facultyId) || facultyId <= 0) {
            return { errorStatus: 400, errorMessage: 'Valid faculty_id is required.' };
        }

        const [facRows] = await connection.execute(
            `SELECT ${userCols} FROM Users WHERE user_id = ? AND role = 'faculty' LIMIT 1`,
            [facultyId]
        );
        if (facRows.length === 0) {
            return { errorStatus: 404, errorMessage: 'Faculty member not found.' };
        }
        const faculty = facRows[0];
        if ((faculty.department || 'IT') !== dept) {
            return { errorStatus: 403, errorMessage: 'Forbidden: Faculty belongs to another department.' };
        }

        const [primarySubjects] = await connection.execute(
            `SELECT subject_id, course_code, subject_name, academic_year
             FROM Subjects WHERE faculty_id = ? AND COALESCE(department, 'IT') = ?
             ORDER BY academic_year ASC, course_code ASC`,
            [facultyId, dept]
        );

        const [facultySubjects] = await connection.execute(
            `SELECT fs.faculty_id, fs.subject_id, s.course_code, s.subject_name, s.academic_year
             FROM faculty_subjects fs
             JOIN Subjects s ON fs.subject_id = s.subject_id
             WHERE fs.faculty_id = ? AND COALESCE(s.department, 'IT') = ?
             ORDER BY s.academic_year ASC, s.course_code ASC`,
            [facultyId, dept]
        );

        const [assignments] = await connection.execute(
            `SELECT a.assignment_id, a.subject_id, a.faculty_id, a.title, a.description,
                    DATE_FORMAT(a.due_date, '%Y-%m-%d %H:%i:%s') AS due_date,
                    a.file_url, a.file_name, a.status,
                    DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
                    s.course_code, s.subject_name, s.academic_year
             FROM Assignments a
             JOIN Subjects s ON a.subject_id = s.subject_id
             WHERE a.faculty_id = ? AND COALESCE(s.department, 'IT') = ?
             ORDER BY a.created_at DESC`,
            [facultyId, dept]
        );

        const assignmentIds = assignments.map(a => Number(a.assignment_id));
        let assignmentSubmissions = [];
        if (assignmentIds.length > 0) {
            const ph = assignmentIds.map(() => '?').join(',');
            [assignmentSubmissions] = await connection.query(
                `SELECT sub.assignment_id, sub.student_id, sub.status,
                        DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i:%s') AS submission_date,
                        sub.remarks, u.roll_number, u.email AS student_email, u.name AS student_name
                 FROM Assignment_Submissions sub
                 LEFT JOIN Users u ON sub.student_id = u.user_id
                 WHERE sub.assignment_id IN (${ph})`,
                assignmentIds
            );
        }

        const counts = {
            faculty: 1,
            primary_subjects: primarySubjects.length,
            faculty_links: facultySubjects.length,
            assignments: assignments.length,
            assignment_submissions: assignmentSubmissions.length
        };

        return {
            scope_type: 'faculty',
            scope_key: String(facultyId),
            title: `${faculty.name} (${faculty.email})`,
            department: dept,
            export_timestamp: new Date().toISOString(),
            schema_version: '3.0.0',
            counts,
            data: {
                faculty,
                primary_subjects: primarySubjects,
                faculty_subjects: facultySubjects,
                assignments,
                assignment_submissions: assignmentSubmissions
            }
        };
    }

    // scope === 'subject'
    const subjectId = Number(target);
    if (!Number.isInteger(subjectId) || subjectId <= 0) {
        return { errorStatus: 400, errorMessage: 'Valid subject_id is required.' };
    }

    const [subRows] = await connection.execute(
        `SELECT s.*, u.email AS faculty_email, u.name AS faculty_name
         FROM Subjects s
         LEFT JOIN Users u ON s.faculty_id = u.user_id
         WHERE s.subject_id = ? LIMIT 1`,
        [subjectId]
    );
    if (subRows.length === 0) {
        return { errorStatus: 404, errorMessage: 'Subject not found.' };
    }
    const subject = subRows[0];
    if ((subject.department || 'IT') !== dept) {
        return { errorStatus: 403, errorMessage: 'Forbidden: Subject belongs to another department.' };
    }

    const [facultySubjects] = await connection.execute(
        `SELECT fs.faculty_id, fs.subject_id, u.email AS faculty_email, u.name AS faculty_name
         FROM faculty_subjects fs
         LEFT JOIN Users u ON fs.faculty_id = u.user_id
         WHERE fs.subject_id = ?`,
        [subjectId]
    );

    const [enrollments] = await connection.execute(
        `SELECT e.student_id, e.subject_id, u.roll_number, u.email AS student_email, u.name AS student_name
         FROM Enrollments e
         LEFT JOIN Users u ON e.student_id = u.user_id
         WHERE e.subject_id = ?`,
        [subjectId]
    );

    const [attendanceRecords] = await connection.execute(
        `SELECT a.student_id, a.subject_id, DATE_FORMAT(a.date, '%Y-%m-%d') AS date, a.status,
                u.roll_number, u.email AS student_email, u.name AS student_name
         FROM Attendance_Records a
         LEFT JOIN Users u ON a.student_id = u.user_id
         WHERE a.subject_id = ?
         ORDER BY a.date ASC`,
        [subjectId]
    );

    const [internalMarks] = await connection.execute(
        `SELECT m.student_id, m.subject_id, m.ct1, m.ct2, m.ta,
                u.roll_number, u.email AS student_email, u.name AS student_name
         FROM Marks m
         LEFT JOIN Users u ON m.student_id = u.user_id
         WHERE m.subject_id = ?`,
        [subjectId]
    );

    const [assignments] = await connection.execute(
        `SELECT a.assignment_id, a.subject_id, a.faculty_id, a.title, a.description,
                DATE_FORMAT(a.due_date, '%Y-%m-%d %H:%i:%s') AS due_date,
                a.file_url, a.file_name, a.status,
                DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
                u.email AS faculty_email
         FROM Assignments a
         LEFT JOIN Users u ON a.faculty_id = u.user_id
         WHERE a.subject_id = ?`,
        [subjectId]
    );

    const assignmentIds = assignments.map(a => Number(a.assignment_id));
    let assignmentSubmissions = [];
    if (assignmentIds.length > 0) {
        const ph = assignmentIds.map(() => '?').join(',');
        [assignmentSubmissions] = await connection.query(
            `SELECT sub.assignment_id, sub.student_id, sub.status,
                    DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i:%s') AS submission_date,
                    sub.remarks, u.roll_number, u.email AS student_email
             FROM Assignment_Submissions sub
             LEFT JOIN Users u ON sub.student_id = u.user_id
             WHERE sub.assignment_id IN (${ph})`,
            assignmentIds
        );
    }

    const counts = {
        subjects: 1,
        faculty_links: facultySubjects.length,
        enrollments: enrollments.length,
        attendance_records: attendanceRecords.length,
        internal_marks: internalMarks.length,
        assignments: assignments.length,
        assignment_submissions: assignmentSubmissions.length
    };

    return {
        scope_type: 'subject',
        scope_key: String(subjectId),
        title: `${subject.course_code} - ${subject.subject_name} (Year ${subject.academic_year})`,
        department: dept,
        export_timestamp: new Date().toISOString(),
        schema_version: '3.0.0',
        counts,
        data: {
            subject,
            faculty_subjects: facultySubjects,
            enrollments,
            attendance_records: attendanceRecords,
            internal_marks: internalMarks,
            assignments,
            assignment_submissions: assignmentSubmissions
        }
    };
}

async function resolveActiveUserId(connection, oldId, { email = null, rollNumber = null, role = null, dept = null, idMap = null } = {}) {
    if (idMap && oldId && idMap.has(Number(oldId))) {
        return idMap.get(Number(oldId));
    }
    if (email) {
        const [byEmail] = await connection.execute(
            'SELECT user_id, role, department FROM Users WHERE email = ? LIMIT 1',
            [email]
        );
        if (byEmail.length > 0 && (!role || byEmail[0].role === role) && (!dept || (byEmail[0].department || 'IT') === dept)) {
            return Number(byEmail[0].user_id);
        }
    }
    if (rollNumber) {
        const [byRoll] = await connection.execute(
            "SELECT user_id, department FROM Users WHERE roll_number = ? AND role = 'student' LIMIT 1",
            [rollNumber]
        );
        if (byRoll.length > 0 && (!dept || (byRoll[0].department || 'IT') === dept)) {
            return Number(byRoll[0].user_id);
        }
    }
    if (oldId) {
        const [byId] = await connection.execute(
            'SELECT user_id, role, department FROM Users WHERE user_id = ? LIMIT 1',
            [Number(oldId)]
        );
        if (byId.length > 0 && (!role || byId[0].role === role) && (!dept || (byId[0].department || 'IT') === dept)) {
            return Number(byId[0].user_id);
        }
    }
    return null;
}

async function resolveActiveSubjectId(connection, oldId, { courseCode = null, dept = null, idMap = null } = {}) {
    if (idMap && oldId && idMap.has(Number(oldId))) {
        return idMap.get(Number(oldId));
    }
    if (courseCode) {
        const [byCode] = await connection.execute(
            'SELECT subject_id, department FROM Subjects WHERE course_code = ? LIMIT 1',
            [courseCode]
        );
        if (byCode.length > 0 && (!dept || (byCode[0].department || 'IT') === dept)) {
            return Number(byCode[0].subject_id);
        }
    }
    if (oldId) {
        const [byId] = await connection.execute(
            'SELECT subject_id, department FROM Subjects WHERE subject_id = ? LIMIT 1',
            [Number(oldId)]
        );
        if (byId.length > 0 && (!dept || (byId[0].department || 'IT') === dept)) {
            return Number(byId[0].subject_id);
        }
    }
    return null;
}

async function restoreSingleUser(connection, u, dept, fallbackHash, roleExpected) {
    const email = String(u.email || '').trim().toLowerCase();
    const roll = u.roll_number ? String(u.roll_number).trim() : null;
    if (!email || !u.name) return { userId: null, action: 'skipped' };

    const [byIdentity] = await connection.execute(
        'SELECT user_id, role, department, email, roll_number FROM Users WHERE email = ? OR (roll_number IS NOT NULL AND roll_number = ?) LIMIT 1',
        [email, roll]
    );
    if (byIdentity.length > 0) {
        const existing = byIdentity[0];
        if (existing.role !== roleExpected || (existing.department || 'IT') !== dept) {
            return {
                conflict: `Active ${existing.role} in ${existing.department || 'IT'} already uses "${email}" or roll "${roll}".`
            };
        }
        return { userId: Number(existing.user_id), action: 'reused' };
    }

    const pwdHash = u.password_hash || fallbackHash;
    const mustChange = u.password_hash ? Number(u.must_change_password || 0) : 1;
    const [idTaken] = await connection.execute('SELECT 1 FROM Users WHERE user_id = ? LIMIT 1', [Number(u.user_id || 0)]);

    if (u.user_id && idTaken.length === 0) {
        await connection.execute(
            `INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester, academic_year, must_change_password, token_version)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                Number(u.user_id), u.name, email, pwdHash, roleExpected,
                roll, dept, u.class || null, u.semester || null,
                roleExpected === 'student' ? (u.academic_year || null) : null,
                mustChange, Number(u.token_version || 1)
            ]
        );
        return { userId: Number(u.user_id), action: 'created' };
    }

    const [ins] = await connection.execute(
        `INSERT INTO Users (name, email, password_hash, role, roll_number, department, class, semester, academic_year, must_change_password, token_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            u.name, email, pwdHash, roleExpected,
            roll, dept, u.class || null, u.semester || null,
            roleExpected === 'student' ? (u.academic_year || null) : null,
            mustChange, 1
        ]
    );
    return { userId: Number(ins.insertId), action: 'created' };
}

/**
 * Restores a Year, Faculty, or Subject snapshot atomically inside an open transaction.
 */
async function restoreScopedSnapshot(connection, dept, hodUserId, snapshot) {
    if (!snapshot || !VALID_SCOPES.has(snapshot.scope_type) || !snapshot.data || typeof snapshot.data !== 'object') {
        return { errorStatus: 400, errorMessage: 'Invalid archive snapshot structure.' };
    }
    if (snapshot.department && snapshot.department !== dept) {
        return { errorStatus: 403, errorMessage: `Archive belongs to department "${snapshot.department}", not "${dept}".` };
    }

    const data = snapshot.data;
    const fallbackPwd = crypto.randomBytes(6).toString('base64url') + '1A';
    const fallbackHash = await bcrypt.hash(fallbackPwd, 10);

    const studentIdMap = new Map();
    const facultyIdMap = new Map();
    const subjectIdMap = new Map();
    const assignmentIdMap = new Map();

    const restoredCounts = {
        students: 0,
        faculty: 0,
        subjects: 0,
        faculty_links: 0,
        enrollments: 0,
        attendance_records: 0,
        internal_marks: 0,
        assignments: 0,
        assignment_submissions: 0
    };

    // 1. Restore Faculty (for faculty scope)
    if (snapshot.scope_type === 'faculty' && data.faculty) {
        const resFac = await restoreSingleUser(connection, data.faculty, dept, fallbackHash, 'faculty');
        if (resFac.conflict) return { errorStatus: 409, errorMessage: resFac.conflict };
        if (resFac.userId) {
            facultyIdMap.set(Number(data.faculty.user_id), resFac.userId);
            if (resFac.action === 'created') restoredCounts.faculty++;
        }
    }

    // 2. Restore Students (for year scope)
    if (Array.isArray(data.students)) {
        for (const stu of data.students) {
            const resStu = await restoreSingleUser(connection, stu, dept, fallbackHash, 'student');
            if (resStu.conflict) return { errorStatus: 409, errorMessage: resStu.conflict };
            if (resStu.userId) {
                studentIdMap.set(Number(stu.user_id), resStu.userId);
                if (resStu.action === 'created') restoredCounts.students++;
            }
        }
    }

    // Restore Student Profiles
    if (Array.isArray(data.student_profiles)) {
        for (const p of data.student_profiles) {
            const sid = await resolveActiveUserId(connection, p.student_id, { role: 'student', dept, idMap: studentIdMap });
            if (!sid) continue;
            await connection.execute(
                `INSERT IGNORE INTO Student_Profiles (student_id, phone, parent_name, parent_phone, address, date_of_birth, blood_group)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [sid, p.phone || null, p.parent_name || null, p.parent_phone || null, p.address || null, toMysqlDate(p.date_of_birth), p.blood_group || null]
            );
        }
    }

    // 3. Restore Subjects (year or subject scope)
    const subjectList = Array.isArray(data.subjects)
        ? data.subjects
        : (data.subject ? [data.subject] : []);

    for (const sub of subjectList) {
        const code = String(sub.course_code || '').trim().toUpperCase();
        if (!code || !sub.subject_name) continue;

        const [byCode] = await connection.execute('SELECT subject_id, department, academic_year FROM Subjects WHERE course_code = ? LIMIT 1', [code]);
        if (byCode.length > 0) {
            if ((byCode[0].department || 'IT') !== dept || Number(byCode[0].academic_year) !== Number(sub.academic_year)) {
                return {
                    errorStatus: 409,
                    errorMessage: `Course code "${code}" already exists in ${byCode[0].department || 'IT'} Year ${byCode[0].academic_year}.`
                };
            }
            subjectIdMap.set(Number(sub.subject_id), Number(byCode[0].subject_id));
            continue;
        }

        const resolvedFacId = await resolveActiveUserId(connection, sub.faculty_id, {
            email: sub.faculty_email,
            role: 'faculty',
            dept,
            idMap: facultyIdMap
        });

        const [idTaken] = await connection.execute('SELECT 1 FROM Subjects WHERE subject_id = ? LIMIT 1', [Number(sub.subject_id || 0)]);
        if (sub.subject_id && idTaken.length === 0) {
            await connection.execute(
                `INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, department, academic_year, semester, max_ct1, max_ct2, max_ta)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    Number(sub.subject_id), code, sub.subject_name, resolvedFacId, dept,
                    Number(sub.academic_year || 1), sub.semester || null,
                    sub.max_ct1 !== undefined ? sub.max_ct1 : 30,
                    sub.max_ct2 !== undefined ? sub.max_ct2 : 30,
                    sub.max_ta !== undefined ? sub.max_ta : 10
                ]
            );
            subjectIdMap.set(Number(sub.subject_id), Number(sub.subject_id));
        } else {
            const [ins] = await connection.execute(
                `INSERT INTO Subjects (course_code, subject_name, faculty_id, department, academic_year, semester, max_ct1, max_ct2, max_ta)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    code, sub.subject_name, resolvedFacId, dept,
                    Number(sub.academic_year || 1), sub.semester || null,
                    sub.max_ct1 !== undefined ? sub.max_ct1 : 30,
                    sub.max_ct2 !== undefined ? sub.max_ct2 : 30,
                    sub.max_ta !== undefined ? sub.max_ta : 10
                ]
            );
            subjectIdMap.set(Number(sub.subject_id), Number(ins.insertId));
        }
        restoredCounts.subjects++;
    }

    // 4. Re-bind primary Subjects.faculty_id for faculty restore
    if (snapshot.scope_type === 'faculty' && data.faculty && Array.isArray(data.primary_subjects)) {
        const restoredFacId = facultyIdMap.get(Number(data.faculty.user_id));
        if (restoredFacId) {
            for (const ps of data.primary_subjects) {
                const activeSubId = await resolveActiveSubjectId(connection, ps.subject_id, {
                    courseCode: ps.course_code,
                    dept,
                    idMap: subjectIdMap
                });
                if (activeSubId) {
                    await connection.execute(
                        'UPDATE Subjects SET faculty_id = COALESCE(faculty_id, ?) WHERE subject_id = ?',
                        [restoredFacId, activeSubId]
                    );
                }
            }
        }
    }

    // 5. Restore faculty_subjects links
    if (Array.isArray(data.faculty_subjects)) {
        for (const fsRow of data.faculty_subjects) {
            const fid = await resolveActiveUserId(connection, fsRow.faculty_id, {
                email: fsRow.faculty_email || (data.faculty && data.faculty.email),
                role: 'faculty',
                dept,
                idMap: facultyIdMap
            });
            const sid = await resolveActiveSubjectId(connection, fsRow.subject_id, {
                courseCode: fsRow.course_code || (data.subject && data.subject.course_code),
                dept,
                idMap: subjectIdMap
            });
            if (fid && sid) {
                const [ins] = await connection.execute(
                    'INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES (?, ?)',
                    [fid, sid]
                );
                if (ins.affectedRows > 0) restoredCounts.faculty_links++;
            }
        }
    }

    // 6. Restore Enrollments (only matching active year & department)
    if (Array.isArray(data.enrollments)) {
        for (const e of data.enrollments) {
            const stuId = await resolveActiveUserId(connection, e.student_id, {
                email: e.student_email,
                rollNumber: e.roll_number,
                role: 'student',
                dept,
                idMap: studentIdMap
            });
            const subId = await resolveActiveSubjectId(connection, e.subject_id, {
                courseCode: e.course_code || (data.subject && data.subject.course_code),
                dept,
                idMap: subjectIdMap
            });
            if (!stuId || !subId) continue;
            const [ins] = await connection.execute(
                `INSERT IGNORE INTO Enrollments (student_id, subject_id)
                 SELECT u.user_id, s.subject_id
                 FROM Users u
                 JOIN Subjects s ON s.subject_id = ?
                 WHERE u.user_id = ? AND u.role = 'student'
                   AND IFNULL(u.academic_year, -1) = IFNULL(s.academic_year, -2)
                   AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')`,
                [subId, stuId]
            );
            if (ins.affectedRows > 0) restoredCounts.enrollments++;
        }
    }

    // 7. Restore Attendance Records
    if (Array.isArray(data.attendance_records) && data.attendance_records.length > 0) {
        const attValues = [];
        for (const a of data.attendance_records) {
            const stuId = await resolveActiveUserId(connection, a.student_id, {
                email: a.student_email,
                rollNumber: a.roll_number,
                role: 'student',
                dept,
                idMap: studentIdMap
            });
            const subId = await resolveActiveSubjectId(connection, a.subject_id, {
                courseCode: a.course_code || (data.subject && data.subject.course_code),
                dept,
                idMap: subjectIdMap
            });
            const cleanDate = toMysqlDate(a.date);
            if (stuId && subId && cleanDate && ['Present', 'Absent'].includes(a.status)) {
                attValues.push([stuId, subId, cleanDate, a.status]);
            }
        }
        if (attValues.length > 0) {
            const [ins] = await connection.query(
                'INSERT IGNORE INTO Attendance_Records (student_id, subject_id, date, status) VALUES ?',
                [attValues]
            );
            restoredCounts.attendance_records = Number(ins.affectedRows || 0);
        }
    }

    // 8. Restore Internal Marks
    if (Array.isArray(data.internal_marks) && data.internal_marks.length > 0) {
        const markValues = [];
        for (const m of data.internal_marks) {
            const stuId = await resolveActiveUserId(connection, m.student_id, {
                email: m.student_email,
                rollNumber: m.roll_number,
                role: 'student',
                dept,
                idMap: studentIdMap
            });
            const subId = await resolveActiveSubjectId(connection, m.subject_id, {
                courseCode: m.course_code || (data.subject && data.subject.course_code),
                dept,
                idMap: subjectIdMap
            });
            if (stuId && subId) {
                markValues.push([stuId, subId, m.ct1 ?? null, m.ct2 ?? null, m.ta ?? null]);
            }
        }
        if (markValues.length > 0) {
            const [ins] = await connection.query(
                'INSERT IGNORE INTO Marks (student_id, subject_id, ct1, ct2, ta) VALUES ?',
                [markValues]
            );
            restoredCounts.internal_marks = Number(ins.affectedRows || 0);
        }
    }

    // 9. Restore Assignments
    if (Array.isArray(data.assignments)) {
        for (const asg of data.assignments) {
            const subId = await resolveActiveSubjectId(connection, asg.subject_id, {
                courseCode: asg.course_code || (data.subject && data.subject.course_code),
                dept,
                idMap: subjectIdMap
            });
            if (!subId) continue;

            let facId = await resolveActiveUserId(connection, asg.faculty_id, {
                email: asg.faculty_email || (data.faculty && data.faculty.email),
                role: 'faculty',
                dept,
                idMap: facultyIdMap
            });
            if (!facId) facId = hodUserId;

            const due = toMysqlDatetime(asg.due_date) || toMysqlDatetime(new Date());
            const status = ['active', 'closed'].includes(asg.status) ? asg.status : 'active';

            const [dupAsgn] = await connection.execute(
                'SELECT assignment_id FROM Assignments WHERE subject_id = ? AND title = ? AND due_date = ? LIMIT 1',
                [subId, asg.title, due]
            );
            if (dupAsgn.length > 0) {
                assignmentIdMap.set(Number(asg.assignment_id), Number(dupAsgn[0].assignment_id));
                continue;
            }

            const [idTaken] = await connection.execute('SELECT 1 FROM Assignments WHERE assignment_id = ? LIMIT 1', [Number(asg.assignment_id || 0)]);
            if (asg.assignment_id && idTaken.length === 0) {
                await connection.execute(
                    `INSERT INTO Assignments (assignment_id, subject_id, faculty_id, title, description, due_date, file_url, file_name, status)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [Number(asg.assignment_id), subId, facId, asg.title, asg.description || '', due, asg.file_url || null, asg.file_name || null, status]
                );
                assignmentIdMap.set(Number(asg.assignment_id), Number(asg.assignment_id));
            } else {
                const [ins] = await connection.execute(
                    `INSERT INTO Assignments (subject_id, faculty_id, title, description, due_date, file_url, file_name, status)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [subId, facId, asg.title, asg.description || '', due, asg.file_url || null, asg.file_name || null, status]
                );
                assignmentIdMap.set(Number(asg.assignment_id), Number(ins.insertId));
            }
            restoredCounts.assignments++;
        }
    }

    // 10. Restore Assignment Submissions
    if (Array.isArray(data.assignment_submissions) && data.assignment_submissions.length > 0) {
        const subValues = [];
        for (const s of data.assignment_submissions) {
            let asgnId = assignmentIdMap.get(Number(s.assignment_id));
            if (!asgnId && s.assignment_id) {
                const [existsAsgn] = await connection.execute('SELECT assignment_id FROM Assignments WHERE assignment_id = ? LIMIT 1', [Number(s.assignment_id)]);
                if (existsAsgn.length > 0) asgnId = Number(existsAsgn[0].assignment_id);
            }
            const stuId = await resolveActiveUserId(connection, s.student_id, {
                email: s.student_email,
                rollNumber: s.roll_number,
                role: 'student',
                dept,
                idMap: studentIdMap
            });
            if (asgnId && stuId) {
                const st = ['Pending', 'Submitted', 'Late'].includes(s.status) ? s.status : 'Pending';
                subValues.push([asgnId, stuId, st, toMysqlDatetime(s.submission_date), s.remarks || null]);
            }
        }
        if (subValues.length > 0) {
            const [ins] = await connection.query(
                'INSERT IGNORE INTO Assignment_Submissions (assignment_id, student_id, status, submission_date, remarks) VALUES ?',
                [subValues]
            );
            restoredCounts.assignment_submissions = Number(ins.affectedRows || 0);
        }
    }

    return { ok: true, restoredCounts };
}

/**
 * GET /api/hod/vault/summary
 * Lists live counts by Year (1-4), Faculty, and Subject + archived Vault Bin entries.
 */
exports.getVaultSummary = async (req, res) => {
    const dept = req.user.department || 'IT';
    try {
        const [yearStuCounts] = await db.execute(
            `SELECT academic_year, COUNT(*) AS student_count
             FROM Users WHERE role = 'student' AND COALESCE(department, 'IT') = ? AND academic_year IN (1,2,3,4)
             GROUP BY academic_year`,
            [dept]
        );
        const [yearSubCounts] = await db.execute(
            `SELECT s.academic_year,
                    COUNT(DISTINCT s.subject_id) AS subject_count,
                    COUNT(DISTINCT a.record_id) AS attendance_count
             FROM Subjects s
             LEFT JOIN Attendance_Records a ON s.subject_id = a.subject_id
             WHERE COALESCE(s.department, 'IT') = ? AND s.academic_year IN (1,2,3,4)
             GROUP BY s.academic_year`,
            [dept]
        );

        const stuByYr = new Map(yearStuCounts.map(r => [Number(r.academic_year), Number(r.student_count)]));
        const subByYr = new Map(yearSubCounts.map(r => [Number(r.academic_year), {
            subjects: Number(r.subject_count),
            attendance: Number(r.attendance_count)
        }]));

        const years = [1, 2, 3, 4].map(yr => {
            const sInfo = subByYr.get(yr) || { subjects: 0, attendance: 0 };
            return {
                year: yr,
                students: stuByYr.get(yr) || 0,
                subjects: sInfo.subjects,
                attendance: sInfo.attendance
            };
        });

        const [faculty] = await db.execute(
            `SELECT u.user_id, u.name, u.email,
                    COUNT(DISTINCT CASE WHEN COALESCE(s.department, 'IT') = ? THEN s.subject_id END) AS subjects_count,
                    COUNT(DISTINCT asg.assignment_id) AS assignments_count
             FROM Users u
             LEFT JOIN Subjects s ON (
                 s.faculty_id = u.user_id
                 OR EXISTS (SELECT 1 FROM faculty_subjects fs WHERE fs.subject_id = s.subject_id AND fs.faculty_id = u.user_id)
             )
             LEFT JOIN Assignments asg ON asg.faculty_id = u.user_id
             WHERE u.role = 'faculty' AND COALESCE(u.department, 'IT') = ?
             GROUP BY u.user_id, u.name, u.email
             ORDER BY u.name ASC`,
            [dept, dept]
        );

        const [subjects] = await db.execute(
            `SELECT s.subject_id, s.course_code, s.subject_name, s.academic_year,
                    COUNT(DISTINCT e.student_id) AS enrolled_count,
                    COUNT(DISTINCT att.record_id) AS attendance_count,
                    COUNT(DISTINCT m.mark_id) AS marks_count
             FROM Subjects s
             LEFT JOIN Enrollments e ON s.subject_id = e.subject_id
             LEFT JOIN Attendance_Records att ON s.subject_id = att.subject_id
             LEFT JOIN Marks m ON s.subject_id = m.subject_id
             WHERE COALESCE(s.department, 'IT') = ?
             GROUP BY s.subject_id, s.course_code, s.subject_name, s.academic_year
             ORDER BY s.academic_year ASC, s.course_code ASC`,
            [dept]
        );

        const [binRows] = await db.execute(
            `SELECT bin_id, scope_type, scope_key, title, department, summary_json,
                    DATE_FORMAT(deleted_at, '%Y-%m-%d %H:%i') AS deleted_at
             FROM Deleted_Entities_Bin
             WHERE department = ?
             ORDER BY deleted_at DESC, bin_id DESC`,
            [dept]
        );

        const bin = binRows.map(r => {
            let summary = {};
            try { summary = JSON.parse(r.summary_json || '{}'); } catch { summary = {}; }
            return {
                bin_id: r.bin_id,
                scope_type: r.scope_type,
                scope_key: r.scope_key,
                title: r.title,
                department: r.department,
                summary,
                deleted_at: r.deleted_at
            };
        });

        res.json({ years, faculty, subjects, bin });
    } catch (err) {
        console.error('Error fetching HOD vault summary:', err);
        res.status(500).json({ message: 'Server error loading data vault summary' });
    }
};

/**
 * GET /api/hod/vault/export?scope=year|faculty|subject&target=...&format=download|json
 */
exports.exportScopedVault = async (req, res) => {
    const dept = req.user.department || 'IT';
    const scope = String(req.query.scope || '').toLowerCase();
    const target = req.query.target;
    const format = String(req.query.format || 'download').toLowerCase();

    const connection = await db.getConnection();
    try {
        const snapshot = await buildScopedSnapshot(connection, dept, scope, target, false);
        if (snapshot.errorStatus) {
            return res.status(snapshot.errorStatus).json({ message: snapshot.errorMessage });
        }

        const safeSnapshot = stripPasswordHashes(snapshot);
        logAuditEvent('HOD_VAULT_EXPORT', req, { department: dept, scope, target: String(target), format });

        if (format === 'json') {
            return res.json(safeSnapshot);
        }

        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `CampusX_${scope}_${toSafeFilename(snapshot.title)}_${dateStr}.json`;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.send(JSON.stringify(safeSnapshot, null, 2));
    } catch (err) {
        console.error('Error exporting scoped vault:', err);
        res.status(500).json({ message: 'Server error exporting scoped data archive' });
    } finally {
        connection.release();
    }
};

/**
 * POST /api/hod/vault/remove
 * Archives all data of a Year, Faculty, or Subject into Deleted_Entities_Bin and removes active records.
 */
exports.removeScopedVault = async (req, res) => {
    const dept = req.user.department || 'IT';
    const scope = String(req.body.scope || '').toLowerCase();
    const target = req.body.target;

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const snapshot = await buildScopedSnapshot(connection, dept, scope, target, true);
        if (snapshot.errorStatus) {
            await connection.rollback();
            return res.status(snapshot.errorStatus).json({ message: snapshot.errorMessage });
        }

        if (scope === 'year' && snapshot.counts.students === 0 && snapshot.counts.subjects === 0) {
            await connection.rollback();
            return res.status(400).json({ message: `No students or subjects found in Year ${target} (${dept}) to remove.` });
        }

        const [binIns] = await connection.execute(
            `INSERT INTO Deleted_Entities_Bin (scope_type, scope_key, title, department, summary_json, snapshot_json, deleted_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                snapshot.scope_type,
                snapshot.scope_key,
                snapshot.title,
                dept,
                JSON.stringify(snapshot.counts),
                JSON.stringify(snapshot),
                req.user.user_id
            ]
        );

        if (scope === 'year') {
            const yr = Number(target);
            await connection.execute(
                "DELETE FROM Subjects WHERE COALESCE(department, 'IT') = ? AND academic_year = ?",
                [dept, yr]
            );
            await connection.execute(
                "DELETE FROM Users WHERE role = 'student' AND COALESCE(department, 'IT') = ? AND academic_year = ?",
                [dept, yr]
            );
        } else if (scope === 'faculty') {
            const fid = Number(target);
            await connection.execute(
                "DELETE FROM Users WHERE user_id = ? AND role = 'faculty' AND COALESCE(department, 'IT') = ?",
                [fid, dept]
            );
        } else if (scope === 'subject') {
            const sid = Number(target);
            await connection.execute(
                "DELETE FROM Subjects WHERE subject_id = ? AND COALESCE(department, 'IT') = ?",
                [sid, dept]
            );
        }

        await connection.commit();
        logAuditEvent('HOD_VAULT_REMOVE', req, {
            binId: binIns.insertId,
            department: dept,
            scope,
            target: String(target),
            counts: snapshot.counts
        });

        res.json({
            message: `${snapshot.title} removed and archived in Vault Bin for 1-click recovery.`,
            bin_id: binIns.insertId,
            title: snapshot.title,
            counts: snapshot.counts
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error removing scoped vault data:', err);
        res.status(500).json({ message: 'Server error removing scoped data' });
    } finally {
        connection.release();
    }
};

/**
 * GET /api/hod/vault/bin/:bin_id/download
 */
exports.downloadVaultBinItem = async (req, res) => {
    const dept = req.user.department || 'IT';
    const binId = Number(req.params.bin_id);
    if (!Number.isInteger(binId) || binId <= 0) {
        return res.status(400).json({ message: 'Valid bin ID is required.' });
    }

    try {
        const [rows] = await db.execute(
            'SELECT scope_type, title, department, snapshot_json FROM Deleted_Entities_Bin WHERE bin_id = ? LIMIT 1',
            [binId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Archived item not found.' });
        }
        if (rows[0].department !== dept) {
            return res.status(403).json({ message: 'Forbidden: Archive belongs to another department.' });
        }

        const parsed = JSON.parse(rows[0].snapshot_json);
        const safeSnapshot = stripPasswordHashes(parsed);
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `CampusX_Bin_${rows[0].scope_type}_${toSafeFilename(rows[0].title)}_${dateStr}.json`;

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.send(JSON.stringify(safeSnapshot, null, 2));
    } catch (err) {
        console.error('Error downloading bin archive:', err);
        res.status(500).json({ message: 'Server error downloading archive' });
    }
};

/**
 * POST /api/hod/vault/bin/:bin_id/restore
 */
exports.restoreVaultBinItem = async (req, res) => {
    const dept = req.user.department || 'IT';
    const binId = Number(req.params.bin_id);
    if (!Number.isInteger(binId) || binId <= 0) {
        return res.status(400).json({ message: 'Valid bin ID is required.' });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [rows] = await connection.execute(
            'SELECT * FROM Deleted_Entities_Bin WHERE bin_id = ? LIMIT 1',
            [binId]
        );
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Archived vault entry not found or already restored.' });
        }
        const entry = rows[0];
        if (entry.department !== dept) {
            await connection.rollback();
            return res.status(403).json({ message: 'Forbidden: Archive belongs to another department.' });
        }

        let snapshot;
        try {
            snapshot = JSON.parse(entry.snapshot_json);
        } catch {
            await connection.rollback();
            return res.status(400).json({ message: 'Corrupted archive snapshot JSON.' });
        }

        const result = await restoreScopedSnapshot(connection, dept, req.user.user_id, snapshot);
        if (result.errorStatus) {
            await connection.rollback();
            return res.status(result.errorStatus).json({ message: result.errorMessage });
        }

        await connection.execute('DELETE FROM Deleted_Entities_Bin WHERE bin_id = ?', [binId]);
        await connection.commit();

        logAuditEvent('HOD_VAULT_RESTORE', req, {
            binId,
            department: dept,
            scope: entry.scope_type,
            title: entry.title,
            restoredCounts: result.restoredCounts
        });

        res.json({
            message: `${entry.title} restored successfully!`,
            title: entry.title,
            restored: result.restoredCounts
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error restoring vault bin item:', err);
        res.status(500).json({ message: 'Server error restoring archived data' });
    } finally {
        connection.release();
    }
};

/**
 * DELETE /api/hod/vault/bin/:bin_id
 */
exports.purgeVaultBinItem = async (req, res) => {
    const dept = req.user.department || 'IT';
    const binId = Number(req.params.bin_id);
    if (!Number.isInteger(binId) || binId <= 0) {
        return res.status(400).json({ message: 'Valid bin ID is required.' });
    }

    try {
        const [rows] = await db.execute(
            'SELECT bin_id, title, department FROM Deleted_Entities_Bin WHERE bin_id = ? LIMIT 1',
            [binId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Archived entry not found.' });
        }
        if (rows[0].department !== dept) {
            return res.status(403).json({ message: 'Forbidden: Archive belongs to another department.' });
        }

        await db.execute('DELETE FROM Deleted_Entities_Bin WHERE bin_id = ?', [binId]);
        logAuditEvent('HOD_VAULT_PURGE', req, { binId, department: dept, title: rows[0].title });
        res.json({ message: `Archived snapshot "${rows[0].title}" permanently deleted.` });
    } catch (err) {
        console.error('Error purging vault bin item:', err);
        res.status(500).json({ message: 'Server error deleting archived snapshot' });
    }
};

/**
 * POST /api/hod/vault/restore-file
 * Restores a previously downloaded scoped JSON archive uploaded by the HOD.
 */
exports.restoreFromUploadedFile = async (req, res) => {
    const dept = req.user.department || 'IT';
    const archive = req.body && req.body.archive;

    if (!archive || typeof archive !== 'object') {
        return res.status(400).json({ message: 'Please provide a valid CampusX JSON archive payload.' });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const result = await restoreScopedSnapshot(connection, dept, req.user.user_id, archive);
        if (result.errorStatus) {
            await connection.rollback();
            return res.status(result.errorStatus).json({ message: result.errorMessage });
        }

        await connection.commit();
        logAuditEvent('HOD_VAULT_RESTORE_FILE', req, {
            department: dept,
            scope: archive.scope_type,
            title: archive.title,
            restoredCounts: result.restoredCounts
        });

        res.json({
            message: `Archive "${archive.title || archive.scope_type}" restored successfully!`,
            note: 'Newly re-created users from exported JSON archives receive temporary passwords and must reset them on first login (or via HOD Password Reset).',
            restored: result.restoredCounts
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error restoring archive file:', err);
        res.status(500).json({ message: 'Server error restoring uploaded archive' });
    } finally {
        connection.release();
    }
};
