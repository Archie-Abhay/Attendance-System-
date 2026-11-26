const bcrypt = require('bcrypt');
const db = require('../config/db');

async function checkVivekPw() {
    const [rows] = await db.execute("SELECT * FROM Users WHERE email = 'vivek.jaiswal@college.edu'");
    const u = rows[0];
    const candidates = ['password123', 'faculty123', 'admin123', '123456', 'vivek123', 'Vivek@123'];
    for (const c of candidates) {
        const match = await bcrypt.compare(c, u.password_hash);
        console.log('Vivek password', c, ':', match);
    }
    process.exit(0);
}
checkVivekPw();
