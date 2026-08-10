const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey123';

exports.verifyToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) {
        return res.status(403).json({ message: 'No token provided' });
    }
    const tokenStr = token.split(' ')[1] || token;

    jwt.verify(tokenStr, JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(401).json({ message: 'Unauthorized access' });
        }
        req.user = decoded;
        next();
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

