const db = require('../config/db');
const bcrypt = require('bcrypt');
const { logAuditEvent } = require('../utils/auditLogger');
const { parseDateRangeQuery } = require('../utils/dateUtils');
const { invalidateUserTokenVersion } = require('../utils/tokenVersionCache');

function parseOptionalAcademicYear(rawYear) {
    if (rawYear === undefined || rawYear === null || rawYear === '' || String(rawYear).toLowerCase() === 'all') {
        return { valid: true, year: null };
    }
    const yr = Number(rawYear);
    if (!Number.isInteger(yr) || yr < 1 || yr > 4) {
        return { valid: false, message: 'Invalid academic year. Expected 1, 2, 3, or 4.' };
    }
    return { valid: true, year: yr };
}

exports.getAnalytics = async (req, res) => {
    const dept = req.user.department || 'IT';
    const yrCheck = parseOptionalAcademicYear(req.query.year);
    if (!yrCheck.valid) {
        return res.status(400).json({ message: yrCheck.message });
    }
    let threshold = 75;
    if (req.query.threshold !== undefined && req.query.threshold !== null && req.query.threshold !== '') {
        const parsedThreshold = Number(req.query.threshold);
        if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 100) {
            return res.status(400).json({ message: 'Invalid threshold percentage. Expected a number between 0 and 100.' });
        }
        threshold = parsedThreshold;
    }
    const year = yrCheck.year;
    const subYearClause = year ? ' AND s.academic_year = ?' : '';
    const subYearParams = year ? [year] : [];

    try {
        // 1. Overall attendance percentage across department (and optional year)
        const [overall] = await db.execute(`
            SELECT 
                COUNT(*) as total_records,
                SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as present_records
            FROM Attendance_Records a
            JOIN Subjects s ON a.subject_id = s.subject_id
            JOIN Users u ON a.student_id = u.user_id
            WHERE s.department = ?${subYearClause}
              AND u.role = 'student'
              AND u.academic_year = s.academic_year
              AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')
        `, [dept, ...subYearParams]);

        const totalRecords = overall[0].total_records || 0;
        const presentRecords = overall[0].present_records || 0;
        const overallPercentage = totalRecords > 0 ? ((presentRecords / totalRecords) * 100).toFixed(1) : 0;

        // 2. Low-attendance students (< 75%)
        const [lowAttendanceStudents] = await db.execute(`
            SELECT 
                u.user_id,
                u.name, 
                u.roll_number,
                u.department,
                u.class,
                u.semester,
                u.academic_year,
                s.subject_id,
                s.subject_name,
                s.academic_year as subject_year,
                COUNT(a.record_id) as total_classes,
                SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as attended_classes,
                ROUND((SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) / COUNT(a.record_id)) * 100, 1) as percentage
            FROM Users u
            JOIN Enrollments e ON u.user_id = e.student_id
            JOIN Subjects s ON e.subject_id = s.subject_id
            JOIN Attendance_Records a ON u.user_id = a.student_id AND s.subject_id = a.subject_id
            WHERE u.role = 'student' AND u.department = ? AND s.department = ? AND u.academic_year = s.academic_year${subYearClause}
            GROUP BY u.user_id, u.name, u.roll_number, u.department, u.class, u.semester, u.academic_year, s.subject_id, s.subject_name, s.academic_year
            HAVING ROUND((SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) / COUNT(a.record_id)) * 100, 1) < ?
            ORDER BY percentage ASC, u.name ASC
        `, [dept, dept, ...subYearParams, threshold]);

        // 3. Faculty stats summary (supports Subjects.faculty_id + faculty_subjects junction)
        const [facultyStats] = await db.execute(`
            SELECT 
                u.user_id as faculty_id,
                u.name as faculty_name,
                s.subject_id,
                s.course_code,
                s.subject_name,
                s.academic_year,
                COUNT(DISTINCT a.date) as classes_conducted,
                COUNT(a.record_id) as total_attendance_entries
            FROM Users u
            JOIN Subjects s ON (
                s.faculty_id = u.user_id
                OR EXISTS (SELECT 1 FROM faculty_subjects fs WHERE fs.subject_id = s.subject_id AND fs.faculty_id = u.user_id)
            )
            LEFT JOIN Attendance_Records a ON s.subject_id = a.subject_id
            WHERE u.role = 'faculty' AND s.department = ?${subYearClause}
            GROUP BY u.user_id, u.name, s.subject_id, s.course_code, s.subject_name, s.academic_year
            ORDER BY s.academic_year ASC, u.name ASC, s.course_code ASC
        `, [dept, ...subYearParams]);

        // 4. Quick count metrics
        const stuYearClause = year ? ' AND academic_year = ?' : '';
        const [[{ total_students }]] = await db.execute(
            `SELECT COUNT(*) as total_students FROM Users WHERE role = 'student' AND department = ?${stuYearClause}`,
            [dept, ...subYearParams]
        );
        const [[{ total_faculty }]] = year
            ? await db.execute(
                `SELECT COUNT(DISTINCT u.user_id) as total_faculty
                 FROM Users u
                 JOIN Subjects s ON (
                     s.faculty_id = u.user_id
                     OR EXISTS (SELECT 1 FROM faculty_subjects fs WHERE fs.subject_id = s.subject_id AND fs.faculty_id = u.user_id)
                 )
                 WHERE u.role = 'faculty' AND s.department = ? AND s.academic_year = ?`,
                [dept, year]
            )
            : await db.execute(`SELECT COUNT(*) as total_faculty FROM Users WHERE role = 'faculty' AND department = ?`, [dept]);
        const [[{ total_subjects }]] = await db.execute(
            `SELECT COUNT(*) as total_subjects FROM Subjects WHERE department = ?${year ? ' AND academic_year = ?' : ''}`,
            [dept, ...subYearParams]
        );

        res.json({
            yearFilter: year,
            threshold,
            overallStats: {
                totalRecords,
                presentRecords,
                percentage: parseFloat(overallPercentage),
                totalStudents: total_students,
                totalFaculty: total_faculty,
                totalSubjects: total_subjects
            },
            lowAttendanceStudents,
            facultyStats
        });
    } catch (error) {
        console.error('Error fetching HOD analytics:', error);
        res.status(500).json({ message: 'Server error loading analytics' });
    }
};

exports.getSubjects = async (req, res) => {
    const dept = req.user.department || 'IT';
    const yrCheck = parseOptionalAcademicYear(req.query.year);
    if (!yrCheck.valid) {
        return res.status(400).json({ message: yrCheck.message });
    }
    let threshold = 75;
    if (req.query.threshold !== undefined && req.query.threshold !== null && req.query.threshold !== '') {
        const parsedThreshold = Number(req.query.threshold);
        if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 100) {
            return res.status(400).json({ message: 'Invalid threshold percentage. Expected a number between 0 and 100.' });
        }
        threshold = parsedThreshold;
    }
    const year = yrCheck.year;

    try {
        const [subjects] = await db.execute(`
            SELECT s.subject_id, s.course_code, s.subject_name, s.academic_year, s.semester, s.faculty_id, u.name as primary_faculty_name
            FROM Subjects s
            LEFT JOIN Users u ON s.faculty_id = u.user_id
            WHERE s.department = ?${year ? ' AND s.academic_year = ?' : ''}
            ORDER BY s.academic_year ASC, s.course_code ASC
        `, year ? [dept, year] : [dept]);

        if (subjects.length === 0) {
            return res.json([]);
        }

        const subjectIds = subjects.map(s => s.subject_id);
        const ph = subjectIds.map(() => '?').join(',');
        const [links] = await db.query(
            `SELECT fs.subject_id, u.user_id, u.name, u.email
             FROM faculty_subjects fs
             JOIN Users u ON fs.faculty_id = u.user_id
             WHERE fs.subject_id IN (${ph})
             ORDER BY u.name ASC`,
            subjectIds
        );

        const facultyBySubject = new Map();
        for (const l of links) {
            if (!facultyBySubject.has(l.subject_id)) facultyBySubject.set(l.subject_id, []);
            facultyBySubject.get(l.subject_id).push({ user_id: l.user_id, name: l.name, email: l.email });
        }

        const enriched = subjects.map(s => {
            const list = facultyBySubject.get(s.subject_id) || [];
            if (s.faculty_id && s.primary_faculty_name && !list.some(f => Number(f.user_id) === Number(s.faculty_id))) {
                list.unshift({ user_id: s.faculty_id, name: s.primary_faculty_name, email: null });
            }
            return {
                subject_id: s.subject_id,
                course_code: s.course_code,
                subject_name: s.subject_name,
                academic_year: s.academic_year,
                semester: s.semester,
                faculty_name: list.map(f => f.name).join(', ') || null,
                assigned_faculty: list
            };
        });

        res.json(enriched);
    } catch (error) {
        console.error('Error fetching subjects:', error);
        res.status(500).json({ message: 'Server error fetching subjects' });
    }
};

exports.getDepartmentFaculty = async (req, res) => {
    const dept = req.user.department || 'IT';
    try {
        const [faculty] = await db.execute(
            `SELECT u.user_id, u.name, u.email, COALESCE(u.department, 'IT') AS department,
                    COUNT(DISTINCT CASE WHEN COALESCE(s.department, 'IT') = ? THEN s.subject_id END) AS subjects_count,
                    GROUP_CONCAT(DISTINCT CASE WHEN COALESCE(s.department, 'IT') = ? THEN CONCAT(s.course_code, ' (Yr ', s.academic_year, ')') END ORDER BY s.academic_year ASC, s.course_code ASC SEPARATOR ', ') AS subject_labels
             FROM Users u
             LEFT JOIN Subjects s ON (
                 s.faculty_id = u.user_id
                 OR EXISTS (SELECT 1 FROM faculty_subjects fs WHERE fs.subject_id = s.subject_id AND fs.faculty_id = u.user_id)
             )
             WHERE u.role = 'faculty' AND COALESCE(u.department, 'IT') = ?
             GROUP BY u.user_id, u.name, u.email, u.department
             ORDER BY u.name ASC`,
            [dept, dept, dept]
        );
        res.json(faculty);
    } catch (error) {
        console.error('Error fetching department faculty:', error);
        res.status(500).json({ message: 'Server error fetching faculty list' });
    }
};

exports.getReports = async (req, res) => {
    const { student, subject_id, start_date, end_date } = req.query; // optional date bounds
    const dept = req.user.department || 'IT';

    if (!subject_id) {
        return res.status(400).json({ message: 'Subject ID is required' });
    }
    const range = parseDateRangeQuery(start_date, end_date);
    if (!range.valid) {
        return res.status(400).json({ message: range.message });
    }

    try {
        // Fetch subject details
        const [subjects] = await db.execute(`
            SELECT s.*, u.name as faculty_name 
            FROM Subjects s 
            LEFT JOIN Users u ON s.faculty_id = u.user_id
            WHERE s.subject_id = ?
        `, [subject_id]);

        if (subjects.length === 0) {
            return res.status(404).json({ message: 'Subject not found' });
        }
        if ((subjects[0].department || 'IT') !== dept) {
            return res.status(403).json({ message: 'Forbidden: Subject belongs to another department' });
        }

        // Fetch unique dates when attendance was recorded for this subject (with optional bounds)
        const [dateRows] = await db.execute(`
            SELECT DISTINCT DATE_FORMAT(date, '%Y-%m-%d') as date
            FROM Attendance_Records
            WHERE subject_id = ?${range.sqlClause}
            ORDER BY date ASC
        `, [subject_id, ...range.params]);

        const dates = dateRows.map(r => r.date);

        // Fetch students enrolled in this subject (filtered by roll number if provided)
        let studentQuery = `
            SELECT 
                u.user_id, 
                u.name, 
                u.roll_number, 
                u.department, 
                u.class,
                u.academic_year
            FROM Users u 
            JOIN Enrollments e ON u.user_id = e.student_id 
            JOIN Subjects s ON e.subject_id = s.subject_id
            WHERE e.subject_id = ?
              AND u.role = 'student'
              AND u.academic_year = s.academic_year
              AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')
        `;
        let studentParams = [subject_id];

        if (student) {
            studentQuery += " AND (u.name LIKE ? OR u.roll_number LIKE ?)";
            studentParams.push(`%${student}%`, `%${student}%`);
        }

        studentQuery += " ORDER BY u.roll_number ASC, u.name ASC";

        const [studentRows] = await db.execute(studentQuery, studentParams);

        // If a specific student filter returned no students, just return empty data
        if (studentRows.length === 0) {
            return res.json({ subject: subjects[0], dates, students: [], summary: { total_students: 0, total_dates: dates.length, overall_percentage: 0 } });
        }

        // Fetch attendance records for this subject and the filtered students
        const studentIds = studentRows.map(s => s.user_id);
        const placeholders = studentIds.map(() => '?').join(',');

        const [attendanceRecords] = await db.execute(`
            SELECT 
                student_id,
                DATE_FORMAT(date, '%Y-%m-%d') as date,
                status
            FROM Attendance_Records
            WHERE subject_id = ? AND student_id IN (${placeholders})${range.sqlClause}
        `, [subject_id, ...studentIds, ...range.params]);

        // Build a map of student_id -> { [date]: status }
        const attendanceMap = {};
        attendanceRecords.forEach(rec => {
            if (!attendanceMap[rec.student_id]) {
                attendanceMap[rec.student_id] = {};
            }
            attendanceMap[rec.student_id][rec.date] = rec.status;
        });

        // Construct student attendance summary
        let totalPresentAll = 0;
        let totalRecordsAll = 0;

        const students = studentRows.map(stu => {
            const studentAtt = attendanceMap[stu.user_id] || {};
            let attended = 0;
            let total = 0;

            dates.forEach(d => {
                if (studentAtt[d]) {
                    total++;
                    totalRecordsAll++;
                    if (studentAtt[d].toLowerCase() === 'present') {
                        attended++;
                        totalPresentAll++;
                    }
                }
            });

            const percentage = total > 0 ? parseFloat(((attended / total) * 100).toFixed(1)) : 0;

            return {
                user_id: stu.user_id,
                roll_number: stu.roll_number,
                name: stu.name,
                class: stu.class,
                department: stu.department,
                attended_classes: attended,
                total_classes: total,
                percentage: percentage,
                attendanceMap: studentAtt
            };
        });

        const overallPercentage = totalRecordsAll > 0 ? parseFloat(((totalPresentAll / totalRecordsAll) * 100).toFixed(1)) : 0;

        res.json({
            subject: subjects[0],
            dates,
            students,
            summary: {
                total_students: students.length,
                total_dates: dates.length,
                overall_percentage: overallPercentage
            }
        });
    } catch (error) {
        console.error('Error generating register report:', error);
        res.status(500).json({ message: 'Server error generating register report' });
    }
};

exports.getPasswordResetRequests = async (req, res) => {
    const dept = req.user.department || 'IT';
    try {
        const [rows] = await db.execute(
            `SELECT 
                r.request_id,
                r.user_id,
                r.delivery_email,
                u.name,
                u.email,
                u.roll_number,
                u.role,
                u.academic_year,
                DATE_FORMAT(r.requested_at, '%Y-%m-%d %H:%i') as requested_at
             FROM Password_Reset_Requests r
             JOIN Users u ON r.user_id = u.user_id
             WHERE r.department = ?
               AND r.status = 'pending'
               AND r.requested_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
             ORDER BY r.requested_at DESC`,
            [dept]
        );
        res.json(rows);
    } catch (error) {
        console.error('Error loading password reset requests:', error);
        res.status(500).json({ message: 'Server error loading password reset requests' });
    }
};

exports.dismissPasswordResetRequest = async (req, res) => {
    const dept = req.user.department || 'IT';
    const requestId = Number(req.params.request_id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({ message: 'Valid request_id is required' });
    }

    try {
        const [result] = await db.execute(
            `UPDATE Password_Reset_Requests
             SET status = 'cancelled', resolved_at = NOW(), resolved_by = ?
             WHERE request_id = ? AND department = ? AND status = 'pending'`,
            [req.user.user_id, requestId, dept]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Pending reset request not found' });
        }
        logAuditEvent('HOD_RESET_REQUEST_DISMISSED', req, { requestId });
        res.json({ message: 'Password reset request dismissed.' });
    } catch (error) {
        console.error('Error dismissing password reset request:', error);
        res.status(500).json({ message: 'Server error dismissing reset request' });
    }
};

exports.resetUserPassword = async (req, res) => {
    const { identifier, tempPassword } = req.body;
    const cleanId = typeof identifier === 'string' ? identifier.trim() : '';

    if (!cleanId || !tempPassword) {
        return res.status(400).json({ message: 'Roll number/email and temporary password are required' });
    }
    if (typeof tempPassword !== 'string' || tempPassword.length < 8 || tempPassword.length > 128) {
        return res.status(400).json({ message: 'Temporary password must be between 8 and 128 characters' });
    }

    const dept = req.user.department || 'IT';
    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [users] = await connection.execute(
            `SELECT user_id, name, email, roll_number, role, department
             FROM Users
             WHERE email = ? OR roll_number = ? OR email = CONCAT(?, '@college.edu')
             LIMIT 1`,
            [cleanId, cleanId, cleanId]
        );

        if (users.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'User not found' });
        }

        const target = users[0];
        if (target.role !== 'student' && target.role !== 'faculty') {
            await connection.rollback();
            return res.status(403).json({ message: 'Forbidden: HOD accounts cannot be reset through this endpoint' });
        }
        if ((target.department || 'IT') !== dept) {
            await connection.rollback();
            return res.status(403).json({ message: 'Forbidden: Cannot reset user from another department' });
        }

        const [pendingReqs] = await connection.execute(
            `SELECT request_id, delivery_email
             FROM Password_Reset_Requests
             WHERE user_id = ?
               AND status = 'pending'
               AND requested_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
             ORDER BY requested_at DESC
             LIMIT 1
             FOR UPDATE`,
            [target.user_id]
        );

        if (pendingReqs.length === 0) {
            await connection.rollback();
            return res.status(403).json({
                message: 'Password reset blocked: This user has not requested a password reset. Ask the student/faculty to click "Request Password Reset" on the login page first.'
            });
        }

        const hash = await bcrypt.hash(tempPassword, 10);
        await connection.execute(
            'UPDATE Users SET password_hash = ?, must_change_password = 1, token_version = token_version + 1 WHERE user_id = ?',
            [hash, target.user_id]
        );
        await connection.execute(
            `UPDATE Password_Reset_Requests
             SET status = 'completed', resolved_at = NOW(), resolved_by = ?
             WHERE user_id = ? AND status = 'pending'`,
            [req.user.user_id, target.user_id]
        );

        await connection.commit();
        invalidateUserTokenVersion(target.user_id);

        logAuditEvent('HOD_USER_PASSWORD_RESET', req, {
            requestId: pendingReqs[0].request_id,
            targetUserId: target.user_id,
            targetRole: target.role
        });

        const recipientEmail = pendingReqs[0].delivery_email || target.email;

        res.json({
            message: `Temporary password set for ${target.name} (${target.role}). Send it to ${recipientEmail} below.`,
            user: {
                name: target.name,
                email: target.email,
                delivery_email: recipientEmail,
                roll_number: target.roll_number || null,
                role: target.role,
                department: target.department || dept
            },
            tempPassword
        });
    } catch (error) {
        await connection.rollback();
        console.error('Error resetting user password:', error);
        res.status(500).json({ message: 'Server error resetting user password' });
    } finally {
        connection.release();
    }
};

exports.getParentAlertContext = async (req, res) => {
    const dept = req.user.department || 'IT';
    const studentId = Number(req.query.student_id);
    const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null;

    if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ message: 'Valid student_id is required' });
    }

    try {
        const [students] = await db.execute(
            `SELECT u.user_id, u.name, u.roll_number, u.department, u.academic_year, sp.parent_name, sp.parent_phone
             FROM Users u
             LEFT JOIN Student_Profiles sp ON u.user_id = sp.student_id
             WHERE u.user_id = ? AND u.role = 'student'`,
            [studentId]
        );
        if (students.length === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }

        const stu = students[0];
        if ((stu.department || 'IT') !== dept) {
            return res.status(403).json({ message: 'Forbidden: Student belongs to another department' });
        }

        let subjectName = 'All Subjects';
        let attended = 0;
        let total = 0;

        if (subjectId && Number.isInteger(subjectId) && subjectId > 0) {
            const [subs] = await db.execute(
                'SELECT subject_name, department, academic_year FROM Subjects WHERE subject_id = ?',
                [subjectId]
            );
            if (subs.length === 0) {
                return res.status(404).json({ message: 'Subject not found' });
            }
            if ((subs[0].department || 'IT') !== dept) {
                return res.status(403).json({ message: 'Forbidden: Subject belongs to another department' });
            }
            if (subs[0].academic_year && stu.academic_year && Number(subs[0].academic_year) !== Number(stu.academic_year)) {
                return res.status(403).json({ message: 'Forbidden: Subject belongs to another academic year' });
            }
            subjectName = subs[0].subject_name;

            const [[att]] = await db.execute(
                `SELECT COUNT(*) as total, SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present
                 FROM Attendance_Records
                 WHERE student_id = ? AND subject_id = ?`,
                [studentId, subjectId]
            );
            total = Number(att.total || 0);
            attended = Number(att.present || 0);
        }

        const percentage = total > 0 ? parseFloat(((attended / total) * 100).toFixed(1)) : 0;

        res.json({
            name: stu.name,
            roll_number: stu.roll_number || 'N/A',
            department: stu.department || dept,
            subject_name: subjectName,
            attended_classes: attended,
            total_classes: total,
            percentage,
            parent_name: stu.parent_name || '',
            parent_phone: stu.parent_phone || ''
        });
    } catch (error) {
        console.error('Error loading parent alert context:', error);
        res.status(500).json({ message: 'Server error loading parent alert details' });
    }
};

