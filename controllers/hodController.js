const db = require('../config/db');

exports.getAnalytics = async (req, res) => {
    try {
        // 1. Overall attendance percentage across department
        const [overall] = await db.execute(`
            SELECT 
                COUNT(*) as total_records,
                SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present_records
            FROM Attendance_Records
        `);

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
                s.subject_id,
                s.subject_name,
                COUNT(a.record_id) as total_classes,
                SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as attended_classes,
                ROUND((SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) / COUNT(a.record_id)) * 100, 1) as percentage
            FROM Users u
            JOIN Enrollments e ON u.user_id = e.student_id
            JOIN Subjects s ON e.subject_id = s.subject_id
            JOIN Attendance_Records a ON u.user_id = a.student_id AND s.subject_id = a.subject_id
            WHERE u.role = 'student'
            GROUP BY u.user_id, s.subject_id
            HAVING percentage < 75
            ORDER BY percentage ASC, u.name ASC
        `);

        // 3. Faculty stats summary
        const [facultyStats] = await db.execute(`
            SELECT 
                u.user_id as faculty_id,
                u.name as faculty_name,
                s.subject_id,
                s.course_code,
                s.subject_name,
                COUNT(DISTINCT a.date) as classes_conducted,
                COUNT(a.record_id) as total_attendance_entries
            FROM Users u
            JOIN Subjects s ON u.user_id = s.faculty_id
            LEFT JOIN Attendance_Records a ON s.subject_id = a.subject_id
            WHERE u.role = 'faculty'
            GROUP BY u.user_id, s.subject_id
            ORDER BY u.name ASC
        `);

        // 4. Quick count metrics
        const [[{ total_students }]] = await db.execute(`SELECT COUNT(*) as total_students FROM Users WHERE role = 'student'`);
        const [[{ total_faculty }]] = await db.execute(`SELECT COUNT(*) as total_faculty FROM Users WHERE role = 'faculty'`);
        const [[{ total_subjects }]] = await db.execute(`SELECT COUNT(*) as total_subjects FROM Subjects`);

        res.json({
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
    try {
        const [subjects] = await db.execute(`
            SELECT s.subject_id, s.course_code, s.subject_name, u.name as faculty_name 
            FROM Subjects s
            LEFT JOIN Users u ON s.faculty_id = u.user_id
            ORDER BY s.course_code ASC
        `);
        res.json(subjects);
    } catch (error) {
        console.error('Error fetching subjects:', error);
        res.status(500).json({ message: 'Server error fetching subjects' });
    }
};

exports.getReports = async (req, res) => {
    const { student, subject_id } = req.query; // now we expect subject_id instead of subject string

    if (!subject_id) {
        return res.status(400).json({ message: 'Subject ID is required' });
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

        // Fetch all unique dates when attendance was recorded for this subject
        const [dateRows] = await db.execute(`
            SELECT DISTINCT DATE_FORMAT(date, '%Y-%m-%d') as date
            FROM Attendance_Records
            WHERE subject_id = ?
            ORDER BY date ASC
        `, [subject_id]);

        const dates = dateRows.map(r => r.date);

        // Fetch students enrolled in this subject (filtered by roll number if provided)
        let studentQuery = `
            SELECT 
                u.user_id, 
                u.name, 
                u.roll_number, 
                u.department, 
                u.class
            FROM Users u 
            JOIN Enrollments e ON u.user_id = e.student_id 
            WHERE e.subject_id = ?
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
            WHERE subject_id = ? AND student_id IN (${placeholders})
        `, [subject_id, ...studentIds]);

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

