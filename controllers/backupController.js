const db = require('../config/db');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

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
async function generateFullSnapshot() {
    const [users] = await db.query(
        `SELECT user_id, name, email, role, roll_number, department, class, semester, created_at FROM Users ORDER BY user_id`
    );
    const [subjects] = await db.query(`SELECT * FROM Subjects ORDER BY subject_id`);
    const [facultySubjects] = await db.query(`SELECT * FROM faculty_subjects ORDER BY id`);
    const [enrollments] = await db.query(`SELECT * FROM Enrollments ORDER BY enrollment_id`);
    const [attendance] = await db.query(`SELECT * FROM Attendance_Records ORDER BY record_id`);
    const [marks] = await db.query(`SELECT * FROM Marks ORDER BY mark_id`);
    const [assignments] = await db.query(`SELECT * FROM Assignments ORDER BY assignment_id`);
    const [submissions] = await db.query(`SELECT * FROM Assignment_Submissions ORDER BY submission_id`);

    const timestamp = new Date().toISOString();
    const payload = {
        system: 'CampusX Academic ERP',
        institution: 'Rajkiya Engineering College Bijnor',
        department: 'Information Technology',
        specification: 'UGC & NAAC Criterion 2.6.2 Compliance Archive',
        export_timestamp: timestamp,
        schema_version: '2.0.0',
        record_counts: {
            users: users.length,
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

/**
 * 1-Click Export Endpoint: Downloads JSON snapshot directly to client
 */
exports.exportBackup = async (req, res) => {
    try {
        const snapshot = await generateFullSnapshot();
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `CampusX_Compliance_Backup_${dateStr}_${Date.now()}.json`;

        // Save a copy locally in the backups folder
        try {
            const localFile = path.join(backupsDir, filename);
            fs.writeFileSync(localFile, JSON.stringify(snapshot, null, 2));
        } catch (localErr) {
            console.warn('Local backup file write warning:', localErr.message);
        }

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.send(JSON.stringify(snapshot, null, 2));
    } catch (err) {
        console.error('Backup export error:', err);
        return res.status(500).json({
            success: false,
            message: 'Unable to generate institutional backup: ' + err.message
        });
    }
};

/**
 * Automated Snapshot Routine (Can be triggered by scheduler or startup)
 */
exports.createAutomatedLocalBackup = async () => {
    try {
        const snapshot = await generateFullSnapshot();
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `daily_snapshot_${dateStr}.json`;
        const localFile = path.join(backupsDir, filename);

        fs.writeFileSync(localFile, JSON.stringify(snapshot, null, 2));
        console.log(`Automated snapshot created: backups/${filename}`);
        return { success: true, filename };
    } catch (err) {
        console.warn('Automated backup skipped:', err.message);
        return { success: false, error: err.message };
    }
};
