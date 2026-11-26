const db = require('../config/db');

async function testFacultyQuery() {
    try {
        const faculty_id = 6; // Vivek Jaiswal
        console.log('Testing getFacultyAssignments query for Vivek Jaiswal (user_id = 6):');
        const [assignments] = await db.execute(`
            SELECT 
                a.assignment_id,
                a.title,
                a.description,
                DATE_FORMAT(a.due_date, '%Y-%m-%d %H:%i') as due_date,
                a.due_date as raw_due_date,
                a.file_url,
                a.file_name,
                a.status,
                DATE_FORMAT(a.created_at, '%Y-%m-%d') as created_at,
                s.subject_id,
                s.course_code,
                s.subject_name,
                f.name as faculty_name,
                COUNT(sub.submission_id) as total_students,
                SUM(CASE WHEN sub.status IN ('Submitted', 'Late') THEN 1 ELSE 0 END) as submitted_count,
                SUM(CASE WHEN sub.status = 'Pending' THEN 1 ELSE 0 END) as pending_count
            FROM Assignments a
            JOIN Subjects s ON a.subject_id = s.subject_id
            LEFT JOIN Users f ON a.faculty_id = f.user_id
            LEFT JOIN Assignment_Submissions sub ON a.assignment_id = sub.assignment_id
            WHERE a.faculty_id = ?
            GROUP BY a.assignment_id
            ORDER BY a.created_at DESC
        `, [faculty_id]);
        console.log('Success! Result count:', assignments.length);
        console.log('Assignments:', assignments);
    } catch (err) {
        console.error('FAILED WITH SQL ERROR:', err.message);
    } finally {
        process.exit(0);
    }
}

testFacultyQuery();
