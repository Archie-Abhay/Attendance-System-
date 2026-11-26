const bcrypt = require('bcrypt');
const db = require('../config/db');

async function testPassword() {
    const [rows] = await db.execute('SELECT * FROM Users WHERE user_id = 10');
    const u = rows[0];
    console.log('User:', u.email, u.roll_number, u.role);

    const candidates = ['password123', 'student123', 'Abhay@123', 'Abhay@12345', '123456', '2407350130001', 'password', 'welcome123'];
    for (const c of candidates) {
        const match = await bcrypt.compare(c, u.password_hash);
        console.log('Password', c, ':', match);
    }
    process.exit(0);
}

testPassword();
