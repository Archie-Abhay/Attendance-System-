const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { JWT_SECRET, JWT_VERIFY_OPTIONS } = require('../config/jwt');
const { getUserTokenVersion } = require('../utils/tokenVersionCache');

exports.verifyToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) {
        return res.status(403).json({ message: 'No token provided' });
    }
    const tokenStr = token.split(' ')[1] || token;

    jwt.verify(tokenStr, JWT_SECRET, JWT_VERIFY_OPTIONS, async (err, decoded) => {
        if (err) {
            return res.status(401).json({ message: 'Unauthorized access' });
        }
        try {
            const currentVersion = await getUserTokenVersion(decoded.user_id, db);
            if (currentVersion === null || Number(decoded.token_version || 1) !== currentVersion) {
                return res.status(401).json({ message: 'Session expired. Please sign in again.' });
            }
            req.user = decoded;
            next();
        } catch (dbErr) {
            console.error('Token version verification error:', dbErr.message);
            return res.status(500).json({ message: 'Server error verifying session' });
        }
    });
};

exports.isStudent = (req, res, next) => {
    if (req.user.role === 'student') {
        next();
    } else {
        res.status(403).json({ message: 'Require Student Role' });
    }
};

exports.isFaculty = (req, res, next) => {
    if (req.user.role === 'faculty') {
        next();
    } else {
        res.status(403).json({ message: 'Require Faculty Role' });
    }
};

exports.isHOD = (req, res, next) => {
    if (req.user.role === 'hod') {
        next();
    } else {
        res.status(403).json({ message: 'Require HOD Role' });
    }
};

