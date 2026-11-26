const db = require('../config/db');

async function test() {
    try {
        console.log('=== 1. CHECK STUDENT 2407350130001 ===');
        const [studentRows] = await db.execute('SELECT * FROM Users WHERE roll_number = ? OR email LIKE ?', ['2407350130001', '%2407350130001%']);
        console.log('Student rows found:', studentRows);

        let studentId = null;
        if (studentRows.length > 0) {
            studentId = studentRows[0].user_id;
            console.log('Student user_id:', studentId);

            const [enrollments] = await db.execute(`
                SELECT e.*, s.subject_name, s.course_code 
                FROM Enrollments e 
                JOIN Subjects s ON e.subject_id = s.subject_id 
                WHERE e.student_id = ?
            `, [studentId]);
            console.log('Student enrollments:', enrollments);

            // Test query 1 from getDashboard:
            console.log('Testing getDashboard query 1 (overall):');
            const [overall] = await db.execute(`
                SELECT 
                    COUNT(*) as total_classes,
                    SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as attended_classes
                FROM Attendance_Records
                WHERE student_id = ?
            `, [studentId]);
            console.log('Overall:', overall);

            // Test query 2 from getDashboard:
            console.log('Testing getDashboard query 2 (subjects):');
            try {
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
                    LEFT JOIN Users f ON s.faculty_id = f.user_id
                    LEFT JOIN Attendance_Records a ON e.student_id = a.student_id AND e.subject_id = a.subject_id
                    WHERE e.student_id = ?
                    GROUP BY s.subject_id
                `, [studentId]);
                console.log('Subjects query success, count:', subjects.length);
            } catch (err) {
                console.error('ERROR in getDashboard subjects query:', err.message);
            }

            // Test query 3 from getDashboard:
            console.log('Testing getDashboard query 3 (monthlyHistory):');
            try {
                const [monthlyHistory] = await db.execute(`
                    SELECT 
                        DATE_FORMAT(date, '%Y-%m') as month_key,
                        DATE_FORMAT(date, '%M %Y') as month_name,
                        COUNT(*) as total_classes,
                        SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as attended_classes,
                        ROUND((SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) / COUNT(*)) * 100, 1) as percentage
                    FROM Attendance_Records
                    WHERE student_id = ?
                    GROUP BY month_key, month_name
                    ORDER BY month_key DESC
                `, [studentId]);
                console.log('Monthly history query success, count:', monthlyHistory.length);
            } catch (err) {
                console.error('ERROR in getDashboard monthlyHistory query:', err.message);
            }
        }

        console.log('\n=== 2. CHECK VIVEK SIR & ASSIGNMENTS ===');
        const [vivekRows] = await db.execute('SELECT * FROM Users WHERE name LIKE ? OR email LIKE ?', ['%Vivek%', '%vivek%']);
        console.log('Vivek users found:', vivekRows);

        const [allAssignments] = await db.execute(`
            SELECT a.*, s.course_code, s.subject_name, u.name as faculty_name 
            FROM Assignments a 
            LEFT JOIN Subjects s ON a.subject_id = s.subject_id
            LEFT JOIN Users u ON a.faculty_id = u.user_id
        `);
        console.log('All assignments in DB:', allAssignments);

        if (studentId) {
            console.log('\n=== 3. CHECK getStudentAssignments for student ===');
            try {
                const [studAsgn] = await db.execute(`
                    SELECT 
                        a.assignment_id,
                        a.title,
                        s.subject_id,
                        s.course_code,
                        e.student_id as enrolled_student_id,
                        sub.status as submission_status
                    FROM Assignments a
                    JOIN Subjects s ON a.subject_id = s.subject_id
                    LEFT JOIN Users f ON a.faculty_id = f.user_id
                    JOIN Enrollments e ON s.subject_id = e.subject_id AND e.student_id = ?
                    LEFT JOIN Assignment_Submissions sub ON a.assignment_id = sub.assignment_id AND sub.student_id = ?
                    WHERE a.status = 'active'
                `, [studentId, studentId]);
                console.log('Assignments visible to student:', studAsgn);
            } catch (err) {
                console.error('ERROR in getStudentAssignments query:', err.message);
            }
        }

        process.exit(0);
    } catch (err) {
        console.error('Diagnostic error:', err);
        process.exit(1);
    }
}

test();
