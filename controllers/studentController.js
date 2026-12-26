const db = require('../config/db');
const { logAuditEvent } = require('../utils/auditLogger');
const { isValidIsoDate } = require('../utils/dateUtils');

exports.getDashboard = async (req, res) => {
    // Strictly enforce self-only access using JWT authenticated user_id
    const student_id = req.user.user_id;

    try {
        // 1. Overall attendance percentage & count (strictly scoped to student's current year & department)
        const [overall] = await db.execute(`
            SELECT 
                COUNT(*) as total_classes,
                SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as attended_classes
            FROM Attendance_Records a
            JOIN Subjects s ON a.subject_id = s.subject_id
            JOIN Users stu ON a.student_id = stu.user_id
            WHERE a.student_id = ?
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
        `, [student_id]);

        // 2. Subject-wise breakdown
        const [subjects] = await db.execute(`
            SELECT 
                s.subject_id,
                s.subject_name,
                s.course_code,
                f.name as faculty_name,
                COUNT(a.record_id) as total_classes,
                SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as attended_classes
            FROM Subjects s
            JOIN Enrollments e ON s.subject_id = e.subject_id
            JOIN Users stu ON e.student_id = stu.user_id
            LEFT JOIN Users f ON s.faculty_id = f.user_id
            LEFT JOIN Attendance_Records a ON e.student_id = a.student_id AND e.subject_id = a.subject_id
            WHERE e.student_id = ?
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
            GROUP BY s.subject_id, s.subject_name, s.course_code, f.name
        `, [student_id]);

        // 3. Monthly attendance history breakdown
        const [monthlyHistory] = await db.execute(`
            SELECT 
                DATE_FORMAT(a.date, '%Y-%m') as month_key,
                DATE_FORMAT(a.date, '%M %Y') as month_name,
                COUNT(*) as total_classes,
                SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as attended_classes,
                ROUND((SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) / COUNT(*)) * 100, 1) as percentage
            FROM Attendance_Records a
            JOIN Subjects s ON a.subject_id = s.subject_id
            JOIN Users stu ON a.student_id = stu.user_id
            WHERE a.student_id = ?
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
            GROUP BY DATE_FORMAT(a.date, '%Y-%m'), DATE_FORMAT(a.date, '%M %Y')
            ORDER BY month_key DESC
        `, [student_id]);

        // 4. Detailed recent attendance logs (last 30 entries)
        const [recentHistory] = await db.execute(`
            SELECT s.subject_name, s.course_code, a.date, a.status
            FROM Attendance_Records a
            JOIN Subjects s ON a.subject_id = s.subject_id
            JOIN Users stu ON a.student_id = stu.user_id
            WHERE a.student_id = ?
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
            ORDER BY a.date DESC, s.subject_name ASC
            LIMIT 30
        `, [student_id]);

        res.json({
            studentInfo: {
                name: req.user.name,
                roll_number: req.user.roll_number,
                department: req.user.department,
                class: req.user.class,
                academic_year: req.user.academic_year || null
            },
            overall: overall[0] || { total_classes: 0, attended_classes: 0 },
            subjects,
            monthlyHistory,
            history: recentHistory
        });
    } catch (error) {
        console.error('Error fetching student dashboard:', error);
        res.status(500).json({ message: 'Server error loading student dashboard' });
    }
};

exports.getStudentRegister = async (req, res) => {
    const student_id = req.user.user_id;

    try {
        // Fetch subjects student is enrolled in (current year & department only)
        const [subjects] = await db.execute(`
            SELECT 
                s.subject_id,
                s.subject_name,
                s.course_code,
                f.name as faculty_name
            FROM Subjects s
            JOIN Enrollments e ON s.subject_id = e.subject_id
            JOIN Users stu ON e.student_id = stu.user_id
            LEFT JOIN Users f ON s.faculty_id = f.user_id
            WHERE e.student_id = ?
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
            ORDER BY s.course_code ASC
        `, [student_id]);

        // Fetch all attendance records for this student in current year & department
        const [records] = await db.execute(`
            SELECT 
                a.record_id,
                DATE_FORMAT(a.date, '%Y-%m-%d') as date,
                a.subject_id,
                a.status,
                s.course_code,
                s.subject_name
            FROM Attendance_Records a
            JOIN Subjects s ON a.subject_id = s.subject_id
            JOIN Users stu ON a.student_id = stu.user_id
            WHERE a.student_id = ?
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
            ORDER BY a.date ASC
        `, [student_id]);

        // Get unique dates
        const dateSet = new Set();
        records.forEach(r => dateSet.add(r.date));
        const dates = Array.from(dateSet).sort();

        // Construct register matrices
        const dateMatrix = {};
        const subjectMatrix = {};

        const subjectSummaries = {};
        subjects.forEach(sub => {
            subjectSummaries[sub.subject_id] = {
                subject_id: sub.subject_id,
                course_code: sub.course_code,
                subject_name: sub.subject_name,
                faculty_name: sub.faculty_name,
                total_classes: 0,
                attended_classes: 0,
                percentage: 0
            };
            subjectMatrix[sub.subject_id] = {};
        });

        records.forEach(r => {
            if (!dateMatrix[r.date]) {
                dateMatrix[r.date] = {};
            }
            dateMatrix[r.date][r.subject_id] = r.status;

            if (subjectMatrix[r.subject_id]) {
                subjectMatrix[r.subject_id][r.date] = r.status;
            }

            if (subjectSummaries[r.subject_id]) {
                subjectSummaries[r.subject_id].total_classes++;
                if (r.status.toLowerCase() === 'present') {
                    subjectSummaries[r.subject_id].attended_classes++;
                }
            }
        });

        Object.values(subjectSummaries).forEach(s => {
            s.percentage = s.total_classes > 0 ? parseFloat(((s.attended_classes / s.total_classes) * 100).toFixed(1)) : 0;
        });

        let overallAttended = 0;
        let overallTotal = records.length;
        records.forEach(r => {
            if (r.status.toLowerCase() === 'present') overallAttended++;
        });
        const overallPercentage = overallTotal > 0 ? parseFloat(((overallAttended / overallTotal) * 100).toFixed(1)) : 0;

        res.json({
            subjects,
            dates,
            dateMatrix,
            subjectMatrix,
            subjectSummaries: Object.values(subjectSummaries),
            overall: {
                total_classes: overallTotal,
                attended_classes: overallAttended,
                percentage: overallPercentage
            }
        });
    } catch (error) {
        console.error('Error fetching student register:', error);
        res.status(500).json({ message: 'Server error fetching student register' });
    }
};

exports.getMarks = async (req, res) => {
    const student_id = req.user.user_id;
    try {
        const [marks] = await db.execute(`
            SELECT 
                s.subject_id,
                s.course_code,
                s.subject_name,
                f.name as faculty_name,
                s.max_ct1,
                s.max_ct2,
                s.max_ta,
                m.ct1,
                m.ct2,
                m.ta
            FROM Subjects s
            JOIN Enrollments e ON s.subject_id = e.subject_id
            JOIN Users stu ON e.student_id = stu.user_id
            LEFT JOIN Users f ON s.faculty_id = f.user_id
            LEFT JOIN Marks m ON s.subject_id = m.subject_id AND m.student_id = ?
            WHERE e.student_id = ?
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
            ORDER BY s.course_code ASC
        `, [student_id, student_id]);

        res.json(marks);
    } catch (error) {
        console.error('Error fetching student marks:', error);
        res.status(500).json({ message: 'Server error fetching student marks' });
    }
};

const VALID_BLOOD_GROUPS = new Set(['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);

exports.getProfile = async (req, res) => {
    const student_id = req.user.user_id;
    try {
        const [rows] = await db.execute(
            `SELECT 
                u.user_id, u.name, u.email, u.roll_number, u.department, u.class, u.semester,
                sp.phone, sp.parent_name, sp.parent_phone, sp.address,
                DATE_FORMAT(sp.date_of_birth, '%Y-%m-%d') as date_of_birth,
                sp.blood_group,
                DATE_FORMAT(sp.updated_at, '%Y-%m-%d %H:%i') as updated_at
             FROM Users u
             LEFT JOIN Student_Profiles sp ON u.user_id = sp.student_id
             WHERE u.user_id = ? AND u.role = 'student'`,
            [student_id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Student profile not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error('Error fetching student profile:', error);
        res.status(500).json({ message: 'Server error loading profile' });
    }
};

exports.updateProfile = async (req, res) => {
    const student_id = req.user.user_id;
    const { phone, parent_name, parent_phone, address, date_of_birth, blood_group } = req.body;

    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanParentName = typeof parent_name === 'string' ? parent_name.trim() : '';
    const cleanParentPhone = typeof parent_phone === 'string' ? parent_phone.trim() : '';
    const cleanAddress = typeof address === 'string' ? address.trim() : '';
    const cleanDob = typeof date_of_birth === 'string' ? date_of_birth.trim() : '';
    const cleanBlood = typeof blood_group === 'string' ? blood_group.trim().toUpperCase() : '';

    if (cleanPhone && !/^[\d+\-\s]{7,20}$/.test(cleanPhone)) {
        return res.status(400).json({ message: 'Invalid phone number format (7-20 digits).' });
    }
    if (cleanParentPhone && !/^[\d+\-\s]{7,20}$/.test(cleanParentPhone)) {
        return res.status(400).json({ message: 'Invalid parent phone number format (7-20 digits).' });
    }
    if (cleanParentName.length > 255) {
        return res.status(400).json({ message: 'Parent name must be 255 characters or less.' });
    }
    if (cleanAddress.length > 500) {
        return res.status(400).json({ message: 'Address must be 500 characters or less.' });
    }
    if (cleanDob && !isValidIsoDate(cleanDob)) {
        return res.status(400).json({ message: 'Invalid date of birth. Expected YYYY-MM-DD.' });
    }
    if (!VALID_BLOOD_GROUPS.has(cleanBlood)) {
        return res.status(400).json({ message: 'Invalid blood group.' });
    }

    try {
        await db.execute(
            `INSERT INTO Student_Profiles (student_id, phone, parent_name, parent_phone, address, date_of_birth, blood_group)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                phone = VALUES(phone),
                parent_name = VALUES(parent_name),
                parent_phone = VALUES(parent_phone),
                address = VALUES(address),
                date_of_birth = VALUES(date_of_birth),
                blood_group = VALUES(blood_group)`,
            [
                student_id,
                cleanPhone || null,
                cleanParentName || null,
                cleanParentPhone || null,
                cleanAddress || null,
                cleanDob || null,
                cleanBlood || null
            ]
        );

        logAuditEvent('STUDENT_PROFILE_UPDATED', req, { targetUserId: student_id });
        res.json({ message: 'Personal information saved successfully!' });
    } catch (error) {
        console.error('Error updating student profile:', error);
        res.status(500).json({ message: 'Server error saving personal information' });
    }
};

