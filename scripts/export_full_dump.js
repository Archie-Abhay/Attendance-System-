/**
 * Export Complete Local Database Dump
 * Dumps all tables, all 75 users, 6 subjects, 402 enrollments, attendance, and assignments
 * into both `scripts/seed_data.json` and `database_dump.sql`
 */
const fs = require('fs');
const path = require('path');
const db = require('../config/db');

async function exportFullDump() {
    console.log('🚀 Exporting full database records from local MySQL...');

    const [users] = await db.query('SELECT * FROM Users ORDER BY user_id ASC');
    const [subjects] = await db.query('SELECT * FROM Subjects ORDER BY subject_id ASC');
    const [facultySubjects] = await db.query('SELECT * FROM faculty_subjects ORDER BY id ASC');
    const [enrollments] = await db.query('SELECT * FROM Enrollments ORDER BY enrollment_id ASC');
    const [attendance] = await db.query("SELECT record_id, student_id, subject_id, DATE_FORMAT(date, '%Y-%m-%d') as date, status, timestamp FROM Attendance_Records ORDER BY record_id ASC");
    const [assignments] = await db.query('SELECT * FROM Assignments ORDER BY assignment_id ASC');
    const [submissions] = await db.query('SELECT * FROM Assignment_Submissions ORDER BY submission_id ASC');
    const [marks] = await db.query('SELECT * FROM Marks ORDER BY mark_id ASC');

    const fullData = {
        users,
        subjects,
        faculty_subjects: facultySubjects,
        enrollments,
        attendance,
        assignments,
        submissions,
        marks
    };

    // Save JSON
    const jsonPath = path.join(__dirname, 'seed_data.json');
    fs.writeFileSync(jsonPath, JSON.stringify(fullData, null, 2));
    console.log('✓ Successfully wrote scripts/seed_data.json:');
    console.log(`  - Users: ${users.length}`);
    console.log(`  - Subjects: ${subjects.length}`);
    console.log(`  - Faculty Subjects: ${facultySubjects.length}`);
    console.log(`  - Enrollments: ${enrollments.length}`);
    console.log(`  - Attendance Records: ${attendance.length}`);
    console.log(`  - Assignments: ${assignments.length}`);
    console.log(`  - Submissions: ${submissions.length}`);
    console.log(`  - Marks: ${marks.length}`);

    // Generate database_dump.sql
    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    let sql = '-- CampusX Complete Database Dump\n-- Generated for Instant Cloud Deployment\n\n';
    sql += fs.readFileSync(schemaPath, 'utf8') + '\n\n';

    function sqlVal(val) {
        if (val === null || val === undefined) return 'NULL';
        if (typeof val === 'number') return val;
        if (val instanceof Date) {
            return "'" + val.toISOString().slice(0, 19).replace('T', ' ') + "'";
        }
        return "'" + String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r') + "'";
    }

    if (users.length > 0) {
        sql += '-- 1. Users\n';
        for (const u of users) {
            sql += `INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (${sqlVal(u.user_id)}, ${sqlVal(u.name)}, ${sqlVal(u.email)}, ${sqlVal(u.password_hash)}, ${sqlVal(u.role)}, ${sqlVal(u.roll_number)}, ${sqlVal(u.department)}, ${sqlVal(u.class)}, ${sqlVal(u.semester)}) ON DUPLICATE KEY UPDATE name=VALUES(name);\n`;
        }
        sql += '\n';
    }

    if (subjects.length > 0) {
        sql += '-- 2. Subjects\n';
        for (const s of subjects) {
            sql += `INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta) VALUES (${sqlVal(s.subject_id)}, ${sqlVal(s.course_code)}, ${sqlVal(s.subject_name)}, ${sqlVal(s.faculty_id)}, ${sqlVal(s.max_ct1)}, ${sqlVal(s.max_ct2)}, ${sqlVal(s.max_ta)}) ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name);\n`;
        }
        sql += '\n';
    }

    if (facultySubjects.length > 0) {
        sql += '-- 3. Faculty Subjects Mapping\n';
        for (const fsItem of facultySubjects) {
            sql += `INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (${sqlVal(fsItem.id)}, ${sqlVal(fsItem.faculty_id)}, ${sqlVal(fsItem.subject_id)});\n`;
        }
        sql += '\n';
    }

    if (enrollments.length > 0) {
        sql += '-- 4. Enrollments\n';
        for (const e of enrollments) {
            sql += `INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (${sqlVal(e.enrollment_id)}, ${sqlVal(e.student_id)}, ${sqlVal(e.subject_id)});\n`;
        }
        sql += '\n';
    }

    if (attendance.length > 0) {
        sql += '-- 5. Attendance Records\n';
        for (const a of attendance) {
            sql += `INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (${sqlVal(a.record_id)}, ${sqlVal(a.student_id)}, ${sqlVal(a.subject_id)}, ${sqlVal(a.date)}, ${sqlVal(a.status)});\n`;
        }
        sql += '\n';
    }

    if (assignments.length > 0) {
        sql += '-- 6. Assignments\n';
        for (const asg of assignments) {
            sql += `INSERT INTO Assignments (assignment_id, subject_id, faculty_id, title, description, due_date, file_url, file_name, status) VALUES (${sqlVal(asg.assignment_id)}, ${sqlVal(asg.subject_id)}, ${sqlVal(asg.faculty_id)}, ${sqlVal(asg.title)}, ${sqlVal(asg.description)}, ${sqlVal(asg.due_date)}, ${sqlVal(asg.file_url)}, ${sqlVal(asg.file_name)}, ${sqlVal(asg.status)}) ON DUPLICATE KEY UPDATE title=VALUES(title);\n`;
        }
        sql += '\n';
    }

    if (submissions.length > 0) {
        sql += '-- 7. Assignment Submissions\n';
        for (const sub of submissions) {
            sql += `INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (${sqlVal(sub.submission_id)}, ${sqlVal(sub.assignment_id)}, ${sqlVal(sub.student_id)}, ${sqlVal(sub.status)});\n`;
        }
        sql += '\n';
    }

    const dumpPath = path.join(__dirname, '..', 'database_dump.sql');
    fs.writeFileSync(dumpPath, sql, 'utf8');
    console.log(`✓ Successfully created database_dump.sql (${(sql.length / 1024).toFixed(1)} KB)`);

    process.exit(0);
}

exportFullDump().catch(err => {
    console.error('Error during dump export:', err);
    process.exit(1);
});
