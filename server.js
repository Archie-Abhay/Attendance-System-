const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authController = require('./controllers/authController');
const studentController = require('./controllers/studentController');
const facultyController = require('./controllers/facultyController');
const hodController = require('./controllers/hodController');

const { verifyToken, isStudent, isFaculty, isHOD } = require('./middleware/auth');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Authentication API Route
app.post('/api/login', authController.login);
app.post('/api/reset-password', verifyToken, authController.resetPassword);

// Student Routes (Strictly Student Role)
app.get('/api/student/dashboard', verifyToken, isStudent, studentController.getDashboard);
app.get('/api/student/register', verifyToken, isStudent, studentController.getStudentRegister);

// Faculty Routes (Faculty or Admin)
app.get('/api/faculty/classes', verifyToken, isFaculty, facultyController.getClasses);
app.get('/api/faculty/classes/:subject_id/students', verifyToken, isFaculty, facultyController.getStudentsForClass);
app.get('/api/faculty/classes/:subject_id/register', verifyToken, isFaculty, facultyController.getClassRegister);
app.post('/api/faculty/attendance', verifyToken, isFaculty, facultyController.submitAttendance);


// HOD Routes (HOD or Admin)
app.get('/api/hod/analytics', verifyToken, isHOD, hodController.getAnalytics);
app.get('/api/hod/subjects', verifyToken, isHOD, hodController.getSubjects);
app.get('/api/hod/reports', verifyToken, isHOD, hodController.getReports);


// Serve HTML pages for SPA navigation
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/student', (req, res) => res.sendFile(path.join(__dirname, 'public', 'student.html')));
app.get('/faculty', (req, res) => res.sendFile(path.join(__dirname, 'public', 'faculty.html')));
app.get('/hod', (req, res) => res.sendFile(path.join(__dirname, 'public', 'hod.html')));


app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
});
