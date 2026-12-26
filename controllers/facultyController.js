const db = require('../config/db');
const { verifySubjectAccess, areStudentsEnrolled } = require('../utils/accessControl');
const { logAuditEvent } = require('../utils/auditLogger');
const { isValidIsoDate, parseDateRangeQuery } = require('../utils/dateUtils');

exports.getClasses = async (req, res) => {
    const faculty_id = req.user.user_id;
    const is_hod = req.user.role === 'hod';
    const dept = req.user.department || 'IT';

    try {
        let subjects;
        if (is_hod) {
            // HOD gets to see/manage all subjects in their department
            [subjects] = await db.execute(`
                SELECT s.*, u.name as faculty_name 
                FROM Subjects s 
                LEFT JOIN Users u ON s.faculty_id = u.user_id
                WHERE COALESCE(s.department, 'IT') = ?
                ORDER BY s.academic_year ASC, s.course_code ASC
            `, [dept]);
        } else {
            // Faculty gets subjects in their department where faculty_id = user_id OR listed in faculty_subjects junction
            [subjects] = await db.execute(`
                SELECT DISTINCT s.*, u.name as faculty_name
                FROM Subjects s
                LEFT JOIN Users u ON s.faculty_id = u.user_id
                LEFT JOIN faculty_subjects fs ON s.subject_id = fs.subject_id
                WHERE (s.faculty_id = ? OR fs.faculty_id = ?)
                  AND COALESCE(s.department, 'IT') = ?
                ORDER BY s.academic_year ASC, s.course_code ASC
            `, [faculty_id, faculty_id, dept]);
        }
        res.json(subjects);
    } catch (error) {
        console.error('Error fetching classes:', error);
        res.status(500).json({ message: 'Server error fetching classes' });
    }
};

exports.getStudentsForClass = async (req, res) => {
    const { subject_id } = req.params;
    const { date } = req.query; // optional date param to retrieve existing attendance status
    try {
        const access = await verifySubjectAccess(req.user, subject_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        let query;
        let params;

        if (date) {
            query = `
                SELECT 
                    u.user_id, 
                    u.name, 
                    u.roll_number, 
                    u.department, 
                    u.class,
                    u.academic_year,
                    a.status as attendance_status
                FROM Users u 
                JOIN Enrollments e ON u.user_id = e.student_id 
                JOIN Subjects s ON e.subject_id = s.subject_id
                LEFT JOIN Attendance_Records a ON u.user_id = a.student_id AND a.subject_id = ? AND a.date = ?
                WHERE e.subject_id = ?
                  AND u.role = 'student'
                  AND u.academic_year = s.academic_year
                  AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')
                ORDER BY u.roll_number ASC, u.name ASC
            `;
            params = [subject_id, date, subject_id];
        } else {
            query = `
                SELECT u.user_id, u.name, u.roll_number, u.department, u.class, u.academic_year
                FROM Users u 
                JOIN Enrollments e ON u.user_id = e.student_id 
                JOIN Subjects s ON e.subject_id = s.subject_id
                WHERE e.subject_id = ?
                  AND u.role = 'student'
                  AND u.academic_year = s.academic_year
                  AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')
                ORDER BY u.roll_number ASC, u.name ASC
            `;
            params = [subject_id];
        }

        const [students] = await db.execute(query, params);
        res.json(students);
    } catch (error) {
        console.error('Error fetching class students:', error);
        res.status(500).json({ message: 'Server error fetching students' });
    }
};

exports.submitAttendance = async (req, res) => {
    const { subject_id, date, records } = req.body;
    
    if (!subject_id || !date || !Array.isArray(records)) {
        return res.status(400).json({ message: 'Missing required parameters (subject_id, date, records)' });
    }
    if (!isValidIsoDate(date)) {
        return res.status(400).json({ message: 'Invalid date format. Expected YYYY-MM-DD.' });
    }
    for (const r of records) {
        if (!r || (r.status !== 'Present' && r.status !== 'Absent')) {
            return res.status(400).json({ message: 'Invalid attendance status. Must be Present or Absent.' });
        }
    }

    try {
        const access = await verifySubjectAccess(req.user, subject_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        if (records.length > 0) {
            const studentIds = records.map(r => r.student_id);
            const allEnrolled = await areStudentsEnrolled(subject_id, studentIds);
            if (!allEnrolled) {
                return res.status(400).json({ message: 'One or more students are not enrolled in this subject' });
            }
        }

        const connection = await db.getConnection();
        await connection.beginTransaction();

        try {
            if (records.length > 0) {
                const values = records.map(r => [date, Number(r.student_id), Number(subject_id), r.status]);
                await connection.query(`
                    INSERT INTO Attendance_Records (date, student_id, subject_id, status)
                    VALUES ?
                    ON DUPLICATE KEY UPDATE status = VALUES(status)
                `, [values]);
            }

            await connection.commit();
            logAuditEvent('ATTENDANCE_SUBMITTED', req, {
                subjectId: Number(subject_id),
                date,
                recordCount: records.length
            });
            res.json({ message: 'Attendance records saved/updated successfully' });
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    } catch (error) {
        console.error('Error submitting attendance:', error);
        res.status(500).json({ message: 'Server error while saving attendance' });
    }
};

exports.getClassRegister = async (req, res) => {
    const { subject_id } = req.params;
    const range = parseDateRangeQuery(req.query.start_date, req.query.end_date);
    if (!range.valid) {
        return res.status(400).json({ message: range.message });
    }
    try {
        const access = await verifySubjectAccess(req.user, subject_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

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

        // Fetch unique dates when attendance was recorded for this subject (with optional date bounds)
        const [dateRows] = await db.execute(`
            SELECT DISTINCT DATE_FORMAT(date, '%Y-%m-%d') as date
            FROM Attendance_Records
            WHERE subject_id = ?${range.sqlClause}
            ORDER BY date ASC
        `, [subject_id, ...range.params]);

        const dates = dateRows.map(r => r.date);

        // Fetch all students enrolled in this subject
        const [studentRows] = await db.execute(`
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
            ORDER BY u.roll_number ASC, u.name ASC
        `, [subject_id]);

        // Fetch attendance records for this subject (with optional date bounds)
        const [attendanceRecords] = await db.execute(`
            SELECT 
                student_id,
                DATE_FORMAT(date, '%Y-%m-%d') as date,
                status
            FROM Attendance_Records
            WHERE subject_id = ?${range.sqlClause}
        `, [subject_id, ...range.params]);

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

        const students = studentRows.map(student => {
            const studentAtt = attendanceMap[student.user_id] || {};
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
                user_id: student.user_id,
                roll_number: student.roll_number,
                name: student.name,
                class: student.class,
                department: student.department,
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
        console.error('Error fetching class register:', error);
        res.status(500).json({ message: 'Server error fetching class register' });
    }
};

exports.getClassMarks = async (req, res) => {
    const { subject_id } = req.params;
    try {
        const access = await verifySubjectAccess(req.user, subject_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        const [subjects] = await db.execute(`
            SELECT subject_id, course_code, subject_name, max_ct1, max_ct2, max_ta
            FROM Subjects
            WHERE subject_id = ?
        `, [subject_id]);

        if (subjects.length === 0) {
            return res.status(404).json({ message: 'Subject not found' });
        }

        const [students] = await db.execute(`
            SELECT 
                u.user_id,
                u.name,
                u.roll_number,
                u.department,
                u.class,
                u.academic_year,
                m.ct1,
                m.ct2,
                m.ta
            FROM Users u
            JOIN Enrollments e ON u.user_id = e.student_id
            JOIN Subjects s ON e.subject_id = s.subject_id
            LEFT JOIN Marks m ON u.user_id = m.student_id AND m.subject_id = ?
            WHERE e.subject_id = ?
              AND u.role = 'student'
              AND u.academic_year = s.academic_year
              AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')
            ORDER BY u.roll_number ASC, u.name ASC
        `, [subject_id, subject_id]);

        res.json({
            subject: subjects[0],
            students
        });
    } catch (error) {
        console.error('Error fetching class marks:', error);
        res.status(500).json({ message: 'Server error fetching class marks' });
    }
};

exports.submitMarks = async (req, res) => {
    const { subject_id, max_ct1, max_ct2, max_ta, marks } = req.body;

    if (!subject_id || !Array.isArray(marks)) {
        return res.status(400).json({ message: 'Missing required parameters (subject_id, marks array)' });
    }

    try {
        const access = await verifySubjectAccess(req.user, subject_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        if (marks.length > 0) {
            const studentIds = marks.map(m => m.student_id);
            const allEnrolled = await areStudentsEnrolled(subject_id, studentIds);
            if (!allEnrolled) {
                return res.status(400).json({ message: 'One or more students are not enrolled in this subject' });
            }
        }

        const connection = await db.getConnection();
        await connection.beginTransaction();

        try {
            const mCt1 = (max_ct1 !== undefined && max_ct1 !== null && max_ct1 !== '') ? Number(max_ct1) : 30;
            const mCt2 = (max_ct2 !== undefined && max_ct2 !== null && max_ct2 !== '') ? Number(max_ct2) : 30;
            const mTa = (max_ta !== undefined && max_ta !== null && max_ta !== '') ? Number(max_ta) : 10;

            if (![mCt1, mCt2, mTa].every(v => Number.isFinite(v) && v > 0 && v <= 999)) {
                await connection.rollback();
                return res.status(400).json({ message: 'Maximum marks must be valid numbers between 0 and 999.' });
            }

            await connection.execute(`
                UPDATE Subjects 
                SET max_ct1 = ?, max_ct2 = ?, max_ta = ?
                WHERE subject_id = ?
            `, [mCt1, mCt2, mTa, subject_id]);

            const parseMark = (val) => {
                if (val === undefined || val === null || val === '') return null;
                const num = Number(val);
                return Number.isFinite(num) ? num : NaN;
            };

            const markValues = [];
            for (const item of marks) {
                const ct1 = parseMark(item.ct1);
                const ct2 = parseMark(item.ct2);
                const ta = parseMark(item.ta);

                if ([ct1, ct2, ta].some(v => v !== null && (Number.isNaN(v) || v < 0))) {
                    await connection.rollback();
                    return res.status(400).json({ message: 'Marks cannot be negative or invalid.' });
                }

                if ((ct1 !== null && ct1 > mCt1) || (ct2 !== null && ct2 > mCt2) || (ta !== null && ta > mTa)) {
                    await connection.rollback();
                    return res.status(400).json({ message: 'Obtained marks maximum marks se zyada nahi ho sakte!' });
                }

                markValues.push([Number(item.student_id), Number(subject_id), ct1, ct2, ta]);
            }

            if (markValues.length > 0) {
                await connection.query(`
                    INSERT INTO Marks (student_id, subject_id, ct1, ct2, ta)
                    VALUES ?
                    ON DUPLICATE KEY UPDATE ct1 = VALUES(ct1), ct2 = VALUES(ct2), ta = VALUES(ta)
                `, [markValues]);
            }

            await connection.commit();
            logAuditEvent('MARKS_SUBMITTED', req, {
                subjectId: Number(subject_id),
                studentCount: markValues.length,
                max_ct1: mCt1,
                max_ct2: mCt2,
                max_ta: mTa
            });
            res.json({ message: 'Marks updated successfully' });
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    } catch (error) {
        console.error('Error saving marks:', error);
        res.status(500).json({ message: 'Server error while saving marks' });
    }
};

exports.getStudentSubjectCard = async (req, res) => {
    const { subject_id, student_id } = req.params;

    try {
        const access = await verifySubjectAccess(req.user, subject_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        const enrolled = await areStudentsEnrolled(subject_id, [student_id]);
        if (!enrolled) {
            return res.status(404).json({ message: 'Student is not enrolled in this subject' });
        }

        const [students] = await db.execute(
            `SELECT 
                u.user_id, u.name, u.email, u.roll_number, u.department, u.class, u.semester,
                sp.phone, sp.parent_name, sp.parent_phone, sp.address,
                DATE_FORMAT(sp.date_of_birth, '%Y-%m-%d') as date_of_birth,
                sp.blood_group
             FROM Users u
             LEFT JOIN Student_Profiles sp ON u.user_id = sp.student_id
             WHERE u.user_id = ? AND u.role = 'student'`,
            [student_id]
        );
        if (students.length === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }

        const [subjects] = await db.execute(
            `SELECT subject_id, course_code, subject_name, max_ct1, max_ct2, max_ta
             FROM Subjects
             WHERE subject_id = ?`,
            [subject_id]
        );

        const [attendanceLogs] = await db.execute(
            `SELECT DATE_FORMAT(date, '%Y-%m-%d') as date, status
             FROM Attendance_Records
             WHERE subject_id = ? AND student_id = ?
             ORDER BY date DESC`,
            [subject_id, student_id]
        );

        const totalClasses = attendanceLogs.length;
        const attendedClasses = attendanceLogs.filter(r => r.status === 'Present').length;
        const percentage = totalClasses > 0 ? parseFloat(((attendedClasses / totalClasses) * 100).toFixed(1)) : 0;

        const [marksRows] = await db.execute(
            `SELECT ct1, ct2, ta, DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') as updated_at
             FROM Marks
             WHERE subject_id = ? AND student_id = ?`,
            [subject_id, student_id]
        );

        const [assignments] = await db.execute(
            `SELECT 
                a.assignment_id,
                a.title,
                DATE_FORMAT(a.due_date, '%Y-%m-%d %H:%i') as due_date,
                a.status as assignment_status,
                COALESCE(sub.status, 'Pending') as submission_status,
                DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i') as submission_date,
                sub.remarks
             FROM Assignments a
             LEFT JOIN Assignment_Submissions sub
               ON a.assignment_id = sub.assignment_id AND sub.student_id = ?
             WHERE a.subject_id = ?
             ORDER BY a.due_date DESC`,
            [student_id, subject_id]
        );

        res.json({
            student: students[0],
            subject: subjects[0],
            attendance: {
                total_classes: totalClasses,
                attended_classes: attendedClasses,
                percentage,
                logs: attendanceLogs
            },
            marks: marksRows[0] || { ct1: null, ct2: null, ta: null, updated_at: null },
            assignments
        });
    } catch (error) {
        console.error('Error fetching student subject card:', error);
        res.status(500).json({ message: 'Server error loading student card' });
    }
};

