/**
 * Transactional Bulk Student & Enrollment CSV Importer for CampusX ERP.
 *
 * Usage:
 *   node scripts/import_students_csv.js <path-to-students.csv> [--dry-run] [--out backups/creds.csv]
 *
 * Expected CSV header columns (case-insensitive):
 *   roll_number,name,email,department,class,semester
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('../config/db');

function parseCsvLine(line) {
    const fields = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            fields.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    fields.push(current.trim());
    return fields;
}

function parseStudentsCsv(content) {
    const lines = content
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter(l => l.trim().length > 0);

    if (lines.length < 2) {
        throw new Error('CSV must contain a header row and at least one student row.');
    }

    const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
    const required = ['roll_number', 'name', 'email', 'department', 'class', 'semester'];
    for (const col of required) {
        if (!headers.includes(col)) {
            throw new Error(`Missing required CSV column: ${col}`);
        }
    }

    const idx = Object.fromEntries(headers.map((h, i) => [h, i]));
    const rows = [];
    const seenRolls = new Set();
    const seenEmails = new Set();

    for (let lineNum = 2; lineNum <= lines.length; lineNum++) {
        const vals = parseCsvLine(lines[lineNum - 1]);
        const roll_number = (vals[idx.roll_number] || '').trim();
        const name = (vals[idx.name] || '').trim();
        const email = (vals[idx.email] || '').trim().toLowerCase();
        const department = (vals[idx.department] || 'IT').trim().toUpperCase();
        const cls = (vals[idx.class] || '').trim();
        const semester = (vals[idx.semester] || '').trim();

        if (!roll_number || !name || !email) {
            throw new Error(`Row ${lineNum}: roll_number, name, and email are required.`);
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new Error(`Row ${lineNum}: invalid email "${email}".`);
        }
        if (seenRolls.has(roll_number) || seenEmails.has(email)) {
            throw new Error(`Row ${lineNum}: duplicate roll_number or email in CSV.`);
        }
        seenRolls.add(roll_number);
        seenEmails.add(email);
        rows.push({ roll_number, name, email, department, class: cls || null, semester: semester || null });
    }

    return rows;
}

function generateTempPassword() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const bytes = crypto.randomBytes(12);
    return Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
}

function escapeCsvCell(val) {
    const s = String(val == null ? '' : val);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function runImport() {
    const args = process.argv.slice(2);
    const csvArg = args.find(a => !a.startsWith('--'));
    const dryRun = args.includes('--dry-run');
    const outIdx = args.indexOf('--out');
    const customOut = outIdx !== -1 ? args[outIdx + 1] : null;

    if (!csvArg) {
        console.error('Usage: node scripts/import_students_csv.js <path-to-csv> [--dry-run] [--out <file.csv>]');
        process.exit(1);
    }

    const csvPath = path.resolve(csvArg);
    if (!fs.existsSync(csvPath)) {
        console.error('CSV file not found:', csvPath);
        process.exit(1);
    }

    const students = parseStudentsCsv(fs.readFileSync(csvPath, 'utf8'));
    console.log(`Parsed ${students.length} valid student row(s) from ${path.basename(csvPath)}.`);

    if (dryRun) {
        console.log('[DRY RUN] Validation succeeded. Zero database writes performed.');
        await db.end();
        return;
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const [subjects] = await connection.query('SELECT subject_id, department FROM Subjects');
        const subjectsByDept = new Map();
        for (const s of subjects) {
            const d = (s.department || 'IT').toUpperCase();
            if (!subjectsByDept.has(d)) subjectsByDept.set(d, []);
            subjectsByDept.get(d).push(s.subject_id);
        }

        const credentialLines = ['roll_number,name,email,department,temp_password'];
        let createdOrUpdated = 0;

        for (const stu of students) {
            const tempPwd = generateTempPassword();
            const hash = await bcrypt.hash(tempPwd, 10);

            await connection.execute(
                `INSERT INTO Users (name, email, password_hash, role, roll_number, department, class, semester, must_change_password, token_version)
                 VALUES (?, ?, ?, 'student', ?, ?, ?, ?, 1, 1)
                 ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    department = VALUES(department),
                    class = VALUES(class),
                    semester = VALUES(semester)`,
                [stu.name, stu.email, hash, stu.roll_number, stu.department, stu.class, stu.semester]
            );
            createdOrUpdated++;
            credentialLines.push([
                stu.roll_number,
                stu.name,
                stu.email,
                stu.department,
                tempPwd
            ].map(escapeCsvCell).join(','));
        }

        const rolls = students.map(s => s.roll_number);
        const placeholders = rolls.map(() => '?').join(',');
        const [dbStudents] = await connection.query(
            `SELECT user_id, department FROM Users WHERE roll_number IN (${placeholders}) AND role = 'student'`,
            rolls
        );

        const enrollmentValues = [];
        for (const u of dbStudents) {
            const deptSubjects = subjectsByDept.get((u.department || 'IT').toUpperCase()) || [];
            for (const sid of deptSubjects) {
                enrollmentValues.push([u.user_id, sid]);
            }
        }

        if (enrollmentValues.length > 0) {
            await connection.query(
                'INSERT IGNORE INTO Enrollments (student_id, subject_id) VALUES ?',
                [enrollmentValues]
            );
        }

        await connection.commit();

        const outPath = customOut
            ? path.resolve(customOut)
            : path.join(__dirname, '..', 'backups', `imported_credentials_${Date.now()}.csv`);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, credentialLines.join('\n'));

        console.log(`Imported/updated ${createdOrUpdated} students and ensured ${enrollmentValues.length} subject enrollments.`);
        console.log(`Temporary credentials saved privately to: ${outPath}`);
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
        await db.end();
    }
}

runImport().catch(async (err) => {
    console.error('Import failed:', err.message);
    try { await db.end(); } catch (_) {}
    process.exit(1);
});
