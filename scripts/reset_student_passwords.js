const bcrypt = require('bcrypt');
const db = require('../config/db');

async function resetStudentPasswords() {
    const starterPassword = process.env.STARTER_PASSWORD;
    if (!starterPassword || starterPassword.length < 8) {
        console.error('Error: Provide STARTER_PASSWORD env var (min 8 chars).');
        process.exit(1);
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const hash = await bcrypt.hash(starterPassword, 10);

        const [result] = await conn.execute(
            "UPDATE Users SET password_hash = ? WHERE role = 'student'",
            [hash]
        );

        await conn.commit();
        console.log(`Updated password_hash for ${result.affectedRows} student accounts.`);
        process.exit(0);
    } catch (err) {
        await conn.rollback();
        console.error('Rollback executed due to error:', err.message);
        process.exit(1);
    } finally {
        conn.release();
    }
}

resetStudentPasswords();
