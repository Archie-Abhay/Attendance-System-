const db = require('../config/db');

async function testExact() {
    try {
        const student_id = 10;
        console.log('Testing EXACT query from studentController.js:');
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
        `, [student_id]);
        console.log('Success!', subjects.length);
    } catch (err) {
        console.error('EXACT QUERY FAILED WITH ERROR:', err.message);
    } finally {
        process.exit(0);
    }
}
testExact();
