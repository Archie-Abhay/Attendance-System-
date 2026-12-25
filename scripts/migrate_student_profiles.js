const db = require('../config/db');

async function migrateStudentProfiles() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS Student_Profiles (
            student_id BIGINT PRIMARY KEY,
            phone VARCHAR(20) DEFAULT NULL,
            parent_name VARCHAR(255) DEFAULT NULL,
            parent_phone VARCHAR(20) DEFAULT NULL,
            address VARCHAR(500) DEFAULT NULL,
            date_of_birth DATE DEFAULT NULL,
            blood_group VARCHAR(10) DEFAULT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('[Ready] Student_Profiles table verified');
    process.exit(0);
}

migrateStudentProfiles().catch(err => {
    console.error('Student_Profiles migration failed:', err.message);
    process.exit(1);
});
