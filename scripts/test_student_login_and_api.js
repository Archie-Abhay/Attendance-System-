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

async function run() {
    try {
        console.log('1. Trying login with email: 2407350130001 (without domain):');
        const login1 = await post('/api/login', {
            email: '2407350130001',
            password: 'student123',
            role: 'student'
        });
        console.log('Login 1 status:', login1.status, login1.body);

        console.log('\n2. Trying login with email: 2407350130001@college.edu:');
        const login2 = await post('/api/login', {
            email: '2407350130001@college.edu',
            password: 'student123',
            role: 'student'
        });
        console.log('Login 2 status:', login2.status, login2.body ? login2.body.name : null);

        const token = login2.body.token;

        console.log('\n3. Testing GET /api/student/dashboard:');
        const dash = await get('/api/student/dashboard', token);
        console.log('Dashboard status:', dash.status);
        if (dash.status !== 200) {
            console.error('Dashboard error body:', dash.body);
        } else {
            console.log('Dashboard data keys:', Object.keys(dash.body));
            console.log('Dashboard subjects count:', dash.body.subjects ? dash.body.subjects.length : 0);
        }

        console.log('\n4. Testing GET /api/student/assignments:');
        const asgns = await get('/api/student/assignments', token);
        console.log('Assignments status:', asgns.status);
        if (asgns.status !== 200) {
            console.error('Assignments error body:', asgns.body);
        } else {
            console.log('Assignments count:', asgns.body.length);
            console.log('Assignments:', asgns.body.map(a => ({ id: a.assignment_id, title: a.title, code: a.course_code, status: a.submission_status })));
        }

    } catch (err) {
        console.error('Test run failed:', err);
    } finally {
        process.exit(0);
    }
}

run();
