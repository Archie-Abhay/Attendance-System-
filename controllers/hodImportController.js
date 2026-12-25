const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('../config/db');
const { logAuditEvent } = require('../utils/auditLogger');

function generateTempPassword() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const bytes = crypto.randomBytes(10);
    return Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
}

function parseStrictYear(raw) {
    const yr = Number(raw);
    return Number.isInteger(yr) && yr >= 1 && yr <= 4 ? yr : null;
}

function isValidEmail(email) {
    return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * POST /api/hod/import/students
 * Bulk upserts students for a specific academic_year (1-4) in HOD's department,
 * auto-enrolls them into that year's subjects, and returns temporary credentials for new accounts.
 */
exports.importStudents = async (req, res) => {
    const dept = req.user.department || 'IT';
    const academicYear = parseStrictYear(req.body.academic_year);
    const rows = req.body.students;

    if (!academicYear) {
        return res.status(400).json({ message: 'Valid academic_year (1 to 4) is required.' });
    }
    if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ message: 'Students array is required and cannot be empty.' });
    }
    if (rows.length > 1000) {
        return res.status(400).json({ message: 'Maximum 1000 student rows allowed per upload.' });
    }

    const cleanRows = [];
    const seenRolls = new Set();
    const seenEmails = new Set();

    for (let i = 0; i < rows.length; i++) {
        const r = rows[i] || {};
        const roll = String(r.roll_number || '').trim();
        const name = String(r.name || '').trim();
        const email = String(r.email || '').trim().toLowerCase();
        const cls = String(r.class || `Year ${academicYear}`).trim().slice(0, 50);
        const sem = String(r.semester || `${academicYear * 2 - 1}th Sem`).trim().slice(0, 50);
        const phone = String(r.phone || '').trim().slice(0, 20);
        const parentName = String(r.parent_name || '').trim().slice(0, 255);
        const parentPhone = String(r.parent_phone || '').trim().slice(0, 20);

        if (!roll || !name || !email) {
            return res.status(400).json({ message: `Row ${i + 1}: roll_number, name, and email are required.` });
        }
        if (roll.length > 50 || name.length > 255 || !isValidEmail(email)) {
            return res.status(400).json({ message: `Row ${i + 1}: invalid roll_number, name, or email "${email}".` });
        }
        if (seenRolls.has(roll) || seenEmails.has(email)) {
            return res.status(400).json({ message: `Row ${i + 1}: duplicate roll_number or email in Excel.` });
        }
        if (phone && !/^[\d+\-\s]{7,20}$/.test(phone)) {
            return res.status(400).json({ message: `Row ${i + 1}: invalid student phone "${phone}".` });
        }
        if (parentPhone && !/^[\d+\-\s]{7,20}$/.test(parentPhone)) {
            return res.status(400).json({ message: `Row ${i + 1}: invalid parent_phone "${parentPhone}".` });
        }

        seenRolls.add(roll);
        seenEmails.add(email);
        cleanRows.push({
            roll_number: roll,
            name,
            email,
            class: cls,
            semester: sem,
            phone,
            parent_name: parentName,
            parent_phone: parentPhone
        });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const rolls = cleanRows.map(s => s.roll_number);
        const emails = cleanRows.map(s => s.email);
        const rPh = rolls.map(() => '?').join(',');
        const ePh = emails.map(() => '?').join(',');

        const [existingUsers] = await connection.query(
            `SELECT user_id, roll_number, email, role, department
             FROM Users
             WHERE roll_number IN (${rPh}) OR email IN (${ePh})`,
            [...rolls, ...emails]
        );

        const byRoll = new Map();
        const byEmail = new Map();
        for (const u of existingUsers) {
            if (u.roll_number) byRoll.set(String(u.roll_number), u);
            if (u.email) byEmail.set(String(u.email).toLowerCase(), u);
        }

        let createdCount = 0;
        let updatedCount = 0;
        const credentials = [];
        const studentIds = [];
        const profileRows = [];

        for (const stu of cleanRows) {
            const matchByRoll = byRoll.get(stu.roll_number);
            const matchByEmail = byEmail.get(stu.email);

            if (matchByRoll && matchByEmail && Number(matchByRoll.user_id) !== Number(matchByEmail.user_id)) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Conflict: roll_number "${stu.roll_number}" and email "${stu.email}" belong to two different existing accounts.`
                });
            }

            const existing = matchByRoll || matchByEmail;
            let studentId;

            if (existing) {
                if (existing.role !== 'student') {
                    await connection.rollback();
                    return res.status(400).json({
                        message: `Account "${stu.email}" already exists with role "${existing.role}".`
                    });
                }
                if ((existing.department || 'IT') !== dept) {
                    await connection.rollback();
                    return res.status(400).json({
                        message: `Student "${stu.roll_number}" belongs to department "${existing.department}".`
                    });
                }

                await connection.execute(
                    `UPDATE Users
                     SET name = ?, email = ?, roll_number = ?, department = ?, academic_year = ?, class = ?, semester = ?
                     WHERE user_id = ?`,
                    [stu.name, stu.email, stu.roll_number, dept, academicYear, stu.class, stu.semester, existing.user_id]
                );
                studentId = existing.user_id;
                updatedCount++;
                credentials.push({
                    roll_number: stu.roll_number,
                    name: stu.name,
                    email: stu.email,
                    department: dept,
                    academic_year: academicYear,
                    temp_password: '(Existing password kept)',
                    status: 'Updated'
                });
            } else {
                const tempPwd = generateTempPassword();
                const hash = await bcrypt.hash(tempPwd, 10);
                const [ins] = await connection.execute(
                    `INSERT INTO Users (name, email, password_hash, role, roll_number, department, class, semester, academic_year, must_change_password, token_version)
                     VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?, 1, 1)`,
                    [stu.name, stu.email, hash, stu.roll_number, dept, stu.class, stu.semester, academicYear]
                );
                studentId = ins.insertId;
                createdCount++;
                credentials.push({
                    roll_number: stu.roll_number,
                    name: stu.name,
                    email: stu.email,
                    department: dept,
                    academic_year: academicYear,
                    temp_password: tempPwd,
                    status: 'Created'
                });
            }

            studentIds.push(studentId);
            if (stu.phone || stu.parent_name || stu.parent_phone) {
                profileRows.push([
                    studentId,
                    stu.phone || null,
                    stu.parent_name || null,
                    stu.parent_phone || null
                ]);
            }
        }

        if (profileRows.length > 0) {
            await connection.query(
                `INSERT INTO Student_Profiles (student_id, phone, parent_name, parent_phone)
                 VALUES ?
                 ON DUPLICATE KEY UPDATE
                    phone = COALESCE(VALUES(phone), phone),
                    parent_name = COALESCE(VALUES(parent_name), parent_name),
                    parent_phone = COALESCE(VALUES(parent_phone), parent_phone)`,
                [profileRows]
            );
        }

        const [yearSubjects] = await connection.execute(
            'SELECT subject_id FROM Subjects WHERE department = ? AND academic_year = ?',
            [dept, academicYear]
        );

        let enrollmentsAttempted = 0;
        if (yearSubjects.length > 0 && studentIds.length > 0) {
            const values = [];
            for (const sid of studentIds) {
                for (const sub of yearSubjects) {
                    values.push([sid, sub.subject_id]);
                }
            }
            enrollmentsAttempted = values.length;
            await connection.query(
                'INSERT IGNORE INTO Enrollments (student_id, subject_id) VALUES ?',
                [values]
            );
        }

        await connection.commit();

        logAuditEvent('HOD_IMPORT_STUDENTS', req, {
            department: dept,
            academicYear,
            createdCount,
            updatedCount,
            subjectsCount: yearSubjects.length
        });

        res.json({
            message: `Imported ${createdCount} new and updated ${updatedCount} Year ${academicYear} students.`,
            academic_year: academicYear,
            createdCount,
            updatedCount,
            subjectsEnrolledCount: yearSubjects.length,
            enrollmentsAttempted,
            credentials
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error importing students:', err);
        res.status(500).json({ message: 'Server error importing students' });
    } finally {
        connection.release();
    }
};

/**
 * POST /api/hod/import/faculty-subjects
 * Bulk creates/reuses faculty accounts (1 teacher -> multiple subjects supported),
 * upserts subjects for a specific academic_year (1-4), links faculty_subjects,
 * and auto-enrolls existing students of that department & year.
 */
exports.importFacultySubjects = async (req, res) => {
    const dept = req.user.department || 'IT';
    const academicYear = parseStrictYear(req.body.academic_year);
    const rows = req.body.mappings;

    if (!academicYear) {
        return res.status(400).json({ message: 'Valid academic_year (1 to 4) is required.' });
    }
    if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ message: 'Mappings array is required and cannot be empty.' });
    }
    if (rows.length > 500) {
        return res.status(400).json({ message: 'Maximum 500 rows allowed per upload.' });
    }

    const cleanMappings = [];
    for (let i = 0; i < rows.length; i++) {
        const r = rows[i] || {};
        const courseCode = String(r.course_code || '').trim().toUpperCase();
        const subjectName = String(r.subject_name || '').trim();
        const facultyName = String(r.faculty_name || '').trim();
        const facultyEmail = String(r.faculty_email || '').trim().toLowerCase();
        const semester = String(r.semester || `${academicYear * 2 - 1}th Sem`).trim().slice(0, 20);

        if (!courseCode || !subjectName || !facultyName || !facultyEmail) {
            return res.status(400).json({
                message: `Row ${i + 1}: course_code, subject_name, faculty_name, and faculty_email are required.`
            });
        }
        if (courseCode.length > 50 || subjectName.length > 255 || facultyName.length > 255 || !isValidEmail(facultyEmail)) {
            return res.status(400).json({
                message: `Row ${i + 1}: invalid course_code, subject_name, or faculty_email "${facultyEmail}".`
            });
        }

        cleanMappings.push({
            course_code: courseCode,
            subject_name: subjectName,
            faculty_name: facultyName,
            faculty_email: facultyEmail,
            semester
        });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const uniqueEmails = [...new Set(cleanMappings.map(m => m.faculty_email))];
        const ePh = uniqueEmails.map(() => '?').join(',');
        const [existingUsers] = await connection.query(
            `SELECT user_id, name, email, role, department FROM Users WHERE email IN (${ePh})`,
            uniqueEmails
        );

        const facultyByEmail = new Map();
        for (const u of existingUsers) {
            if (u.role !== 'faculty') {
                await connection.rollback();
                return res.status(400).json({
                    message: `Email "${u.email}" belongs to a "${u.role}" account and cannot be assigned as faculty.`
                });
            }
            facultyByEmail.set(String(u.email).toLowerCase(), u);
        }

        let facultyCreated = 0;
        let facultyReused = 0;
        const credentials = [];

        for (const email of uniqueEmails) {
            if (facultyByEmail.has(email)) {
                facultyReused++;
                continue;
            }
            const sample = cleanMappings.find(m => m.faculty_email === email);
            const tempPwd = generateTempPassword();
            const hash = await bcrypt.hash(tempPwd, 10);
            const [ins] = await connection.execute(
                `INSERT INTO Users (name, email, password_hash, role, department, academic_year, must_change_password, token_version)
                 VALUES (?, ?, ?, 'faculty', ?, NULL, 1, 1)`,
                [sample.faculty_name, email, hash, dept]
            );
            facultyByEmail.set(email, { user_id: ins.insertId, name: sample.faculty_name, email });
            facultyCreated++;
            credentials.push({
                name: sample.faculty_name,
                email,
                department: dept,
                temp_password: tempPwd,
                status: 'Created'
            });
        }

        const uniqueCodes = [...new Set(cleanMappings.map(m => m.course_code))];
        const cPh = uniqueCodes.map(() => '?').join(',');
        const [existingSubjects] = await connection.query(
            `SELECT subject_id, course_code, department, faculty_id FROM Subjects WHERE course_code IN (${cPh})`,
            uniqueCodes
        );
        const subjectByCode = new Map();
        for (const s of existingSubjects) {
            if ((s.department || 'IT') !== dept) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Course code "${s.course_code}" already belongs to department "${s.department}".`
                });
            }
            subjectByCode.set(String(s.course_code).toUpperCase(), s);
        }

        const touchedSubjectIds = new Set();
        const linkPairs = [];

        for (const m of cleanMappings) {
            const fac = facultyByEmail.get(m.faculty_email);
            let sub = subjectByCode.get(m.course_code);

            if (sub) {
                await connection.execute(
                    `UPDATE Subjects
                     SET subject_name = ?, academic_year = ?, semester = ?, faculty_id = COALESCE(faculty_id, ?)
                     WHERE subject_id = ?`,
                    [m.subject_name, academicYear, m.semester, fac.user_id, sub.subject_id]
                );
                if (!sub.faculty_id) sub.faculty_id = fac.user_id;
            } else {
                const [insSub] = await connection.execute(
                    `INSERT INTO Subjects (course_code, subject_name, faculty_id, department, academic_year, semester)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [m.course_code, m.subject_name, fac.user_id, dept, academicYear, m.semester]
                );
                sub = { subject_id: insSub.insertId, course_code: m.course_code, faculty_id: fac.user_id };
                subjectByCode.set(m.course_code, sub);
            }

            touchedSubjectIds.add(sub.subject_id);
            linkPairs.push([fac.user_id, sub.subject_id]);
        }

        if (linkPairs.length > 0) {
            await connection.query(
                'INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES ?',
                [linkPairs]
            );
        }

        const [yearStudents] = await connection.execute(
            "SELECT user_id FROM Users WHERE role = 'student' AND department = ? AND academic_year = ?",
            [dept, academicYear]
        );
        if (yearStudents.length > 0 && touchedSubjectIds.size > 0) {
            const enrollValues = [];
            for (const stu of yearStudents) {
                for (const sid of touchedSubjectIds) {
                    enrollValues.push([stu.user_id, sid]);
                }
            }
            await connection.query(
                'INSERT IGNORE INTO Enrollments (student_id, subject_id) VALUES ?',
                [enrollValues]
            );
        }

        await connection.commit();

        logAuditEvent('HOD_IMPORT_FACULTY_SUBJECTS', req, {
            department: dept,
            academicYear,
            facultyCreated,
            facultyReused,
            subjectsCount: touchedSubjectIds.size,
            mappingRows: cleanMappings.length
        });

        res.json({
            message: `Processed ${touchedSubjectIds.size} Year ${academicYear} subject(s) across ${uniqueEmails.length} faculty member(s).`,
            academic_year: academicYear,
            facultyCreated,
            facultyReused,
            subjectsProcessed: touchedSubjectIds.size,
            enrolledStudentsCount: yearStudents.length,
            credentials
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error importing faculty-subject mappings:', err);
        res.status(500).json({ message: 'Server error importing faculty and subjects' });
    } finally {
        connection.release();
    }
};

/**
 * POST /api/hod/subjects/:subject_id/faculty
 * Assigns a faculty member to a subject in HOD's department (multi-subject / co-teaching supported).
 */
exports.assignFacultyToSubject = async (req, res) => {
    const dept = req.user.department || 'IT';
    const subjectId = Number(req.params.subject_id);
    const facultyId = Number(req.body.faculty_id);

    if (!Number.isInteger(subjectId) || subjectId <= 0 || !Number.isInteger(facultyId) || facultyId <= 0) {
        return res.status(400).json({ message: 'Valid subject_id and faculty_id are required.' });
    }

    try {
        const [subs] = await db.execute(
            'SELECT subject_id, department, faculty_id FROM Subjects WHERE subject_id = ?',
            [subjectId]
        );
        if (subs.length === 0) return res.status(404).json({ message: 'Subject not found' });
        if ((subs[0].department || 'IT') !== dept) {
            return res.status(403).json({ message: 'Forbidden: Subject belongs to another department' });
        }

        const [fac] = await db.execute(
            "SELECT user_id, name, department FROM Users WHERE user_id = ? AND role = 'faculty'",
            [facultyId]
        );
        if (fac.length === 0) return res.status(404).json({ message: 'Faculty user not found' });
        if ((fac[0].department || 'IT') !== dept) {
            return res.status(403).json({ message: 'Forbidden: Faculty belongs to another department' });
        }

        await db.execute(
            'INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES (?, ?)',
            [facultyId, subjectId]
        );
        if (!subs[0].faculty_id) {
            await db.execute('UPDATE Subjects SET faculty_id = ? WHERE subject_id = ?', [facultyId, subjectId]);
        }

        logAuditEvent('HOD_ASSIGN_FACULTY', req, { subjectId, facultyId });
        res.json({ message: `${fac[0].name} assigned to subject successfully.` });
    } catch (err) {
        console.error('Error assigning faculty:', err);
        res.status(500).json({ message: 'Server error assigning faculty' });
    }
};

/**
 * DELETE /api/hod/subjects/:subject_id/faculty/:faculty_id
 * Unassigns a faculty member from a subject in HOD's department.
 */
exports.removeFacultyFromSubject = async (req, res) => {
    const dept = req.user.department || 'IT';
    const subjectId = Number(req.params.subject_id);
    const facultyId = Number(req.params.faculty_id);

    if (!Number.isInteger(subjectId) || subjectId <= 0 || !Number.isInteger(facultyId) || facultyId <= 0) {
        return res.status(400).json({ message: 'Valid subject_id and faculty_id are required.' });
    }

    try {
        const [subs] = await db.execute(
            'SELECT subject_id, department, faculty_id FROM Subjects WHERE subject_id = ?',
            [subjectId]
        );
        if (subs.length === 0) return res.status(404).json({ message: 'Subject not found' });
        if ((subs[0].department || 'IT') !== dept) {
            return res.status(403).json({ message: 'Forbidden: Subject belongs to another department' });
        }

        await db.execute(
            'DELETE FROM faculty_subjects WHERE subject_id = ? AND faculty_id = ?',
            [subjectId, facultyId]
        );

        if (Number(subs[0].faculty_id) === facultyId) {
            const [remaining] = await db.execute(
                'SELECT faculty_id FROM faculty_subjects WHERE subject_id = ? ORDER BY id ASC LIMIT 1',
                [subjectId]
            );
            const nextPrimary = remaining.length > 0 ? remaining[0].faculty_id : null;
            await db.execute('UPDATE Subjects SET faculty_id = ? WHERE subject_id = ?', [nextPrimary, subjectId]);
        }

        logAuditEvent('HOD_UNASSIGN_FACULTY', req, { subjectId, facultyId });
        res.json({ message: 'Faculty unassigned from subject successfully.' });
    } catch (err) {
        console.error('Error unassigning faculty:', err);
        res.status(500).json({ message: 'Server error unassigning faculty' });
    }
};
