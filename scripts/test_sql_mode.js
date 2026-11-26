const db = require('../config/db');

async function testSqlMode() {
    try {
        const [rows] = await db.execute('SELECT @@sql_mode');
        console.log('sql_mode:', rows[0]);

        // Let's test the exact query from studentController.getDashboard with student_id = 10
        console.log('\nTesting exact studentController.getDashboard query:');
        const student_id = 10;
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
            GROUP BY s.subject_id, s.subject_name, s.course_code, f.name
        `, [student_id]);
        console.log('Subjects query result count:', subjects.length);
        console.log('Sample subject:', subjects[0]);

    } catch (err) {
        console.error('SQL error:', err);
    } finally {
        process.exit(0);
    }
}
testSqlMode();
