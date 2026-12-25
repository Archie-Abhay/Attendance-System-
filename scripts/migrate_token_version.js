const db = require('../config/db');

async function migrateTokenVersion() {
    const [cols] = await db.query("SHOW COLUMNS FROM Users LIKE 'token_version'");
    if (cols.length > 0) {
        console.log('[Skip] Users.token_version already exists');
    } else {
        await db.query(
            'ALTER TABLE Users ADD COLUMN token_version INT NOT NULL DEFAULT 1 AFTER must_change_password'
        );
        console.log('[Created] Users.token_version');
    }
    process.exit(0);
}

migrateTokenVersion().catch(err => {
    console.error('Token version migration failed:', err.message);
    process.exit(1);
});
