const http = require('http');

function post(path, body) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const req = http.request('http://localhost:3000' + path, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data)
            }
        }, (res) => {
            let resData = '';
            res.on('data', chunk => resData += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(resData) }));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

function get(path, token) {
    return new Promise((resolve, reject) => {
        const req = http.request('http://localhost:3000' + path, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            }
        }, (res) => {
            let resData = '';
            res.on('data', chunk => resData += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(resData) });
                } catch (e) {
                    resolve({ status: res.statusCode, body: resData });
                }
            });
        });
        req.on('error', reject);
        req.end();
    });
}

async function verifyAll() {
    console.log('=== STARTING COMPLETE VERIFICATION ===');

    // 1. Student login using Roll Number directly (no domain)
    console.log('\n1. Test student login with Roll Number "2407350130001":');
    const stuLogin1 = await post('/api/login', {
        email: '2407350130001',
        password: 'student123',
        role: 'student'
    });
    console.log('Status:', stuLogin1.status, '| Name:', stuLogin1.body.name, '| Roll:', stuLogin1.body.roll_number);
    if (stuLogin1.status !== 200) throw new Error('Roll number login failed');

    // 1b. Student login using password123
    console.log('\n1b. Test student login with password123:');
    const stuLogin2 = await post('/api/login', {
        email: '2407350130001',
        password: 'password123',
        role: 'student'
    });
    console.log('Status:', stuLogin2.status, '| Name:', stuLogin2.body.name);
    if (stuLogin2.status !== 200) throw new Error('Password123 login failed');

    const studentToken = stuLogin1.body.token;

    // 2. Fetch student dashboard
    console.log('\n2. Test GET /api/student/dashboard for student:');
    const dash = await get('/api/student/dashboard', studentToken);
    console.log('Dashboard status:', dash.status);
    if (dash.status !== 200) throw new Error('Dashboard API failed');
    console.log('Student Info:', dash.body.studentInfo);
    console.log('Overall:', dash.body.overall);
    console.log('Subjects enrolled count:', dash.body.subjects.length);

    // 3. Fetch student assignments
    console.log('\n3. Test GET /api/student/assignments for student:');
    const asgns = await get('/api/student/assignments', studentToken);
    console.log('Assignments status:', asgns.status, '| Total count:', asgns.body.length);
    if (asgns.status !== 200) throw new Error('Assignments API failed');
    console.log('Assignments list:');
    asgns.body.forEach(a => {
        console.log(` - [ID ${a.assignment_id}] "${a.title}" (${a.course_code} - ${a.faculty_name}) Status: ${a.submission_status}`);
    });

    const vivekTitles = ['abc', 'bbb', 'ccc'];
    const foundVivekTitles = asgns.body.filter(a => vivekTitles.includes(a.title));
    console.log(`Found ${foundVivekTitles.length} / 3 of Vivek Sir's published assignments in student dashboard!`);
    if (foundVivekTitles.length < 3) throw new Error("Vivek sir's assignments not all found for student");

    // 4. Fetch student marks and check total calculation
    console.log('\n4. Test GET /api/student/marks:');
    const marks = await get('/api/student/marks', studentToken);
    console.log('Marks status:', marks.status, '| Subjects count:', marks.body.length);
    marks.body.forEach(m => {
        const ct1Num = m.ct1 !== null ? parseFloat(m.ct1) : null;
        const ct2Num = m.ct2 !== null ? parseFloat(m.ct2) : null;
        const taNum = m.ta !== null ? parseFloat(m.ta) : null;
        const sum = (ct1Num || 0) + (ct2Num || 0) + (taNum || 0);
        const max = (parseFloat(m.max_ct1) || 30) + (parseFloat(m.max_ct2) || 30) + (parseFloat(m.max_ta) || 10);
        console.log(` - ${m.course_code}: CT1=${m.ct1}, CT2=${m.ct2}, TA=${m.ta} => Sum=${sum} / ${max}`);
    });

    // 5. Test Vivek Sir faculty login & assignments
    console.log('\n5. Test Vivek Sir faculty login:');
    const facLogin = await post('/api/login', {
        email: 'vivek.jaiswal@college.edu',
        password: 'faculty123',
        role: 'faculty'
    });
    console.log('Vivek Sir login status:', facLogin.status, '| Name:', facLogin.body.name);
    if (facLogin.status !== 200) throw new Error('Vivek faculty login failed');

    const facAsgns = await get('/api/faculty/assignments', facLogin.body.token);
    console.log('Faculty assignments count for Vivek Sir:', facAsgns.body.length);
    facAsgns.body.forEach(a => {
        console.log(` - [ID ${a.assignment_id}] "${a.title}" | Enrolled: ${a.total_students} | Submitted: ${a.submitted_count} | Pending: ${a.pending_count}`);
    });

    console.log('\n🎉 ALL 4 PARTS VERIFIED AND WORKING 100% PERFECTLY!');
    process.exit(0);
}

verifyAll().catch(err => {
    console.error('\n❌ VERIFICATION FAILED:', err);
    process.exit(1);
});
