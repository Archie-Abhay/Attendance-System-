const db = require('../config/db');
const { verifySubjectAccess, verifyAssignmentAccess, areStudentsEnrolled } = require('../utils/accessControl');
const { saveBase64AssignmentFile } = require('../utils/fileUpload');
const { logAuditEvent } = require('../utils/auditLogger');

// 1. Create a new assignment
exports.createAssignment = async (req, res) => {
    const faculty_id = req.user.user_id;
    const { subject_id, title, description, due_date, file_name, file_data } = req.body;

    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!subject_id || !cleanTitle || !due_date) {
        return res.status(400).json({ message: 'Subject, Title, and Due Date are required.' });
    }
    if (cleanTitle.length > 255) {
        return res.status(400).json({ message: 'Assignment title must be 255 characters or less.' });
    }
    if (typeof due_date !== 'string' || !/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/.test(due_date) || Number.isNaN(Date.parse(due_date))) {
        return res.status(400).json({ message: 'Invalid due date format.' });
    }

    try {
        const access = await verifySubjectAccess(req.user, subject_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        let file_url = null;
        let saved_file_name = null;

        // If file uploaded as base64
        if (file_data && file_name) {
            const saved = await saveBase64AssignmentFile(file_name, file_data);
            file_url = saved.fileUrl;
            saved_file_name = saved.savedFileName;
        }

        const connection = await db.getConnection();
        await connection.beginTransaction();
        let assignment_id;
        let enrolledStudents;
        try {
            const [result] = await connection.execute(`
                INSERT INTO Assignments (subject_id, faculty_id, title, description, due_date, file_url, file_name, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
            `, [subject_id, faculty_id, cleanTitle, typeof description === 'string' ? description : '', due_date, file_url, saved_file_name]);

            assignment_id = result.insertId;

            [enrolledStudents] = await connection.execute(`
                SELECT e.student_id
                FROM Enrollments e
                JOIN Users u ON e.student_id = u.user_id
                JOIN Subjects s ON e.subject_id = s.subject_id
                WHERE e.subject_id = ?
                  AND u.role = 'student'
                  AND u.academic_year = s.academic_year
                  AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')
            `, [subject_id]);

            if (enrolledStudents.length > 0) {
                const submissionValues = enrolledStudents.map(stu => [assignment_id, stu.student_id, 'Pending']);
                await connection.query(`
                    INSERT INTO Assignment_Submissions (assignment_id, student_id, status)
                    VALUES ?
                    ON DUPLICATE KEY UPDATE status = status
                `, [submissionValues]);
            }

            await connection.commit();
        } catch (txErr) {
            await connection.rollback();
            throw txErr;
        } finally {
            connection.release();
        }

        logAuditEvent('ASSIGNMENT_CREATED', req, {
            assignmentId: assignment_id,
            subjectId: Number(subject_id),
            enrolledCount: enrolledStudents.length
        });

        res.json({
            message: 'Assignment successfully created and published to all enrolled students!',
            assignment_id,
            enrolledCount: enrolledStudents.length
        });

    } catch (err) {
        if (err.statusCode === 400) {
            return res.status(400).json({ message: err.message });
        }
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
                s.academic_year,
                f.name as faculty_name,
                COUNT(sub_valid.submission_id) as total_students,
                SUM(CASE WHEN sub_valid.status IN ('Submitted', 'Late') THEN 1 ELSE 0 END) as submitted_count,
                SUM(CASE WHEN sub_valid.status = 'Pending' THEN 1 ELSE 0 END) as pending_count
            FROM Assignments a
            JOIN Subjects s ON a.subject_id = s.subject_id
            LEFT JOIN Users f ON a.faculty_id = f.user_id
            LEFT JOIN (
                SELECT sub.assignment_id, sub.submission_id, sub.status, sub.student_id, u.academic_year, u.department
                FROM Assignment_Submissions sub
                JOIN Users u ON sub.student_id = u.user_id
                WHERE u.role = 'student'
            ) sub_valid ON a.assignment_id = sub_valid.assignment_id
                AND sub_valid.academic_year = s.academic_year
                AND COALESCE(sub_valid.department, 'IT') = COALESCE(s.department, 'IT')
        `;

        const params = [];
        if (is_hod) {
            query += " WHERE COALESCE(s.department, 'IT') = ?";
            params.push(req.user.department || 'IT');
        } else {
            query += " WHERE a.faculty_id = ? AND COALESCE(s.department, 'IT') = ?";
            params.push(faculty_id, req.user.department || 'IT');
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
            s.academic_year,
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
        const access = await verifyAssignmentAccess(req.user, assignment_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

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
                u.academic_year,
                COALESCE(sub.status, 'Pending') as submission_status,
                DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i') as submission_date,
                sub.remarks
            FROM Users u
            JOIN Assignment_Submissions sub ON u.user_id = sub.student_id
            JOIN Assignments a ON sub.assignment_id = a.assignment_id
            JOIN Subjects s ON a.subject_id = s.subject_id
            WHERE sub.assignment_id = ?
              AND u.role = 'student'
              AND u.academic_year = s.academic_year
              AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')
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
    if (!['Pending', 'Submitted', 'Late'].includes(status)) {
        return res.status(400).json({ message: 'Invalid status. Must be Pending, Submitted, or Late.' });
    }
    if (remarks !== undefined && remarks !== null && String(remarks).length > 255) {
        return res.status(400).json({ message: 'Remarks must be 255 characters or less.' });
    }

    try {
        const access = await verifyAssignmentAccess(req.user, assignment_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        const enrolled = await areStudentsEnrolled(access.assignment.subject_id, [student_id]);
        if (!enrolled) {
            return res.status(400).json({ message: 'Student is not enrolled in this subject' });
        }

        const submission_date = (status === 'Submitted' || status === 'Late') ? new Date() : null;

        await db.execute(`
            INSERT INTO Assignment_Submissions (assignment_id, student_id, status, submission_date, remarks)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE 
                status = VALUES(status),
                submission_date = VALUES(submission_date),
                remarks = VALUES(remarks)
        `, [assignment_id, student_id, status, submission_date, remarks || null]);

        logAuditEvent('SUBMISSION_STATUS_UPDATED', req, {
            assignmentId: Number(assignment_id),
            studentId: Number(student_id),
            status
        });

        res.json({ message: 'Submission status updated successfully' });
    } catch (err) {
        console.error('Error updating submission status:', err);
        res.status(500).json({ message: 'Server error updating status' });
    }
};

// 4b. Bulk mark all enrolled students as Submitted for an assignment
exports.markAllSubmitted = async (req, res) => {
    const { assignment_id } = req.params;

    try {
        const access = await verifyAssignmentAccess(req.user, assignment_id);
        if (!access.allowed) {
            return res.status(access.status).json({ message: access.message });
        }

        const [enrolled] = await db.execute(
            `SELECT e.student_id
             FROM Enrollments e
             JOIN Users u ON e.student_id = u.user_id
             JOIN Subjects s ON e.subject_id = s.subject_id
             WHERE e.subject_id = ?
               AND u.role = 'student'
               AND u.academic_year = s.academic_year
               AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')`,
            [access.assignment.subject_id]
        );

        if (enrolled.length > 0) {
            const now = new Date();
            const values = enrolled.map(e => [Number(assignment_id), e.student_id, 'Submitted', now]);
            await db.query(`
                INSERT INTO Assignment_Submissions (assignment_id, student_id, status, submission_date)
                VALUES ?
                ON DUPLICATE KEY UPDATE
                    status = VALUES(status),
                    submission_date = VALUES(submission_date)
            `, [values]);
        }

        logAuditEvent('ASSIGNMENT_MARK_ALL_SUBMITTED', req, {
            assignmentId: Number(assignment_id),
            updatedCount: enrolled.length
        });

        res.json({ message: 'All enrolled students marked as submitted', updatedCount: enrolled.length });
    } catch (err) {
        console.error('Error marking all submitted:', err);
        res.status(500).json({ message: 'Server error updating submission statuses' });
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
                s.academic_year,
                f.name as faculty_name,
                COALESCE(sub.status, 'Pending') as submission_status,
                DATE_FORMAT(sub.submission_date, '%Y-%m-%d %H:%i') as submission_date,
                TIMESTAMPDIFF(SECOND, NOW(), a.due_date) as seconds_remaining
            FROM Assignments a
            JOIN Subjects s ON a.subject_id = s.subject_id
            LEFT JOIN Users f ON a.faculty_id = f.user_id
            JOIN Enrollments e ON s.subject_id = e.subject_id AND e.student_id = ?
            JOIN Users stu ON e.student_id = stu.user_id
            LEFT JOIN Assignment_Submissions sub ON a.assignment_id = sub.assignment_id AND sub.student_id = ?
            WHERE a.status = 'active'
              AND stu.academic_year = s.academic_year
              AND COALESCE(stu.department, 'IT') = COALESCE(s.department, 'IT')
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
