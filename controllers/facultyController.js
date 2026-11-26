const db = require('../config/db');

exports.getClasses = async (req, res) => {
    const faculty_id = req.user.user_id;
    const is_hod = req.user.role === 'hod';

    try {
        let subjects;
        if (is_hod) {
            // HOD gets to see/manage all subjects
            [subjects] = await db.execute(`
                SELECT s.*, u.name as faculty_name 
                FROM Subjects s 
                LEFT JOIN Users u ON s.faculty_id = u.user_id
                ORDER BY s.course_code ASC
            `);
        } else {
            // Faculty gets subjects where faculty_id = user_id OR listed in faculty_subjects junction
            [subjects] = await db.execute(`
                SELECT DISTINCT s.*, u.name as faculty_name
                FROM Subjects s
                LEFT JOIN Users u ON s.faculty_id = u.user_id
                LEFT JOIN faculty_subjects fs ON s.subject_id = fs.subject_id
                WHERE s.faculty_id = ? OR fs.faculty_id = ?
                ORDER BY s.course_code ASC
            `, [faculty_id, faculty_id]);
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
                    a.status as attendance_status
                FROM Users u 
                JOIN Enrollments e ON u.user_id = e.student_id 
                LEFT JOIN Attendance_Records a ON u.user_id = a.student_id AND a.subject_id = ? AND a.date = ?
                WHERE e.subject_id = ?
                ORDER BY u.roll_number ASC, u.name ASC
            `;
            params = [subject_id, date, subject_id];
        } else {
            query = `
                SELECT u.user_id, u.name, u.roll_number, u.department, u.class
                FROM Users u 
                JOIN Enrollments e ON u.user_id = e.student_id 
                WHERE e.subject_id = ?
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

    try {
        const connection = await db.getConnection();
        await connection.beginTransaction();

        try {
            // Bulk upsert using ON DUPLICATE KEY UPDATE to prevent duplicates and allow past/present updates
            for (const r of records) {
                await connection.execute(`
                    INSERT INTO Attendance_Records (date, student_id, subject_id, status)
                    VALUES (?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE status = VALUES(status)
                `, [date, r.student_id, subject_id, r.status]);
            }

            await connection.commit();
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

        // Fetch all unique dates when attendance was recorded for this subject
        const [dateRows] = await db.execute(`
            SELECT DISTINCT DATE_FORMAT(date, '%Y-%m-%d') as date
            FROM Attendance_Records
            WHERE subject_id = ?
            ORDER BY date ASC
        `, [subject_id]);

        const dates = dateRows.map(r => r.date);

        // Fetch all students enrolled in this subject
        const [studentRows] = await db.execute(`
            SELECT 
                u.user_id, 
                u.name, 
                u.roll_number, 
                u.department, 
                u.class
            FROM Users u 
            JOIN Enrollments e ON u.user_id = e.student_id 
            WHERE e.subject_id = ?
            ORDER BY u.roll_number ASC, u.name ASC
        `, [subject_id]);

        // Fetch all attendance records for this subject
        const [attendanceRecords] = await db.execute(`
            SELECT 
                student_id,
                DATE_FORMAT(date, '%Y-%m-%d') as date,
                status
            FROM Attendance_Records
            WHERE subject_id = ?
        `, [subject_id]);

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
                m.ct1,
                m.ct2,
                m.ta
            FROM Users u
            JOIN Enrollments e ON u.user_id = e.student_id
            LEFT JOIN Marks m ON u.user_id = m.student_id AND m.subject_id = ?
            WHERE e.subject_id = ?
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
        const connection = await db.getConnection();
        await connection.beginTransaction();

        try {
            const mCt1 = (max_ct1 !== undefined && max_ct1 !== null && max_ct1 !== '') ? parseFloat(max_ct1) : 30;
            const mCt2 = (max_ct2 !== undefined && max_ct2 !== null && max_ct2 !== '') ? parseFloat(max_ct2) : 30;
            const mTa = (max_ta !== undefined && max_ta !== null && max_ta !== '') ? parseFloat(max_ta) : 10;

            await connection.execute(`
                UPDATE Subjects 
                SET max_ct1 = ?, max_ct2 = ?, max_ta = ?
                WHERE subject_id = ?
            `, [mCt1, mCt2, mTa, subject_id]);

            for (const item of marks) {
                const ct1 = (item.ct1 !== undefined && item.ct1 !== null && item.ct1 !== '' && !isNaN(item.ct1)) ? parseFloat(item.ct1) : null;
                const ct2 = (item.ct2 !== undefined && item.ct2 !== null && item.ct2 !== '' && !isNaN(item.ct2)) ? parseFloat(item.ct2) : null;
                const ta = (item.ta !== undefined && item.ta !== null && item.ta !== '' && !isNaN(item.ta)) ? parseFloat(item.ta) : null;

                if ((ct1 !== null && ct1 > mCt1) || (ct2 !== null && ct2 > mCt2) || (ta !== null && ta > mTa)) {
                    await connection.rollback();
                    return res.status(400).json({ message: 'Obtained marks maximum marks se zyada nahi ho sakte!' });
                }

                await connection.execute(`
                    INSERT INTO Marks (student_id, subject_id, ct1, ct2, ta)
                    VALUES (?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE ct1 = VALUES(ct1), ct2 = VALUES(ct2), ta = VALUES(ta)
                `, [item.student_id, subject_id, ct1, ct2, ta]);
            }

            await connection.commit();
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

