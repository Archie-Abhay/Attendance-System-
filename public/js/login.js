const DEPT_NAMES = {
    IT: 'Information Technology',
    CE: 'Civil Engineering',
    EE: 'Electrical Engineering'
};

function updateLoginContextUi() {
    const roleSelect = document.getElementById('role');
    const yearGroup = document.getElementById('yearGroup');
    const yearSelect = document.getElementById('academicYear');
    const yearLabel = document.getElementById('yearSelectLabel');
    const deptBadge = document.getElementById('deptContextBadge');
    const resetWrapper = document.getElementById('requestResetWrapper');
    const resetMsg = document.getElementById('resetRequestMsg');

    const urlParams = new URLSearchParams(window.location.search);
    const deptCode = (urlParams.get('dept') || 'IT').toUpperCase();
    const deptName = DEPT_NAMES[deptCode] || deptCode;

    if (roleSelect && yearGroup) {
        if (roleSelect.value === 'student') {
            yearGroup.style.display = 'block';
            if (yearSelect) yearSelect.required = true;
            if (yearLabel) yearLabel.textContent = 'Academic year';
        } else {
            yearGroup.style.display = 'none';
            if (yearSelect) yearSelect.required = false;
        }
    }

    if (resetWrapper && roleSelect) {
        resetWrapper.style.display = (roleSelect.value === 'student' || roleSelect.value === 'faculty') ? 'block' : 'none';
    }
    if (resetMsg) {
        resetMsg.classList.add('hidden');
        resetMsg.textContent = '';
    }

    if (deptBadge) {
        const yearVal = yearSelect ? yearSelect.value : '';
        if (roleSelect && roleSelect.value === 'hod') {
            deptBadge.textContent = `Department of ${deptName} • HOD Access`;
        } else if (roleSelect && roleSelect.value === 'faculty') {
            deptBadge.textContent = `Department of ${deptName} • Faculty Access`;
        } else if (yearVal) {
            deptBadge.textContent = `Department of ${deptName} • Year ${yearVal}`;
        } else {
            deptBadge.textContent = `Department of ${deptName}`;
        }
    }
}

// Check for active institute session and URL pre-selections
window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const instCode = urlParams.get('institute');
    const storedInst = sessionStorage.getItem('campusx_institute');

    if (instCode === 'RECB' || storedInst) {
        const banner = document.getElementById('instBanner');
        const tag = document.getElementById('instSessionTag');
        if (banner) banner.classList.remove('hidden');
        if (tag) tag.classList.remove('hidden');
    }

    const roleSelect = document.getElementById('role');
    const yearSelect = document.getElementById('academicYear');
    const urlRole = (urlParams.get('role') || '').toLowerCase();
    const urlYear = urlParams.get('year') || '';

    if (roleSelect && ['student', 'faculty', 'hod'].includes(urlRole)) {
        roleSelect.value = urlRole;
    }
    if (yearSelect && ['1', '2', '3', '4'].includes(urlYear)) {
        yearSelect.value = urlYear;
    }

    // Avoid duplicate role choices depending on entry path from departments modal
    if (roleSelect) {
        if (urlRole === 'hod') {
            Array.from(roleSelect.options).forEach(opt => {
                if (opt.value !== 'hod') opt.remove();
            });
            roleSelect.value = 'hod';
        } else if (urlRole === 'faculty') {
            Array.from(roleSelect.options).forEach(opt => {
                if (opt.value !== 'faculty') opt.remove();
            });
            roleSelect.value = 'faculty';
        } else if (['1', '2', '3', '4'].includes(urlYear)) {
            Array.from(roleSelect.options).forEach(opt => {
                if (opt.value !== 'student') opt.remove();
            });
            roleSelect.value = 'student';
        }
    }

    if (roleSelect) roleSelect.addEventListener('change', updateLoginContextUi);
    if (yearSelect) yearSelect.addEventListener('change', updateLoginContextUi);
    updateLoginContextUi();
});

// Password visibility toggle
const togglePasswordBtn = document.getElementById('togglePasswordBtn');
if (togglePasswordBtn) {
    togglePasswordBtn.addEventListener('click', () => {
        const passwordInput = document.getElementById('password');
        const eyeIcon = document.getElementById('eyeIcon');
        const eyeSlashIcon = document.getElementById('eyeSlashIcon');
        
        if (passwordInput.type === 'password') {
            passwordInput.type = 'text';
            eyeIcon.classList.add('hidden');
            eyeSlashIcon.classList.remove('hidden');
            togglePasswordBtn.setAttribute('title', 'Hide password');
        } else {
            passwordInput.type = 'password';
            eyeIcon.classList.remove('hidden');
            eyeSlashIcon.classList.add('hidden');
            togglePasswordBtn.setAttribute('title', 'Show password');
        }
    });
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value.trim();
    const role = document.getElementById('role').value;
    const yearElem = document.getElementById('academicYear');
    const selectedYear = (role === 'student' && yearElem && yearElem.value) ? yearElem.value : '';
    const errorMsg = document.getElementById('errorMsg');

    errorMsg.classList.add('hidden');
    if (role === 'student' && !selectedYear) {
        errorMsg.textContent = 'Please select your academic year (1st to 4th Year).';
        errorMsg.classList.remove('hidden');
        return;
    }

    try {
        const payload = { email, password, role };
        if (selectedYear) payload.academic_year = Number(selectedYear);

        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('userName', data.name);
            localStorage.setItem('userRole', data.role);
            if (data.roll_number) localStorage.setItem('userRoll', data.roll_number);
            else localStorage.removeItem('userRoll');
            if (data.department) localStorage.setItem('userDept', data.department);
            else localStorage.removeItem('userDept');
            if (data.class) localStorage.setItem('userClass', data.class);
            else localStorage.removeItem('userClass');
            const effectiveYear = data.academic_year || selectedYear || '';
            if (effectiveYear) localStorage.setItem('userYear', String(effectiveYear));
            else localStorage.removeItem('userYear');
            if (data.must_change_password) localStorage.setItem('mustChangePassword', '1');
            else localStorage.removeItem('mustChangePassword');
            
            if (data.role === 'student') window.location.href = '/student';
            else if (data.role === 'faculty') window.location.href = '/faculty';
            else if (data.role === 'hod') window.location.href = '/hod';
        } else {
            errorMsg.textContent = data.message || 'Login failed. Please verify credentials.';
            errorMsg.classList.remove('hidden');
        }
    } catch (err) {
        errorMsg.textContent = 'Server connection error. Please try again.';
        errorMsg.classList.remove('hidden');
    }
});

// Open dedicated Password Reset Request page (Student & Faculty only)
const requestResetBtn = document.getElementById('requestResetBtn');
if (requestResetBtn) {
    requestResetBtn.addEventListener('click', () => {
        const emailInput = document.getElementById('email');
        const roleSelect = document.getElementById('role');
        const yearSelect = document.getElementById('academicYear');
        const curParams = new URLSearchParams(window.location.search);

        const role = roleSelect ? roleSelect.value : 'student';
        if (!['student', 'faculty'].includes(role)) return;

        const nextParams = new URLSearchParams();
        const dept = curParams.get('dept');
        if (dept) nextParams.set('dept', dept);
        nextParams.set('role', role);
        const year = (yearSelect && yearSelect.value) || curParams.get('year') || '';
        if (year) nextParams.set('year', year);
        const identifier = emailInput ? emailInput.value.trim() : '';
        if (identifier) nextParams.set('identifier', identifier);

        window.location.href = `/reset-request?${nextParams.toString()}`;
    });
}
