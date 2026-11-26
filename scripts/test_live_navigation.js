const http = require('http');

function get(path) {
    return new Promise((resolve, reject) => {
        http.get('http://localhost:3000' + path, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        }).on('error', reject);
    });
}

async function run() {
    try {
        console.log('Testing GET / ...');
        const loginPage = await get('/');
        console.log('GET / status:', loginPage.status);

        console.log('Testing GET /faculty ...');
        const facPage = await get('/faculty');
        console.log('GET /faculty status:', facPage.status);
        if (!facPage.body.includes('back-to-attendance-btn')) throw new Error('Missing back-to-attendance-btn in /faculty');
        if (!facPage.body.includes('backRegisterSelectBtn')) throw new Error('Missing backRegisterSelectBtn in /faculty');

        console.log('Testing GET /student ...');
        const studPage = await get('/student');
        console.log('GET /student status:', studPage.status);
        if (!studPage.body.includes('back-to-dash-btn')) throw new Error('Missing back-to-dash-btn in /student');

        console.log('Testing GET /hod ...');
        const hodPage = await get('/hod');
        console.log('GET /hod status:', hodPage.status);
        if (!hodPage.body.includes('backToAnalyticsBtn')) throw new Error('Missing backToAnalyticsBtn in /hod');

        console.log('ALL LIVE NAVIGATION ENDPOINTS VERIFIED SUCCESSFULLY!');
    } catch (err) {
        console.error('Test failed:', err);
        process.exit(1);
    }
}

run();
