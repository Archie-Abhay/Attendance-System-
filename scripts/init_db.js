/**
 * Database Initialization & Seed Script for CampusX ERP
 * Automatically creates all schema tables and seeds baseline users, subjects, and enrollments
 */
const fs = require('fs');
const path = require('path');
const db = require('../config/db');

async function initDB() {
    console.log('🚀 Initializing CampusX Database...');
    try {
        // 1. Create Tables
        const schemaPath = path.join(__dirname, '..', 'schema.sql');
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');

        // Split statements by semicolon, avoiding comments
        const statements = schemaSql
            .split(';')
            .map(s => s.trim())
            .filter(s => s.length > 0 && !s.startsWith('--') && !s.toLowerCase().startsWith('create database') && !s.toLowerCase().startsWith('use '));

        for (const statement of statements) {
            try {
                await db.query(statement);
            } catch (err) {
                console.warn('Notice executing statement:', err.message);
            }
        }
        console.log('✓ All database tables verified / created successfully.');

        // 2. Check if Users exist
        const [userRows] = await db.query('SELECT COUNT(*) as count FROM Users');
        const userCount = userRows[0].count;

        if (userCount === 0) {
            console.log('📦 Seeding baseline users, subjects, and enrollments...');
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
                console.log(`✓ Inserted ${seedData.users.length} Users`);

                // Seed Subjects
                for (const s of seedData.subjects) {
                    await db.query(
                        `INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta)
                         VALUES (?, ?, ?, ?, ?, ?, ?)
                         ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name)`,
                        [s.subject_id, s.course_code, s.subject_name, s.faculty_id, s.max_ct1, s.max_ct2, s.max_ta]
                    );
                }
                console.log(`✓ Inserted ${seedData.subjects.length} Subjects`);

                // Seed Faculty Subjects Mapping
                for (const fsItem of seedData.faculty_subjects) {
                    await db.query(
                        `INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (?, ?, ?)`,
                        [fsItem.id, fsItem.faculty_id, fsItem.subject_id]
                    );
                }
                console.log(`✓ Inserted ${seedData.faculty_subjects.length} Faculty-Subject Mappings`);

                // Seed Enrollments
                for (const e of seedData.enrollments) {
                    await db.query(
                        `INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (?, ?, ?)`,
                        [e.enrollment_id, e.student_id, e.subject_id]
                    );
                }
                console.log(`✓ Inserted ${seedData.enrollments.length} Student Enrollments`);
            }
        } else {
            console.log(`ℹ Database already populated with ${userCount} users. Skipping seeding.`);
        }

        console.log('🎉 Database initialization complete!');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error during database initialization:', error);
        process.exit(1);
    }
}

initDB();
