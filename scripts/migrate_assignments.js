const db = require('../config/db');

async function migrate() {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS Assignments (
                assignment_id BIGINT AUTO_INCREMENT PRIMARY KEY,
                subject_id BIGINT NOT NULL,
                faculty_id BIGINT NOT NULL,
                title VARCHAR(255) NOT NULL,
                description TEXT,
                due_date DATETIME NOT NULL,
                file_url VARCHAR(500) DEFAULT NULL,
                file_name VARCHAR(255) DEFAULT NULL,
                status ENUM('active', 'closed') DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (subject_id) REFERENCES Subjects(subject_id) ON DELETE CASCADE,
                FOREIGN KEY (faculty_id) REFERENCES Users(user_id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS Assignment_Submissions (
                submission_id BIGINT AUTO_INCREMENT PRIMARY KEY,
                assignment_id BIGINT NOT NULL,
                student_id BIGINT NOT NULL,
                status ENUM('Pending', 'Submitted', 'Late') DEFAULT 'Pending',
                submission_date DATETIME DEFAULT NULL,
                remarks VARCHAR(255) DEFAULT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (assignment_id) REFERENCES Assignments(assignment_id) ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE,
                UNIQUE KEY uq_assignment_student (assignment_id, student_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        console.log('Assignments and Assignment_Submissions tables migrated successfully');
        process.exit(0);
    } catch (err) {
        console.error('Migration error:', err);
        process.exit(1);
    }
}

migrate();
