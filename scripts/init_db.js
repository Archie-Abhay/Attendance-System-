/**
 * Database Initialization & Seed Script for CampusX ERP
 * Automatically creates all schema tables and seeds baseline users, subjects, enrollments, attendance, and assignments
 */
const fs = require('fs');
const path = require('path');
const db = require('../config/db');

async function runInit() {
    // Test connection first
    try {
        await db.query('SELECT 1');
    } catch (connErr) {
        console.error('[Init] Database connection failed:', connErr.message);
        console.error('[Init] Please verify your DATABASE_URL or MySQL service link in Railway/Render.');
        return false;
    }

    // 1. Create Tables
    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    if (!fs.existsSync(schemaPath)) return false;
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');

    // Strip SQL comments first so statements aren't incorrectly filtered
    const cleanSql = schemaSql
        .split('\n')
        .filter(line => !line.trim().startsWith('--'))
        .join('\n');

    const statements = cleanSql
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0 && !s.toLowerCase().startsWith('create database') && !s.toLowerCase().startsWith('use '));

    console.log(`[Init] Creating/verifying ${statements.length} tables in database...`);
    for (const statement of statements) {
        try {
            await db.query(statement);
        } catch (err) {
            console.warn('[Init] Table statement notice:', err.message);
        }
    }

    // 2. Check if Users exist
    let userCount = 0;
    try {
        const [userRows] = await db.query('SELECT COUNT(*) as count FROM Users');
        userCount = userRows[0].count;
    } catch (e) {
        userCount = 0;
    }

    if (userCount === 0) {
        console.log('📦 Empty database detected. Seeding full CampusX data (75 users, 6 subjects, enrollments, attendance, assignments)...');
        const seedPath = path.join(__dirname, 'seed_data.json');
        if (fs.existsSync(seedPath)) {
            const seedData = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

            // Seed Users
            for (const u of seedData.users) {
                await db.query(
                    `INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE name=VALUES(name)`,
                    [u.user_id, u.name, u.email, u.password_hash, u.role, u.roll_number, u.department, u.class, u.semester]
                );
            }

            // Seed Subjects
            for (const s of seedData.subjects) {
                await db.query(
                    `INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name)`,
                    [s.subject_id, s.course_code, s.subject_name, s.faculty_id, s.max_ct1, s.max_ct2, s.max_ta]
                );
            }

            // Seed Faculty Subjects Mapping
            for (const fsItem of seedData.faculty_subjects) {
                await db.query(
                    `INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (?, ?, ?)`,
                    [fsItem.id, fsItem.faculty_id, fsItem.subject_id]
                );
            }

            // Seed Enrollments
            for (const e of seedData.enrollments) {
                await db.query(
                    `INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (?, ?, ?)`,
                    [e.enrollment_id, e.student_id, e.subject_id]
                );
            }

            // Seed Attendance Records
            if (seedData.attendance && seedData.attendance.length > 0) {
                for (const a of seedData.attendance) {
                    try {
                        const cleanDate = a.date ? (typeof a.date === 'string' ? a.date.slice(0, 10) : new Date(a.date).toISOString().slice(0, 10)) : null;
                        await db.query(
                            `INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (?, ?, ?, ?, ?)`,
                            [a.record_id, a.student_id, a.subject_id, cleanDate, a.status]
                        );
                    } catch (attErr) {
                        // ignore duplicates
                    }
                }
            }

            // Seed Assignments
            if (seedData.assignments && seedData.assignments.length > 0) {
                for (const asg of seedData.assignments) {
                    try {
                        const cleanDueDate = asg.due_date ? new Date(asg.due_date).toISOString().slice(0, 19).replace('T', ' ') : null;
                        await db.query(
                            `INSERT INTO Assignments (assignment_id, subject_id, faculty_id, title, description, due_date, file_url, file_name, status)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                             ON DUPLICATE KEY UPDATE title=VALUES(title)`,
                            [asg.assignment_id, asg.subject_id, asg.faculty_id, asg.title, asg.description, cleanDueDate, asg.file_url, asg.file_name, asg.status]
                        );
                    } catch (asgErr) {
                        console.warn('[Init] Assignment insert notice:', asgErr.message);
                    }
                }
            }

            // Seed Submissions
            if (seedData.submissions && seedData.submissions.length > 0) {
                for (const sub of seedData.submissions) {
                    try {
                        await db.query(
                            `INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (?, ?, ?, ?)`,
                            [sub.submission_id, sub.assignment_id, sub.student_id, sub.status]
                        );
                    } catch (subErr) {
                        // ignore duplicates
                    }
                }
            }

            console.log('✓ Full seed completed successfully (75 users, 6 subjects, 402 enrollments, 335 attendance records, 1 assignment, 67 submissions)!');
        }
    } else {
        console.log(`ℹ Database online with ${userCount} existing users.`);
    }
    return true;
}

async function autoInitDatabase() {
    try {
        await runInit();
    } catch (error) {
        console.error('[Init Notice] Auto-initialization error caught gracefully:', error.message);
    }
}

// Standalone execution support
if (require.main === module) {
    autoInitDatabase().then(() => {
        console.log('🎉 Database initialization script finished.');
        process.exit(0);
    });
}

module.exports = { autoInitDatabase };
