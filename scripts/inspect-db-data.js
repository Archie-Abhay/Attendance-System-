const db = require('../config/db');

async function inspect() {
    try {
        const [[{ count: usersCount }]] = await db.query('SELECT COUNT(*) as count FROM Users');
        const [[{ count: subCount }]] = await db.query('SELECT COUNT(*) as count FROM Subjects');
        const [[{ count: facSubCount }]] = await db.query('SELECT COUNT(*) as count FROM faculty_subjects');
        const [[{ count: enrCount }]] = await db.query('SELECT COUNT(*) as count FROM Enrollments');
        
        const [[{ count: attCount }]] = await db.query('SELECT COUNT(*) as count FROM Attendance_Records');
        const [[{ count: marksCount }]] = await db.query('SELECT COUNT(*) as count FROM Marks');
        const [[{ count: asgnCount }]] = await db.query('SELECT COUNT(*) as count FROM Assignments');
        const [[{ count: asgnSubCount }]] = await db.query('SELECT COUNT(*) as count FROM Assignment_Submissions');

        console.log('=== PRESERVE (Must NOT be deleted) ===');
        console.log(`Users: ${usersCount}`);
        console.log(`Subjects: ${subCount}`);
        console.log(`Faculty Subjects: ${facSubCount}`);
        console.log(`Enrollments: ${enrCount}`);

        console.log('\n=== TO BE CLEANED (Attendance, Marks, Assignments) ===');
        console.log(`Attendance Records: ${attCount}`);
        console.log(`Marks Records: ${marksCount}`);
        console.log(`Assignments: ${asgnCount}`);
        console.log(`Assignment Submissions: ${asgnSubCount}`);
        
        process.exit(0);
    } catch (err) {
        console.error('Database inspection error:', err);
        process.exit(1);
    }
}

inspect();
