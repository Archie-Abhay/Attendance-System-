const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authController = require('./controllers/authController');
const studentController = require('./controllers/studentController');
const facultyController = require('./controllers/facultyController');
const hodController = require('./controllers/hodController');
const assignmentController = require('./controllers/assignmentController');
const backupController = require('./controllers/backupController');
const { autoInitDatabase } = require('./scripts/init_db');

const { verifyToken, isStudent, isFaculty, isHOD } = require('./middleware/auth');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// Authentication API Route
app.post('/api/login', authController.login);
app.post('/api/reset-password', verifyToken, authController.resetPassword);

// Institute Login API Route
app.post('/api/institute/login', (req, res) => {
    const { name, password } = req.body;
    if (name && name.trim().toUpperCase() === 'RECB' && password === '12345') {
        return res.json({
            success: true,
            institute: {
                code: 'RECB',
                name: 'REC Bijnor',
                fullName: 'Rajkiya Engineering College Bijnor',
                status: 'Verified',
                portalUrl: '/departments?institute=RECB'
            },
            message: 'Institute authenticated successfully!'
        });
    }
    return res.status(401).json({
        success: false,
        message: 'Invalid Institute Name or Password. Please enter Name: RECB & Pass: 12345'
    });
});

// Student Routes (Strictly Student Role)
app.get('/api/student/dashboard', verifyToken, isStudent, studentController.getDashboard);
app.get('/api/student/register', verifyToken, isStudent, studentController.getStudentRegister);
app.get('/api/student/marks', verifyToken, isStudent, studentController.getMarks);
app.get('/api/student/assignments', verifyToken, isStudent, assignmentController.getStudentAssignments);

// Faculty Routes (Faculty or Admin)
app.get('/api/faculty/classes', verifyToken, isFaculty, facultyController.getClasses);
app.get('/api/faculty/classes/:subject_id/students', verifyToken, isFaculty, facultyController.getStudentsForClass);
app.get('/api/faculty/classes/:subject_id/register', verifyToken, isFaculty, facultyController.getClassRegister);
app.post('/api/faculty/attendance', verifyToken, isFaculty, facultyController.submitAttendance);
app.get('/api/faculty/classes/:subject_id/marks', verifyToken, isFaculty, facultyController.getClassMarks);
app.post('/api/faculty/marks', verifyToken, isFaculty, facultyController.submitMarks);
app.post('/api/faculty/assignments', verifyToken, isFaculty, assignmentController.createAssignment);
app.get('/api/faculty/assignments', verifyToken, isFaculty, assignmentController.getFacultyAssignments);
app.get('/api/faculty/assignments/:assignment_id/students', verifyToken, isFaculty, assignmentController.getAssignmentStudents);
app.post('/api/faculty/assignments/:assignment_id/status', verifyToken, isFaculty, assignmentController.updateSubmissionStatus);


// HOD Routes (HOD or Admin)
app.get('/api/hod/analytics', verifyToken, isHOD, hodController.getAnalytics);
app.get('/api/hod/subjects', verifyToken, isHOD, hodController.getSubjects);
app.get('/api/hod/reports', verifyToken, isHOD, hodController.getReports);
app.get('/api/backup/export', verifyToken, isHOD, backupController.exportBackup);


// Serve HTML pages for SPA navigation
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'landing.html')));
app.get('/landing', (req, res) => res.sendFile(path.join(__dirname, 'public', 'landing.html')));
app.get('/departments', (req, res) => res.sendFile(path.join(__dirname, 'public', 'departments.html')));
app.get('/coming-soon', (req, res) => res.sendFile(path.join(__dirname, 'public', 'coming-soon.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/student', (req, res) => res.sendFile(path.join(__dirname, 'public', 'student.html')));
app.get('/faculty', (req, res) => res.sendFile(path.join(__dirname, 'public', 'faculty.html')));
app.get('/hod', (req, res) => res.sendFile(path.join(__dirname, 'public', 'hod.html')));
app.get('/parent-alert', (req, res) => res.sendFile(path.join(__dirname, 'public', 'parent-alert.html')));
app.get('/health', (req, res) => res.status(200).send('OK'));


app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
    // Auto-initialize schema & baseline records on cloud deploy in background
    autoInitDatabase()
        .then(() => backupController.createAutomatedLocalBackup())
        .catch(err => console.error('Auto-initialization notice:', err.message));
});
