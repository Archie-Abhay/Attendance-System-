const db = require('../config/db');

const INDEXES = [
    { table: 'Users', name: 'idx_users_role_dept_roll', cols: '(role, department, roll_number)' },
    { table: 'Users', name: 'idx_users_roll', cols: '(roll_number)' },
    { table: 'Attendance_Records', name: 'idx_att_subject_date_student', cols: '(subject_id, date, student_id, status)' },
    { table: 'Assignments', name: 'idx_asgn_status_due', cols: '(status, due_date)' },
    { table: 'Assignments', name: 'idx_asgn_faculty_created', cols: '(faculty_id, created_at)' }
];

async function migrateIndexes() {
    for (const idx of INDEXES) {
        const [existing] = await db.query(
            `SHOW INDEX FROM \`${idx.table}\` WHERE Key_name = ?`,
            [idx.name]
        );
        if (existing.length > 0) {
            console.log(`[Skip] ${idx.table}.${idx.name} already exists`);
            continue;
        }
        await db.query(`CREATE INDEX \`${idx.name}\` ON \`${idx.table}\` ${idx.cols}`);
        console.log(`[Created] ${idx.table}.${idx.name}`);
    }
    process.exit(0);
}

migrateIndexes().catch(err => {
    console.error('Index migration failed:', err.message);
    process.exit(1);
});
