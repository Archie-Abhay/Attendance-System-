const db = require('../config/db');

function deriveYearFromSemester(semester, className) {
    const sem = String(semester || '');
    const m = sem.match(/\d+/);
    if (m) {
        const semNum = parseInt(m[0], 10);
        if (semNum >= 1 && semNum <= 8) {
            return Math.ceil(semNum / 2);
        }
    }
    const cls = String(className || '');
    if (/\b1\b|-\s*1\b/.test(cls)) return 1;
    if (/\b2\b|-\s*2\b/.test(cls)) return 2;
    if (/\b3\b|-\s*3\b/.test(cls)) return 3;
    if (/\b4\b|-\s*4\b/.test(cls)) return 4;
    return 3; // Existing seed students belong to IT -3 / 5th Sem
}

function deriveYearFromSubjectCode(courseCode) {
    const code = String(courseCode || '').toUpperCase();
    // Standard AKTU patterns: BCS501 / BNC501 / BCS056 / BIT052
    if (/^(?:[A-Z]{2,4})0?([12])\d{2}$/.test(code)) return 1;
    if (/^(?:[A-Z]{2,4})0?([34])\d{2}$/.test(code)) return 2;
    if (/^(?:[A-Z]{2,4})0?([56])\d{2}$/.test(code)) return 3;
    if (/^(?:[A-Z]{2,4})0?([78])\d{2}$/.test(code)) return 4;
    return 3;
}

async function ensureIndex(table, indexName, createSql) {
    const [rows] = await db.query(`SHOW INDEX FROM \`${table}\` WHERE Key_name = ?`, [indexName]);
    if (rows.length > 0) {
        console.log(`[Skip] ${table}.${indexName} already exists`);
    } else {
        await db.query(createSql);
        console.log(`[Created] ${table}.${indexName}`);
    }
}

async function migrateAcademicYears() {
    // 1. Users.academic_year
    const [userCols] = await db.query("SHOW COLUMNS FROM Users LIKE 'academic_year'");
    if (userCols.length > 0) {
        console.log('[Skip] Users.academic_year already exists');
    } else {
        await db.query('ALTER TABLE Users ADD COLUMN academic_year TINYINT NULL AFTER semester');
        console.log('[Created] Users.academic_year');
    }

    // Backfill NULL student academic_year values safely
    const [studentsToBackfill] = await db.query(
        "SELECT user_id, semester, class FROM Users WHERE role = 'student' AND academic_year IS NULL"
    );
    for (const stu of studentsToBackfill) {
        const yr = deriveYearFromSemester(stu.semester, stu.class);
        await db.execute('UPDATE Users SET academic_year = ? WHERE user_id = ?', [yr, stu.user_id]);
    }
    console.log(`[Backfill] Updated ${studentsToBackfill.length} student row(s) missing academic_year.`);

    // 2. Subjects.academic_year & Subjects.semester
    const [subYearCols] = await db.query("SHOW COLUMNS FROM Subjects LIKE 'academic_year'");
    const createdSubYear = subYearCols.length === 0;
    if (!createdSubYear) {
        console.log('[Skip] Subjects.academic_year already exists');
    } else {
        await db.query('ALTER TABLE Subjects ADD COLUMN academic_year TINYINT NOT NULL DEFAULT 1 AFTER department');
        console.log('[Created] Subjects.academic_year');
    }

    const [subSemCols] = await db.query("SHOW COLUMNS FROM Subjects LIKE 'semester'");
    if (subSemCols.length > 0) {
        console.log('[Skip] Subjects.semester already exists');
    } else {
        await db.query('ALTER TABLE Subjects ADD COLUMN semester VARCHAR(20) DEFAULT NULL AFTER academic_year');
        console.log('[Created] Subjects.semester');
    }

    if (createdSubYear) {
        const [subs] = await db.query('SELECT subject_id, course_code, semester FROM Subjects');
        for (const s of subs) {
            const yr = deriveYearFromSubjectCode(s.course_code);
            const sem = s.semester || (yr === 3 ? '5th Sem' : null);
            await db.execute(
                'UPDATE Subjects SET academic_year = ?, semester = COALESCE(semester, ?) WHERE subject_id = ?',
                [yr, sem, s.subject_id]
            );
        }
        console.log(`[Backfill] Classified ${subs.length} existing subject(s) by academic year.`);
    }

    // 3. Composite indexes
    await ensureIndex(
        'Users',
        'idx_users_role_dept_year_roll',
        'CREATE INDEX idx_users_role_dept_year_roll ON Users (role, department, academic_year, roll_number)'
    );
    await ensureIndex(
        'Subjects',
        'idx_subjects_dept_year',
        'CREATE INDEX idx_subjects_dept_year ON Subjects (department, academic_year)'
    );

    await db.end();
}

migrateAcademicYears().catch(async (err) => {
    console.error('Academic year migration failed:', err.message);
    try { await db.end(); } catch (_) {}
    process.exit(1);
});
