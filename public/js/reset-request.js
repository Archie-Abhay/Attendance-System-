const DEPT_NAMES = {
    IT: 'Information Technology',
    CE: 'Civil Engineering',
    EE: 'Electrical Engineering'
};

window.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const deptCode = (params.get('dept') || 'IT').toUpperCase();
    const roleParam = (params.get('role') || '').toLowerCase();
    const yearParam = params.get('year') || '';
    const identifierParam = params.get('identifier') || '';

    const deptBadge = document.getElementById('resetDeptBadge');
    if (deptBadge) {
        const deptName = DEPT_NAMES[deptCode] || deptCode;
        deptBadge.textContent = `Department of ${deptName} • Consent Reset`;
    }

    const roleSelect = document.getElementById('reqRole');
    if (roleSelect && ['student', 'faculty'].includes(roleParam)) {
        roleSelect.value = roleParam;
    }

    const identifierInput = document.getElementById('reqIdentifier');
    if (identifierInput && identifierParam) {
        identifierInput.value = identifierParam;
    }

    const loginBackParams = new URLSearchParams();
    if (deptCode) loginBackParams.set('dept', deptCode);
    if (['student', 'faculty'].includes(roleParam)) loginBackParams.set('role', roleParam);
    if (['1', '2', '3', '4'].includes(yearParam)) loginBackParams.set('year', yearParam);
    const loginBackHref = loginBackParams.toString() ? `/login?${loginBackParams.toString()}` : '/login';

    const backTop = document.getElementById('backToLoginLink');
    const backBottom = document.getElementById('bottomBackToLoginBtn');
    if (backTop) backTop.href = loginBackHref;
    if (backBottom) backBottom.href = loginBackHref;
});

const resetRequestForm = document.getElementById('resetRequestForm');
if (resetRequestForm) {
    resetRequestForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const role = document.getElementById('reqRole').value;
        const identifier = document.getElementById('reqIdentifier').value.trim();
        const deliveryEmail = document.getElementById('reqDeliveryEmail').value.trim();
        const submitBtn = document.getElementById('submitResetRequestBtn');
        const successBox = document.getElementById('reqSuccessBox');
        const errorBox = document.getElementById('reqErrorBox');

        if (successBox) successBox.classList.add('hidden');
        if (errorBox) errorBox.classList.add('hidden');

        if (!identifier || !deliveryEmail) {
            if (errorBox) {
                errorBox.textContent = 'Please fill both your Roll Number / College Email and the email address to receive the new password.';
                errorBox.classList.remove('hidden');
            }
            return;
        }

        const origText = submitBtn.textContent;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting request...';

        try {
            const res = await fetch('/api/request-password-reset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    identifier,
                    role,
                    delivery_email: deliveryEmail
                })
            });
            const data = await res.json();

            if (res.ok) {
                if (successBox) {
                    successBox.textContent = data.message || `Password reset request submitted to HOD. Temporary password will be shared to ${deliveryEmail}.`;
                    successBox.classList.remove('hidden');
                }
            } else {
                if (errorBox) {
                    errorBox.textContent = data.message || 'Unable to submit reset request. Please check your details.';
                    errorBox.classList.remove('hidden');
                }
            }
        } catch (err) {
            if (errorBox) {
                errorBox.textContent = 'Server connection error. Please try again.';
                errorBox.classList.remove('hidden');
            }
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = origText;
        }
    });
}
