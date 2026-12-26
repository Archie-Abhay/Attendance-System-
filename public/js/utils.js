function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeUrl(url) {
    if (!url || typeof url !== 'string') return '#';
    const trimmed = url.trim();
    if (trimmed.startsWith('/')) return trimmed;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch (e) { }
    return '#';
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('userName');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userRoll');
    localStorage.removeItem('userDept');
    localStorage.removeItem('userClass');
    localStorage.removeItem('userYear');
    localStorage.removeItem('mustChangePassword');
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
    if (response.status === 401 || (response.status === 403 && !token)) {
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

        const eyeOpenSvg = `<svg class="pwd-eye-open" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>`;
        const eyeSlashSvg = `<svg class="pwd-eye-slash hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" /></svg>`;
        const pwdFieldHtml = (id, label, mb = 12) => `
            <div style="margin-bottom: ${mb}px;">
                <label class="form-label" for="${id}" style="margin-bottom: 4px; display: block;">${label}</label>
                <div class="password-toggle-wrapper">
                    <input type="password" id="${id}" class="form-control" style="width: 100%;">
                    <button type="button" class="password-toggle-btn pwd-modal-toggle" data-target="${id}" aria-label="Show or hide ${label.toLowerCase()}" title="Show or hide password">
                        ${eyeOpenSvg}${eyeSlashSvg}
                    </button>
                </div>
            </div>
        `;

        const modalHtml = `
        <div id="resetPasswordModal" style="display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 1000; align-items: center; justify-content: center; padding: 1rem;">
            <div class="card" style="background: var(--bg-surface); border: 1px solid var(--border-main); border-radius: var(--radius-lg); padding: 24px; width: 400px; max-width: 100%; box-shadow: 0 10px 25px rgba(0,0,0,0.35);">
                <h2 class="text-primary" style="font-size: 1.25rem; font-weight: bold; margin-bottom: 8px;">Reset Password</h2>
                <p id="forceResetNotice" style="display: none; color: #92400e; background: #fef3c7; border: 1px solid #fde68a; padding: 8px; border-radius: 4px; margin-bottom: 12px; font-size: 0.8rem;">Temporary password detected. Please set your new personal password to continue.</p>
                <div id="resetPwdError" style="display: none; color: #dc2626; background: #fef2f2; border: 1px solid #fecaca; padding: 8px; border-radius: 4px; margin-bottom: 12px; font-size: 0.875rem;"></div>
                <div id="resetPwdSuccess" style="display: none; color: #16a34a; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 8px; border-radius: 4px; margin-bottom: 12px; font-size: 0.875rem;"></div>
                ${pwdFieldHtml('resetCurrentPwd', 'Current Password')}
                ${pwdFieldHtml('resetNewPwd', 'New Password')}
                ${pwdFieldHtml('resetConfirmPwd', 'Confirm New Password', 16)}
                <div style="display: flex; justify-content: flex-end; gap: 8px;">
                    <button type="button" id="cancelResetPwdBtn" onclick="closeResetPasswordModal()" class="btn btn-secondary btn-sm">Cancel</button>
                    <button type="button" onclick="submitResetPassword()" class="btn btn-primary btn-sm">Save</button>
                </div>
            </div>
        </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        document.querySelectorAll('.pwd-modal-toggle').forEach(btn => {
            btn.addEventListener('click', () => {
                const input = document.getElementById(btn.dataset.target);
                if (!input) return;
                const show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                const openIcon = btn.querySelector('.pwd-eye-open');
                const slashIcon = btn.querySelector('.pwd-eye-slash');
                if (openIcon) openIcon.classList.toggle('hidden', show);
                if (slashIcon) slashIcon.classList.toggle('hidden', !show);
                btn.setAttribute('title', show ? 'Hide password' : 'Show password');
            });
        });

        if (localStorage.getItem('mustChangePassword') === '1') {
            openResetPasswordModal(true);
        }
    }

    initPortalSidebar();
    renderFeedbackSection();
});

function initPortalSidebar() {
    const sidebar = document.getElementById('portalSidebar');
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (!sidebar) return;

    function setOpen(open) {
        sidebar.classList.toggle('open', open);
        if (backdrop) backdrop.classList.toggle('open', open);
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            setOpen(!sidebar.classList.contains('open'));
        });
    }
    if (backdrop) {
        backdrop.addEventListener('click', () => setOpen(false));
    }
    sidebar.querySelectorAll('.sidebar-item').forEach(btn => {
        btn.addEventListener('click', () => {
            if (window.innerWidth < 960) setOpen(false);
        });
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar.classList.contains('open')) setOpen(false);
    });
}

function getFeedbackDefaults() {
    const role = (localStorage.getItem('userRole') || '').toLowerCase();
    const name = localStorage.getItem('userName') || 'User';
    const dept = localStorage.getItem('userDept') || 'IT';
    const roll = localStorage.getItem('userRoll');
    const roleLabel = role === 'hod' ? 'HOD' : (role === 'faculty' ? 'Faculty' : 'Student');

    const subject = `CampusX Feedback (${roleLabel} - ${name})`;
    const bodyLines = [
        'Hello,',
        '',
        'Here is my feedback regarding CampusX:',
        '',
        '--- User Details ---',
        `Role: ${roleLabel}`,
        `Name: ${name}`,
        `Department: ${dept}`
    ];
    if (role === 'student' && roll) bodyLines.push(`Roll Number: ${roll}`);

    return {
        to: 'abhay27.other@gmail.com',
        subject,
        body: bodyLines.join('\n')
    };
}

function buildFeedbackUrls(subject, body) {
    const to = 'abhay27.other@gmail.com';
    return {
        mailtoHref: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
        gmailHref: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    };
}

function openFeedbackModal() {
    const defaults = getFeedbackDefaults();
    let modal = document.getElementById('campusxFeedbackModal');
    if (!modal) {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = `
            <div id="campusxFeedbackModal" style="display: none; position: fixed; inset: 0; background: rgba(0, 0, 0, 0.6); z-index: 1100; align-items: center; justify-content: center; padding: 1rem;">
                <div class="card" style="width: 100%; max-width: 520px; background: var(--bg-surface); border: 1px solid var(--border-main); border-radius: var(--radius-lg); overflow: hidden;">
                    <div class="card-header" style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem;">
                        <div>
                            <h3 class="card-header-title">Send Feedback &amp; Support</h3>
                            <p class="card-header-subtitle">Recipient: <span class="font-mono font-semibold text-primary">abhay27.other@gmail.com</span></p>
                        </div>
                        <button type="button" id="closeFeedbackModalBtn" class="btn btn-secondary btn-sm">Close</button>
                    </div>
                    <div class="card-body" style="display: grid; gap: 0.85rem;">
                        <div>
                            <label class="form-label" for="fbSubjectInput">Subject</label>
                            <input type="text" id="fbSubjectInput" class="form-control">
                        </div>
                        <div>
                            <label class="form-label" for="fbBodyInput">Message</label>
                            <textarea id="fbBodyInput" rows="5" class="form-control"></textarea>
                        </div>
                        <div style="display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; justify-content: flex-end; padding-top: 0.25rem;">
                            <button type="button" id="fbCopyEmailBtn" class="btn btn-secondary btn-sm">Copy Email</button>
                            <a id="fbMailtoLink" href="#" class="btn btn-secondary btn-sm" style="text-decoration: none;">Open Mail App</a>
                            <a id="fbGmailLink" href="#" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="text-decoration: none;">Open in Gmail</a>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(wrapper.firstElementChild);
        modal = document.getElementById('campusxFeedbackModal');

        const syncLinks = () => {
            const sub = document.getElementById('fbSubjectInput').value;
            const body = document.getElementById('fbBodyInput').value;
            const { mailtoHref, gmailHref } = buildFeedbackUrls(sub, body);
            document.getElementById('fbMailtoLink').href = mailtoHref;
            document.getElementById('fbGmailLink').href = gmailHref;
        };

        document.getElementById('fbSubjectInput').addEventListener('input', syncLinks);
        document.getElementById('fbBodyInput').addEventListener('input', syncLinks);
        document.getElementById('closeFeedbackModalBtn').addEventListener('click', () => {
            modal.style.display = 'none';
        });
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
        });
        document.getElementById('fbCopyEmailBtn').addEventListener('click', async () => {
            const copyBtn = document.getElementById('fbCopyEmailBtn');
            try {
                await navigator.clipboard.writeText('abhay27.other@gmail.com');
                copyBtn.textContent = 'Copied!';
            } catch (e) {
                copyBtn.textContent = 'abhay27.other@gmail.com';
            }
            setTimeout(() => { copyBtn.textContent = 'Copy Email'; }, 1800);
        });
    }

    document.getElementById('fbSubjectInput').value = defaults.subject;
    document.getElementById('fbBodyInput').value = defaults.body;
    const { mailtoHref, gmailHref } = buildFeedbackUrls(defaults.subject, defaults.body);
    document.getElementById('fbMailtoLink').href = mailtoHref;
    document.getElementById('fbGmailLink').href = gmailHref;
    modal.style.display = 'flex';
}

function renderFeedbackSection() {
    const mainContainer = document.querySelector('main.main-container');
    const role = (localStorage.getItem('userRole') || '').toLowerCase();
    if (!['student', 'faculty', 'hod'].includes(role)) return;

    const sidebarFeedbackBtn = document.getElementById('sidebarFeedbackBtn');
    if (sidebarFeedbackBtn && !sidebarFeedbackBtn.dataset.bound) {
        sidebarFeedbackBtn.dataset.bound = '1';
        sidebarFeedbackBtn.addEventListener('click', (e) => {
            e.preventDefault();
            openFeedbackModal();
        });
    }

    if (!mainContainer || document.getElementById('feedbackSection')) return;

    const { gmailHref } = buildFeedbackUrls(getFeedbackDefaults().subject, getFeedbackDefaults().body);

    const section = document.createElement('section');
    section.id = 'feedbackSection';
    section.className = 'card mt-6';
    section.style.marginTop = '1.5rem';
    section.innerHTML = `
        <div class="card-body" style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem;">
            <div>
                <h3 class="text-base font-bold text-primary">Feedback &amp; Support</h3>
                <p class="text-xs text-secondary mt-1">
                    Koi suggestion ya issue share karna ho toh direct email bhejein:
                    <span class="font-mono font-semibold text-primary">abhay27.other@gmail.com</span>
                </p>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center;">
                <button type="button" id="cardFeedbackOpenBtn" class="btn btn-primary btn-sm" style="display: inline-flex; align-items: center; gap: 0.45rem; white-space: nowrap;">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                        <polyline points="22,6 12,13 2,6"></polyline>
                    </svg>
                    <span>Send Feedback</span>
                </button>
                <a href="${escapeHtml(gmailHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="text-decoration: none; white-space: nowrap;">
                    Open Gmail
                </a>
            </div>
        </div>
    `;
    mainContainer.appendChild(section);

    const cardBtn = document.getElementById('cardFeedbackOpenBtn');
    if (cardBtn) {
        cardBtn.addEventListener('click', openFeedbackModal);
    }
}

function openResetPasswordModal(isForced = false) {
    const modal = document.getElementById('resetPasswordModal');
    if (modal) {
        modal.style.display = 'flex';
        ['resetCurrentPwd', 'resetNewPwd', 'resetConfirmPwd'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.value = '';
                el.type = 'password';
            }
        });
        modal.querySelectorAll('.pwd-modal-toggle').forEach(btn => {
            const openIcon = btn.querySelector('.pwd-eye-open');
            const slashIcon = btn.querySelector('.pwd-eye-slash');
            if (openIcon) openIcon.classList.remove('hidden');
            if (slashIcon) slashIcon.classList.add('hidden');
            btn.setAttribute('title', 'Show password');
        });
        document.getElementById('resetPwdError').style.display = 'none';
        document.getElementById('resetPwdSuccess').style.display = 'none';
        const notice = document.getElementById('forceResetNotice');
        const cancelBtn = document.getElementById('cancelResetPwdBtn');
        const forced = isForced === true || localStorage.getItem('mustChangePassword') === '1';
        if (notice) notice.style.display = forced ? 'block' : 'none';
        if (cancelBtn) cancelBtn.style.display = forced ? 'none' : 'inline-block';
    }
}

function closeResetPasswordModal() {
    if (localStorage.getItem('mustChangePassword') === '1') return;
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
            localStorage.removeItem('mustChangePassword');
            if (data.token) {
                localStorage.setItem('token', data.token);
            }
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

async function downloadAuthenticatedFile(url, filename) {
    const safeUrl = sanitizeUrl(url);
    if (!safeUrl || safeUrl === '#') {
        alert('Invalid file URL');
        return;
    }
    const res = await fetchWithAuth(safeUrl);
    if (!res.ok) {
        let msg = 'Failed to download file';
        try {
            const data = await res.json();
            if (data && data.message) msg = data.message;
        } catch (e) { }
        throw new Error(msg);
    }
    const blob = await res.blob();
    const objectUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(objectUrl);
}

/**
 * Shared reliable A4 PDF generator for HOD and Faculty defaulter notices.
 * Mounts an offscreen white surface into document.body so html2canvas never produces blank pages in dark mode.
 */
async function exportDefaulterNoticePdf(config) {
    if (typeof window.html2pdf !== 'function') {
        alert('PDF library is still loading. Please try again in a moment.');
        return;
    }

    const {
        department = 'Information Technology',
        heading = 'OFFICIAL ATTENDANCE DEFAULTER NOTICE',
        metaHtml = '',
        introText = '',
        headers = [],
        rows = [],
        signLeftTitle = 'Faculty In-Charge',
        signLeftSub = 'REC Bijnor',
        signRightTitle = 'Head of Department (HOD)',
        signRightSub = 'REC Bijnor',
        filename = `Defaulter_Notice_${Date.now()}.pdf`,
        triggerBtn = null
    } = config;

    const origBtnText = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
        triggerBtn.textContent = 'Generating PDF...';
        triggerBtn.disabled = true;
    }

    const thCells = headers.map(h =>
        `<th style="padding:7px 6px; border:1px solid #334155; text-align:${h.align || 'left'}; ${h.width ? `width:${h.width};` : ''} background:#0f172a; color:#ffffff; font-weight:700; font-size:10px; text-transform:uppercase; letter-spacing:0.3px; word-break:break-word;">${escapeHtml(h.label)}</th>`
    ).join('');

    const bodyRows = rows.map((cells, idx) => `
        <tr style="background-color:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}; page-break-inside:avoid; break-inside:avoid;">
            ${cells.map((c, ci) => {
        const align = (headers[ci] && headers[ci].align) || 'left';
        const extraStyle = c.style || '';
        return `<td style="padding:6px; border:1px solid #cbd5e1; text-align:${align}; color:#0f172a; font-size:10.5px; line-height:1.35; vertical-align:middle; word-break:break-word; overflow-wrap:break-word; ${extraStyle}">${escapeHtml(c.text)}</td>`;
    }).join('')}
        </tr>
    `).join('');

    const htmlString = `
        <div style="width:100%; max-width:100%; box-sizing:border-box; padding:4px 6px; font-family:Arial, Helvetica, sans-serif; background:#ffffff; color:#0f172a;">
            <div style="border-top:4px solid #1e3a8a; border-bottom:1.5px solid #cbd5e1; padding:10px 0 12px 0; margin-bottom:12px; text-align:center;">
                <div style="font-size:10px; font-weight:700; letter-spacing:1.2px; text-transform:uppercase; color:#64748b; margin-bottom:3px;">Institutional Academic Compliance Circular</div>
                <h1 style="margin:0 0 3px 0; font-size:18px; text-transform:uppercase; font-weight:800; letter-spacing:0.5px; color:#0f172a;">RAJKIYA ENGINEERING COLLEGE, BIJNOR</h1>
                <h2 style="margin:0 0 8px 0; font-size:12.5px; text-transform:uppercase; font-weight:700; letter-spacing:0.4px; color:#1e3a8a;">DEPARTMENT OF ${escapeHtml(String(department).toUpperCase())}</h2>
                <div style="display:inline-block; padding:4px 12px; background:#fef2f2; border:1px solid #fecaca; border-radius:4px; font-size:12px; font-weight:700; color:#b91c1c;">
                    ${escapeHtml(heading)}
                </div>
            </div>
            <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:5px; padding:8px 10px; margin-bottom:12px; font-size:10.5px; line-height:1.45; color:#334155; word-break:break-word;">
                ${metaHtml}
            </div>
            <p style="font-size:10.5px; line-height:1.5; color:#334155; margin:0 0 12px 0; text-align:justify;">${escapeHtml(introText)}</p>
            <table style="width:100%; border-collapse:collapse; margin-bottom:24px; table-layout:auto;">
                <thead style="display:table-header-group;"><tr>${thCells}</tr></thead>
                <tbody>${bodyRows}</tbody>
            </table>
            <div style="margin-top:34px; display:flex; justify-content:space-between; align-items:flex-end; font-size:11px; padding:0 12px; page-break-inside:avoid; break-inside:avoid;">
                <div style="text-align:center; width:210px;">
                    <div style="border-top:1px solid #0f172a; padding-top:5px; font-weight:700; color:#0f172a;">${escapeHtml(signLeftTitle)}</div>
                    <div style="font-size:10px; color:#475569; margin-top:2px;">${escapeHtml(signLeftSub)}</div>
                </div>
                <div style="text-align:center; width:210px;">
                    <div style="border-top:1px solid #0f172a; padding-top:5px; font-weight:700; color:#0f172a;">${escapeHtml(signRightTitle)}</div>
                    <div style="font-size:10px; color:#475569; margin-top:2px;">${escapeHtml(signRightSub)}</div>
                </div>
            </div>
            <div style="margin-top:18px; padding-top:6px; border-top:1px solid #e2e8f0; text-align:center; font-size:9px; color:#64748b;">
                CampusX Academic Record System &bull; REC Bijnor &bull; Official Attendance Compliance Notice
            </div>
        </div>
    `;

    try {
        await window.html2pdf().set({
            margin: [10, 10, 12, 10],
            filename,
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
                scale: 2,
                backgroundColor: '#ffffff',
                scrollX: 0,
                scrollY: 0,
                useCORS: true,
                logging: false,
                onclone: (clonedDoc) => {
                    const ov = clonedDoc.querySelector('.html2pdf__overlay');
                    if (ov) {
                        ov.style.opacity = '1';
                        ov.style.background = 'transparent';
                    }
                }
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        }).from(htmlString).save();
    } catch (err) {
        console.error('PDF generation failed:', err);
        alert('Unable to generate PDF notice: ' + (err && err.message ? err.message : 'Unknown error'));
    } finally {
        if (triggerBtn) {
            triggerBtn.textContent = origBtnText;
            triggerBtn.disabled = false;
        }
    }
}
