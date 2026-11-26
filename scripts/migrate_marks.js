const db = require('../config/db');

async function migrate() {
    try {
        const [cols] = await db.query("SHOW COLUMNS FROM Subjects LIKE 'max_ct1'");
        if (cols.length === 0) {
            await db.query("ALTER TABLE Subjects ADD COLUMN max_ct1 DECIMAL(5,2) DEFAULT 30.00, ADD COLUMN max_ct2 DECIMAL(5,2) DEFAULT 30.00, ADD COLUMN max_ta DECIMAL(5,2) DEFAULT 10.00");
            console.log('Subjects columns added successfully');
        } else {
            console.log('Subjects columns already exist');
        }

        await db.query(`
            CREATE TABLE IF NOT EXISTS Marks (
                mark_id BIGINT AUTO_INCREMENT PRIMARY KEY,
                student_id BIGINT NOT NULL,
                subject_id BIGINT NOT NULL,
                ct1 DECIMAL(5,2) DEFAULT NULL,
                ct2 DECIMAL(5,2) DEFAULT NULL,
                ta DECIMAL(5,2) DEFAULT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE,
                FOREIGN KEY (subject_id) REFERENCES Subjects(subject_id) ON DELETE CASCADE,
                UNIQUE KEY uq_student_subject_marks (student_id, subject_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);
        console.log('Marks table ready');
        process.exit(0);
    } catch (e) {
        console.error('Migration error:', e);
        process.exit(1);
    }
}

migrate();
