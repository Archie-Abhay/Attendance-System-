const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey123';

exports.login = async (req, res) => {
    const { email, password, role } = req.body;

    if (!email || !password || !role) {
        return res.status(400).json({ message: 'Email, password, and role are required' });
    }

    try {
        let user = null;

        // 1. Query Users table first
        try {
            const [users] = await db.execute('SELECT * FROM Users WHERE email = ? AND role = ?', [email, role]);
            if (users.length > 0) {
                user = users[0];
            }
        } catch (err) {
            console.error('Users table query error:', err.message);
        }

        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials or selected role' });
        }

        // Verify password
        const match = await bcrypt.compare(password, user.password_hash);
        if (!match) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        // Generate token
        const token = jwt.sign(
            { 
                user_id: user.user_id || user.id, 
                role: user.role, 
                name: user.name, 
                email: user.email,
                roll_number: user.roll_number || null,
                department: user.department || 'IT',
                class: user.class || 'IT -3'
            },
            JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.json({ 
            token, 
            role: user.role, 
            name: user.name,
            roll_number: user.roll_number || null,
            department: user.department || 'IT',
            class: user.class || 'IT -3'
        });

    } catch (error) {
        console.error('Unhandled login error:', error);
        res.status(500).json({ message: 'Server error during login. Please try again.' });
    }
};

exports.resetPassword = async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.user_id; // From verifyToken middleware

    if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: 'Current and new password are required' });
    }

    try {
        const [users] = await db.execute('SELECT password_hash FROM Users WHERE user_id = ?', [userId]);
        if (users.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        const match = await bcrypt.compare(currentPassword, users[0].password_hash);
        if (!match) {
            return res.status(401).json({ message: 'Incorrect current password' });
        }

        const saltRounds = 10;
        const newHash = await bcrypt.hash(newPassword, saltRounds);

        await db.execute('UPDATE Users SET password_hash = ? WHERE user_id = ?', [newHash, userId]);

        res.json({ message: 'Password updated successfully' });
    } catch (error) {
        console.error('Password reset error:', error);
        res.status(500).json({ message: 'Server error resetting password' });
    }
};
