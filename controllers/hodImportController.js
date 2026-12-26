const bcrypt = require('bcrypt');
const db = require('../config/db');
const { logAuditEvent } = require('../utils/auditLogger');
const { invalidateUserTokenVersion } = require('../utils/tokenVersionCache');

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
            `SELECT user_id, roll_number, email, role, department, academic_year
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
                if (existing.academic_year && Number(existing.academic_year) !== academicYear) {
                    await connection.rollback();
                    return res.status(409).json({
                        message: `Student "${stu.roll_number}" (${stu.email}) already belongs to Year ${existing.academic_year}. Year Setup entries are separated by year; edit or remove them from Year ${existing.academic_year} first.`
                    });
                }

                await connection.execute(
                    `UPDATE Users
                     SET name = ?, email = ?, roll_number = ?, department = ?, academic_year = ?, class = ?, semester = ?
                     WHERE user_id = ?`,
                    [stu.name, stu.email, stu.roll_number, dept, academicYear, stu.class, stu.semester, existing.user_id]
                );
                await connection.execute(
                    `DELETE e FROM Enrollments e
                     JOIN Subjects s ON e.subject_id = s.subject_id
                     WHERE e.student_id = ? AND (IFNULL(s.academic_year, -1) <> ? OR COALESCE(s.department, 'IT') <> ?)`,
                    [existing.user_id, academicYear, dept]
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
                const tempPwd = 'student123';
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
 * POST /api/hod/import/faculty
 * Bulk creates/updates department faculty accounts from Excel (department-wide, not year-bound).
 * Default initial password is 'faculty123' (unless custom 8+ char password is supplied in Excel);
 * must_change_password = 1 forces personal password change on first login.
 */
exports.importFacultyBatch = async (req, res) => {
    const dept = req.user.department || 'IT';
    const rows = req.body.faculty;

    if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ message: 'Faculty array is required and cannot be empty.' });
    }
    if (rows.length > 500) {
        return res.status(400).json({ message: 'Maximum 500 faculty rows allowed per upload.' });
    }

    const cleanRows = [];
    const seenEmails = new Set();
    for (let i = 0; i < rows.length; i++) {
        const r = rows[i] || {};
        const name = String(r.name || r.faculty_name || '').trim();
        const email = String(r.email || r.faculty_email || '').trim().toLowerCase();
        const customPwd = typeof r.password === 'string' ? r.password.trim() : '';

        if (!name || !email) {
            return res.status(400).json({ message: `Row ${i + 1}: name and email are required.` });
        }
        if (name.length > 255 || email.length > 255 || !isValidEmail(email)) {
            return res.status(400).json({ message: `Row ${i + 1}: invalid faculty name or email "${email}".` });
        }
        if (seenEmails.has(email)) {
            return res.status(400).json({ message: `Row ${i + 1}: duplicate email "${email}" in spreadsheet.` });
        }
        if (customPwd && (customPwd.length < 8 || customPwd.length > 128)) {
            return res.status(400).json({ message: `Row ${i + 1}: optional password for "${email}" must be 8 to 128 characters.` });
        }
        seenEmails.add(email);
        cleanRows.push({ name, email, customPwd });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const emails = cleanRows.map(r => r.email);
        const ph = emails.map(() => '?').join(',');
        const [existingUsers] = await connection.query(
            `SELECT user_id, name, email, role, department FROM Users WHERE email IN (${ph})`,
            emails
        );
        const byEmail = new Map(existingUsers.map(u => [String(u.email).toLowerCase(), u]));

        let createdCount = 0;
        let updatedCount = 0;
        const credentials = [];

        for (const r of cleanRows) {
            const existing = byEmail.get(r.email);
            if (existing) {
                if (existing.role !== 'faculty' || (existing.department || 'IT') !== dept) {
                    await connection.rollback();
                    return res.status(409).json({
                        message: `Email "${r.email}" is already registered as ${existing.role} in ${existing.department || 'IT'}.`
                    });
                }
                await connection.execute('UPDATE Users SET name = ? WHERE user_id = ?', [r.name, existing.user_id]);
                updatedCount++;
                credentials.push({
                    name: r.name,
                    email: r.email,
                    department: dept,
                    temp_password: '(Existing password kept)',
                    status: 'Updated'
                });
            } else {
                const tempPwd = r.customPwd || 'faculty123';
                const hash = await bcrypt.hash(tempPwd, 10);
                await connection.execute(
                    `INSERT INTO Users (name, email, password_hash, role, department, academic_year, must_change_password, token_version)
                     VALUES (?, ?, ?, 'faculty', ?, NULL, 1, 1)`,
                    [r.name, r.email, hash, dept]
                );
                createdCount++;
                credentials.push({
                    name: r.name,
                    email: r.email,
                    department: dept,
                    temp_password: tempPwd,
                    status: 'Created'
                });
            }
        }

        await connection.commit();
        logAuditEvent('HOD_IMPORT_FACULTY', req, { department: dept, createdCount, updatedCount });

        res.json({
            message: `Imported ${createdCount} new faculty and updated ${updatedCount} existing faculty in ${dept}.`,
            createdCount,
            updatedCount,
            credentials
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error importing department faculty:', err);
        res.status(500).json({ message: 'Server error importing faculty batch' });
    } finally {
        connection.release();
    }
};

/**
 * POST /api/hod/import/faculty-subjects
 * Populates/assigns subjects for a specific academic_year (1-4).
 * Faculty accounts must be managed in Faculty Setup (or matched by existing email if faculty_email is supplied).
 */
exports.importFacultySubjects = async (req, res) => {
    const dept = req.user.department || 'IT';
    const academicYear = parseStrictYear(req.body.academic_year);
    const rows = req.body.mappings;

    if (!academicYear) {
        return res.status(400).json({ message: 'Valid academic_year (1 to 4) is required.' });
    }
    if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ message: 'Subjects list is required and cannot be empty.' });
    }
    if (rows.length > 500) {
        return res.status(400).json({ message: 'Maximum 500 rows allowed per upload.' });
    }

    const cleanMappings = [];
    for (let i = 0; i < rows.length; i++) {
        const r = rows[i] || {};
        const courseCode = String(r.course_code || '').trim().toUpperCase();
        const subjectName = String(r.subject_name || '').trim();
        const facultyEmail = String(r.faculty_email || '').trim().toLowerCase();
        const semester = String(r.semester || `${academicYear * 2 - 1}th Sem`).trim().slice(0, 20);

        if (!courseCode || !subjectName) {
            return res.status(400).json({
                message: `Row ${i + 1}: course_code and subject_name are required.`
            });
        }
        if (courseCode.length > 50 || subjectName.length > 255) {
            return res.status(400).json({
                message: `Row ${i + 1}: invalid course_code or subject_name.`
            });
        }
        if (facultyEmail && !isValidEmail(facultyEmail)) {
            return res.status(400).json({
                message: `Row ${i + 1}: invalid optional faculty_email "${facultyEmail}".`
            });
        }

        cleanMappings.push({
            course_code: courseCode,
            subject_name: subjectName,
            faculty_email: facultyEmail,
            semester
        });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const uniqueEmails = [...new Set(cleanMappings.map(m => m.faculty_email).filter(Boolean))];
        const facultyByEmail = new Map();
        if (uniqueEmails.length > 0) {
            const ePh = uniqueEmails.map(() => '?').join(',');
            const [existingUsers] = await connection.query(
                `SELECT user_id, name, email, role, department FROM Users WHERE email IN (${ePh})`,
                uniqueEmails
            );
            for (const u of existingUsers) {
                if (u.role !== 'faculty' || (u.department || 'IT') !== dept) {
                    await connection.rollback();
                    return res.status(400).json({
                        message: `Email "${u.email}" belongs to a "${u.role}" account in "${u.department || 'IT'}" and cannot be assigned.`
                    });
                }
                facultyByEmail.set(String(u.email).toLowerCase(), u);
            }
            const missingEmail = uniqueEmails.find(e => !facultyByEmail.has(e));
            if (missingEmail) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Faculty "${missingEmail}" does not exist in Faculty Setup. Add faculty in "Faculty setup" first, or leave faculty_email blank to assign later.`
                });
            }
        }

        const uniqueCodes = [...new Set(cleanMappings.map(m => m.course_code))];
        const cPh = uniqueCodes.map(() => '?').join(',');
        const [existingSubjects] = await connection.query(
            `SELECT subject_id, course_code, department, academic_year, faculty_id FROM Subjects WHERE course_code IN (${cPh})`,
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
            if (s.academic_year && Number(s.academic_year) !== academicYear) {
                await connection.rollback();
                return res.status(409).json({
                    message: `Course code "${s.course_code}" already exists in Year ${s.academic_year}. Each academic year has separate subjects; use a unique course code for Year ${academicYear}.`
                });
            }
            subjectByCode.set(String(s.course_code).toUpperCase(), s);
        }

        const touchedSubjectIds = new Set();
        const linkPairs = [];

        for (const m of cleanMappings) {
            const fac = m.faculty_email ? facultyByEmail.get(m.faculty_email) : null;
            const facId = fac ? fac.user_id : null;
            let sub = subjectByCode.get(m.course_code);

            if (sub) {
                await connection.execute(
                    `UPDATE Subjects
                     SET subject_name = ?, academic_year = ?, semester = ?, faculty_id = COALESCE(faculty_id, ?)
                     WHERE subject_id = ?`,
                    [m.subject_name, academicYear, m.semester, facId, sub.subject_id]
                );
                if (!sub.faculty_id && facId) sub.faculty_id = facId;
            } else {
                const [insSub] = await connection.execute(
                    `INSERT INTO Subjects (course_code, subject_name, faculty_id, department, academic_year, semester)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [m.course_code, m.subject_name, facId, dept, academicYear, m.semester]
                );
                sub = { subject_id: insSub.insertId, course_code: m.course_code, faculty_id: facId };
                subjectByCode.set(m.course_code, sub);
            }

            touchedSubjectIds.add(sub.subject_id);
            if (facId) {
                linkPairs.push([facId, sub.subject_id]);
            }
        }

        if (linkPairs.length > 0) {
            await connection.query(
                'INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES ?',
                [linkPairs]
            );
        }

        const touchedIdsArray = [...touchedSubjectIds];
        if (touchedIdsArray.length > 0) {
            const touchedPlaceholders = touchedIdsArray.map(() => '?').join(',');
            await connection.execute(
                `DELETE e FROM Enrollments e
                 JOIN Users u ON e.student_id = u.user_id
                 WHERE e.subject_id IN (${touchedPlaceholders})
                   AND (u.role <> 'student' OR IFNULL(u.academic_year, -1) <> ? OR COALESCE(u.department, 'IT') <> ?)`,
                [...touchedIdsArray, academicYear, dept]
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

        logAuditEvent('HOD_IMPORT_SUBJECTS', req, {
            department: dept,
            academicYear,
            subjectsCount: touchedSubjectIds.size,
            mappingRows: cleanMappings.length
        });

        res.json({
            message: `Processed ${touchedSubjectIds.size} Year ${academicYear} subject(s) (${yearStudents.length} Year ${academicYear} student(s) enrolled).`,
            academic_year: academicYear,
            subjectsProcessed: touchedSubjectIds.size,
            enrolledStudentsCount: yearStudents.length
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

function validateOptionalPhone(value, label) {
    if (!value) return null;
    if (!/^[\d+\-\s]{7,20}$/.test(value)) {
        return `Invalid ${label} "${value}". Use 7-20 digits, spaces, + or -.`;
    }
    return null;
}

async function enrollStudentInYearSubjects(connection, studentId, dept, academicYear) {
    const [yearSubjects] = await connection.execute(
        'SELECT subject_id FROM Subjects WHERE department = ? AND academic_year = ?',
        [dept, academicYear]
    );
    if (yearSubjects.length === 0) return 0;
    const values = yearSubjects.map(s => [studentId, s.subject_id]);
    await connection.query('INSERT IGNORE INTO Enrollments (student_id, subject_id) VALUES ?', [values]);
    return yearSubjects.length;
}

async function upsertStudentProfileFields(connection, studentId, profile) {
    const { phone, parent_name, parent_phone, address, blood_group } = profile;
    if (!phone && !parent_name && !parent_phone && !address && !blood_group) return;
    await connection.execute(
        `INSERT INTO Student_Profiles (student_id, phone, parent_name, parent_phone, address, blood_group)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            phone = VALUES(phone),
            parent_name = VALUES(parent_name),
            parent_phone = VALUES(parent_phone),
            address = VALUES(address),
            blood_group = VALUES(blood_group)`,
        [
            studentId,
            phone || null,
            parent_name || null,
            parent_phone || null,
            address || null,
            blood_group || null
        ]
    );
}

/**
 * POST /api/hod/faculty
 * Manually creates a faculty member in the HOD's department.
 */
exports.createManualFaculty = async (req, res) => {
    const dept = req.user.department || 'IT';
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const customPassword = typeof req.body.password === 'string' ? req.body.password.trim() : '';

    if (!name || !email) {
        return res.status(400).json({ message: 'Faculty name and email are required.' });
    }
    if (name.length > 255 || email.length > 255 || !isValidEmail(email)) {
        return res.status(400).json({ message: 'Please provide a valid faculty name and email address.' });
    }
    if (customPassword && (customPassword.length < 8 || customPassword.length > 128)) {
        return res.status(400).json({ message: 'Optional initial password must be 8 to 128 characters.' });
    }

    try {
        const [existing] = await db.execute(
            'SELECT user_id, role, department FROM Users WHERE email = ? LIMIT 1',
            [email]
        );
        if (existing.length > 0) {
            return res.status(409).json({
                message: `Email "${email}" is already registered (${existing[0].role}, ${existing[0].department || 'IT'}).`
            });
        }

        const tempPassword = customPassword || 'faculty123';
        const hash = await bcrypt.hash(tempPassword, 10);
        const [ins] = await db.execute(
            `INSERT INTO Users (name, email, password_hash, role, department, academic_year, must_change_password, token_version)
             VALUES (?, ?, ?, 'faculty', ?, NULL, 1, 1)`,
            [name, email, hash, dept]
        );

        logAuditEvent('HOD_CREATE_FACULTY', req, { facultyId: ins.insertId, department: dept });
        res.status(201).json({
            message: `Faculty member "${name}" added successfully.`,
            faculty: { user_id: ins.insertId, name, email, department: dept },
            temp_password: tempPassword
        });
    } catch (err) {
        console.error('Error creating manual faculty:', err);
        res.status(500).json({ message: 'Server error creating faculty member' });
    }
};

/**
 * PUT /api/hod/faculty/:faculty_id
 * Edits a department faculty member's name or email.
 */
exports.updateManualFaculty = async (req, res) => {
    const dept = req.user.department || 'IT';
    const facultyId = Number(req.params.faculty_id);
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();

    if (!Number.isInteger(facultyId) || facultyId <= 0) {
        return res.status(400).json({ message: 'Valid faculty_id is required.' });
    }
    if (!name || !email || name.length > 255 || email.length > 255 || !isValidEmail(email)) {
        return res.status(400).json({ message: 'Valid faculty name and email address are required.' });
    }

    try {
        const [rows] = await db.execute(
            "SELECT user_id, role, department FROM Users WHERE user_id = ? LIMIT 1",
            [facultyId]
        );
        if (rows.length === 0 || rows[0].role !== 'faculty') {
            return res.status(404).json({ message: 'Faculty member not found.' });
        }
        if ((rows[0].department || 'IT') !== dept) {
            return res.status(403).json({ message: 'Forbidden: Faculty belongs to another department.' });
        }

        const [conflicts] = await db.execute(
            'SELECT user_id FROM Users WHERE email = ? AND user_id != ? LIMIT 1',
            [email, facultyId]
        );
        if (conflicts.length > 0) {
            return res.status(409).json({ message: `Email "${email}" is already used by another account.` });
        }

        await db.execute('UPDATE Users SET name = ?, email = ? WHERE user_id = ?', [name, email, facultyId]);
        logAuditEvent('HOD_UPDATE_FACULTY', req, { facultyId, department: dept });
        res.json({
            message: `Faculty "${name}" updated successfully.`,
            faculty: { user_id: facultyId, name, email, department: dept }
        });
    } catch (err) {
        console.error('Error updating faculty:', err);
        res.status(500).json({ message: 'Server error updating faculty' });
    }
};

/**
 * POST /api/hod/subjects
 * Manually creates a subject for a target year (1-4) in HOD's department,
 * optionally assigns a faculty member, and auto-enrolls existing year students.
 */
exports.createManualSubject = async (req, res) => {
    const dept = req.user.department || 'IT';
    const courseCode = String(req.body.course_code || '').trim().toUpperCase();
    const subjectName = String(req.body.subject_name || '').trim();
    const academicYear = parseStrictYear(req.body.academic_year);
    const semester = String(req.body.semester || (academicYear ? `${academicYear * 2 - 1}th Sem` : '')).trim().slice(0, 20);
    const facultyId = req.body.faculty_id ? Number(req.body.faculty_id) : null;

    if (!courseCode || !subjectName || !academicYear) {
        return res.status(400).json({ message: 'Course code, subject name, and valid academic year (1-4) are required.' });
    }
    if (courseCode.length > 50 || subjectName.length > 255) {
        return res.status(400).json({ message: 'Course code or subject name is too long.' });
    }
    if (facultyId !== null && (!Number.isInteger(facultyId) || facultyId <= 0)) {
        return res.status(400).json({ message: 'Invalid faculty_id provided.' });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [dup] = await connection.execute(
            'SELECT subject_id, department, academic_year FROM Subjects WHERE course_code = ? LIMIT 1',
            [courseCode]
        );
        if (dup.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: `Course code "${courseCode}" already exists in Year ${dup[0].academic_year || '?'} (${dup[0].department || 'IT'}). Use a unique course code for Year ${academicYear}.`
            });
        }

        if (facultyId !== null) {
            const [facRows] = await connection.execute(
                "SELECT user_id, department FROM Users WHERE user_id = ? AND role = 'faculty' LIMIT 1",
                [facultyId]
            );
            if (facRows.length === 0) {
                await connection.rollback();
                return res.status(404).json({ message: 'Selected faculty member not found.' });
            }
            if ((facRows[0].department || 'IT') !== dept) {
                await connection.rollback();
                return res.status(403).json({ message: 'Forbidden: Faculty belongs to another department.' });
            }
        }

        const [insSub] = await connection.execute(
            `INSERT INTO Subjects (course_code, subject_name, faculty_id, department, academic_year, semester)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [courseCode, subjectName, facultyId, dept, academicYear, semester || null]
        );
        const subjectId = insSub.insertId;

        if (facultyId !== null) {
            await connection.execute(
                'INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES (?, ?)',
                [facultyId, subjectId]
            );
        }

        const [yearStudents] = await connection.execute(
            "SELECT user_id FROM Users WHERE role = 'student' AND department = ? AND academic_year = ?",
            [dept, academicYear]
        );
        if (yearStudents.length > 0) {
            const enrollValues = yearStudents.map(s => [s.user_id, subjectId]);
            await connection.query(
                'INSERT IGNORE INTO Enrollments (student_id, subject_id) VALUES ?',
                [enrollValues]
            );
        }

        await connection.commit();
        logAuditEvent('HOD_CREATE_SUBJECT', req, { subjectId, courseCode, academicYear, facultyId });

        res.status(201).json({
            message: `Subject "${courseCode} - ${subjectName}" added to Year ${academicYear} (${yearStudents.length} students auto-enrolled).`,
            subject: {
                subject_id: subjectId,
                course_code: courseCode,
                subject_name: subjectName,
                academic_year: academicYear,
                semester: semester || null,
                faculty_id: facultyId
            },
            enrolledStudentsCount: yearStudents.length
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error creating manual subject:', err);
        res.status(500).json({ message: 'Server error creating subject' });
    } finally {
        connection.release();
    }
};

/**
 * GET /api/hod/students
 * Lists students in HOD's department (optionally filtered by academic_year & search).
 */
exports.getDepartmentStudents = async (req, res) => {
    const dept = req.user.department || 'IT';
    const yearFilter = req.query.year ? parseStrictYear(req.query.year) : null;
    if (req.query.year && !yearFilter) {
        return res.status(400).json({ message: 'Valid academic year (1 to 4) is required.' });
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    try {
        let query = `
            SELECT
                u.user_id, u.name, u.email, u.roll_number, u.department,
                u.class, u.semester, u.academic_year,
                sp.phone, sp.parent_name, sp.parent_phone, sp.address, sp.blood_group
            FROM Users u
            LEFT JOIN Student_Profiles sp ON u.user_id = sp.student_id
            WHERE u.role = 'student' AND COALESCE(u.department, 'IT') = ?
        `;
        const params = [dept];
        if (yearFilter) {
            query += ' AND u.academic_year = ?';
            params.push(yearFilter);
        }
        if (search) {
            const like = `%${search}%`;
            query += ' AND (u.roll_number LIKE ? OR u.name LIKE ? OR u.email LIKE ?)';
            params.push(like, like, like);
        }
        query += ' ORDER BY u.academic_year ASC, u.roll_number ASC, u.name ASC';

        const [rows] = await db.execute(query, params);
        res.json(rows);
    } catch (err) {
        console.error('Error fetching department students:', err);
        res.status(500).json({ message: 'Server error fetching students' });
    }
};

/**
 * POST /api/hod/students
 * Manually creates a student in HOD's department for a selected year and auto-enrolls them.
 */
exports.createManualStudent = async (req, res) => {
    const dept = req.user.department || 'IT';
    const roll = String(req.body.roll_number || '').trim();
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const academicYear = parseStrictYear(req.body.academic_year);
    const cls = String(req.body.class || (academicYear ? `Year ${academicYear}` : '')).trim().slice(0, 50);
    const sem = String(req.body.semester || (academicYear ? `${academicYear * 2 - 1}th Sem` : '')).trim().slice(0, 50);
    const phone = String(req.body.phone || '').trim().slice(0, 20);
    const parentName = String(req.body.parent_name || '').trim().slice(0, 255);
    const parentPhone = String(req.body.parent_phone || '').trim().slice(0, 20);
    const address = String(req.body.address || '').trim().slice(0, 500);
    const bloodGroup = String(req.body.blood_group || '').trim().slice(0, 10);

    if (!roll || !name || !email || !academicYear) {
        return res.status(400).json({ message: 'Roll number, name, email, and academic year (1-4) are required.' });
    }
    if (roll.length > 50 || name.length > 255 || email.length > 255 || !isValidEmail(email)) {
        return res.status(400).json({ message: 'Invalid roll number, name, or email address.' });
    }
    const phoneErr = validateOptionalPhone(phone, 'student phone') || validateOptionalPhone(parentPhone, 'parent phone');
    if (phoneErr) return res.status(400).json({ message: phoneErr });

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [dup] = await connection.execute(
            'SELECT user_id, roll_number, email FROM Users WHERE roll_number = ? OR email = ? LIMIT 1',
            [roll, email]
        );
        if (dup.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: 'A user with this roll number or email already exists.'
            });
        }

        const tempPwd = 'student123';
        const hash = await bcrypt.hash(tempPwd, 10);
        const [ins] = await connection.execute(
            `INSERT INTO Users (name, email, password_hash, role, roll_number, department, class, semester, academic_year, must_change_password, token_version)
             VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?, 1, 1)`,
            [name, email, hash, roll, dept, cls, sem, academicYear]
        );
        const studentId = ins.insertId;

        await upsertStudentProfileFields(connection, studentId, {
            phone,
            parent_name: parentName,
            parent_phone: parentPhone,
            address,
            blood_group: bloodGroup
        });

        const enrolledCount = await enrollStudentInYearSubjects(connection, studentId, dept, academicYear);
        await connection.commit();

        logAuditEvent('HOD_CREATE_STUDENT', req, { studentId, department: dept, academicYear });
        res.status(201).json({
            message: `Student "${name}" added to Year ${academicYear} (${enrolledCount} subjects enrolled).`,
            student: {
                user_id: studentId,
                name,
                email,
                roll_number: roll,
                department: dept,
                class: cls,
                semester: sem,
                academic_year: academicYear
            },
            temp_password: tempPwd
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error creating manual student:', err);
        res.status(500).json({ message: 'Server error creating student' });
    } finally {
        connection.release();
    }
};

/**
 * PUT /api/hod/students/:student_id
 * Manually edits an existing student's academic and contact details in HOD's department.
 */
exports.updateManualStudent = async (req, res) => {
    const dept = req.user.department || 'IT';
    const studentId = Number(req.params.student_id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ message: 'Valid student_id is required.' });
    }

    const roll = String(req.body.roll_number || '').trim();
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const academicYear = parseStrictYear(req.body.academic_year);
    const cls = String(req.body.class || (academicYear ? `Year ${academicYear}` : '')).trim().slice(0, 50);
    const sem = String(req.body.semester || (academicYear ? `${academicYear * 2 - 1}th Sem` : '')).trim().slice(0, 50);
    const phone = String(req.body.phone || '').trim().slice(0, 20);
    const parentName = String(req.body.parent_name || '').trim().slice(0, 255);
    const parentPhone = String(req.body.parent_phone || '').trim().slice(0, 20);
    const address = String(req.body.address || '').trim().slice(0, 500);
    const bloodGroup = String(req.body.blood_group || '').trim().slice(0, 10);

    if (!roll || !name || !email || !academicYear) {
        return res.status(400).json({ message: 'Roll number, name, email, and academic year (1-4) are required.' });
    }
    if (roll.length > 50 || name.length > 255 || email.length > 255 || !isValidEmail(email)) {
        return res.status(400).json({ message: 'Invalid roll number, name, or email address.' });
    }
    const phoneErr = validateOptionalPhone(phone, 'student phone') || validateOptionalPhone(parentPhone, 'parent phone');
    if (phoneErr) return res.status(400).json({ message: phoneErr });

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [existingRows] = await connection.execute(
            'SELECT user_id, role, department, academic_year FROM Users WHERE user_id = ? LIMIT 1',
            [studentId]
        );
        if (existingRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Student not found.' });
        }
        const existing = existingRows[0];
        if (existing.role !== 'student') {
            await connection.rollback();
            return res.status(400).json({ message: 'Only student accounts can be edited here.' });
        }
        if ((existing.department || 'IT') !== dept) {
            await connection.rollback();
            return res.status(403).json({ message: 'Forbidden: Student belongs to another department.' });
        }

        const [conflicts] = await connection.execute(
            'SELECT user_id, roll_number, email FROM Users WHERE (roll_number = ? OR email = ?) AND user_id != ? LIMIT 1',
            [roll, email, studentId]
        );
        if (conflicts.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: 'Another account already uses this roll number or email address.'
            });
        }

        await connection.execute(
            `UPDATE Users
             SET name = ?, email = ?, roll_number = ?, academic_year = ?, class = ?, semester = ?
             WHERE user_id = ?`,
            [name, email, roll, academicYear, cls, sem, studentId]
        );

        await upsertStudentProfileFields(connection, studentId, {
            phone,
            parent_name: parentName,
            parent_phone: parentPhone,
            address,
            blood_group: bloodGroup
        });

        let enrolledCount = 0;
        if (Number(existing.academic_year) !== academicYear) {
            await connection.execute(
                `DELETE e FROM Enrollments e
                 JOIN Subjects s ON e.subject_id = s.subject_id
                 WHERE e.student_id = ? AND (IFNULL(s.academic_year, -1) <> ? OR COALESCE(s.department, 'IT') <> ?)`,
                [studentId, academicYear, dept]
            );
            enrolledCount = await enrollStudentInYearSubjects(connection, studentId, dept, academicYear);
        }

        await connection.commit();
        logAuditEvent('HOD_UPDATE_STUDENT', req, { studentId, department: dept, academicYear });

        res.json({
            message: `Student "${name}" updated successfully.${enrolledCount > 0 ? ` Auto-enrolled into ${enrolledCount} Year ${academicYear} subject(s).` : ''}`,
            student: {
                user_id: studentId,
                name,
                email,
                roll_number: roll,
                department: dept,
                class: cls,
                semester: sem,
                academic_year: academicYear,
                phone: phone || null,
                parent_name: parentName || null,
                parent_phone: parentPhone || null,
                address: address || null,
                blood_group: bloodGroup || null
            }
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error updating manual student:', err);
        res.status(500).json({ message: 'Server error updating student' });
    } finally {
        connection.release();
    }
};

/**
 * DELETE /api/hod/students/:student_id
 * Moves a student and all related academic records into Deleted_Students_Bin before deleting from Users.
 */
exports.deleteManualStudent = async (req, res) => {
    const dept = req.user.department || 'IT';
    const studentId = Number(req.params.student_id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ message: 'Valid student_id is required.' });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [rows] = await connection.execute(
            'SELECT * FROM Users WHERE user_id = ? LIMIT 1 FOR UPDATE',
            [studentId]
        );
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Student not found.' });
        }
        const target = rows[0];
        if (target.role !== 'student') {
            await connection.rollback();
            return res.status(400).json({ message: 'Only student accounts can be moved to Recycle Bin.' });
        }
        if ((target.department || 'IT') !== dept) {
            await connection.rollback();
            return res.status(403).json({ message: 'Forbidden: Student belongs to another department.' });
        }

        const [profiles] = await connection.execute('SELECT * FROM Student_Profiles WHERE student_id = ?', [studentId]);
        const [enrollments] = await connection.execute('SELECT subject_id FROM Enrollments WHERE student_id = ?', [studentId]);
        const [attendance] = await connection.execute(
            "SELECT subject_id, DATE_FORMAT(date, '%Y-%m-%d') as date, status FROM Attendance_Records WHERE student_id = ?",
            [studentId]
        );
        const [marks] = await connection.execute('SELECT subject_id, ct1, ct2, ta FROM Marks WHERE student_id = ?', [studentId]);
        const [submissions] = await connection.execute(
            "SELECT assignment_id, status, DATE_FORMAT(submission_date, '%Y-%m-%d %H:%i:%s') as submission_date, remarks FROM Assignment_Submissions WHERE student_id = ?",
            [studentId]
        );

        const snapshot = {
            user: {
                user_id: target.user_id,
                name: target.name,
                email: target.email,
                password_hash: target.password_hash,
                role: target.role,
                roll_number: target.roll_number || null,
                department: target.department || dept,
                class: target.class || null,
                semester: target.semester || null,
                academic_year: target.academic_year || null,
                must_change_password: Number(target.must_change_password || 0),
                token_version: Number(target.token_version || 1) + 1
            },
            profile: profiles[0] ? {
                phone: profiles[0].phone || null,
                parent_name: profiles[0].parent_name || null,
                parent_phone: profiles[0].parent_phone || null,
                address: profiles[0].address || null,
                date_of_birth: profiles[0].date_of_birth ? String(profiles[0].date_of_birth).slice(0, 10) : null,
                blood_group: profiles[0].blood_group || null
            } : null,
            enrollments: enrollments.map(e => Number(e.subject_id)),
            attendance,
            marks,
            submissions
        };

        const [binIns] = await connection.execute(
            `INSERT INTO Deleted_Students_Bin
                (original_student_id, name, email, roll_number, department, academic_year, snapshot_json, deleted_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                target.user_id,
                target.name,
                target.email,
                target.roll_number || null,
                dept,
                target.academic_year || null,
                JSON.stringify(snapshot),
                req.user.user_id
            ]
        );

        await connection.execute("DELETE FROM Users WHERE user_id = ? AND role = 'student'", [studentId]);
        await connection.commit();

        invalidateUserTokenVersion(studentId);
        logAuditEvent('HOD_MOVE_STUDENT_TO_BIN', req, {
            binId: binIns.insertId,
            studentId,
            rollNumber: target.roll_number || null,
            department: dept
        });

        res.json({
            bin_id: binIns.insertId,
            message: `Student "${target.name}" (${target.roll_number || 'N/A'}) moved to Recycle Bin.`
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error moving student to bin:', err);
        res.status(500).json({ message: 'Server error moving student to Recycle Bin' });
    } finally {
        connection.release();
    }
};

/**
 * GET /api/hod/students/bin
 * Lists binned students and record counts for HOD's department.
 */
exports.getStudentBin = async (req, res) => {
    const dept = req.user.department || 'IT';
    try {
        const [rows] = await db.execute(
            `SELECT
                b.bin_id,
                b.original_student_id,
                b.name,
                b.email,
                b.roll_number,
                b.department,
                b.academic_year,
                b.snapshot_json,
                DATE_FORMAT(b.deleted_at, '%Y-%m-%d %H:%i') as deleted_at,
                u.name as deleted_by_name
             FROM Deleted_Students_Bin b
             LEFT JOIN Users u ON b.deleted_by = u.user_id
             WHERE b.department = ?
             ORDER BY b.deleted_at DESC, b.bin_id DESC`,
            [dept]
        );

        const list = rows.map(r => {
            let counts = { enrollments: 0, attendance: 0, marks: 0, submissions: 0 };
            try {
                const snap = JSON.parse(r.snapshot_json || '{}');
                counts = {
                    enrollments: Array.isArray(snap.enrollments) ? snap.enrollments.length : 0,
                    attendance: Array.isArray(snap.attendance) ? snap.attendance.length : 0,
                    marks: Array.isArray(snap.marks) ? snap.marks.length : 0,
                    submissions: Array.isArray(snap.submissions) ? snap.submissions.length : 0
                };
            } catch (e) {}

            return {
                bin_id: r.bin_id,
                original_student_id: r.original_student_id,
                name: r.name,
                email: r.email,
                roll_number: r.roll_number,
                department: r.department,
                academic_year: r.academic_year,
                deleted_at: r.deleted_at,
                deleted_by_name: r.deleted_by_name || 'HOD',
                counts
            };
        });

        res.json(list);
    } catch (err) {
        console.error('Error loading student recycle bin:', err);
        res.status(500).json({ message: 'Server error loading Recycle Bin' });
    }
};

/**
 * POST /api/hod/students/bin/:bin_id/restore
 * Restores a binned student and all related enrollments, attendance, marks, profile, and assignment submissions.
 */
exports.restoreStudentFromBin = async (req, res) => {
    const dept = req.user.department || 'IT';
    const binId = Number(req.params.bin_id);
    if (!Number.isInteger(binId) || binId <= 0) {
        return res.status(400).json({ message: 'Valid bin_id is required.' });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [binRows] = await connection.execute(
            'SELECT * FROM Deleted_Students_Bin WHERE bin_id = ? LIMIT 1 FOR UPDATE',
            [binId]
        );
        if (binRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Recycle Bin entry not found.' });
        }
        const entry = binRows[0];
        if ((entry.department || 'IT') !== dept) {
            await connection.rollback();
            return res.status(403).json({ message: 'Forbidden: Entry belongs to another department.' });
        }

        const snap = JSON.parse(entry.snapshot_json);
        const u = snap.user;

        const [conflicts] = await connection.execute(
            'SELECT user_id, roll_number, email FROM Users WHERE email = ? OR (roll_number IS NOT NULL AND roll_number = ?) LIMIT 1',
            [u.email, u.roll_number]
        );
        if (conflicts.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: `Cannot restore: another active account already uses email "${u.email}" or roll "${u.roll_number}".`
            });
        }

        const [idTaken] = await connection.execute('SELECT user_id FROM Users WHERE user_id = ? LIMIT 1', [u.user_id]);
        let restoredStudentId;
        if (idTaken.length === 0) {
            await connection.execute(
                `INSERT INTO Users
                    (user_id, name, email, password_hash, role, roll_number, department, class, semester, academic_year, must_change_password, token_version)
                 VALUES (?, ?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, ?)`,
                [
                    u.user_id,
                    u.name,
                    u.email,
                    u.password_hash,
                    u.roll_number || null,
                    u.department || dept,
                    u.class || null,
                    u.semester || null,
                    u.academic_year || null,
                    Number(u.must_change_password || 0),
                    Number(u.token_version || 1)
                ]
            );
            restoredStudentId = u.user_id;
        } else {
            const [ins] = await connection.execute(
                `INSERT INTO Users
                    (name, email, password_hash, role, roll_number, department, class, semester, academic_year, must_change_password, token_version)
                 VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, ?)`,
                [
                    u.name,
                    u.email,
                    u.password_hash,
                    u.roll_number || null,
                    u.department || dept,
                    u.class || null,
                    u.semester || null,
                    u.academic_year || null,
                    Number(u.must_change_password || 0),
                    Number(u.token_version || 1)
                ]
            );
            restoredStudentId = ins.insertId;
        }

        if (snap.profile) {
            await connection.execute(
                `INSERT IGNORE INTO Student_Profiles (student_id, phone, parent_name, parent_phone, address, date_of_birth, blood_group)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    restoredStudentId,
                    snap.profile.phone || null,
                    snap.profile.parent_name || null,
                    snap.profile.parent_phone || null,
                    snap.profile.address || null,
                    snap.profile.date_of_birth || null,
                    snap.profile.blood_group || null
                ]
            );
        }

        const restoredYear = u.academic_year ? Number(u.academic_year) : null;
        const restoredDept = u.department || dept;
        const [validSubjectsRows] = restoredYear
            ? await connection.query(
                "SELECT subject_id FROM Subjects WHERE COALESCE(department, 'IT') = ? AND academic_year = ?",
                [restoredDept, restoredYear]
            )
            : await connection.query(
                "SELECT subject_id FROM Subjects WHERE COALESCE(department, 'IT') = ?",
                [restoredDept]
            );
        const validSubjectIds = new Set(validSubjectsRows.map(s => Number(s.subject_id)));

        const enrValues = (snap.enrollments || [])
            .map(Number)
            .filter(sid => validSubjectIds.has(sid))
            .map(sid => [restoredStudentId, sid]);
        if (enrValues.length > 0) {
            await connection.query('INSERT IGNORE INTO Enrollments (student_id, subject_id) VALUES ?', [enrValues]);
        }

        const attValues = (snap.attendance || [])
            .filter(a => validSubjectIds.has(Number(a.subject_id)) && a.date && a.status)
            .map(a => [restoredStudentId, Number(a.subject_id), a.date, a.status]);
        if (attValues.length > 0) {
            await connection.query('INSERT IGNORE INTO Attendance_Records (student_id, subject_id, date, status) VALUES ?', [attValues]);
        }

        const marksValues = (snap.marks || [])
            .filter(m => validSubjectIds.has(Number(m.subject_id)))
            .map(m => [restoredStudentId, Number(m.subject_id), m.ct1, m.ct2, m.ta]);
        if (marksValues.length > 0) {
            await connection.query('INSERT IGNORE INTO Marks (student_id, subject_id, ct1, ct2, ta) VALUES ?', [marksValues]);
        }

        const [validAsgnRows] = await connection.query('SELECT assignment_id FROM Assignments');
        const validAsgnIds = new Set(validAsgnRows.map(a => Number(a.assignment_id)));

        const subValues = (snap.submissions || [])
            .filter(s => validAsgnIds.has(Number(s.assignment_id)))
            .map(s => [Number(s.assignment_id), restoredStudentId, s.status || 'Pending', s.submission_date || null, s.remarks || null]);
        if (subValues.length > 0) {
            await connection.query(
                'INSERT IGNORE INTO Assignment_Submissions (assignment_id, student_id, status, submission_date, remarks) VALUES ?',
                [subValues]
            );
        }

        await connection.execute('DELETE FROM Deleted_Students_Bin WHERE bin_id = ?', [binId]);
        await connection.commit();

        invalidateUserTokenVersion(restoredStudentId);
        logAuditEvent('HOD_RESTORE_STUDENT_FROM_BIN', req, {
            binId,
            restoredStudentId,
            rollNumber: u.roll_number || null,
            restoredCounts: {
                enrollments: enrValues.length,
                attendance: attValues.length,
                marks: marksValues.length,
                submissions: subValues.length
            }
        });

        res.json({
            message: `Student "${u.name}" (${u.roll_number || 'N/A'}) and all related data restored (${attValues.length} attendance, ${marksValues.length} marks, ${subValues.length} assignment records).`,
            student_id: restoredStudentId
        });
    } catch (err) {
        await connection.rollback();
        console.error('Error restoring student from bin:', err);
        res.status(500).json({ message: 'Server error restoring student from Recycle Bin' });
    } finally {
        connection.release();
    }
};

/**
 * DELETE /api/hod/students/bin/:bin_id
 * Permanently deletes a student snapshot from Recycle Bin.
 */
exports.purgeStudentFromBin = async (req, res) => {
    const dept = req.user.department || 'IT';
    const binId = Number(req.params.bin_id);
    if (!Number.isInteger(binId) || binId <= 0) {
        return res.status(400).json({ message: 'Valid bin_id is required.' });
    }

    try {
        const [del] = await db.execute(
            'DELETE FROM Deleted_Students_Bin WHERE bin_id = ? AND department = ?',
            [binId, dept]
        );
        if (del.affectedRows === 0) {
            return res.status(404).json({ message: 'Recycle Bin entry not found.' });
        }
        logAuditEvent('HOD_PURGE_STUDENT_FROM_BIN', req, { binId, department: dept });
        res.json({ message: 'Student permanently deleted from Recycle Bin.' });
    } catch (err) {
        console.error('Error purging student from bin:', err);
        res.status(500).json({ message: 'Server error permanently deleting student' });
    }
};
