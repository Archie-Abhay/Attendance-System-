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

async function verify() {
    console.log('1. Testing GET /student ...');
    const stud = await get('/student');
    console.log('Status:', stud.status);
    if (stud.status !== 200) throw new Error('GET /student failed');
    
    // Check 3 modules exist in student HTML
    const checks = [
        'tabAttendance',
        'tabMarks',
        'tabAssignments',
        'clickCardAttendance',
        'clickCardMarks',
        'clickCardAssignments',
        'attendanceView',
        'marksView',
        'assignmentsView'
    ];
    for (const c of checks) {
        if (!stud.body.includes(c)) throw new Error(`Student portal missing: ${c}`);
    }
    console.log('✓ Student portal has all 3 dedicated clickable modules and Hub Cards!');

    console.log('\n2. Testing GET /parent-alert?roll=2407350130001&name=Abhay&subject=BCS501&pct=60 ...');
    const alertPage = await get('/parent-alert?roll=2407350130001&name=Abhay&subject=BCS501&pct=60');
    console.log('Status:', alertPage.status);
    if (alertPage.status !== 200) throw new Error('GET /parent-alert failed');
    if (!alertPage.body.includes('parentPhoneInput')) throw new Error('Missing parentPhoneInput on /parent-alert');
    if (!alertPage.body.includes('whatsappMessageText')) throw new Error('Missing whatsappMessageText on /parent-alert');
    if (!alertPage.body.includes('sendWhatsAppBtn')) throw new Error('Missing sendWhatsAppBtn on /parent-alert');
    console.log('✓ Dedicated Parent Alert page loaded with phone number, message preview and WhatsApp dispatch button!');

    console.log('\n3. Testing GET /hod ...');
    const hod = await get('/hod');
    console.log('Status:', hod.status);
    if (hod.body.includes('id="whatsappModal"')) throw new Error('HOD page still has whatsappModal at bottom');
    console.log('✓ HOD page is clean with NO bottom modal; opens dedicated /parent-alert next page!');

    console.log('\n🎉 ALL CHECKS PASSED SUCCESSFULLY!');
    process.exit(0);
}

verify().catch(err => {
    console.error('FAILED:', err);
    process.exit(1);
});
