const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const { JWT_SECRET, JWT_SIGN_OPTIONS } = require('../config/jwt');
const { logAuditEvent } = require('../utils/auditLogger');
const { invalidateUserTokenVersion } = require('../utils/tokenVersionCache');

exports.login = async (req, res) => {
    const { email, password, role, academic_year } = req.body;

    if (!email || !password || !role) {
        return res.status(400).json({ message: 'Email, password, and role are required' });
    }

    try {
        let user = null;
        const cleanLogin = email.trim();

        // 1. Query Users table (supports email, roll number, or domain-less username)
        try {
            const [users] = await db.execute(
                `SELECT * FROM Users 
                 WHERE (email = ? 
                    OR roll_number = ?
                    OR email = CONCAT(?, '@college.edu')
                    OR (email = 's.sahzad@college.edu' AND ? = 'gce.faculty@college.edu')
                    OR (email = 'nakul.chahal@college.edu' AND ? = 'neelendra.badal@college.edu'))
                 AND role = ?`,
                [cleanLogin, cleanLogin, cleanLogin, cleanLogin, cleanLogin, role]
            );
            if (users.length > 0) {
                user = users[0];
            }
        } catch (err) {
            console.error('Users table query error:', err.message);
        }

        if (!user) {
            logAuditEvent('LOGIN_FAILED', req, { identifier: cleanLogin, role, reason: 'user_not_found' });
            return res.status(401).json({ message: 'Invalid credentials or selected role' });
        }

        // Verify password strictly against stored bcrypt hash
        const match = await bcrypt.compare(password, user.password_hash);

        if (!match) {
            logAuditEvent('LOGIN_FAILED', req, { targetUserId: user.user_id, role: user.role, reason: 'bad_password' });
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        if (user.role === 'student') {
            const reqYear = Number(academic_year);
            if (!Number.isInteger(reqYear) || reqYear < 1 || reqYear > 4) {
                logAuditEvent('LOGIN_FAILED', req, { targetUserId: user.user_id, role: user.role, reason: 'missing_year' });
                return res.status(400).json({ message: 'Please select your academic year (1st to 4th Year).' });
            }
            if (user.academic_year && reqYear !== Number(user.academic_year)) {
                logAuditEvent('LOGIN_FAILED', req, { targetUserId: user.user_id, role: user.role, reason: 'year_mismatch' });
                return res.status(403).json({
                    message: `You belong to Year ${user.academic_year}. Please select Year ${user.academic_year} to sign in.`
                });
            }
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
                class: user.class || 'IT -3',
                academic_year: user.academic_year || null,
                token_version: Number(user.token_version || 1)
            },
            JWT_SECRET,
            JWT_SIGN_OPTIONS
        );

        logAuditEvent('LOGIN_SUCCESS', req, { targetUserId: user.user_id || user.id, role: user.role });

        res.json({
            token,
            role: user.role,
            name: user.name,
            roll_number: user.roll_number || null,
            department: user.department || 'IT',
            class: user.class || 'IT -3',
            academic_year: user.academic_year || null,
            must_change_password: Boolean(user.must_change_password)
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
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
        return res.status(400).json({ message: 'New password must be between 8 and 128 characters' });
    }

    try {
        const [users] = await db.execute(
            'SELECT user_id, role, name, email, roll_number, department, class, academic_year, password_hash, token_version FROM Users WHERE user_id = ?',
            [userId]
        );
        if (users.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        const match = await bcrypt.compare(currentPassword, users[0].password_hash);
        if (!match) {
            return res.status(401).json({ message: 'Incorrect current password' });
        }

        const saltRounds = 10;
        const newHash = await bcrypt.hash(newPassword, saltRounds);
        const nextVersion = Number(users[0].token_version || 1) + 1;

        await db.execute(
            'UPDATE Users SET password_hash = ?, must_change_password = 0, token_version = ? WHERE user_id = ?',
            [newHash, nextVersion, userId]
        );
        invalidateUserTokenVersion(userId);
        const newToken = jwt.sign(
            {
                user_id: users[0].user_id,
                role: users[0].role,
                name: users[0].name,
                email: users[0].email,
                roll_number: users[0].roll_number || null,
                department: users[0].department || 'IT',
                class: users[0].class || 'IT -3',
                academic_year: users[0].academic_year || null,
                token_version: nextVersion
            },
            JWT_SECRET,
            JWT_SIGN_OPTIONS
        );
        logAuditEvent('PASSWORD_RESET', req, { targetUserId: userId });

        res.json({ message: 'Password updated successfully', token: newToken });
    } catch (error) {
        console.error('Password reset error:', error);
        res.status(500).json({ message: 'Server error resetting password' });
    }
};

exports.requestPasswordReset = async (req, res) => {
    const { identifier, role, delivery_email } = req.body;
    const cleanId = typeof identifier === 'string' ? identifier.trim() : '';
    const cleanDeliveryEmail = typeof delivery_email === 'string' ? delivery_email.trim().toLowerCase() : '';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanId || !['student', 'faculty'].includes(role)) {
        return res.status(400).json({ message: 'Roll number/email and student or faculty role are required.' });
    }
    if (!cleanDeliveryEmail || cleanDeliveryEmail.length > 255 || !emailRegex.test(cleanDeliveryEmail)) {
        return res.status(400).json({ message: 'Please enter a valid email address where you want to receive the temporary password.' });
    }

    try {
        const [users] = await db.execute(
            `SELECT user_id, name, email, roll_number, role, department
             FROM Users
             WHERE (email = ? OR roll_number = ? OR email = CONCAT(?, '@college.edu'))
               AND role = ?
             LIMIT 1`,
            [cleanId, cleanId, cleanId, role]
        );

        if (users.length === 0) {
            return res.status(404).json({ message: 'Account not found for the selected role. Check your Roll Number or Email.' });
        }

        const user = users[0];
        const dept = user.department || 'IT';

        const [existing] = await db.execute(
            `SELECT request_id, delivery_email, DATE_FORMAT(requested_at, '%Y-%m-%d %H:%i') as requested_at
             FROM Password_Reset_Requests
             WHERE user_id = ? AND status = 'pending' AND requested_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
             ORDER BY requested_at DESC
             LIMIT 1`,
            [user.user_id]
        );

        if (existing.length > 0) {
            if (existing[0].delivery_email !== cleanDeliveryEmail) {
                await db.execute(
                    `UPDATE Password_Reset_Requests SET delivery_email = ? WHERE request_id = ?`,
                    [cleanDeliveryEmail, existing[0].request_id]
                );
            }
            return res.json({
                alreadyPending: true,
                delivery_email: cleanDeliveryEmail,
                message: `Your password reset request for ${user.name} is pending with the ${dept} HOD (receive email: ${cleanDeliveryEmail}). Your current password stays active until the HOD approves & resets it.`
            });
        }

        const [ins] = await db.execute(
            `INSERT INTO Password_Reset_Requests (user_id, department, delivery_email, status)
             VALUES (?, ?, ?, 'pending')`,
            [user.user_id, dept, cleanDeliveryEmail]
        );

        logAuditEvent('PASSWORD_RESET_REQUESTED', req, {
            requestId: ins.insertId,
            targetUserId: user.user_id,
            targetRole: user.role,
            department: dept
        });

        res.json({
            alreadyPending: false,
            request_id: ins.insertId,
            delivery_email: cleanDeliveryEmail,
            message: `Password reset request sent to ${dept} HOD for ${user.name}. Once approved, the temporary password can be shared on ${cleanDeliveryEmail}.`
        });
    } catch (error) {
        console.error('Error creating password reset request:', error);
        res.status(500).json({ message: 'Server error submitting password reset request' });
    }
};
