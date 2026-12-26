const db = require('../config/db');

/**
 * Verifies that a faculty member (or HOD) is authorized to access/modify a subject.
 * Returns { allowed: true } or { allowed: false, status, message }.
 */
async function verifySubjectAccess(user, subjectId) {
    const [subjects] = await db.execute(
        'SELECT subject_id, faculty_id, department, academic_year FROM Subjects WHERE subject_id = ?',
        [subjectId]
    );
    if (subjects.length === 0) {
        return { allowed: false, status: 404, message: 'Subject not found' };
    }

    if ((subjects[0].department || 'IT') !== (user.department || 'IT')) {
        return { allowed: false, status: 403, message: 'Forbidden: Subject belongs to another department' };
    }

    if (user.role === 'hod') {
        return { allowed: true };
    }

    const [assigned] = await db.execute(
        `SELECT 1
         FROM Subjects s
         LEFT JOIN faculty_subjects fs ON s.subject_id = fs.subject_id AND fs.faculty_id = ?
         WHERE s.subject_id = ? AND (s.faculty_id = ? OR fs.faculty_id = ?)
         LIMIT 1`,
        [user.user_id, subjectId, user.user_id, user.user_id]
    );

    if (assigned.length === 0) {
        return { allowed: false, status: 403, message: 'Forbidden: You are not assigned to this subject' };
    }
    return { allowed: true };
}

/**
 * Verifies that a faculty member (or HOD) owns or teaches the assignment's subject.
 */
async function verifyAssignmentAccess(user, assignmentId) {
    const [rows] = await db.execute(
        `SELECT a.assignment_id, a.subject_id, a.faculty_id, s.department
         FROM Assignments a
         JOIN Subjects s ON a.subject_id = s.subject_id
         WHERE a.assignment_id = ?`,
        [assignmentId]
    );
    if (rows.length === 0) {
        return { allowed: false, status: 404, message: 'Assignment not found' };
    }

    const assignment = rows[0];
    if (user.role === 'hod') {
        if ((assignment.department || 'IT') !== (user.department || 'IT')) {
            return { allowed: false, status: 403, message: 'Forbidden: Assignment belongs to another department' };
        }
        return { allowed: true, assignment };
    }
    if (Number(assignment.faculty_id) === Number(user.user_id)) {
        return { allowed: true, assignment };
    }

    const subjectCheck = await verifySubjectAccess(user, assignment.subject_id);
    if (!subjectCheck.allowed) {
        return { allowed: false, status: 403, message: 'Forbidden: You do not have access to this assignment' };
    }
    return { allowed: true, assignment };
}

/**
 * Ensures every student_id in studentIds is enrolled in subjectId.
 */
async function areStudentsEnrolled(subjectId, studentIds) {
    const normalized = studentIds.map(id => Number(id));
    if (normalized.length === 0 || normalized.some(id => !Number.isInteger(id) || id <= 0)) {
        return false;
    }

    const uniqueIds = [...new Set(normalized)];
    if (uniqueIds.length !== normalized.length) {
        return false;
    }

    const placeholders = uniqueIds.map(() => '?').join(',');
    const [rows] = await db.query(
        `SELECT COUNT(*) AS cnt
         FROM Enrollments e
         JOIN Users u ON e.student_id = u.user_id
         JOIN Subjects s ON e.subject_id = s.subject_id
         WHERE e.subject_id = ?
           AND e.student_id IN (${placeholders})
           AND u.role = 'student'
           AND u.academic_year = s.academic_year
           AND COALESCE(u.department, 'IT') = COALESCE(s.department, 'IT')`,
        [subjectId, ...uniqueIds]
    );
    return Number(rows[0].cnt) === uniqueIds.length;
}

module.exports = {
    verifySubjectAccess,
    verifyAssignmentAccess,
    areStudentsEnrolled
};
