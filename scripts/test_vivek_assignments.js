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

async function testVivek() {
    try {
        console.log('1. Logging in as Vivek Sir (vivek.jaiswal@college.edu):');
        const login = await post('/api/login', {
            email: 'vivek.jaiswal@college.edu',
            password: 'faculty123',
            role: 'faculty'
        });
        console.log('Vivek login status:', login.status, login.body ? login.body.name : null);

        const token = login.body.token;

        console.log('\n2. Testing GET /api/faculty/assignments:');
        const asgns = await get('/api/faculty/assignments', token);
        console.log('Faculty assignments status:', asgns.status);
        if (asgns.status === 200) {
            console.log('Vivek Sir assignments count:', asgns.body.length);
            console.log('Assignments:', asgns.body.map(a => ({ id: a.assignment_id, title: a.title, code: a.course_code, enrolled: a.total_students })));
        } else {
            console.error('Error:', asgns.body);
        }

    } catch (err) {
        console.error(err);
    } finally {
        process.exit(0);
    }
}

testVivek();
