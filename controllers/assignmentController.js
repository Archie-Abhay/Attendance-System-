const db = require('../config/db');
const fs = require('fs');
const path = require('path');

const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'assignments');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// 1. Create a new assignment
exports.createAssignment = async (req, res) => {
    const faculty_id = req.user.user_id;
    const { subject_id, title, description, due_date, file_name, file_data } = req.body;

    if (!subject_id || !title || !due_date) {
        return res.status(400).json({ message: 'Subject, Title, and Due Date are required.' });
    }

    try {
        let file_url = null;
        let saved_file_name = null;

        // If file uploaded as base64
        if (file_data && file_name) {
            const ext = path.extname(file_name) || '.pdf';
            const safeName = `assignment_${Date.now()}_${Math.floor(Math.random() * 1000)}${ext}`;
            const targetPath = path.join(uploadDir, safeName);

            // Strip header if data URI (e.g., data:application/pdf;base64,...)
            const base64Clean = file_data.includes(';base64,') ? file_data.split(';base64,')[1] : file_data;
            fs.writeFileSync(targetPath, Buffer.from(base64Clean, 'base64'));

            file_url = `/uploads/assignments/${safeName}`;
            saved_file_name = file_name;
        }

        const [result] = await db.execute(`
            INSERT INTO Assignments (subject_id, faculty_id, title, description, due_date, file_url, file_name, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
        `, [subject_id, faculty_id, title, description || '', due_date, file_url, saved_file_name]);

        const assignment_id = result.insertId;

        // Populate Assignment_Submissions as 'Pending' for all students enrolled in this subject
        const [enrolledStudents] = await db.execute(`
            SELECT student_id FROM Enrollments WHERE subject_id = ?
        `, [subject_id]);

        if (enrolledStudents.length > 0) {
            for (const stu of enrolledStudents) {
                await db.execute(`
                    INSERT INTO Assignment_Submissions (assignment_id, student_id, status)
                    VALUES (?, ?, 'Pending')
                    ON DUPLICATE KEY UPDATE status = status
                `, [assignment_id, stu.student_id]);
            }
        }

        res.json({
            message: 'Assignment successfully created and published to all enrolled students!',
            assignment_id,
            enrolledCount: enrolledStudents.length
        });

    } catch (err) {
        console.error('Error creating assignment:', err);
        res.status(500).json({ message: 'Server error creating assignment' });
    }
};

// 2. Get assignments created by faculty
exports.getFacultyAssignments = async (req, res) => {
    const faculty_id = req.user.user_id;
    const is_hod = req.user.role === 'hod';

    try {
        let query = `
            SELECT 
                a.assignment_id,
                a.title,
                a.description,
                DATE_FORMAT(a.due_date, '%Y-%m-%d %H:%i') as due_date,
                a.due_date as raw_due_date,
                a.file_url,
                a.file_name,
                a.status,
                DATE_FORMAT(a.created_at, '%Y-%m-%d') as created_at,
                s.subject_id,
                s.course_code,
                s.subject_name,
                f.name as faculty_name,
                COUNT(sub.submission_id) as total_students,
                SUM(CASE WHEN sub.status IN ('Submitted', 'Late') THEN 1 ELSE 0 END) as submitted_count,
                SUM(CASE WHEN sub.status = 'Pending' THEN 1 ELSE 0 END) as pending_count
            FROM Assignments a
            JOIN Subjects s ON a.subject_id = s.subject_id
            LEFT JOIN Users f ON a.faculty_id = f.user_id
            LEFT JOIN Assignment_Submissions sub ON a.assignment_id = sub.assignment_id
        `;

        const params = [];
        if (!is_hod) {
            query += ' WHERE a.faculty_id = ?';
            params.push(faculty_id);
        }

        query += ` GROUP BY 
            a.assignment_id, 
            a.title, 
            a.description, 
            a.due_date, 
            a.file_url, 
            a.file_name, 
            a.status, 
            a.created_at, 
            s.subject_id, 
            s.course_code, 
            s.subject_name, 
            f.name 
            ORDER BY a.created_at DESC`;

        const [assignments] = await db.execute(query, params);
        res.json(assignments);
    } catch (err) {
        console.error('Error fetching faculty assignments:', err);
        res.status(500).json({ message: 'Server error loading assignments' });
    }
};

// 3. Get students and their submission status for a specific assignment
exports.getAssignmentStudents = async (req, res) => {
    const { assignment_id } = req.params;

    try {
        const [assignments] = await db.execute(`
            SELECT a.*, s.course_code, s.subject_name 
            FROM Assignments a
            JOIN Subjects s ON a.subject_id = s.subject_id
            WHERE a.assignment_id = ?
        `, [assignment_id]);

        if (assignments.length === 0) {
            return res.status(404).json({ message: 'Assignment not found' });
        }

        const [students] = await db.execute(`
            SELECT 
                u.user_id,
                u.name,
                u.roll_number,
                u.department,
                u.class,
                COALESCE(sub.status, 'Pending') as submission_status,
                DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i') as submission_date,
                sub.remarks
            FROM Users u
            JOIN Assignment_Submissions sub ON u.user_id = sub.student_id
            WHERE sub.assignment_id = ?
            ORDER BY u.roll_number ASC, u.name ASC
        `, [assignment_id]);

        res.json({
            assignment: assignments[0],
            students
        });
    } catch (err) {
        console.error('Error fetching assignment students:', err);
        res.status(500).json({ message: 'Server error loading assignment students' });
    }
};

// 4. Update student submission status
exports.updateSubmissionStatus = async (req, res) => {
    const { assignment_id } = req.params;
    const { student_id, status, remarks } = req.body;

    if (!student_id || !status) {
        return res.status(400).json({ message: 'Student ID and Status are required.' });
    }

    try {
        const submission_date = (status === 'Submitted' || status === 'Late') ? new Date() : null;

        await db.execute(`
            INSERT INTO Assignment_Submissions (assignment_id, student_id, status, submission_date, remarks)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE 
                status = VALUES(status),
                submission_date = VALUES(submission_date),
                remarks = VALUES(remarks)
        `, [assignment_id, student_id, status, submission_date, remarks || null]);

        res.json({ message: 'Submission status updated successfully' });
    } catch (err) {
        console.error('Error updating submission status:', err);
        res.status(500).json({ message: 'Server error updating status' });
    }
};

// 5. Get assignments for enrolled student
exports.getStudentAssignments = async (req, res) => {
    const student_id = req.user.user_id;

    try {
        const [assignments] = await db.execute(`
            SELECT 
                a.assignment_id,
                a.title,
                a.description,
                DATE_FORMAT(a.due_date, '%Y-%m-%d %H:%i') as due_date,
                a.file_url,
                a.file_name,
                a.status as assignment_status,
                s.subject_id,
                s.course_code,
                s.subject_name,
                f.name as faculty_name,
                COALESCE(sub.status, 'Pending') as submission_status,
                DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i') as submission_date,
                TIMESTAMPDIFF(SECOND, NOW(), a.due_date) as seconds_remaining
            FROM Assignments a
            JOIN Subjects s ON a.subject_id = s.subject_id
            LEFT JOIN Users f ON a.faculty_id = f.user_id
            JOIN Enrollments e ON s.subject_id = e.subject_id AND e.student_id = ?
            LEFT JOIN Assignment_Submissions sub ON a.assignment_id = sub.assignment_id AND sub.student_id = ?
            WHERE a.status = 'active'
            ORDER BY a.due_date ASC
        `, [student_id, student_id]);

        // Augment with friendly status and overdue details
        const enriched = assignments.map(a => {
            const sec = parseInt(a.seconds_remaining, 10);
            let timeMessage = '';
            let isOverdue = false;

            if (a.submission_status === 'Submitted') {
                timeMessage = 'Submitted on time';
            } else if (a.submission_status === 'Late') {
                timeMessage = 'Submitted late';
            } else {
                // Pending
                if (sec < 0) {
                    isOverdue = true;
                    const daysLate = Math.floor(Math.abs(sec) / 86400);
                    const hoursLate = Math.floor((Math.abs(sec) % 86400) / 3600);
                    if (daysLate > 0) {
                        timeMessage = `Overdue by ${daysLate} day${daysLate > 1 ? 's' : ''}! Deadline missed.`;
                    } else {
                        timeMessage = `Overdue by ${hoursLate} hour${hoursLate > 1 ? 's' : ''}! Deadline missed.`;
                    }
                } else {
                    const daysLeft = Math.floor(sec / 86400);
                    const hoursLeft = Math.floor((sec % 86400) / 3600);
                    if (daysLeft > 0) {
                        timeMessage = `Due in ${daysLeft} day${daysLeft > 1 ? 's' : ''}`;
                    } else if (hoursLeft > 0) {
                        timeMessage = `Due in ${hoursLeft} hour${hoursLeft > 1 ? 's' : ''} (Today)`;
                    } else {
                        timeMessage = 'Due in less than an hour!';
                    }
                }
            }

            return {
                ...a,
                timeMessage,
                isOverdue
            };
        });

        res.json(enriched);
    } catch (err) {
        console.error('Error fetching student assignments:', err);
        res.status(500).json({ message: 'Server error loading assignments' });
    }
};
