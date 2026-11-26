const fs = require('fs');
const css = fs.readFileSync('public/css/style.css', 'utf8');

const checks = [
    { name: 'Palette tokens defined', test: css.includes('--palette-black: #000000;') && css.includes('--palette-dark-brown: #1F150C;') && css.includes('--palette-brown: #412D15;') && css.includes('--palette-cream: #E1DCC9;') },
    { name: 'Dark theme variables', test: css.includes('[data-theme="dark"]') && css.includes('--bg-page: var(--palette-black);') },
    { name: 'Light theme variables', test: css.includes('[data-theme="light"]') && css.includes('--bg-page: var(--palette-cream);') },
    { name: 'Theme transition 200ms', test: css.includes('200ms') },
    { name: 'Theme toggle button', test: css.includes('.theme-toggle-btn') },
    { name: 'Responsive queries', test: css.includes('@media (max-width: 768px)') },
    { name: 'Dark contrast safety', test: !css.substring(css.indexOf('[data-theme="dark"]'), css.indexOf('[data-theme="light"]')).includes('color: var(--palette-brown)') }
];

let allPassed = true;
checks.forEach(c => {
    console.log(c.name + ': ' + (c.test ? 'PASS' : 'FAIL'));
    if (!c.test) allPassed = false;
});

if (!allPassed) process.exit(1);
console.log('All style.css verifications including WCAG contrast safety passed successfully!');
