function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('userName');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userRoll');
    localStorage.removeItem('userDept');
    localStorage.removeItem('userClass');
    window.location.href = '/login';
}

function checkAuth(requiredRole) {
    const token = localStorage.getItem('token');
    const userRole = localStorage.getItem('userRole');
    
    if (!token) {
        window.location.href = '/';
        return false;
    }

    if (requiredRole && userRole !== requiredRole) {
        window.location.href = '/';
        return false;
    }

    const nameElem = document.getElementById('welcomeName');
    if (nameElem) {
        nameElem.textContent = 'Welcome, ' + (localStorage.getItem('userName') || 'User');
    }
    return token;
}

async function fetchWithAuth(url, options = {}) {
    const token = localStorage.getItem('token');
    const headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token,
        ...(options.headers || {})
    };
    const response = await fetch(url, { ...options, headers });
    if (response.status === 401 || response.status === 403) {
        logout();
    }
    return response;
}

// Reset Password Logic
document.addEventListener('DOMContentLoaded', () => {
    const navActions = document.querySelector('.navbar-actions');
    if (navActions) {
        const resetBtn = document.createElement('button');
        resetBtn.className = 'btn btn-nav btn-sm';
        resetBtn.style.marginRight = '8px';
        resetBtn.textContent = 'Reset Password';
        resetBtn.onclick = openResetPasswordModal;
        
        const logoutBtn = navActions.querySelector('button');
        if (logoutBtn) {
            navActions.insertBefore(resetBtn, logoutBtn);
        } else {
            navActions.appendChild(resetBtn);
        }

        const modalHtml = `
        <div id="resetPasswordModal" style="display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 1000; align-items: center; justify-content: center; padding: 1rem;">
            <div style="background: white; border-radius: 8px; padding: 24px; width: 400px; max-width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
                <h2 style="font-size: 1.25rem; font-weight: bold; margin-bottom: 16px; color: black;">Reset Password</h2>
                <div id="resetPwdError" style="display: none; color: #dc2626; background: #fef2f2; border: 1px solid #fecaca; padding: 8px; border-radius: 4px; margin-bottom: 12px; font-size: 0.875rem;"></div>
                <div id="resetPwdSuccess" style="display: none; color: #16a34a; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 8px; border-radius: 4px; margin-bottom: 12px; font-size: 0.875rem;"></div>
                <div style="margin-bottom: 12px;">
                    <label class="form-label" style="margin-bottom: 4px; display: block;">Current Password</label>
                    <input type="password" id="resetCurrentPwd" class="form-control" style="width: 100%;">
                </div>
                <div style="margin-bottom: 12px;">
                    <label class="form-label" style="margin-bottom: 4px; display: block;">New Password</label>
                    <input type="password" id="resetNewPwd" class="form-control" style="width: 100%;">
                </div>
                <div style="margin-bottom: 16px;">
                    <label class="form-label" style="margin-bottom: 4px; display: block;">Confirm New Password</label>
                    <input type="password" id="resetConfirmPwd" class="form-control" style="width: 100%;">
                </div>
                <div style="display: flex; justify-content: flex-end; gap: 8px;">
                    <button onclick="closeResetPasswordModal()" style="padding: 6px 12px; border: 1px solid #ccc; border-radius: 4px; background: white; cursor: pointer;">Cancel</button>
                    <button onclick="submitResetPassword()" class="btn btn-primary" style="padding: 6px 12px;">Save</button>
                </div>
            </div>
        </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }
});

function openResetPasswordModal() {
    const modal = document.getElementById('resetPasswordModal');
    if (modal) {
        modal.style.display = 'flex';
        document.getElementById('resetCurrentPwd').value = '';
        document.getElementById('resetNewPwd').value = '';
        document.getElementById('resetConfirmPwd').value = '';
        document.getElementById('resetPwdError').style.display = 'none';
        document.getElementById('resetPwdSuccess').style.display = 'none';
    }
}

function closeResetPasswordModal() {
    const modal = document.getElementById('resetPasswordModal');
    if (modal) modal.style.display = 'none';
}

async function submitResetPassword() {
    const currentPassword = document.getElementById('resetCurrentPwd').value;
    const newPassword = document.getElementById('resetNewPwd').value;
    const confirmPassword = document.getElementById('resetConfirmPwd').value;
    const errorElem = document.getElementById('resetPwdError');
    const successElem = document.getElementById('resetPwdSuccess');

    errorElem.style.display = 'none';
    successElem.style.display = 'none';

    if (!currentPassword || !newPassword || !confirmPassword) {
        errorElem.textContent = 'All fields are required';
        errorElem.style.display = 'block';
        return;
    }
    
    if (newPassword !== confirmPassword) {
        errorElem.textContent = 'New passwords do not match';
        errorElem.style.display = 'block';
        return;
    }

    try {
        const res = await fetchWithAuth('/api/reset-password', {
            method: 'POST',
            body: JSON.stringify({ currentPassword, newPassword })
        });
        const data = await res.json();

        if (res.ok) {
            successElem.textContent = 'Password successfully updated!';
            successElem.style.display = 'block';
            setTimeout(closeResetPasswordModal, 1500);
        } else {
            errorElem.textContent = data.message || 'Failed to update password';
            errorElem.style.display = 'block';
        }
    } catch (err) {
        errorElem.textContent = 'Server connection error';
        errorElem.style.display = 'block';
    }
}
