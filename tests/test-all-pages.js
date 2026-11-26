const http = require('http');
const fs = require('fs');

const pages = [
    { url: 'http://127.0.0.1:3000/', name: 'Landing Page' },
    { url: 'http://127.0.0.1:3000/index.html', name: 'Login Page' },
    { url: 'http://127.0.0.1:3000/student.html', name: 'Student Portal' },
    { url: 'http://127.0.0.1:3000/faculty.html', name: 'Faculty Portal' },
    { url: 'http://127.0.0.1:3000/hod.html', name: 'HOD Command Center' },
    { url: 'http://127.0.0.1:3000/parent-alert.html', name: 'Parent Alert Page' }
];

const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

function fetchUrl(url) {
    return new Promise((resolve, reject) => {
        http.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        }).on('error', reject);
    });
}

async function runTests() {
    console.log('Testing all pages on http://127.0.0.1:3000...\n');
    let allOk = true;

    for (const page of pages) {
        try {
            const res = await fetchUrl(page.url);
            if (res.status !== 200) {
                console.error(`FAIL: ${page.name} returned status ${res.status}`);
                allOk = false;
                continue;
            }

            const body = res.body;
            const hasPrepaint = body.includes('localStorage.getItem(\'campusx_theme\')') || body.includes('campusx_theme');
            const hasStyle = body.includes('/css/style.css');
            const hasThemeToggle = body.includes('themeToggleBtn');
            const hasThemeJs = body.includes('/js/theme.js');
            const hasEmoji = emojiRegex.test(body);

            console.log(`[${page.name}]`);
            console.log(`  - Status 200: OK`);
            console.log(`  - Pre-paint theme script: ${hasPrepaint ? 'YES' : 'FAIL'}`);
            console.log(`  - Central style.css link: ${hasStyle ? 'YES' : 'FAIL'}`);
            console.log(`  - Theme toggle button: ${hasThemeToggle ? 'YES' : 'FAIL'}`);
            console.log(`  - Theme.js included: ${hasThemeJs ? 'YES' : 'FAIL'}`);
            console.log(`  - Zero emojis: ${!hasEmoji ? 'YES (0 emojis)' : 'FAIL (emojis detected!)'}`);

            if (!hasPrepaint || !hasStyle || !hasThemeToggle || !hasThemeJs || hasEmoji) {
                allOk = false;
            }
        } catch (err) {
            console.error(`ERROR fetching ${page.name}:`, err.message);
            allOk = false;
        }
    }

    if (!allOk) {
        console.error('\nSome page tests failed.');
        process.exit(1);
    } else {
        console.log('\nAll 6 pages passed all theme, styling, and emoji checks successfully!');
    }
}

runTests();
