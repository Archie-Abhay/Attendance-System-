// Check for active institute session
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
});

function quickFill(role, identifier, password) {
    document.getElementById('role').value = role;
    document.getElementById('email').value = identifier;
    document.getElementById('password').value = password;
}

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
    const errorMsg = document.getElementById('errorMsg');

    errorMsg.classList.add('hidden');

    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, role })
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('userName', data.name);
            localStorage.setItem('userRole', data.role);
            if (data.roll_number) localStorage.setItem('userRoll', data.roll_number);
            if (data.department) localStorage.setItem('userDept', data.department);
            if (data.class) localStorage.setItem('userClass', data.class);
            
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
