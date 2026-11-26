const db = require('../config/db');

async function testTypes() {
    try {
        const [marksCols] = await db.execute('DESCRIBE Marks');
        console.log('Marks columns:', marksCols);

        const [subCols] = await db.execute('DESCRIBE Subjects');
        console.log('Subjects columns:', subCols.filter(c => c.Field.includes('max_')));

        const [studentMarks] = await db.execute(`
            SELECT 
                s.subject_id,
                s.course_code,
                s.subject_name,
                s.max_ct1,
                s.max_ct2,
                s.max_ta,
                m.ct1,
                m.ct2,
                m.ta
            FROM Subjects s
            JOIN Enrollments e ON s.subject_id = e.subject_id
            LEFT JOIN Marks m ON s.subject_id = m.subject_id AND m.student_id = 10
            WHERE e.student_id = 10
        `);
        console.log('Sample studentMarks:', studentMarks);
    } catch (err) {
        console.error(err);
    } finally {
        process.exit(0);
    }
}
testTypes();
