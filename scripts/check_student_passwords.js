const db = require('../config/db');
const bcrypt = require('bcrypt');

async function checkAllStudents() {
    const [rows] = await db.execute("SELECT user_id, name, roll_number, email, password_hash FROM Users WHERE role = 'student' LIMIT 5");
    for (const r of rows) {
        const isPw123 = await bcrypt.compare('password123', r.password_hash);
        const isStu123 = await bcrypt.compare('student123', r.password_hash);
        console.log(r.roll_number, r.email, 'password123:', isPw123, 'student123:', isStu123);
    }
    process.exit(0);
}
checkAllStudents();
