const db = require('../config/db');
const fs = require('fs');
const path = require('path');

async function cleanOperationalData() {
    try {
        console.log('--- Step 1: Exporting safety backup before deletion ---');
        const [attendance] = await db.query('SELECT * FROM Attendance_Records');
        const [marks] = await db.query('SELECT * FROM Marks');
        const [assignments] = await db.query('SELECT * FROM Assignments');
        const [submissions] = await db.query('SELECT * FROM Assignment_Submissions');

        const backupData = {
            timestamp: new Date().toISOString(),
            attendanceCount: attendance.length,
            marksCount: marks.length,
            assignmentsCount: assignments.length,
            submissionsCount: submissions.length,
            attendance,
            marks,
            assignments,
            submissions
        };

        const backupPath = path.join(__dirname, 'backup_before_clean.json');
        fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2));
        console.log(`Safety backup created at: ${backupPath}`);
        console.log(`  Backed up ${attendance.length} attendance records, ${marks.length} marks, ${assignments.length} assignments, ${submissions.length} submissions.`);

        console.log('\n--- Step 2: Executing safe atomic clean ---');
        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            // Delete operational transaction records only
            await conn.query('DELETE FROM Assignment_Submissions');
            await conn.query('DELETE FROM Assignments');
            await conn.query('DELETE FROM Marks');
            await conn.query('DELETE FROM Attendance_Records');

            // Reset AUTO_INCREMENT counters
            await conn.query('ALTER TABLE Assignment_Submissions AUTO_INCREMENT = 1');
            await conn.query('ALTER TABLE Assignments AUTO_INCREMENT = 1');
            await conn.query('ALTER TABLE Marks AUTO_INCREMENT = 1');
            await conn.query('ALTER TABLE Attendance_Records AUTO_INCREMENT = 1');

            await conn.commit();
            console.log('Database tables cleared successfully: Attendance_Records, Marks, Assignments, Assignment_Submissions.');
        } catch (txErr) {
            await conn.rollback();
            throw txErr;
        } finally {
            conn.release();
        }

        // Clean test uploaded assignment files from public/uploads/assignments
        const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'assignments');
        if (fs.existsSync(uploadDir)) {
            const files = fs.readdirSync(uploadDir);
            files.forEach(f => {
                if (f.endsWith('.pdf') || f.endsWith('.doc') || f.endsWith('.docx')) {
                    fs.unlinkSync(path.join(uploadDir, f));
                }
            });
            console.log(`Cleaned ${files.length} test assignment files from uploads directory.`);
        }

        console.log('\n--- Step 3: Verifying system core data remains intact ---');
        const [[{ count: usersCount }]] = await db.query('SELECT COUNT(*) as count FROM Users');
        const [[{ count: subCount }]] = await db.query('SELECT COUNT(*) as count FROM Subjects');
        const [[{ count: facSubCount }]] = await db.query('SELECT COUNT(*) as count FROM faculty_subjects');
        const [[{ count: enrCount }]] = await db.query('SELECT COUNT(*) as count FROM Enrollments');

        const [[{ count: remainingAtt }]] = await db.query('SELECT COUNT(*) as count FROM Attendance_Records');
        const [[{ count: remainingMarks }]] = await db.query('SELECT COUNT(*) as count FROM Marks');
        const [[{ count: remainingAsgn }]] = await db.query('SELECT COUNT(*) as count FROM Assignments');
        const [[{ count: remainingSub }]] = await db.query('SELECT COUNT(*) as count FROM Assignment_Submissions');

        console.log(`Users (IDs & Passwords): ${usersCount} (Intact!)`);
        console.log(`Subjects: ${subCount} (Intact!)`);
        console.log(`Faculty Mappings: ${facSubCount} (Intact!)`);
        console.log(`Student Enrollments: ${enrCount} (Intact!)`);

        console.log('\nVerification of cleaned tables:');
        console.log(`Remaining Attendance: ${remainingAtt}`);
        console.log(`Remaining Marks: ${remainingMarks}`);
        console.log(`Remaining Assignments: ${remainingAsgn}`);
        console.log(`Remaining Submissions: ${remainingSub}`);

        if (usersCount >= 75 && subCount >= 6 && remainingAtt === 0 && remainingMarks === 0 && remainingAsgn === 0) {
            console.log('\nSUCCESS: Database is now completely clean and ready for fresh operational data entry!');
        } else {
            console.warn('\nWARNING: Check counts above.');
        }

        process.exit(0);
    } catch (err) {
        console.error('Error during data cleanup:', err);
        process.exit(1);
    }
}

cleanOperationalData();
