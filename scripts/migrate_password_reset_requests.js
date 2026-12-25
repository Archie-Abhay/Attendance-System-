const db = require('../config/db');

async function migratePasswordResetRequests() {
    const [tables] = await db.query("SHOW TABLES LIKE 'Password_Reset_Requests'");
    const existed = tables.length > 0;

    await db.query(`
        CREATE TABLE IF NOT EXISTS Password_Reset_Requests (
            request_id BIGINT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT NOT NULL,
            department VARCHAR(50) NOT NULL DEFAULT 'IT',
            status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
            requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            resolved_at TIMESTAMP NULL DEFAULT NULL,
            resolved_by BIGINT NULL DEFAULT NULL,
            FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (resolved_by) REFERENCES Users(user_id) ON DELETE SET NULL,
            INDEX idx_pwd_req_dept_status (department, status, requested_at),
            INDEX idx_pwd_req_user_status (user_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    console.log(existed ? '[Skip] Password_Reset_Requests already exists' : '[Created] Password_Reset_Requests table');
    await db.end();
}

migratePasswordResetRequests().catch(async (err) => {
    console.error('Migration failed:', err.message);
    try { await db.end(); } catch (_) {}
    process.exit(1);
});
