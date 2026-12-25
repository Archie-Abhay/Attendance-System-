const db = require('../config/db');

async function migrateDepartments() {
    const [cols] = await db.query("SHOW COLUMNS FROM Subjects LIKE 'department'");
    if (cols.length > 0) {
        console.log('[Skip] Subjects.department already exists');
    } else {
        await db.query(
            "ALTER TABLE Subjects ADD COLUMN department VARCHAR(50) NOT NULL DEFAULT 'IT' AFTER faculty_id"
        );
        console.log('[Created] Subjects.department');
    }

    const [idx] = await db.query("SHOW INDEX FROM Subjects WHERE Key_name = 'idx_subjects_dept'");
    if (idx.length > 0) {
        console.log('[Skip] Subjects.idx_subjects_dept already exists');
    } else {
        await db.query('CREATE INDEX idx_subjects_dept ON Subjects (department)');
        console.log('[Created] Subjects.idx_subjects_dept');
    }

    const [res] = await db.query(
        "UPDATE Users SET department = 'IT' WHERE department IS NULL OR department = ''"
    );
    console.log(`[Backfilled] Users.department = 'IT' for ${res.affectedRows} row(s)`);

    process.exit(0);
}

migrateDepartments().catch(err => {
    console.error('Department migration failed:', err.message);
    process.exit(1);
});
