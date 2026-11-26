const fs = require('fs');

const files = [
    { file: 'public/landing.html', name: 'Landing Page' },
    { file: 'public/departments.html', name: 'Departments Selection Page' },
    { file: 'public/coming-soon.html', name: 'Coming Soon Page' },
    { file: 'public/index.html', name: 'Login Page' },
    { file: 'public/student.html', name: 'Student Portal' },
    { file: 'public/faculty.html', name: 'Faculty Portal' },
    { file: 'public/hod.html', name: 'HOD Command Center' },
    { file: 'public/parent-alert.html', name: 'Parent Alert Page' }
];

const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

console.log('Testing all HTML files directly...\n');
let allOk = true;

for (const item of files) {
    if (!fs.existsSync(item.file)) {
        console.error(`FAIL: File ${item.file} does not exist`);
        allOk = false;
        continue;
    }

    const content = fs.readFileSync(item.file, 'utf8');
    const hasPrepaint = content.includes('campusx_theme');
    const hasStyle = content.includes('/css/style.css');
    const hasThemeToggle = content.includes('themeToggleBtn');
    const hasThemeJs = content.includes('/js/theme.js');
    const hasEmoji = emojiRegex.test(content);

    console.log(`[${item.name}] (${item.file})`);
    console.log(`  - File exists: YES`);
    console.log(`  - Pre-paint theme script: ${hasPrepaint ? 'PASS' : 'FAIL'}`);
    console.log(`  - Central style.css link: ${hasStyle ? 'PASS' : 'FAIL'}`);
    console.log(`  - Theme toggle button: ${hasThemeToggle ? 'PASS' : 'FAIL'}`);
    console.log(`  - Theme.js included: ${hasThemeJs ? 'PASS' : 'FAIL'}`);
    console.log(`  - Zero emojis: ${!hasEmoji ? 'PASS (0 emojis)' : 'FAIL (emojis detected!)'}`);

    if (!hasPrepaint || !hasStyle || !hasThemeToggle || !hasThemeJs || hasEmoji) {
        allOk = false;
    }
}

// Check that Quick demo access is removed from index.html
const indexHtml = fs.readFileSync('public/index.html', 'utf8');
const hasQuickDemo = indexHtml.includes('Quick demo access');
console.log(`\nCheck: Quick demo access removed from login page: ${!hasQuickDemo ? 'PASS' : 'FAIL'}`);
if (hasQuickDemo) allOk = false;

// Check that departments.html has all 3 branches
const deptHtml = fs.readFileSync('public/departments.html', 'utf8');
const hasCivil = deptHtml.includes('Civil Engineering');
const hasElectrical = deptHtml.includes('Electrical Engineering');
const hasIT = deptHtml.includes('Information Technology');
console.log(`Check: Departments page includes Civil Engineering: ${hasCivil ? 'PASS' : 'FAIL'}`);
console.log(`Check: Departments page includes Electrical Engineering: ${hasElectrical ? 'PASS' : 'FAIL'}`);
console.log(`Check: Departments page includes Information Technology: ${hasIT ? 'PASS' : 'FAIL'}`);
if (!hasCivil || !hasElectrical || !hasIT) allOk = false;

// Check that landing redirects to departments
const landingHtml = fs.readFileSync('public/landing.html', 'utf8');
const landingToDept = landingHtml.includes('/departments?institute=RECB');
console.log(`Check: College login redirects to departments: ${landingToDept ? 'PASS' : 'FAIL'}`);
if (!landingToDept) allOk = false;

// Check that coming soon page has coming soon text
const csHtml = fs.readFileSync('public/coming-soon.html', 'utf8');
const csHasText = csHtml.includes('Coming Soon');
console.log(`Check: Coming soon page has Coming Soon heading: ${csHasText ? 'PASS' : 'FAIL'}`);
if (!csHasText) allOk = false;

if (!allOk) {
    console.error('\nSome checks failed.');
    process.exit(1);
} else {
    console.log('\nAll 8 HTML pages and navigation flows passed all verifications successfully!');
}
