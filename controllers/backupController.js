const db = require('../config/db');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { logAuditEvent } = require('../utils/auditLogger');

// Ensure local backups directory exists
const backupsDir = path.join(__dirname, '..', 'backups');
if (!fs.existsSync(backupsDir)) {
    try {
        fs.mkdirSync(backupsDir, { recursive: true });
    } catch (err) {
        console.warn('Could not create backups directory:', err.message);
    }
}

/**
 * Generates full institutional data snapshot
 */
async function generateFullSnapshot(dept = null) {
    const [users] = dept
        ? await db.query(
            `SELECT user_id, name, email, role, roll_number, department, class, semester, created_at
             FROM Users WHERE COALESCE(department, 'IT') = ? ORDER BY user_id`,
            [dept]
        )
        : await db.query(
            `SELECT user_id, name, email, role, roll_number, department, class, semester, created_at FROM Users ORDER BY user_id`
        );

    const [subjects] = dept
        ? await db.query(`SELECT * FROM Subjects WHERE department = ? ORDER BY subject_id`, [dept])
        : await db.query(`SELECT * FROM Subjects ORDER BY subject_id`);

    let studentProfiles = [];
    let facultySubjects = [];
    let enrollments = [];
    let attendance = [];
    let marks = [];
    let assignments = [];
    let submissions = [];

    if (!dept) {
        [studentProfiles] = await db.query(`SELECT * FROM Student_Profiles ORDER BY student_id`);
        [facultySubjects] = await db.query(`SELECT * FROM faculty_subjects ORDER BY id`);
        [enrollments] = await db.query(`SELECT * FROM Enrollments ORDER BY enrollment_id`);
        [attendance] = await db.query(`SELECT * FROM Attendance_Records ORDER BY record_id`);
        [marks] = await db.query(`SELECT * FROM Marks ORDER BY mark_id`);
        [assignments] = await db.query(`SELECT * FROM Assignments ORDER BY assignment_id`);
        [submissions] = await db.query(`SELECT * FROM Assignment_Submissions ORDER BY submission_id`);
    } else {
        const userIds = users.map(u => u.user_id);
        if (userIds.length > 0) {
            const uPh = userIds.map(() => '?').join(',');
            [studentProfiles] = await db.query(
                `SELECT * FROM Student_Profiles WHERE student_id IN (${uPh}) ORDER BY student_id`,
                userIds
            );
        }
        const subjectIds = subjects.map(s => s.subject_id);
        if (subjectIds.length > 0) {
            const sPh = subjectIds.map(() => '?').join(',');
            [facultySubjects] = await db.query(`SELECT * FROM faculty_subjects WHERE subject_id IN (${sPh}) ORDER BY id`, subjectIds);
            [enrollments] = await db.query(`SELECT * FROM Enrollments WHERE subject_id IN (${sPh}) ORDER BY enrollment_id`, subjectIds);
            [attendance] = await db.query(`SELECT * FROM Attendance_Records WHERE subject_id IN (${sPh}) ORDER BY record_id`, subjectIds);
            [marks] = await db.query(`SELECT * FROM Marks WHERE subject_id IN (${sPh}) ORDER BY mark_id`, subjectIds);
            [assignments] = await db.query(`SELECT * FROM Assignments WHERE subject_id IN (${sPh}) ORDER BY assignment_id`, subjectIds);
            const assignmentIds = assignments.map(a => a.assignment_id);
            if (assignmentIds.length > 0) {
                const aPh = assignmentIds.map(() => '?').join(',');
                [submissions] = await db.query(
                    `SELECT * FROM Assignment_Submissions WHERE assignment_id IN (${aPh}) ORDER BY submission_id`,
                    assignmentIds
                );
            }
        }
    }

    const timestamp = new Date().toISOString();
    const payload = {
        system: 'CampusX Academic ERP',
        institution: 'Rajkiya Engineering College Bijnor',
        department: dept || 'All Departments',
        specification: 'UGC & NAAC Criterion 2.6.2 Compliance Archive',
        export_timestamp: timestamp,
        schema_version: '2.1.0',
        record_counts: {
            users: users.length,
            student_profiles: studentProfiles.length,
            subjects: subjects.length,
            faculty_subjects: facultySubjects.length,
            enrollments: enrollments.length,
            attendance_records: attendance.length,
            internal_marks: marks.length,
            assignments: assignments.length,
            assignment_submissions: submissions.length
        },
        data: {
            users,
            student_profiles: studentProfiles,
            subjects,
            faculty_subjects: facultySubjects,
            enrollments,
            attendance_records: attendance,
            internal_marks: marks,
            assignments,
            assignment_submissions: submissions
        }
    };

    // Calculate SHA-256 integrity checksum
    const rawData = JSON.stringify(payload.data);
    payload.integrity_checksum = crypto.createHash('sha256').update(rawData).digest('hex');

    return payload;
}

function serializeSnapshot(snapshot) {
    const totalRows = snapshot.record_counts.attendance_records + snapshot.record_counts.enrollments;
    return totalRows > 5000 ? JSON.stringify(snapshot) : JSON.stringify(snapshot, null, 2);
}

/**
 * 1-Click Export Endpoint: Downloads JSON snapshot directly to client
 */
exports.exportBackup = async (req, res) => {
    try {
        const dept = req.user.department || 'IT';
        const snapshot = await generateFullSnapshot(dept);
        const jsonOutput = serializeSnapshot(snapshot);
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `CampusX_Compliance_Backup_${dept}_${dateStr}_${Date.now()}.json`;

        // Save a copy locally in the backups folder asynchronously
        try {
            const localFile = path.join(backupsDir, filename);
            await fs.promises.writeFile(localFile, jsonOutput);
        } catch (localErr) {
            console.warn('Local backup file write warning:', localErr.message);
        }

        logAuditEvent('BACKUP_EXPORTED', req, { filename, department: dept });
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.send(jsonOutput);
    } catch (err) {
        console.error('Backup export error:', err);
        return res.status(500).json({
            success: false,
            message: 'Unable to generate institutional backup. Please try again.'
        });
    }
};

/**
 * Automated Snapshot Routine (Can be triggered by scheduler or startup)
 */
exports.createAutomatedLocalBackup = async () => {
    try {
        const snapshot = await generateFullSnapshot(null);
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `daily_snapshot_${dateStr}.json`;
        const localFile = path.join(backupsDir, filename);

        await fs.promises.writeFile(localFile, serializeSnapshot(snapshot));
        console.log(`Automated snapshot created: backups/${filename}`);
        return { success: true, filename };
    } catch (err) {
        console.warn('Automated backup skipped:', err.message);
        return { success: false, error: err.message };
    }
};
