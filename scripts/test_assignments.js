const http = require('http');

function post(url, data, token) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const req = http.request({
            hostname: u.hostname,
            port: u.port,
            path: u.pathname,
            method: 'POST',
            headers
        }, res => {
            let body = '';
            res.on('data', c => body += c);
            res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(body) }));
        });
        req.on('error', reject);
        req.write(JSON.stringify(data));
        req.end();
    });
}

function get(url, token) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const headers = {};
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const req = http.request({
            hostname: u.hostname,
            port: u.port,
            path: u.pathname,
            method: 'GET',
            headers
        }, res => {
            let body = '';
            res.on('data', c => body += c);
            res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(body) }));
        });
        req.on('error', reject);
        req.end();
    });
}

(async () => {
    try {
        // 1. Faculty Login (Nakul Chahal)
        const facLogin = await post('http://localhost:3000/api/login', { email: 'nakul.chahal@college.edu', password: 'faculty123', role: 'faculty' });
        console.log('Faculty Login:', facLogin.status, facLogin.data.name);

        // 2. Create Future Assignment (Due in 5 days)
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 5);
        const futureAsgn = await post('http://localhost:3000/api/faculty/assignments', {
            subject_id: 3,
            title: 'Assignment 1: HTML5 & DOM Manipulation',
            description: 'Implement a responsive attendance dashboard using semantic HTML5 and vanilla JavaScript.',
            due_date: futureDate.toISOString().slice(0, 19).replace('T', ' '),
            file_name: 'Web_Tech_Assignment_1.pdf',
            file_data: Buffer.from('%PDF-1.4 Mock Question Paper Content for Web Technology Assignment 1').toString('base64')
        }, facLogin.data.token);
        console.log('Future Assignment Created:', futureAsgn.status, futureAsgn.data.message, 'Enrolled:', futureAsgn.data.enrolledCount);

        // 3. Create Overdue Assignment (Due 3 days ago)
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 3);
        const overdueAsgn = await post('http://localhost:3000/api/faculty/assignments', {
            subject_id: 3,
            title: 'Assignment 0: Course Prerequisites Quiz',
            description: 'Basic JavaScript fundamentals and HTTP protocol revision.',
            due_date: pastDate.toISOString().slice(0, 19).replace('T', ' '),
            file_name: 'Prerequisites_Quiz.pdf',
            file_data: Buffer.from('%PDF-1.4 Mock Question Paper Content for Assignment 0').toString('base64')
        }, facLogin.data.token);
        console.log('Overdue Assignment Created:', overdueAsgn.status, overdueAsgn.data.message);

        // 4. Student Login (Abhay)
        const stuLogin = await post('http://localhost:3000/api/login', { email: '2407350130001@college.edu', password: 'student123', role: 'student' });
        console.log('Student Login:', stuLogin.status, stuLogin.data.name);

        // 5. Student view assignments
        const stuAsgn = await get('http://localhost:3000/api/student/assignments', stuLogin.data.token);
        console.log('Student Assignments Count:', stuAsgn.data.length);
        stuAsgn.data.forEach(a => {
            console.log('-', a.title, '| Status:', a.submission_status, '| Overdue?:', a.isOverdue, '| Message:', a.timeMessage, '| File URL:', a.file_url);
        });

        // 6. Faculty marks student 10 as Submitted on Assignment 1
        const updateStatusRes = await post('http://localhost:3000/api/faculty/assignments/' + futureAsgn.data.assignment_id + '/status', {
            student_id: 10,
            status: 'Submitted',
            remarks: 'Code evaluated and approved'
        }, facLogin.data.token);
        console.log('Status Update Result:', updateStatusRes.data.message);

        // 7. Student checks again
        const stuAsgnAfter = await get('http://localhost:3000/api/student/assignments', stuLogin.data.token);
        const updatedOne = stuAsgnAfter.data.find(a => a.assignment_id === futureAsgn.data.assignment_id);
        console.log('Updated Student Status on Assignment 1:', updatedOne.submission_status, '|', updatedOne.timeMessage);

        process.exit(0);
    } catch (e) {
        console.error('Test error:', e);
        process.exit(1);
    }
})();
