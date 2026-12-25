import http from 'k6/http';
import { check, sleep, group } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const STUDENT_EMAIL = __ENV.STUDENT_EMAIL || '2407350130001';
const STUDENT_PASSWORD = __ENV.STUDENT_PASSWORD || 'student123';
const FACULTY_EMAIL = __ENV.FACULTY_EMAIL || 'vivek.jaiswal@college.edu';
const FACULTY_PASSWORD = __ENV.FACULTY_PASSWORD || 'faculty123';
const HOD_EMAIL = __ENV.HOD_EMAIL || 'dave@college.edu';
const HOD_PASSWORD = __ENV.HOD_PASSWORD || 'hod123';

export const options = {
    scenarios: {
        student_morning_burst: {
            executor: 'ramping-vus',
            exec: 'studentFlow',
            startVUs: 0,
            stages: [
                { duration: '1m', target: 150 },
                { duration: '2m', target: 300 },
                { duration: '1m', target: 0 }
            ]
        },
        faculty_class_checks: {
            executor: 'constant-vus',
            exec: 'facultyFlow',
            vus: 20,
            duration: '4m'
        },
        hod_analytics_monitor: {
            executor: 'constant-vus',
            exec: 'hodFlow',
            vus: 3,
            duration: '4m'
        }
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<800']
    }
};

function login(email, password, role) {
    const res = http.post(
        `${BASE_URL}/api/login`,
        JSON.stringify({ email, password, role }),
        { headers: { 'Content-Type': 'application/json' } }
    );
    check(res, { 'login 200': (r) => r.status === 200 });
    return res.status === 200 ? res.json('token') : null;
}

export function studentFlow() {
    const token = login(STUDENT_EMAIL, STUDENT_PASSWORD, 'student');
    if (!token) { sleep(1); return; }
    const headers = { Authorization: `Bearer ${token}` };

    group('student_portal', () => {
        check(http.get(`${BASE_URL}/api/student/dashboard`, { headers }), { 'dash 200': (r) => r.status === 200 });
        sleep(0.5);
        check(http.get(`${BASE_URL}/api/student/register`, { headers }), { 'reg 200': (r) => r.status === 200 });
        sleep(0.5);
        check(http.get(`${BASE_URL}/api/student/marks`, { headers }), { 'marks 200': (r) => r.status === 200 });
        check(http.get(`${BASE_URL}/api/student/assignments`, { headers }), { 'asgn 200': (r) => r.status === 200 });
    });
    sleep(2);
}

export function facultyFlow() {
    const token = login(FACULTY_EMAIL, FACULTY_PASSWORD, 'faculty');
    if (!token) { sleep(1); return; }
    const headers = { Authorization: `Bearer ${token}` };

    const clsRes = http.get(`${BASE_URL}/api/faculty/classes`, { headers });
    check(clsRes, { 'classes 200': (r) => r.status === 200 });
    const classes = clsRes.status === 200 ? clsRes.json() : [];
    if (classes.length > 0) {
        const sid = classes[0].subject_id;
        check(http.get(`${BASE_URL}/api/faculty/classes/${sid}/students`, { headers }), { 'students 200': (r) => r.status === 200 });
        check(http.get(`${BASE_URL}/api/faculty/classes/${sid}/register`, { headers }), { 'reg 200': (r) => r.status === 200 });
        check(http.get(`${BASE_URL}/api/faculty/classes/${sid}/marks`, { headers }), { 'marks 200': (r) => r.status === 200 });
    }
    sleep(2);
}

export function hodFlow() {
    const token = login(HOD_EMAIL, HOD_PASSWORD, 'hod');
    if (!token) { sleep(2); return; }
    const headers = { Authorization: `Bearer ${token}` };

    check(http.get(`${BASE_URL}/api/hod/analytics`, { headers }), { 'hod analytics 200': (r) => r.status === 200 });
    check(http.get(`${BASE_URL}/api/hod/subjects`, { headers }), { 'hod subjects 200': (r) => r.status === 200 });
    sleep(3);
}
