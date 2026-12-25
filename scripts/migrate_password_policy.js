const db = require('../config/db');

async function migratePasswordPolicy() {
    const [cols] = await db.query("SHOW COLUMNS FROM Users LIKE 'must_change_password'");
    if (cols.length > 0) {
        console.log('[Skip] Users.must_change_password already exists');
    } else {
        await db.query(
            'ALTER TABLE Users ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0 AFTER semester'
        );
        console.log('[Created] Users.must_change_password');
    }
    process.exit(0);
}

migratePasswordPolicy().catch(err => {
    console.error('Password policy migration failed:', err.message);
    process.exit(1);
});
