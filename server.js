const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const path = require('path');
require('dotenv').config();
const db = require('./config/db');

const authController = require('./controllers/authController');
const studentController = require('./controllers/studentController');
const facultyController = require('./controllers/facultyController');
const hodController = require('./controllers/hodController');
const hodImportController = require('./controllers/hodImportController');
const hodVaultController = require('./controllers/hodVaultController');
const assignmentController = require('./controllers/assignmentController');
const backupController = require('./controllers/backupController');
const { autoInitDatabase, ensureSchemaMigrations } = require('./scripts/init_db');

const { verifyToken, isStudent, isFaculty, isHOD } = require('./middleware/auth');
const { resolveSafeDownload } = require('./utils/fileUpload');
const { verifyAssignmentAccess } = require('./utils/accessControl');

const app = express();
const port = process.env.PORT || 3000;

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());

const allowedOrigins = (process.env.ALLOWED_ORIGIN || '')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);
if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    allowedOrigins.push(`https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`);
}
if (process.env.RENDER_EXTERNAL_URL) {
    allowedOrigins.push(process.env.RENDER_EXTERNAL_URL.trim());
}

app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true); // same-origin / curl / server-to-server
        if (allowedOrigins.length > 0) {
            return allowedOrigins.includes(origin)
                ? callback(null, true)
                : callback(new Error('Not allowed by CORS'));
        }
        if (process.env.NODE_ENV !== 'production') {
            return callback(null, true);
        }
        return callback(new Error('CORS origin not configured'));
    }
}));

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const ip = ipKeyGenerator(req.ip);
        const id = String((req.body && (req.body.email || req.body.name)) || '').trim().toLowerCase();
        return `${ip}:${id}`;
    },
    message: { message: 'Too many failed login attempts. Please wait 15 minutes and try again.' }
});

const resetRequestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const ip = ipKeyGenerator(req.ip);
        const id = String((req.body && req.body.identifier) || '').trim().toLowerCase();
        return `reset:${ip}:${id}`;
    },
    message: { message: 'Too many password reset requests. Please wait 15 minutes and try again.' }
});

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Safe hardened download handler for assignment attachments (must precede static)
app.get('/uploads/assignments/:filename', verifyToken, async (req, res) => {
    const resolved = resolveSafeDownload(req.params.filename);
    if (!resolved) {
        return res.status(404).json({ message: 'File not found' });
    }
    try {
        const fileUrl = `/uploads/assignments/${resolved.filename}`;
        const [rows] = await db.execute(
            `SELECT a.assignment_id, a.subject_id, s.department
             FROM Assignments a
             JOIN Subjects s ON a.subject_id = s.subject_id
             WHERE a.file_url = ?
             LIMIT 1`,
            [fileUrl]
        );
        if (rows.length > 0) {
            const asgn = rows[0];
            if (req.user.role === 'student') {
                const [enrolled] = await db.execute(
                    'SELECT 1 FROM Enrollments WHERE student_id = ? AND subject_id = ? LIMIT 1',
                    [req.user.user_id, asgn.subject_id]
                );
                if (enrolled.length === 0) {
                    return res.status(403).json({ message: 'Forbidden: Not enrolled in this subject' });
                }
            } else if (req.user.role === 'faculty') {
                const access = await verifyAssignmentAccess(req.user, asgn.assignment_id);
                if (!access.allowed) {
                    return res.status(access.status).json({ message: access.message });
                }
            } else if (req.user.role === 'hod') {
                if ((asgn.department || 'IT') !== (req.user.department || 'IT')) {
                    return res.status(403).json({ message: 'Forbidden: Subject belongs to another department' });
                }
            } else {
                return res.status(403).json({ message: 'Forbidden' });
            }
        }
    } catch (err) {
        console.error('Attachment access check error:', err);
        return res.status(500).json({ message: 'Server error verifying file access' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', resolved.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${resolved.filename}"`);
    return res.sendFile(resolved.filePath);
});

app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// Authentication API Route
app.post('/api/login', loginLimiter, authController.login);
app.post('/api/reset-password', verifyToken, authController.resetPassword);
app.post('/api/request-password-reset', resetRequestLimiter, authController.requestPasswordReset);

// Institute Login API Route
app.post('/api/institute/login', loginLimiter, (req, res) => {
    const { name, password } = req.body;
    const expectedCode = (process.env.INSTITUTE_CODE || 'RECB').trim().toUpperCase();
    const expectedPass = process.env.INSTITUTE_PASSKEY || '12345';

    if (name && name.trim().toUpperCase() === expectedCode && password === expectedPass) {
        return res.json({
            success: true,
            institute: {
                code: expectedCode,
                name: 'REC Bijnor',
                fullName: 'Rajkiya Engineering College Bijnor',
                status: 'Verified',
                portalUrl: `/departments?institute=${encodeURIComponent(expectedCode)}`
            },
            message: 'Institute authenticated successfully!'
        });
    }
    return res.status(401).json({
        success: false,
        message: process.env.NODE_ENV === 'production'
            ? 'Invalid Institute Code or Passkey.'
            : 'Invalid Institute Name or Password. Please enter Name: RECB & Pass: 12345'
    });
});

// Student Routes (Strictly Student Role)
app.get('/api/student/dashboard', verifyToken, isStudent, studentController.getDashboard);
app.get('/api/student/register', verifyToken, isStudent, studentController.getStudentRegister);
app.get('/api/student/marks', verifyToken, isStudent, studentController.getMarks);
app.get('/api/student/assignments', verifyToken, isStudent, assignmentController.getStudentAssignments);
app.get('/api/student/profile', verifyToken, isStudent, studentController.getProfile);
app.put('/api/student/profile', verifyToken, isStudent, studentController.updateProfile);

// Faculty Routes (Faculty or Admin)
app.get('/api/faculty/classes', verifyToken, isFaculty, facultyController.getClasses);
app.get('/api/faculty/classes/:subject_id/students', verifyToken, isFaculty, facultyController.getStudentsForClass);
app.get('/api/faculty/classes/:subject_id/students/:student_id/card', verifyToken, isFaculty, facultyController.getStudentSubjectCard);
app.get('/api/faculty/classes/:subject_id/register', verifyToken, isFaculty, facultyController.getClassRegister);
app.post('/api/faculty/attendance', verifyToken, isFaculty, facultyController.submitAttendance);
app.get('/api/faculty/classes/:subject_id/marks', verifyToken, isFaculty, facultyController.getClassMarks);
app.post('/api/faculty/marks', verifyToken, isFaculty, facultyController.submitMarks);
app.post('/api/faculty/assignments', verifyToken, isFaculty, assignmentController.createAssignment);
app.get('/api/faculty/assignments', verifyToken, isFaculty, assignmentController.getFacultyAssignments);
app.get('/api/faculty/assignments/:assignment_id/students', verifyToken, isFaculty, assignmentController.getAssignmentStudents);
app.post('/api/faculty/assignments/:assignment_id/status', verifyToken, isFaculty, assignmentController.updateSubmissionStatus);
app.post('/api/faculty/assignments/:assignment_id/mark-all', verifyToken, isFaculty, assignmentController.markAllSubmitted);


// HOD Routes (HOD or Admin)
app.get('/api/hod/analytics', verifyToken, isHOD, hodController.getAnalytics);
app.get('/api/hod/subjects', verifyToken, isHOD, hodController.getSubjects);
app.post('/api/hod/subjects', verifyToken, isHOD, hodImportController.createManualSubject);
app.get('/api/hod/faculty', verifyToken, isHOD, hodController.getDepartmentFaculty);
app.post('/api/hod/faculty', verifyToken, isHOD, hodImportController.createManualFaculty);
app.put('/api/hod/faculty/:faculty_id', verifyToken, isHOD, hodImportController.updateManualFaculty);
app.post('/api/hod/import/faculty', verifyToken, isHOD, hodImportController.importFacultyBatch);
app.get('/api/hod/students', verifyToken, isHOD, hodImportController.getDepartmentStudents);
app.get('/api/hod/students/bin', verifyToken, isHOD, hodImportController.getStudentBin);
app.post('/api/hod/students/bin/:bin_id/restore', verifyToken, isHOD, hodImportController.restoreStudentFromBin);
app.delete('/api/hod/students/bin/:bin_id', verifyToken, isHOD, hodImportController.purgeStudentFromBin);
app.post('/api/hod/students', verifyToken, isHOD, hodImportController.createManualStudent);
app.put('/api/hod/students/:student_id', verifyToken, isHOD, hodImportController.updateManualStudent);
app.delete('/api/hod/students/:student_id', verifyToken, isHOD, hodImportController.deleteManualStudent);
app.get('/api/hod/reports', verifyToken, isHOD, hodController.getReports);
app.post('/api/hod/users/reset-password', verifyToken, isHOD, hodController.resetUserPassword);
app.get('/api/hod/password-reset-requests', verifyToken, isHOD, hodController.getPasswordResetRequests);
app.delete('/api/hod/password-reset-requests/:request_id', verifyToken, isHOD, hodController.dismissPasswordResetRequest);
app.get('/api/hod/parent-alert', verifyToken, isHOD, hodController.getParentAlertContext);
app.post('/api/hod/import/students', verifyToken, isHOD, hodImportController.importStudents);
app.post('/api/hod/import/faculty-subjects', verifyToken, isHOD, hodImportController.importFacultySubjects);
app.post('/api/hod/subjects/:subject_id/faculty', verifyToken, isHOD, hodImportController.assignFacultyToSubject);
app.delete('/api/hod/subjects/:subject_id/faculty/:faculty_id', verifyToken, isHOD, hodImportController.removeFacultyFromSubject);
app.get('/api/hod/vault/summary', verifyToken, isHOD, hodVaultController.getVaultSummary);
app.get('/api/hod/vault/export', verifyToken, isHOD, hodVaultController.exportScopedVault);
app.post('/api/hod/vault/remove', verifyToken, isHOD, hodVaultController.removeScopedVault);
app.get('/api/hod/vault/bin/:bin_id/download', verifyToken, isHOD, hodVaultController.downloadVaultBinItem);
app.post('/api/hod/vault/bin/:bin_id/restore', verifyToken, isHOD, hodVaultController.restoreVaultBinItem);
app.delete('/api/hod/vault/bin/:bin_id', verifyToken, isHOD, hodVaultController.purgeVaultBinItem);
app.post('/api/hod/vault/restore-file', verifyToken, isHOD, hodVaultController.restoreFromUploadedFile);
app.get('/api/backup/export', verifyToken, isHOD, backupController.exportBackup);


// Serve HTML pages for SPA navigation
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'landing.html')));
app.get('/landing', (req, res) => res.sendFile(path.join(__dirname, 'public', 'landing.html')));
app.get('/departments', (req, res) => res.sendFile(path.join(__dirname, 'public', 'departments.html')));
app.get('/coming-soon', (req, res) => res.sendFile(path.join(__dirname, 'public', 'coming-soon.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/reset-request', (req, res) => res.sendFile(path.join(__dirname, 'public', 'reset-request.html')));
app.get('/student', (req, res) => res.sendFile(path.join(__dirname, 'public', 'student.html')));
app.get('/faculty', (req, res) => res.sendFile(path.join(__dirname, 'public', 'faculty.html')));
app.get('/hod', (req, res) => res.sendFile(path.join(__dirname, 'public', 'hod.html')));
app.get('/parent-alert', (req, res) => res.sendFile(path.join(__dirname, 'public', 'parent-alert.html')));
app.get('/health', async (req, res) => {
    try {
        await db.query('SELECT 1');
        return res.status(200).send('OK');
    } catch (err) {
        console.error('Healthcheck DB error:', err.message);
        return res.status(503).send('Database Unavailable');
    }
});

// Global sanitized error handler
app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Invalid JSON request body' });
    }
    if (err && err.message && err.message.includes('CORS')) {
        return res.status(403).json({ message: 'Origin not allowed' });
    }
    console.error('Unhandled express error:', err);
    return res.status(500).json({ message: 'Internal server error' });
});


const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
    const shouldAutoInit =
        process.env.AUTO_INIT_DB === 'true' ||
        (process.env.NODE_ENV !== 'production' && process.env.AUTO_INIT_DB !== 'false');
    const shouldAutoBackup = process.env.AUTO_BACKUP_ON_BOOT === 'true';

    const initPromise = shouldAutoInit
        ? autoInitDatabase()
        : ensureSchemaMigrations();

    initPromise
        .then(() => {
            if (shouldAutoBackup) {
                return backupController.createAutomatedLocalBackup();
            }
        })
        .catch(err => console.error('Startup initialization notice:', err.message));
});

function gracefulShutdown(signal) {
    console.log(`${signal} received: closing HTTP server and DB pool...`);
    server.close(async () => {
        try {
            await db.end();
        } catch (err) {
            console.error('Error closing DB pool:', err.message);
        }
        process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
