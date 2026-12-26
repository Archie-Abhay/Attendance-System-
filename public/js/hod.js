document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('hod')) return;

    let currentLowAttendanceStudents = [];
    let currentReportData = null;
    let selectedAnalyticsYear = '';
    let selectedHodThreshold = 75;
    let resetRequestsLoaded = false;
    let defaultersDirty = true;
    let facultyStatsDirty = true;
    let hodPieChartInstance = null;
    let hodBarChartInstance = null;
    let cachedHodStats = null;
    let cachedFacultyStats = null;
    let parsedStudentsBatch = [];
    let parsedFacultyBatch = [];
    let cachedDepartmentFaculty = [];
    let cachedSetupStudents = [];

    // Navigation Tab Switching & History Router
    const tabAnalyticsBtn = document.getElementById('tabAnalyticsBtn');
    const tabDefaultersBtn = document.getElementById('tabDefaultersBtn');
    const tabFacultyBtn = document.getElementById('tabFacultyBtn');
    const tabReportsBtn = document.getElementById('tabReportsBtn');
    const tabResetsBtn = document.getElementById('tabResetsBtn');
    const tabFacSetupBtn = document.getElementById('tabFacSetupBtn');
    const tabSetupBtn = document.getElementById('tabSetupBtn');
    const tabVaultBtn = document.getElementById('tabVaultBtn');

    const analyticsTab = document.getElementById('analyticsTab');
    const defaultersTab = document.getElementById('defaultersTab');
    const facultyTab = document.getElementById('facultyTab');
    const reportsTab = document.getElementById('reportsTab');
    const resetsTab = document.getElementById('resetsTab');
    const facSetupTab = document.getElementById('facSetupTab');
    const setupTab = document.getElementById('setupTab');
    const vaultTab = document.getElementById('vaultTab');
    const yearFilterCard = document.getElementById('hodYearFilterCard');

    const tabConfig = {
        'analytics': { btn: tabAnalyticsBtn, tab: analyticsTab },
        'defaulters': { btn: tabDefaultersBtn, tab: defaultersTab },
        'faculty': { btn: tabFacultyBtn, tab: facultyTab },
        'reports': { btn: tabReportsBtn, tab: reportsTab },
        'resets': { btn: tabResetsBtn, tab: resetsTab },
        'facSetup': { btn: tabFacSetupBtn, tab: facSetupTab },
        'setup': { btn: tabSetupBtn, tab: setupTab },
        'vault': { btn: tabVaultBtn, tab: vaultTab }
    };
    let currentTabName = 'analytics';

    function navigateToTab(tabName, pushState = true) {
        if (!tabConfig[tabName]) tabName = 'analytics';
        currentTabName = tabName;

        [tabAnalyticsBtn, tabDefaultersBtn, tabFacultyBtn, tabReportsBtn, tabResetsBtn, tabFacSetupBtn, tabSetupBtn, tabVaultBtn].forEach(t => {
            if (t) t.classList.remove('active');
        });
        [analyticsTab, defaultersTab, facultyTab, reportsTab, resetsTab, facSetupTab, setupTab, vaultTab].forEach(s => {
            if (s) s.classList.add('hidden');
        });

        const target = tabConfig[tabName];
        if (target.btn) target.btn.classList.add('active');
        if (target.tab) target.tab.classList.remove('hidden');

        if (yearFilterCard) {
            const showYearFilter = ['analytics', 'defaulters', 'faculty', 'reports'].includes(tabName);
            yearFilterCard.classList.toggle('hidden', !showYearFilter);
        }

        if (tabName === 'analytics') {
            if (cachedHodStats) renderHodCharts(cachedHodStats, cachedFacultyStats);
        } else if (tabName === 'defaulters') {
            if (defaultersDirty) renderDefaultersTable();
        } else if (tabName === 'faculty') {
            if (facultyStatsDirty) renderFacultyStatsTable();
        } else if (tabName === 'reports') {
            const subSel = document.getElementById('filterSubject');
            if (subSel && subSel.value) loadReports();
        } else if (tabName === 'resets') {
            if (!resetRequestsLoaded) loadPasswordResetRequests();
        } else if (tabName === 'facSetup') {
            loadFacultySetupSection();
        } else if (tabName === 'setup') {
            loadSetupSection();
        } else if (tabName === 'vault') {
            loadVaultSummary();
        }

        if (pushState) {
            history.pushState({ tab: tabName, isPortal: true }, '', '#' + tabName);
        }
    }

    if (tabAnalyticsBtn) tabAnalyticsBtn.addEventListener('click', () => navigateToTab('analytics', true));
    if (tabDefaultersBtn) tabDefaultersBtn.addEventListener('click', () => navigateToTab('defaulters', true));
    if (tabFacultyBtn) tabFacultyBtn.addEventListener('click', () => navigateToTab('faculty', true));
    if (tabReportsBtn) tabReportsBtn.addEventListener('click', () => navigateToTab('reports', true));
    if (tabResetsBtn) tabResetsBtn.addEventListener('click', () => navigateToTab('resets', true));
    if (tabFacSetupBtn) tabFacSetupBtn.addEventListener('click', () => navigateToTab('facSetup', true));
    if (tabSetupBtn) tabSetupBtn.addEventListener('click', () => navigateToTab('setup', true));
    if (tabVaultBtn) tabVaultBtn.addEventListener('click', () => navigateToTab('vault', true));

    const backToAnalyticsBtn = document.getElementById('backToAnalyticsBtn');
    if (backToAnalyticsBtn) {
        backToAnalyticsBtn.addEventListener('click', () => navigateToTab('analytics', true));
    }

    // Guard against accidental back navigation to login page
    try {
        history.replaceState({ isExitGuard: true }, '', location.pathname);
        const initialHash = (location.hash || '').replace('#', '');
        const validTabs = ['analytics', 'defaulters', 'faculty', 'reports', 'resets', 'facSetup', 'setup', 'vault'];
        const startTab = validTabs.includes(initialHash) ? initialHash : 'analytics';
        history.pushState({ tab: startTab, isPortal: true }, '', '#' + startTab);
        navigateToTab(startTab, false);

        window.addEventListener('popstate', (e) => {
            if (e.state && e.state.isExitGuard) {
                const leave = confirm("Sign out of CampusX and return to the login page?");
                if (leave) {
                    logout();
                } else {
                    history.pushState({ tab: currentTabName, isPortal: true }, '', '#' + currentTabName);
                }
                return;
            }

            if (e.state && e.state.tab) {
                navigateToTab(e.state.tab, false);
            } else {
                const currentHash = (location.hash || '').replace('#', '');
                if (validTabs.includes(currentHash)) {
                    navigateToTab(currentHash, false);
                } else {
                    navigateToTab('analytics', false);
                }
            }
        });
    } catch (err) {
        console.warn('History API warning:', err);
    }


    // Load Overview Analytics initially (other sections lazy-render/load on sidebar navigation)
    loadSubjects(selectedAnalyticsYear);
    loadAnalytics(selectedAnalyticsYear);

    // Year Filter Bar Handler
    document.querySelectorAll('.hod-year-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedAnalyticsYear = btn.dataset.year || '';
            document.querySelectorAll('.hod-year-btn').forEach(b => {
                b.className = (b.dataset.year || '') === selectedAnalyticsYear
                    ? 'btn btn-primary btn-sm hod-year-btn'
                    : 'btn btn-secondary btn-sm hod-year-btn';
            });
            loadSubjects(selectedAnalyticsYear);
            loadAnalytics(selectedAnalyticsYear);
        });
    });

    document.getElementById('applyFiltersBtn').addEventListener('click', loadReports);
    document.getElementById('resetFiltersBtn').addEventListener('click', () => {
        document.getElementById('filterStudent').value = '';
        document.getElementById('filterSubject').value = '';
        document.getElementById('reportsTableHeader').innerHTML = '';
        document.getElementById('reportsTable').innerHTML = '';
        document.getElementById('reportCount').textContent = '0';
    });

    // HOD Student / Faculty Password Reset Handler (Consent-based)
    function generateRandomTempPassword() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
        const arr = new Uint32Array(10);
        window.crypto.getRandomValues(arr);
        return Array.from(arr, n => chars[n % chars.length]).join('');
    }

    async function loadPasswordResetRequests() {
        const tbody = document.getElementById('pendingResetRequestsBody');
        const countEl = document.getElementById('pendingResetCount');
        if (!tbody) return;

        try {
            const res = await fetchWithAuth('/api/hod/password-reset-requests');
            if (!res.ok) throw new Error('Failed to load requests');
            const rows = await res.json();
            resetRequestsLoaded = true;
            if (countEl) countEl.textContent = String(rows.length || 0);

            tbody.innerHTML = '';
            if (!Array.isArray(rows) || rows.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-xs text-muted">No pending password reset requests. Users must click "Request password reset" on the login page first.</td></tr>';
                return;
            }

            rows.forEach(r => {
                const identifier = r.roll_number || r.email;
                const roleLabel = r.role === 'faculty' ? 'Faculty' : `Student${r.academic_year ? ' (Yr ' + r.academic_year + ')' : ''}`;
                const receiveEmail = r.delivery_email || r.email || 'N/A';
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td class="text-sm font-medium text-primary">${escapeHtml(r.name)}</td>
                    <td class="text-xs"><span class="badge badge-neutral">${escapeHtml(roleLabel)}</span></td>
                    <td class="text-xs font-mono text-secondary">${escapeHtml(identifier)}${r.roll_number ? ` (${escapeHtml(r.email)})` : ''}</td>
                    <td class="text-xs font-mono font-semibold text-primary">${escapeHtml(receiveEmail)}</td>
                    <td class="text-xs font-mono text-muted">${escapeHtml(r.requested_at)}</td>
                    <td class="text-center">
                        <div style="display:inline-flex; gap:0.4rem; flex-wrap:wrap; justify-content:center;">
                            <button type="button" class="btn btn-primary btn-sm select-reset-req-btn">Select &amp; Generate</button>
                            <button type="button" class="btn btn-secondary btn-sm dismiss-reset-req-btn">Dismiss</button>
                        </div>
                    </td>
                `;

                tr.querySelector('.select-reset-req-btn').addEventListener('click', () => {
                    const idInput = document.getElementById('resetTargetIdentifier');
                    const pwdInput = document.getElementById('resetTempPassword');
                    if (idInput) idInput.value = identifier;
                    if (pwdInput) pwdInput.value = generateRandomTempPassword();
                    const emailBox = document.getElementById('hodResetEmailActionBox');
                    if (emailBox) {
                        emailBox.style.display = 'none';
                        emailBox.classList.add('hidden');
                    }
                    if (idInput) idInput.focus();
                });

                tr.querySelector('.dismiss-reset-req-btn').addEventListener('click', async () => {
                    try {
                        const delRes = await fetchWithAuth(`/api/hod/password-reset-requests/${Number(r.request_id)}`, { method: 'DELETE' });
                        const delData = await delRes.json();
                        if (!delRes.ok) throw new Error(delData.message || 'Failed to dismiss');
                        await loadPasswordResetRequests();
                    } catch (err) {
                        alert(err.message);
                    }
                });

                tbody.appendChild(tr);
            });
        } catch (err) {
            console.error(err);
            tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-xs text-secondary">Unable to load pending reset requests.</td></tr>';
        }
    }

    const refreshResetRequestsBtn = document.getElementById('refreshResetRequestsBtn');
    if (refreshResetRequestsBtn) {
        refreshResetRequestsBtn.addEventListener('click', loadPasswordResetRequests);
    }

    const generateTempPwdBtn = document.getElementById('generateTempPwdBtn');
    const resetTempPasswordInput = document.getElementById('resetTempPassword');
    if (generateTempPwdBtn && resetTempPasswordInput) {
        generateTempPwdBtn.addEventListener('click', () => {
            resetTempPasswordInput.value = generateRandomTempPassword();
        });
    }

    const hodResetUserPwdForm = document.getElementById('hodResetUserPwdForm');
    if (hodResetUserPwdForm) {
        hodResetUserPwdForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const identifier = document.getElementById('resetTargetIdentifier').value.trim();
            const tempPassword = document.getElementById('resetTempPassword').value;
            const statusElem = document.getElementById('hodResetPwdStatus');
            const submitBtn = document.getElementById('hodResetPwdSubmitBtn');
            const emailBox = document.getElementById('hodResetEmailActionBox');
            const emailSummary = document.getElementById('hodResetEmailSummary');
            const mailLink = document.getElementById('hodSendResetMailLink');
            const gmailLink = document.getElementById('hodSendResetGmailLink');
            const copyBtn = document.getElementById('hodCopyResetCredsBtn');

            statusElem.classList.add('hidden');
            if (emailBox) {
                emailBox.style.display = 'none';
                emailBox.classList.add('hidden');
            }
            submitBtn.disabled = true;

            try {
                const res = await fetchWithAuth('/api/hod/users/reset-password', {
                    method: 'POST',
                    body: JSON.stringify({ identifier, tempPassword })
                });
                const data = await res.json();
                statusElem.textContent = data.message || (res.ok ? 'Password reset.' : 'Failed to reset password.');
                statusElem.className = res.ok ? 'text-xs mt-3 text-primary font-semibold' : 'text-xs mt-3 text-secondary font-semibold';
                statusElem.classList.remove('hidden');
                if (res.ok) {
                    document.getElementById('resetTargetIdentifier').value = '';
                    document.getElementById('resetTempPassword').value = '';
                    await loadPasswordResetRequests();

                    const recipientEmail = data.user ? (data.user.delivery_email || data.user.email) : '';
                    if (data.user && recipientEmail && data.tempPassword && emailBox && emailSummary && mailLink) {
                        const loginId = data.user.roll_number || data.user.email;
                        const subject = 'CampusX Temporary Password Reset';
                        const body = [
                            `Hello ${data.user.name},`,
                            '',
                            'Your CampusX password reset request has been approved by the HOD.',
                            '',
                            `Login ID: ${loginId}`,
                            `Temporary Password: ${data.tempPassword}`,
                            '',
                            'Please sign in and set your personal password immediately.',
                            '',
                            'Regards,',
                            `HOD (${data.user.department || 'Department'})`
                        ].join('\n');

                        mailLink.href = `mailto:${recipientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
                        if (gmailLink) {
                            gmailLink.href = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipientEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
                        }
                        if (copyBtn) {
                            copyBtn.onclick = async () => {
                                const clipText = `Recipient: ${recipientEmail}\nLogin ID: ${loginId}\nTemporary Password: ${data.tempPassword}`;
                                try {
                                    await navigator.clipboard.writeText(clipText);
                                    copyBtn.textContent = 'Copied!';
                                } catch (err) {
                                    copyBtn.textContent = 'Copy failed';
                                }
                                setTimeout(() => { copyBtn.textContent = 'Copy details'; }, 1800);
                            };
                        }
                        emailSummary.textContent = `Password updated for ${data.user.name} (Send to: ${recipientEmail}) — Temp Password: ${data.tempPassword}`;
                        emailBox.classList.remove('hidden');
                        emailBox.style.display = 'flex';
                    }
                }
            } catch (err) {
                statusElem.textContent = 'Server error resetting user password.';
                statusElem.className = 'text-xs mt-3 text-secondary font-semibold';
                statusElem.classList.remove('hidden');
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    async function loadSubjects(yearFilter = '') {
        try {
            const url = yearFilter ? `/api/hod/subjects?year=${encodeURIComponent(yearFilter)}` : '/api/hod/subjects';
            const res = await fetchWithAuth(url);
            const subjects = await res.json();
            const select = document.getElementById('filterSubject');
            if (!select) return;
            const prevValue = select.value;
            select.innerHTML = '<option value="">Select subject</option>';
            (Array.isArray(subjects) ? subjects : []).forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.subject_id;
                const yrPrefix = c.academic_year ? `Yr ${c.academic_year} • ` : '';
                opt.textContent = `${yrPrefix}${c.course_code} - ${c.subject_name}`;
                select.appendChild(opt);
            });
            if (prevValue && Array.from(select.options).some(o => o.value === prevValue)) {
                select.value = prevValue;
            }
        } catch (err) {
            console.error(err);
            alert('Error loading subjects list');
        }
    }

    const hodThresholdInput = document.getElementById('hodDefaulterThreshold');
    const applyHodThresholdBtn = document.getElementById('applyHodThresholdBtn');
    function applyHodThresholdChange() {
        if (!hodThresholdInput) return;
        const val = Number(hodThresholdInput.value);
        if (!Number.isFinite(val) || val < 0 || val > 100) {
            alert('Please enter a valid percentage between 0 and 100.');
            hodThresholdInput.value = String(selectedHodThreshold);
            return;
        }
        selectedHodThreshold = val;
        loadAnalytics(selectedAnalyticsYear, selectedHodThreshold);
    }
    if (applyHodThresholdBtn) {
        applyHodThresholdBtn.addEventListener('click', applyHodThresholdChange);
    }
    if (hodThresholdInput) {
        hodThresholdInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                applyHodThresholdChange();
            }
        });
    }

    function renderDefaultersTable() {
        const defaultersTbody = document.getElementById('defaultersTable');
        if (!defaultersTbody) return;
        defaultersTbody.innerHTML = '';
        defaultersDirty = false;
        if (!currentLowAttendanceStudents || currentLowAttendanceStudents.length === 0) {
            defaultersTbody.innerHTML = `<tr><td colspan="6" class="px-6 py-8 text-center text-muted">No student attendance defaulters below ${escapeHtml(selectedHodThreshold)}%.</td></tr>`;
            return;
        }
        currentLowAttendanceStudents.forEach(student => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="px-6 py-3.5 font-mono text-contrast text-xs">${escapeHtml(student.roll_number || 'N/A')}</td>
                <td class="px-6 py-3.5 font-medium text-contrast">${escapeHtml(student.name)}</td>
                <td class="px-6 py-3.5 text-xs text-muted">${escapeHtml(student.subject_name)}</td>
                <td class="px-6 py-3.5 text-xs text-muted">${student.attended_classes} / ${student.total_classes}</td>
                <td class="px-6 py-3.5 text-right font-bold text-contrast">${student.percentage}%</td>
                <td class="px-6 py-3.5 text-center">
                    <button type="button" class="btn btn-secondary btn-sm notify-parent-btn" style="font-size:12px; padding:3px 10px;">
                        Notify parent
                    </button>
                </td>
            `;
            tr.querySelector('.notify-parent-btn').addEventListener('click', () => {
                openWhatsAppModal(student.user_id, student.subject_id);
            });
            defaultersTbody.appendChild(tr);
        });
    }

    function renderFacultyStatsTable() {
        const facultyTbody = document.getElementById('facultyStatsTable');
        if (!facultyTbody) return;
        facultyTbody.innerHTML = '';
        facultyStatsDirty = false;
        if (!cachedFacultyStats || cachedFacultyStats.length === 0) {
            facultyTbody.innerHTML = '<tr><td colspan="4" class="px-6 py-8 text-center text-muted">No faculty activity recorded.</td></tr>';
            return;
        }
        cachedFacultyStats.forEach(stat => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="px-6 py-3.5 font-medium text-contrast">${escapeHtml(stat.faculty_name)}</td>
                <td class="px-6 py-3.5 text-xs text-muted">${escapeHtml(stat.course_code)} - ${escapeHtml(stat.subject_name)}</td>
                <td class="px-6 py-3.5 text-xs text-contrast font-semibold">${stat.classes_conducted}</td>
                <td class="px-6 py-3.5 text-right text-xs text-contrast font-semibold">${stat.total_attendance_entries}</td>
            `;
            facultyTbody.appendChild(tr);
        });
    }

    async function loadAnalytics(yearFilter = selectedAnalyticsYear, thresholdFilter = selectedHodThreshold) {
        try {
            const params = new URLSearchParams();
            if (yearFilter) params.set('year', yearFilter);
            params.set('threshold', String(thresholdFilter));
            const res = await fetchWithAuth(`/api/hod/analytics?${params.toString()}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Error loading analytics');

            const activeThreshold = data.threshold !== undefined ? data.threshold : thresholdFilter;
            selectedHodThreshold = activeThreshold;
            const thresholdHeading = document.getElementById('hodThresholdHeading');
            if (thresholdHeading) thresholdHeading.textContent = String(activeThreshold);

            // Populate overall stats
            const stats = data.overallStats || {};
            document.getElementById('overallDeptPercentage').textContent = `${stats.percentage || 0}%`;
            document.getElementById('overallDeptRatio').textContent = `${stats.presentRecords || 0} / ${stats.totalRecords || 0}`;
            document.getElementById('totalStudentsCount').textContent = stats.totalStudents || 0;
            document.getElementById('totalFacultyCount').textContent = stats.totalFaculty || 0;
            document.getElementById('totalSubjectsCount').textContent = stats.totalSubjects || 0;

            // Cache defaulters & faculty stats; render active view or mark dirty for lazy render
            currentLowAttendanceStudents = data.lowAttendanceStudents || [];
            cachedFacultyStats = data.facultyStats || [];
            cachedHodStats = stats;

            const defBadge = document.getElementById('sidebarDefaulterBadge');
            if (defBadge) defBadge.textContent = String(currentLowAttendanceStudents.length);

            defaultersDirty = true;
            facultyStatsDirty = true;
            if (currentTabName === 'defaulters') renderDefaultersTable();
            if (currentTabName === 'faculty') renderFacultyStatsTable();

            // Render Interactive Visual Charts only when Overview tab is visible
            if (currentTabName === 'analytics') {
                renderHodCharts(stats, cachedFacultyStats);
            }

        } catch (err) {
            console.error(err);
            alert('Error loading HOD analytics');
        }
    }

    async function loadReports() {
        const student = document.getElementById('filterStudent').value.trim();
        const subject_id = document.getElementById('filterSubject').value;

        if (!subject_id) {
            alert('Please select a Subject to generate the report.');
            return;
        }

        let queryParams = new URLSearchParams();
        if (student) queryParams.append('student', student);
        queryParams.append('subject_id', subject_id);

        try {
            const res = await fetchWithAuth(`/api/hod/reports?${queryParams.toString()}`);
            if (!res.ok) throw new Error('Failed to fetch reports');

            const data = await res.json();
            currentReportData = data;
            const dates = data.dates || [];
            const students = data.students || [];

            document.getElementById('reportCount').textContent = students.length;

            const thead = document.getElementById('reportsTableHeader');
            const tbody = document.getElementById('reportsTable');

            // Build Header
            let headerHTML = `
                <tr>
                    <th class="px-4 py-3 sticky left-0 bg-gray-100 z-20 shadow-sm border-r border-gray-200 min-w-[120px]">Roll No</th>
                    <th class="px-4 py-3 sticky left-[120px] bg-gray-100 z-20 shadow-sm border-r border-gray-200 min-w-[180px]">Student Name</th>
            `;

            if (dates.length === 0) {
                headerHTML += `<th class="px-4 py-3 text-center">No Dates Recorded</th>`;
            } else {
                dates.forEach(d => {
                    const formattedDate = new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
                    headerHTML += `<th class="px-3 py-3 text-center min-w-[65px] border-r border-gray-200" title="${escapeHtml(d)}">${escapeHtml(formattedDate)}</th>`;
                });
            }

            headerHTML += `
                    <th class="px-4 py-3 text-center border-l border-gray-300 bg-gray-100 min-w-[90px]">Attended</th>
                    <th class="px-4 py-3 text-right bg-gray-100 min-w-[80px]">Percentage</th>
                </tr>
            `;
            thead.innerHTML = headerHTML;

            // Build Body
            tbody.innerHTML = '';

            if (students.length === 0) {
                tbody.innerHTML = `<tr><td colspan="${dates.length + 4}" class="px-6 py-8 text-center text-gray-500 font-sans">No attendance logs matching selected criteria.</td></tr>`;
                return;
            }

            students.forEach(stu => {
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-gray-50 transition-colors border-b border-gray-200';

                let rowHTML = `
                    <td class="px-4 py-3 font-mono font-medium text-gray-800 sticky left-0 bg-white z-10 border-r border-gray-200">${escapeHtml(stu.roll_number || 'N/A')}</td>
                    <td class="px-4 py-3 font-sans font-semibold text-gray-900 sticky left-[120px] bg-white z-10 border-r border-gray-200">${escapeHtml(stu.name)}</td>
                `;

                if (dates.length === 0) {
                    rowHTML += `<td class="px-4 py-3 text-center text-gray-400">-</td>`;
                } else {
                    dates.forEach(d => {
                        const status = stu.attendanceMap ? stu.attendanceMap[d] : null;
                        let badge = '';
                        if (status && status.toLowerCase() === 'present') {
                            badge = `<span class="font-bold text-black">P</span>`;
                        } else if (status && status.toLowerCase() === 'absent') {
                            badge = '';
                        }

                        let cellContent = badge;

                        rowHTML += `<td class="px-3 py-3 text-center border-r border-gray-200">${cellContent}</td>`;
                    });
                }

                const pctStyle = stu.percentage >= 75 ? 'text-black font-extrabold' : 'text-rose-500 font-bold';

                rowHTML += `
                    <td class="px-4 py-3 text-center font-sans border-l border-gray-300 bg-gray-50 text-gray-800">${stu.attended_classes} / ${stu.total_classes}</td>
                    <td class="px-4 py-3 text-right font-sans ${pctStyle}">${stu.percentage}%</td>
                `;

                tr.innerHTML = rowHTML;
                tbody.appendChild(tr);
            });

        } catch (err) {
            console.error(err);
            alert('Error generating attendance report');
        }
    }

    // ==========================================
    // 1. ONE-CLICK PDF DEFAULTER NOTICE EXPORT
    // ==========================================
    const downloadDefaulterPdfBtn = document.getElementById('downloadDefaulterPdfBtn');
    if (downloadDefaulterPdfBtn) {
        downloadDefaulterPdfBtn.addEventListener('click', () => {
            if (!currentLowAttendanceStudents || currentLowAttendanceStudents.length === 0) {
                alert(`No students currently below the ${selectedHodThreshold}% attendance threshold.`);
                return;
            }

            const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
            const deptName = localStorage.getItem('userDept') || 'Information Technology';
            const yearLabel = selectedAnalyticsYear ? `Year ${selectedAnalyticsYear}` : 'All Years';

            exportDefaulterNoticePdf({
                department: deptName === 'IT' ? 'Information Technology' : deptName,
                heading: `OFFICIAL CONSOLIDATED ATTENDANCE DEFAULTER NOTICE (< ${selectedHodThreshold}%)`,
                metaHtml: `Department Defaulters (${escapeHtml(yearLabel)}) | Date: <strong>${escapeHtml(dateStr)}</strong> | Total Defaulters: <strong>${currentLowAttendanceStudents.length}</strong>`,
                introText: `This is an official notice to inform that the following students have attendance below ${selectedHodThreshold}% in the respective subject(s). Students are advised to attend upcoming lectures regularly and contact their faculty/HOD immediately.`,
                headers: [
                    { label: '#', align: 'center', width: '28px' },
                    { label: 'Roll Number', align: 'left', width: '104px' },
                    { label: 'Student Name', align: 'left' },
                    { label: 'Subject Name', align: 'left' },
                    { label: 'Attended', align: 'center', width: '72px' },
                    { label: 'Pct (%)', align: 'right', width: '62px' },
                    { label: 'Status', align: 'center', width: '76px' }
                ],
                rows: currentLowAttendanceStudents.map((s, idx) => [
                    { text: idx + 1 },
                    { text: s.roll_number || 'N/A', style: 'font-family:monospace; font-weight:700;' },
                    { text: s.name, style: 'font-weight:600;' },
                    { text: s.subject_name },
                    { text: `${s.attended_classes} / ${s.total_classes}` },
                    { text: `${s.percentage}%`, style: 'font-weight:700; color:#dc2626;' },
                    { text: 'DEFAULTER', style: 'font-size:10px; font-weight:700; color:#dc2626;' }
                ]),
                signLeftTitle: 'Academic In-Charge',
                signLeftSub: `Dept. of ${deptName}, REC Bijnor`,
                signRightTitle: 'Head of Department (HOD)',
                signRightSub: `Dept. of ${deptName}, REC Bijnor`,
                filename: `Consolidated_Defaulter_Notice_${selectedHodThreshold}pct_${Date.now()}.pdf`,
                triggerBtn: downloadDefaulterPdfBtn
            });
        });
    }

    // ==========================================
    // 2. EXCEL EXPORT FOR HOD ATTENDANCE REPORT
    // ==========================================
    const exportReportExcelBtn = document.getElementById('exportReportExcelBtn');
    if (exportReportExcelBtn) {
        exportReportExcelBtn.addEventListener('click', () => {
            if (!currentReportData || !currentReportData.students || currentReportData.students.length === 0) {
                alert('Please generate an attendance report first.');
                return;
            }

            const dates = currentReportData.dates || [];
            const rows = currentReportData.students.map((s, idx) => {
                const item = {
                    'S.No': idx + 1,
                    'Roll Number': s.roll_number || 'N/A',
                    'Student Name': s.name,
                    'Department': s.department || 'IT',
                    'Class': s.class || ''
                };

                dates.forEach(d => {
                    item[d] = s.attendanceMap && s.attendanceMap[d] ? s.attendanceMap[d] : '-';
                });

                item['Attended Classes'] = s.attended_classes;
                item['Total Classes'] = s.total_classes;
                item['Attendance %'] = `${s.percentage}%`;
                item['Status'] = s.percentage >= 75 ? 'Satisfactory' : 'Defaulter (< 75%)';

                return item;
            });

            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Attendance_Report");
            const filename = `HOD_Report_${currentReportData.subject.course_code}_${Date.now()}.xlsx`;
            XLSX.writeFile(wb, filename);
        });
    }

    // ==========================================
    // 3. NAAC / NBA CRITERION 2.6.2 EXCEL EXPORT
    // ==========================================
    const exportNaacReportBtn = document.getElementById('exportNaacReportBtn');
    if (exportNaacReportBtn) {
        exportNaacReportBtn.addEventListener('click', () => {
            const dateStr = new Date().toLocaleDateString('en-IN');
            const defaulters = currentLowAttendanceStudents || [];

            const summaryRows = [
                { 'NAAC Criteria': 'Criterion 2 - Teaching-Learning and Evaluation', 'Sub-Metric': '2.6.2 Continuous Internal Evaluation & Attendance Compliance' },
                { 'NAAC Criteria': 'Institution', 'Sub-Metric': 'REC Bijnor (Rajkiya Engineering College Bijnor)' },
                { 'NAAC Criteria': 'Academic Year', 'Sub-Metric': '2026-27 (Odd Semester)' },
                { 'NAAC Criteria': 'Audit Date', 'Sub-Metric': dateStr },
                { 'NAAC Criteria': 'Total Enrolled Students Monitored', 'Sub-Metric': document.getElementById('totalStudentsCount').textContent },
                { 'NAAC Criteria': 'Total Faculty Members Monitored', 'Sub-Metric': document.getElementById('totalFacultyCount').textContent },
                { 'NAAC Criteria': 'Department Overall Attendance Rate', 'Sub-Metric': document.getElementById('overallDeptPercentage').textContent },
                { 'NAAC Criteria': `Identified At-Risk Students (< ${selectedHodThreshold}%)`, 'Sub-Metric': defaulters.length }
            ];

            const defaulterRows = defaulters.map((s, idx) => ({
                'S.No': idx + 1,
                'Roll Number': s.roll_number || 'N/A',
                'Student Name': s.name,
                'Subject Name': s.subject_name,
                'Classes Attended': s.attended_classes,
                'Total Classes Conducted': s.total_classes,
                'Attendance Percentage': `${s.percentage}%`,
                'Remedial Action': 'Mandatory Counseling & Parent Notification'
            }));

            const wb = XLSX.utils.book_new();
            const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
            wsSummary['!cols'] = [{ wch: 35 }, { wch: 55 }];
            XLSX.utils.book_append_sheet(wb, wsSummary, "NAAC_Executive_Summary");

            const wsDefaulters = XLSX.utils.json_to_sheet(defaulterRows);
            wsDefaulters['!cols'] = [{ wch: 6 }, { wch: 18 }, { wch: 25 }, { wch: 28 }, { wch: 18 }, { wch: 22 }, { wch: 20 }, { wch: 35 }];
            XLSX.utils.book_append_sheet(wb, wsDefaulters, "At_Risk_Defaulter_Logs");

            XLSX.writeFile(wb, `NAAC_Criterion_2.6.2_Compliance_Audit_${Date.now()}.xlsx`);
            alert('NAAC / NBA Criterion 2.6.2 Compliance Evaluation Report successfully exported.');
        });
    }

    // ==========================================
    // 3.1 1-CLICK COMPLIANCE SYSTEM BACKUP EXPORT
    // ==========================================
    async function triggerSystemBackupDownload(triggerBtn) {
        const originalText = triggerBtn ? triggerBtn.innerHTML : null;
        if (triggerBtn) {
            triggerBtn.disabled = true;
            triggerBtn.textContent = 'Generating backup...';
        }

        try {
            const res = await fetchWithAuth('/api/backup/export');
            if (!res.ok) throw new Error('Failed to generate system backup');

            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            const dateStr = new Date().toISOString().split('T')[0];
            a.href = url;
            a.download = `CampusX_Compliance_Backup_${dateStr}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            alert('System backup generated and downloaded successfully.');
        } catch (err) {
            console.error('Backup error:', err);
            alert('Unable to export system backup: ' + err.message);
        } finally {
            if (triggerBtn && originalText) {
                triggerBtn.disabled = false;
                triggerBtn.innerHTML = originalText;
            }
        }
    }

    const exportBackupBtn = document.getElementById('exportBackupBtn');
    if (exportBackupBtn) {
        exportBackupBtn.addEventListener('click', () => triggerSystemBackupDownload(exportBackupBtn));
    }

    const navBackupBtn = document.getElementById('navBackupBtn');
    if (navBackupBtn) {
        navBackupBtn.addEventListener('click', () => triggerSystemBackupDownload(navBackupBtn));
    }

    // ==========================================
    // 4. INTERACTIVE VISUAL CHARTS (Chart.js)
    // ==========================================
    function renderHodCharts(stats, facultyStats) {
        if (stats) cachedHodStats = stats;
        if (facultyStats) cachedFacultyStats = facultyStats;
        const curStats = stats || cachedHodStats;
        const curFaculty = facultyStats || cachedFacultyStats;
        if (!curStats || !window.Chart) return;

        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const textColor = isDark ? '#E1DCC9' : '#000000';
        const gridColor = isDark ? 'rgba(65, 45, 21, 0.35)' : 'rgba(65, 45, 21, 0.15)';

        // 1. Doughnut Chart
        const pieCanvas = document.getElementById('hodAttendancePieChart');
        if (pieCanvas) {
            if (hodPieChartInstance) hodPieChartInstance.destroy();

            const present = curStats.presentRecords || 0;
            const total = curStats.totalRecords || 0;
            const absent = Math.max(0, total - present);

            const presentColor = isDark ? 'rgba(225, 220, 201, 0.9)' : 'rgba(65, 45, 21, 0.9)';
            const absentColor = 'rgba(180, 85, 75, 0.85)';

            hodPieChartInstance = new Chart(pieCanvas, {
                type: 'doughnut',
                data: {
                    labels: ['Present records', 'Absent records'],
                    datasets: [{
                        data: [present > 0 ? present : 1, absent],
                        backgroundColor: [presentColor, absentColor],
                        borderColor: isDark ? '#1F150C' : '#E1DCC9',
                        borderWidth: 2,
                        hoverOffset: 4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { color: textColor }
                        }
                    }
                }
            });
        }

        // 2. Bar Chart
        const barCanvas = document.getElementById('hodFacultyBarChart');
        if (barCanvas) {
            if (hodBarChartInstance) hodBarChartInstance.destroy();

            const labels = (curFaculty || []).map(f => f.faculty_name.split(' ')[0] + ' (' + (f.course_code || '') + ')');
            const data = (curFaculty || []).map(f => f.classes_conducted || 0);

            const barBg = isDark ? 'rgba(225, 220, 201, 0.85)' : 'rgba(65, 45, 21, 0.88)';
            const barBorder = isDark ? '#E1DCC9' : '#1F150C';

            hodBarChartInstance = new Chart(barCanvas, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Classes conducted',
                        data,
                        backgroundColor: barBg,
                        borderColor: barBorder,
                        borderWidth: 1.5,
                        borderRadius: 4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: { precision: 0, color: textColor },
                            grid: { color: gridColor }
                        },
                        x: {
                            ticks: { font: { size: 10 }, color: textColor },
                            grid: { display: false }
                        }
                    },
                    plugins: {
                        legend: { display: false }
                    }
                }
            });
        }
    }

    window.addEventListener('campusx-theme-changed', () => {
        if (cachedHodStats) {
            renderHodCharts(cachedHodStats, cachedFacultyStats);
        }
    });

    // ==========================================
    // 5. YEAR SETUP & BULK EXCEL IMPORT (HOD)
    // ==========================================
    function normalizeRowKeys(row) {
        const out = {};
        Object.keys(row || {}).forEach(k => {
            const cleanKey = String(k).trim().toLowerCase().replace(/[\s\-]+/g, '_');
            out[cleanKey] = row[k] == null ? '' : String(row[k]).trim();
        });
        return out;
    }

    async function readSpreadsheetRows(file) {
        if (!window.XLSX) throw new Error('Excel parser library not loaded.');
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) return [];
        const raw = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
        return raw.map(normalizeRowKeys).filter(r => Object.values(r).some(v => v !== ''));
    }

    function downloadXlsxSheet(rows, sheetName, filename) {
        if (!window.XLSX) return alert('Excel library not available.');
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
        XLSX.writeFile(wb, filename);
    }

    function populateManualSubjectFacultyDropdown() {
        const sel = document.getElementById('manualSubFacultySelect');
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = '<option value="">Unassigned (assign later)</option>';
        (cachedDepartmentFaculty || []).forEach(f => {
            const opt = document.createElement('option');
            opt.value = String(f.user_id);
            opt.textContent = `${f.name} (${f.email})`;
            sel.appendChild(opt);
        });
        if (prev && Array.from(sel.options).some(o => o.value === prev)) {
            sel.value = prev;
        }
    }

    async function loadSetupStudents() {
        const yearSel = document.getElementById('setupYearSelect');
        const targetYear = yearSel ? yearSel.value : '3';
        const stuYearLbl = document.getElementById('setupStudentsYearLabel');
        if (stuYearLbl) stuYearLbl.textContent = targetYear;
        const tbody = document.getElementById('setupStudentsTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-xs text-muted">Loading year students...</td></tr>';

        try {
            const res = await fetchWithAuth(`/api/hod/students?year=${encodeURIComponent(targetYear)}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
            cachedSetupStudents = Array.isArray(data) ? data : [];
            const cntEl = document.getElementById('setupStudentsCountBadge');
            if (cntEl) cntEl.textContent = String(cachedSetupStudents.length);
            renderSetupStudentsTable();
        } catch (err) {
            console.error('Error loading setup students:', err);
            cachedSetupStudents = [];
            const cntEl = document.getElementById('setupStudentsCountBadge');
            if (cntEl) cntEl.textContent = '0';
            if (tbody) tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-xs text-secondary">Unable to load students: ${escapeHtml(err.message)}</td></tr>`;
        }
    }

    function renderSetupStudentsTable() {
        const tbody = document.getElementById('setupStudentsTableBody');
        if (!tbody) return;
        const searchInp = document.getElementById('setupStudentSearchInput');
        const q = searchInp ? searchInp.value.trim().toLowerCase() : '';

        const filtered = (cachedSetupStudents || []).filter(s => {
            if (!q) return true;
            return String(s.roll_number || '').toLowerCase().includes(q)
                || String(s.name || '').toLowerCase().includes(q)
                || String(s.email || '').toLowerCase().includes(q);
        });

        tbody.innerHTML = '';
        if (filtered.length === 0) {
            if (q && cachedSetupStudents.length > 0) {
                tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-xs text-muted">No students match "${escapeHtml(q)}". <button type="button" id="clearSetupStudentSearchBtn" class="btn btn-secondary btn-sm" style="margin-left:8px;">Clear search</button></td></tr>`;
                const clearBtn = document.getElementById('clearSetupStudentSearchBtn');
                if (clearBtn && searchInp) {
                    clearBtn.addEventListener('click', () => {
                        searchInp.value = '';
                        renderSetupStudentsTable();
                    });
                }
            } else {
                tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-xs text-muted">No students found in this year yet.</td></tr>';
            }
            return;
        }

        filtered.forEach(s => {
            const tr = document.createElement('tr');
            const contactText = [s.phone ? `Stu: ${s.phone}` : '', s.parent_name ? `${s.parent_name}${s.parent_phone ? ' (' + s.parent_phone + ')' : ''}` : '']
                .filter(Boolean).join(' | ') || '-';
            tr.innerHTML = `
                <td class="font-mono text-xs font-semibold text-primary">${escapeHtml(s.roll_number || 'N/A')}</td>
                <td class="text-sm font-medium text-primary">${escapeHtml(s.name)}</td>
                <td class="text-xs font-mono text-secondary">${escapeHtml(s.email)}</td>
                <td class="text-xs text-secondary">${escapeHtml(s.class || '-')} / ${escapeHtml(s.semester || '-')}</td>
                <td class="text-xs text-secondary">${escapeHtml(contactText)}</td>
                <td class="text-center">
                    <div style="display:inline-flex; gap:0.35rem; align-items:center; justify-content:center;">
                        <button type="button" class="btn btn-secondary btn-sm edit-setup-student-btn">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm remove-setup-student-btn" style="color: #f43f5e; border-color: rgba(244, 63, 94, 0.45);">Remove</button>
                    </div>
                </td>
            `;
            tr.querySelector('.edit-setup-student-btn').addEventListener('click', () => openHodStudentModal(s));
            const removeBtn = tr.querySelector('.remove-setup-student-btn');
            if (removeBtn) {
                removeBtn.addEventListener('click', async () => {
                    const label = `${s.name}${s.roll_number ? ' (' + s.roll_number + ')' : ''}`;
                    if (!confirm(`Move student ${label} to Recycle Bin?\n\nYou can restore this student along with all attendance, marks, and assignment records anytime from the Recycle Bin.`)) {
                        return;
                    }
                    removeBtn.disabled = true;
                    removeBtn.textContent = 'Moving...';
                    try {
                        const res = await fetchWithAuth(`/api/hod/students/${Number(s.user_id)}`, { method: 'DELETE' });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.message || 'Failed to remove student');
                        await Promise.all([loadSetupStudents(), loadStudentBin()]);
                        loadAnalytics(selectedAnalyticsYear);
                    } catch (err) {
                        alert(err.message);
                        removeBtn.disabled = false;
                        removeBtn.textContent = 'Remove';
                    }
                });
            }
            tbody.appendChild(tr);
        });
    }

    async function loadStudentBin() {
        const tbody = document.getElementById('setupStudentBinTableBody');
        const badge = document.getElementById('setupBinCountBadge');
        try {
            const res = await fetchWithAuth('/api/hod/students/bin');
            const rows = await res.json();
            if (!res.ok) throw new Error(rows.message || 'Failed to load Recycle Bin');
            const list = Array.isArray(rows) ? rows : [];
            if (badge) badge.textContent = String(list.length);
            if (!tbody) return;
            tbody.innerHTML = '';
            if (list.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-xs text-muted">Recycle bin is empty.</td></tr>';
                return;
            }
            list.forEach(item => {
                const c = item.counts || {};
                const summary = `Att: ${c.attendance || 0} | Marks: ${c.marks || 0} | Asgn: ${c.submissions || 0}`;
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td class="font-mono text-xs font-semibold text-primary">${escapeHtml(item.roll_number || 'N/A')}</td>
                    <td>
                        <div class="text-sm font-medium text-primary">${escapeHtml(item.name)}</div>
                        <div class="text-xs font-mono text-muted">${escapeHtml(item.email)}</div>
                    </td>
                    <td class="text-xs text-secondary">${item.academic_year ? `Year ${escapeHtml(item.academic_year)}` : '-'}</td>
                    <td class="text-xs font-mono text-secondary">${escapeHtml(summary)}</td>
                    <td class="text-xs font-mono text-muted">${escapeHtml(item.deleted_at || '-')}</td>
                    <td class="text-center">
                        <div style="display:inline-flex; gap:0.35rem; align-items:center; justify-content:center;">
                            <button type="button" class="btn btn-primary btn-sm restore-bin-student-btn">Restore</button>
                            <button type="button" class="btn btn-secondary btn-sm purge-bin-student-btn" style="color:#f43f5e; border-color:rgba(244,63,94,0.45);">Delete</button>
                        </div>
                    </td>
                `;

                const restoreBtn = tr.querySelector('.restore-bin-student-btn');
                restoreBtn.addEventListener('click', async () => {
                    const statusEl = document.getElementById('setupBinStatus');
                    restoreBtn.disabled = true;
                    restoreBtn.textContent = 'Restoring...';
                    try {
                        const rRes = await fetchWithAuth(`/api/hod/students/bin/${Number(item.bin_id)}/restore`, { method: 'POST' });
                        const rData = await rRes.json();
                        if (!rRes.ok) throw new Error(rData.message || 'Restore failed');
                        if (statusEl) {
                            statusEl.textContent = rData.message;
                            statusEl.classList.remove('hidden');
                        }
                        await Promise.all([loadStudentBin(), loadSetupStudents()]);
                        loadAnalytics(selectedAnalyticsYear);
                    } catch (err) {
                        alert(err.message);
                        restoreBtn.disabled = false;
                        restoreBtn.textContent = 'Restore';
                    }
                });

                const purgeBtn = tr.querySelector('.purge-bin-student-btn');
                purgeBtn.addEventListener('click', async () => {
                    if (!confirm(`Permanently delete ${item.name} from Recycle Bin? This CANNOT be undone.`)) return;
                    purgeBtn.disabled = true;
                    try {
                        const pRes = await fetchWithAuth(`/api/hod/students/bin/${Number(item.bin_id)}`, { method: 'DELETE' });
                        const pData = await pRes.json();
                        if (!pRes.ok) throw new Error(pData.message || 'Delete failed');
                        await loadStudentBin();
                    } catch (err) {
                        alert(err.message);
                        purgeBtn.disabled = false;
                    }
                });

                tbody.appendChild(tr);
            });
        } catch (err) {
            console.error('Recycle bin error:', err);
            if (tbody) tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-xs text-secondary">Error loading Recycle Bin: ${escapeHtml(err.message)}</td></tr>`;
        }
    }

    const setupBinCard = document.getElementById('setupStudentBinCard');
    const toggleStudentBinBtn = document.getElementById('toggleStudentBinBtn');
    const refreshStudentBinBtn = document.getElementById('refreshStudentBinBtn');
    const closeStudentBinBtn = document.getElementById('closeStudentBinBtn');
    if (toggleStudentBinBtn && setupBinCard) {
        toggleStudentBinBtn.addEventListener('click', () => {
            const isHidden = setupBinCard.classList.toggle('hidden');
            if (!isHidden) {
                loadStudentBin();
                setupBinCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });
    }
    if (refreshStudentBinBtn) refreshStudentBinBtn.addEventListener('click', loadStudentBin);
    if (closeStudentBinBtn && setupBinCard) {
        closeStudentBinBtn.addEventListener('click', () => setupBinCard.classList.add('hidden'));
    }

    async function loadSetupSection() {
        const yearSel = document.getElementById('setupYearSelect');
        const targetYear = yearSel ? yearSel.value : '3';
        document.querySelectorAll('.setup-year-pill').forEach(p => {
            p.classList.toggle('active', String(p.dataset.year) === String(targetYear));
        });
        const activeBatchBadge = document.getElementById('setupActiveBatchBadge');
        if (activeBatchBadge) activeBatchBadge.textContent = `Year ${targetYear}`;
        const yearLbl = document.getElementById('setupSubjectsYearLabel');
        if (yearLbl) yearLbl.textContent = targetYear;
        const subYearLbl = document.getElementById('manualSubYearLabel');
        if (subYearLbl) subYearLbl.textContent = targetYear;
        const stuYearLbl = document.getElementById('setupStudentsYearLabel');
        if (stuYearLbl) stuYearLbl.textContent = targetYear;

        const tbody = document.getElementById('setupSubjectsTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="p-4 text-center text-xs text-muted">Loading year subjects...</td></tr>';

        try {
            const [facRes, subRes] = await Promise.all([
                fetchWithAuth('/api/hod/faculty'),
                fetchWithAuth(`/api/hod/subjects?year=${encodeURIComponent(targetYear)}`)
            ]);
            cachedDepartmentFaculty = facRes.ok ? await facRes.json() : [];
            const subjects = subRes.ok ? await subRes.json() : [];
            populateManualSubjectFacultyDropdown();
            renderSetupSubjectsTable(subjects);
            await Promise.all([loadSetupStudents(), loadStudentBin()]);
        } catch (err) {
            console.error('Error loading setup section:', err);
            if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="p-4 text-center text-xs text-secondary">Failed to load year setup data.</td></tr>';
        }
    }

    function renderSetupSubjectsTable(subjects) {
        const tbody = document.getElementById('setupSubjectsTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!Array.isArray(subjects) || subjects.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-xs text-muted">No subjects configured for this year yet. Upload a Teachers & Subjects Excel above.</td></tr>';
            return;
        }

        subjects.forEach(sub => {
            const assigned = Array.isArray(sub.assigned_faculty) ? sub.assigned_faculty : [];
            const assignedIds = new Set(assigned.map(f => Number(f.user_id)));
            const unassignedFac = cachedDepartmentFaculty.filter(f => !assignedIds.has(Number(f.user_id)));

            const badgesHtml = assigned.length === 0
                ? '<span class="text-xs text-muted">Unassigned</span>'
                : `<div style="display:flex; flex-wrap:wrap; gap:0.35rem;">${assigned.map(f => `
                    <span class="badge badge-neutral" style="display:inline-flex; align-items:center; gap:0.35rem;">
                        <span>${escapeHtml(f.name)}</span>
                        <button type="button" class="unassign-fac-btn" data-subject-id="${Number(sub.subject_id)}" data-faculty-id="${Number(f.user_id)}"
                            title="Remove teacher from this subject"
                            style="background:none; border:none; color:inherit; cursor:pointer; font-weight:bold; padding:0 2px; line-height:1;">x</button>
                    </span>
                `).join('')}</div>`;

            const facOptions = unassignedFac.map(f => `<option value="${Number(f.user_id)}">${escapeHtml(f.name)} (${escapeHtml(f.email)})</option>`).join('');
            const assignHtml = unassignedFac.length === 0
                ? '<span class="text-xs text-muted">All dept teachers assigned</span>'
                : `<div style="display:flex; gap:0.4rem; align-items:center;">
                    <select class="form-control assign-fac-select" style="font-size:12px; padding:4px 8px;">
                        <option value="">Select teacher</option>
                        ${facOptions}
                    </select>
                    <button type="button" class="btn btn-secondary btn-sm assign-fac-btn" data-subject-id="${Number(sub.subject_id)}">Assign</button>
                   </div>`;

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="font-mono font-semibold text-xs text-primary">${escapeHtml(sub.course_code)}</td>
                <td class="text-sm font-medium text-primary">${escapeHtml(sub.subject_name)}</td>
                <td class="text-xs text-secondary">${escapeHtml(sub.semester || `Year ${sub.academic_year}`)}</td>
                <td>${badgesHtml}</td>
                <td>${assignHtml}</td>
            `;
            tbody.appendChild(tr);
        });

        tbody.querySelectorAll('.unassign-fac-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const sid = btn.dataset.subjectId;
                const fid = btn.dataset.facultyId;
                btn.disabled = true;
                try {
                    const res = await fetchWithAuth(`/api/hod/subjects/${sid}/faculty/${fid}`, { method: 'DELETE' });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.message || 'Failed to remove teacher');
                    await loadSetupSection();
                    loadAnalytics(selectedAnalyticsYear);
                } catch (err) {
                    alert(err.message);
                    btn.disabled = false;
                }
            });
        });

        tbody.querySelectorAll('.assign-fac-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const sid = btn.dataset.subjectId;
                const sel = btn.parentElement.querySelector('.assign-fac-select');
                const fid = sel ? sel.value : '';
                if (!fid) return alert('Please select a teacher first.');
                btn.disabled = true;
                try {
                    const res = await fetchWithAuth(`/api/hod/subjects/${sid}/faculty`, {
                        method: 'POST',
                        body: JSON.stringify({ faculty_id: Number(fid) })
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.message || 'Failed to assign teacher');
                    await loadSetupSection();
                    loadAnalytics(selectedAnalyticsYear);
                } catch (err) {
                    alert(err.message);
                    btn.disabled = false;
                }
            });
        });
    }

    const setupYearSelect = document.getElementById('setupYearSelect');
    function handleSetupYearChanged() {
        parsedStudentsBatch = [];
        parsedFacultyBatch = [];
        const stuInp = document.getElementById('studentExcelInput');
        const facInp = document.getElementById('facultyExcelInput');
        const stuBox = document.getElementById('studentPreviewBox');
        const facBox = document.getElementById('facultyPreviewBox');
        const stuCred = document.getElementById('studentExcelCredBox');
        const facCred = document.getElementById('facultyExcelCredBox');
        const mFacCred = document.getElementById('manualFacCredBox');
        const searchInp = document.getElementById('setupStudentSearchInput');
        if (stuInp) stuInp.value = '';
        if (facInp) facInp.value = '';
        if (stuBox) stuBox.classList.add('hidden');
        if (facBox) facBox.classList.add('hidden');
        if (stuCred) { stuCred.classList.add('hidden'); stuCred.textContent = ''; }
        if (facCred) { facCred.classList.add('hidden'); facCred.textContent = ''; }
        if (mFacCred) { mFacCred.classList.add('hidden'); mFacCred.textContent = ''; }
        if (searchInp) searchInp.value = '';
        const impStuBtn = document.getElementById('importStudentsBtn');
        const impFacBtn = document.getElementById('importFacultySubjectsBtn');
        if (impStuBtn) impStuBtn.disabled = true;
        if (impFacBtn) impFacBtn.disabled = true;
        ['studentImportStatus', 'facultyImportStatus', 'manualFacStatus', 'manualSubStatus'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = '';
        });
        loadSetupSection();
    }
    if (setupYearSelect) {
        setupYearSelect.addEventListener('change', handleSetupYearChanged);
    }
    document.querySelectorAll('.setup-year-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            if (!setupYearSelect) return;
            const yr = pill.dataset.year || '3';
            if (setupYearSelect.value !== yr) {
                setupYearSelect.value = yr;
                handleSetupYearChanged();
            }
        });
    });

    const refreshSetupBtn = document.getElementById('refreshSetupSubjectsBtn');
    if (refreshSetupBtn) refreshSetupBtn.addEventListener('click', loadSetupSection);

    // Template Downloads
    const dlStuTplBtn = document.getElementById('downloadStudentTemplateBtn');
    if (dlStuTplBtn) {
        dlStuTplBtn.addEventListener('click', () => {
            const yr = setupYearSelect ? setupYearSelect.value : '3';
            downloadXlsxSheet([
                {
                    roll_number: '2407350130101',
                    name: 'Sample Student Name',
                    email: 'sample.student@college.edu',
                    class: `IT-${yr}`,
                    semester: `${Number(yr) * 2 - 1}th Sem`,
                    phone: '9876543210',
                    parent_name: 'Sample Parent',
                    parent_phone: '9876500000'
                }
            ], 'Students', `CampusX_Students_Year${yr}_Template.xlsx`);
        });
    }

    const dlFacTplBtn = document.getElementById('downloadFacultyTemplateBtn');
    if (dlFacTplBtn) {
        dlFacTplBtn.addEventListener('click', () => {
            const yr = setupYearSelect ? setupYearSelect.value : '3';
            downloadXlsxSheet([
                {
                    course_code: `BCS${Number(yr) * 2 - 1}01`,
                    subject_name: 'Database Management System',
                    semester: `${Number(yr) * 2 - 1}th Sem`,
                    faculty_email: ''
                },
                {
                    course_code: `BCS${Number(yr) * 2 - 1}02`,
                    subject_name: 'Operating Systems',
                    semester: `${Number(yr) * 2 - 1}th Sem`,
                    faculty_email: ''
                }
            ], 'Subjects', `CampusX_Subjects_Year${yr}_Template.xlsx`);
        });
    }

    // Student Excel Preview
    const studentExcelInput = document.getElementById('studentExcelInput');
    const importStudentsBtn = document.getElementById('importStudentsBtn');
    if (studentExcelInput && importStudentsBtn) {
        studentExcelInput.addEventListener('change', async () => {
            const statusEl = document.getElementById('studentImportStatus');
            const box = document.getElementById('studentPreviewBox');
            const meta = document.getElementById('studentPreviewMeta');
            const tbody = document.getElementById('studentPreviewBody');
            parsedStudentsBatch = [];
            importStudentsBtn.disabled = true;
            if (statusEl) statusEl.textContent = '';

            const file = studentExcelInput.files && studentExcelInput.files[0];
            if (!file) {
                if (box) box.classList.add('hidden');
                return;
            }
            try {
                const rows = await readSpreadsheetRows(file);
                if (rows.length === 0) throw new Error('Spreadsheet is empty.');
                parsedStudentsBatch = rows.map(r => ({
                    roll_number: r.roll_number || r.roll || r.roll_no || '',
                    name: r.name || r.student_name || '',
                    email: r.email || r.student_email || '',
                    class: r.class || r.section || '',
                    semester: r.semester || r.sem || '',
                    phone: r.phone || r.mobile || '',
                    parent_name: r.parent_name || r.guardian_name || '',
                    parent_phone: r.parent_phone || r.guardian_phone || ''
                }));
                if (meta) meta.textContent = `Ready to preview ${parsedStudentsBatch.length} student row(s) (showing first 8):`;
                if (tbody) {
                    tbody.innerHTML = parsedStudentsBatch.slice(0, 8).map(s => `
                        <tr>
                            <td class="text-xs font-mono">${escapeHtml(s.roll_number || '-')}</td>
                            <td class="text-xs">${escapeHtml(s.name || '-')}</td>
                            <td class="text-xs">${escapeHtml(s.email || '-')}</td>
                            <td class="text-xs">${escapeHtml(s.class || '-')}</td>
                        </tr>
                    `).join('');
                }
                if (box) box.classList.remove('hidden');
                importStudentsBtn.disabled = false;
            } catch (err) {
                if (box) box.classList.add('hidden');
                if (statusEl) statusEl.textContent = err.message;
            }
        });

        importStudentsBtn.addEventListener('click', async () => {
            const yr = Number(setupYearSelect ? setupYearSelect.value : 3);
            const statusEl = document.getElementById('studentImportStatus');
            if (parsedStudentsBatch.length === 0) return;

            importStudentsBtn.disabled = true;
            if (statusEl) statusEl.textContent = 'Importing students...';
            try {
                const res = await fetchWithAuth('/api/hod/import/students', {
                    method: 'POST',
                    body: JSON.stringify({ academic_year: yr, students: parsedStudentsBatch })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Import failed');
                if (statusEl) statusEl.textContent = data.message;
                if (Array.isArray(data.credentials) && data.credentials.length > 0) {
                    downloadXlsxSheet(data.credentials, 'Credentials', `CampusX_Year${yr}_Student_Credentials_${Date.now()}.xlsx`);
                    const stuCred = document.getElementById('studentExcelCredBox');
                    const createdCreds = data.credentials.filter(c => c.status === 'Created');
                    if (stuCred) {
                        if (createdCreds.length > 0) {
                            const previewList = createdCreds.slice(0, 5).map(c => `${c.roll_number} (${c.email}) -> ${c.temp_password}`).join(' | ');
                            stuCred.textContent = `Year ${yr} New Student Temp Passwords (${createdCreds.length} created, full Excel downloaded): ${previewList}${createdCreds.length > 5 ? ' ...' : ''}`;
                        } else {
                            stuCred.textContent = `All ${data.credentials.length} Year ${yr} student(s) updated; existing passwords kept.`;
                        }
                        stuCred.classList.remove('hidden');
                    }
                }
                studentExcelInput.value = '';
                parsedStudentsBatch = [];
                document.getElementById('studentPreviewBox').classList.add('hidden');
                await loadSetupSection();
                loadSubjects(selectedAnalyticsYear);
                loadAnalytics(selectedAnalyticsYear);
            } catch (err) {
                if (statusEl) statusEl.textContent = 'Error: ' + err.message;
                importStudentsBtn.disabled = false;
            }
        });
    }

    // Year Subjects Excel Preview & Import (strictly subjects for selected year)
    const facultyExcelInput = document.getElementById('facultyExcelInput');
    const importFacultyBtn = document.getElementById('importFacultySubjectsBtn');
    if (facultyExcelInput && importFacultyBtn) {
        facultyExcelInput.addEventListener('change', async () => {
            const statusEl = document.getElementById('facultyImportStatus');
            const box = document.getElementById('facultyPreviewBox');
            const meta = document.getElementById('facultyPreviewMeta');
            const tbody = document.getElementById('facultyPreviewBody');
            parsedFacultyBatch = [];
            importFacultyBtn.disabled = true;
            if (statusEl) statusEl.textContent = '';

            const file = facultyExcelInput.files && facultyExcelInput.files[0];
            if (!file) {
                if (box) box.classList.add('hidden');
                return;
            }
            try {
                const rows = await readSpreadsheetRows(file);
                if (rows.length === 0) throw new Error('Spreadsheet is empty.');
                parsedFacultyBatch = rows.map(r => ({
                    course_code: r.course_code || r.subject_code || r.code || '',
                    subject_name: r.subject_name || r.subject || '',
                    faculty_email: r.faculty_email || r.teacher_email || '',
                    semester: r.semester || r.sem || ''
                }));
                if (meta) meta.textContent = `Ready: ${parsedFacultyBatch.length} subject(s) (first 8 shown):`;
                if (tbody) {
                    tbody.innerHTML = parsedFacultyBatch.slice(0, 8).map(m => `
                        <tr>
                            <td class="text-xs font-mono">${escapeHtml(m.course_code || '-')}</td>
                            <td class="text-xs">${escapeHtml(m.subject_name || '-')}</td>
                            <td class="text-xs">${escapeHtml(m.semester || '-')}</td>
                            <td class="text-xs font-mono">${escapeHtml(m.faculty_email || 'Unassigned')}</td>
                        </tr>
                    `).join('');
                }
                if (box) box.classList.remove('hidden');
                importFacultyBtn.disabled = false;
            } catch (err) {
                if (box) box.classList.add('hidden');
                if (statusEl) statusEl.textContent = err.message;
            }
        });

        importFacultyBtn.addEventListener('click', async () => {
            const yr = Number(setupYearSelect ? setupYearSelect.value : 3);
            const statusEl = document.getElementById('facultyImportStatus');
            if (parsedFacultyBatch.length === 0) return;

            importFacultyBtn.disabled = true;
            if (statusEl) statusEl.textContent = 'Importing subjects...';
            try {
                const res = await fetchWithAuth('/api/hod/import/faculty-subjects', {
                    method: 'POST',
                    body: JSON.stringify({ academic_year: yr, mappings: parsedFacultyBatch })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Import failed');
                if (statusEl) statusEl.textContent = data.message;
                facultyExcelInput.value = '';
                parsedFacultyBatch = [];
                document.getElementById('facultyPreviewBox').classList.add('hidden');
                await loadSetupSection();
                loadSubjects(selectedAnalyticsYear);
                loadAnalytics(selectedAnalyticsYear);
            } catch (err) {
                if (statusEl) statusEl.textContent = 'Error: ' + err.message;
                importFacultyBtn.disabled = false;
            }
        });
    }

    // ==========================================
    // DEPARTMENT FACULTY SETUP & DIRECTORY (EXCEL / MANUAL / EDIT / REMOVE)
    // ==========================================
    let parsedFacDirBatch = [];

    const hodFacultyModal = document.getElementById('hodFacultyModal');
    const hodFacultyEditForm = document.getElementById('hodFacultyEditForm');
    function openHodFacultyModal(fac) {
        if (!hodFacultyModal || !fac) return;
        document.getElementById('facModalUserId').value = String(fac.user_id);
        document.getElementById('facModalName').value = fac.name || '';
        document.getElementById('facModalEmail').value = fac.email || '';
        const st = document.getElementById('facModalStatus');
        if (st) { st.classList.add('hidden'); st.textContent = ''; }
        hodFacultyModal.classList.remove('hidden');
        hodFacultyModal.style.display = 'flex';
    }
    function closeHodFacultyModal() {
        if (!hodFacultyModal) return;
        hodFacultyModal.style.display = 'none';
        hodFacultyModal.classList.add('hidden');
    }
    const closeFacModalBtn = document.getElementById('closeFacModalBtn');
    const cancelFacModalBtn = document.getElementById('cancelFacModalBtn');
    if (closeFacModalBtn) closeFacModalBtn.addEventListener('click', closeHodFacultyModal);
    if (cancelFacModalBtn) cancelFacModalBtn.addEventListener('click', closeHodFacultyModal);
    if (hodFacultyModal) {
        hodFacultyModal.addEventListener('click', (e) => {
            if (e.target === hodFacultyModal) closeHodFacultyModal();
        });
    }
    if (hodFacultyEditForm) {
        hodFacultyEditForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fid = document.getElementById('facModalUserId').value.trim();
            const name = document.getElementById('facModalName').value.trim();
            const email = document.getElementById('facModalEmail').value.trim();
            const st = document.getElementById('facModalStatus');
            const saveBtn = document.getElementById('saveFacModalBtn');
            if (!fid) return;
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';
            try {
                const res = await fetchWithAuth(`/api/hod/faculty/${encodeURIComponent(fid)}`, {
                    method: 'PUT',
                    body: JSON.stringify({ name, email })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Failed to update faculty');
                if (st) {
                    st.textContent = data.message;
                    st.className = 'text-xs text-primary font-semibold';
                    st.classList.remove('hidden');
                }
                await loadFacultySetupSection();
                populateManualSubjectFacultyDropdown();
                loadAnalytics(selectedAnalyticsYear);
                setTimeout(closeHodFacultyModal, 700);
            } catch (err) {
                if (st) {
                    st.textContent = 'Error: ' + err.message;
                    st.className = 'text-xs text-secondary font-semibold';
                    st.classList.remove('hidden');
                }
            } finally {
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save faculty';
            }
        });
    }

    function renderFacultyDirectoryTable() {
        const tbody = document.getElementById('facDirectoryTableBody');
        const countEl = document.getElementById('facDirectoryCountBadge');
        if (countEl) countEl.textContent = String((cachedDepartmentFaculty || []).length);
        if (!tbody) return;

        const q = (document.getElementById('facDirectorySearchInput')?.value || '').trim().toLowerCase();
        const filtered = (cachedDepartmentFaculty || []).filter(f => {
            if (!q) return true;
            return String(f.name || '').toLowerCase().includes(q)
                || String(f.email || '').toLowerCase().includes(q)
                || String(f.subject_labels || '').toLowerCase().includes(q);
        });

        tbody.innerHTML = '';
        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-xs text-muted">${q ? `No faculty match "${escapeHtml(q)}".` : 'No faculty registered in department yet.'}</td></tr>`;
            return;
        }

        filtered.forEach(f => {
            const tr = document.createElement('tr');
            const labels = f.subject_labels
                ? `<span class="text-xs text-secondary">${escapeHtml(f.subject_labels)}</span>`
                : '<span class="text-xs text-muted">Unassigned</span>';
            tr.innerHTML = `
                <td class="text-sm font-medium text-primary">${escapeHtml(f.name)}</td>
                <td class="text-xs font-mono text-secondary">${escapeHtml(f.email)}</td>
                <td>${labels}</td>
                <td class="text-center">
                    <div style="display:inline-flex; gap:0.35rem; align-items:center; justify-content:center;">
                        <button type="button" class="btn btn-secondary btn-sm edit-fac-dir-btn">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm hod-btn-danger-outline remove-fac-dir-btn">Remove</button>
                    </div>
                </td>
            `;
            tr.querySelector('.edit-fac-dir-btn').addEventListener('click', () => openHodFacultyModal(f));
            const remBtn = tr.querySelector('.remove-fac-dir-btn');
            remBtn.addEventListener('click', async () => {
                if (!confirm(`Archive and remove faculty "${f.name}" (${f.email})?\n\nTheir profile, subject links, and assignments will move safely to Data Vault Bin for 1-click restoration.`)) {
                    return;
                }
                remBtn.disabled = true;
                remBtn.textContent = 'Removing...';
                try {
                    const res = await fetchWithAuth('/api/hod/vault/remove', {
                        method: 'POST',
                        body: JSON.stringify({ scope: 'faculty', target: Number(f.user_id) })
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.message || 'Failed to remove faculty');
                    await Promise.all([loadFacultySetupSection(), loadVaultSummary()]);
                    populateManualSubjectFacultyDropdown();
                    if (currentTabName === 'setup') loadSetupSection();
                    loadAnalytics(selectedAnalyticsYear);
                } catch (err) {
                    alert(err.message);
                    remBtn.disabled = false;
                    remBtn.textContent = 'Remove';
                }
            });
            tbody.appendChild(tr);
        });
    }

    async function loadFacultySetupSection() {
        const tbody = document.getElementById('facDirectoryTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-xs text-muted">Loading department faculty...</td></tr>';
        try {
            const [res] = await Promise.all([
                fetchWithAuth('/api/hod/faculty'),
                loadVaultSummary()
            ]);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Failed to load faculty');
            cachedDepartmentFaculty = Array.isArray(data) ? data : [];
            renderFacultyDirectoryTable();
            populateManualSubjectFacultyDropdown();
        } catch (err) {
            console.error('Faculty directory error:', err);
            if (tbody) tbody.innerHTML = `<tr><td colspan="4" class="p-4 text-center text-xs text-secondary">${escapeHtml(err.message)}</td></tr>`;
        }
    }

    const facSetupBinCard = document.getElementById('facSetupBinCard');
    const toggleFacBinBtn = document.getElementById('toggleFacBinBtn');
    const refreshFacBinBtn = document.getElementById('refreshFacBinBtn');
    const closeFacBinBtn = document.getElementById('closeFacBinBtn');
    if (toggleFacBinBtn && facSetupBinCard) {
        toggleFacBinBtn.addEventListener('click', () => {
            const isHidden = facSetupBinCard.classList.toggle('hidden');
            if (!isHidden) {
                loadVaultSummary();
                facSetupBinCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });
    }
    if (refreshFacBinBtn) refreshFacBinBtn.addEventListener('click', loadVaultSummary);
    if (closeFacBinBtn && facSetupBinCard) {
        closeFacBinBtn.addEventListener('click', () => facSetupBinCard.classList.add('hidden'));
    }

    const facDirSearchInput = document.getElementById('facDirectorySearchInput');
    if (facDirSearchInput) facDirSearchInput.addEventListener('input', renderFacultyDirectoryTable);
    const refreshFacDirBtn = document.getElementById('refreshFacDirectoryBtn');
    if (refreshFacDirBtn) refreshFacDirBtn.addEventListener('click', loadFacultySetupSection);

    const dlFacDirTplBtn = document.getElementById('downloadFacDirTemplateBtn');
    if (dlFacDirTplBtn) {
        dlFacDirTplBtn.addEventListener('click', () => {
            downloadXlsxSheet([
                { name: 'Prof. Vivek Jaiswal', email: 'vivek.jaiswal@college.edu', password: '' },
                { name: 'Prof. Anjali Verma', email: 'anjali.verma@college.edu', password: '' }
            ], 'Faculty', 'CampusX_Department_Faculty_Template.xlsx');
        });
    }

    const facDirExcelInput = document.getElementById('facDirExcelInput');
    const facDirImportBtn = document.getElementById('facDirImportBtn');
    if (facDirExcelInput && facDirImportBtn) {
        facDirExcelInput.addEventListener('change', async () => {
            const statusEl = document.getElementById('facDirImportStatus');
            const box = document.getElementById('facDirPreviewBox');
            const meta = document.getElementById('facDirPreviewMeta');
            const tbody = document.getElementById('facDirPreviewBody');
            parsedFacDirBatch = [];
            facDirImportBtn.disabled = true;
            if (statusEl) statusEl.textContent = '';

            const file = facDirExcelInput.files && facDirExcelInput.files[0];
            if (!file) {
                if (box) box.classList.add('hidden');
                return;
            }
            try {
                const rows = await readSpreadsheetRows(file);
                if (rows.length === 0) throw new Error('Spreadsheet is empty.');
                parsedFacDirBatch = rows.map(r => ({
                    name: r.name || r.faculty_name || r.teacher_name || '',
                    email: r.email || r.faculty_email || r.teacher_email || '',
                    password: r.password || r.initial_password || ''
                }));
                if (meta) meta.textContent = `Ready: ${parsedFacDirBatch.length} faculty account(s) (first 8 shown):`;
                if (tbody) {
                    tbody.innerHTML = parsedFacDirBatch.slice(0, 8).map(f => `
                        <tr>
                            <td class="text-xs">${escapeHtml(f.name || '-')}</td>
                            <td class="text-xs font-mono">${escapeHtml(f.email || '-')}</td>
                            <td class="text-xs font-mono">${escapeHtml(f.password ? 'Custom' : 'faculty123')}</td>
                        </tr>
                    `).join('');
                }
                if (box) box.classList.remove('hidden');
                facDirImportBtn.disabled = false;
            } catch (err) {
                if (box) box.classList.add('hidden');
                if (statusEl) statusEl.textContent = err.message;
            }
        });

        facDirImportBtn.addEventListener('click', async () => {
            const statusEl = document.getElementById('facDirImportStatus');
            const credBox = document.getElementById('facDirExcelCredBox');
            if (parsedFacDirBatch.length === 0) return;

            facDirImportBtn.disabled = true;
            if (statusEl) statusEl.textContent = 'Importing faculty...';
            if (credBox) credBox.classList.add('hidden');

            try {
                const res = await fetchWithAuth('/api/hod/import/faculty', {
                    method: 'POST',
                    body: JSON.stringify({ faculty: parsedFacDirBatch })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Faculty import failed');
                if (statusEl) statusEl.textContent = data.message;

                if (Array.isArray(data.credentials) && data.credentials.length > 0) {
                    downloadXlsxSheet(data.credentials, 'FacultyCreds', `CampusX_Department_Faculty_Credentials_${Date.now()}.xlsx`);
                    const createdCreds = data.credentials.filter(c => c.status === 'Created');
                    if (credBox) {
                        if (createdCreds.length > 0) {
                            const previewList = createdCreds.slice(0, 5).map(c => `${c.name} (${c.email}) -> ${c.temp_password}`).join(' | ');
                            credBox.textContent = `New Faculty Login Passwords (${createdCreds.length} created, full Excel downloaded; must change on 1st login): ${previewList}${createdCreds.length > 5 ? ' ...' : ''}`;
                        } else {
                            credBox.textContent = `All ${data.credentials.length} faculty updated; existing passwords kept.`;
                        }
                        credBox.classList.remove('hidden');
                    }
                }
                facDirExcelInput.value = '';
                parsedFacDirBatch = [];
                document.getElementById('facDirPreviewBox').classList.add('hidden');
                await loadFacultySetupSection();
                loadAnalytics(selectedAnalyticsYear);
            } catch (err) {
                if (statusEl) statusEl.textContent = 'Error: ' + err.message;
                facDirImportBtn.disabled = false;
            }
        });
    }

    // Manual Add Faculty Handler
    const manualAddFacultyForm = document.getElementById('manualAddFacultyForm');
    if (manualAddFacultyForm) {
        manualAddFacultyForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('manualFacName').value.trim();
            const email = document.getElementById('manualFacEmail').value.trim();
            const password = document.getElementById('manualFacPassword').value.trim();
            const statusEl = document.getElementById('manualFacStatus');
            const credBox = document.getElementById('manualFacCredBox');
            const submitBtn = document.getElementById('manualAddFacBtn');

            if (credBox) { credBox.classList.add('hidden'); credBox.textContent = ''; }
            if (statusEl) statusEl.textContent = 'Adding faculty...';
            submitBtn.disabled = true;

            try {
                const payload = { name, email };
                if (password) payload.password = password;
                const res = await fetchWithAuth('/api/hod/faculty', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Failed to add faculty');

                if (statusEl) statusEl.textContent = data.message;
                if (credBox && data.faculty && data.temp_password) {
                    credBox.textContent = `Account Ready -> Email: ${data.faculty.email} | Temporary Password: ${data.temp_password}`;
                    credBox.classList.remove('hidden');
                }
                manualAddFacultyForm.reset();
                await loadFacultySetupSection();
                if (currentTabName === 'setup') await loadSetupSection();
                loadAnalytics(selectedAnalyticsYear);
            } catch (err) {
                if (statusEl) statusEl.textContent = 'Error: ' + err.message;
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    // Manual Add Subject Handler
    const manualAddSubjectForm = document.getElementById('manualAddSubjectForm');
    if (manualAddSubjectForm) {
        manualAddSubjectForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const yr = Number(setupYearSelect ? setupYearSelect.value : 3);
            const course_code = document.getElementById('manualSubCode').value.trim();
            const subject_name = document.getElementById('manualSubName').value.trim();
            const semester = document.getElementById('manualSubSemester').value.trim();
            const faculty_id = document.getElementById('manualSubFacultySelect').value;
            const statusEl = document.getElementById('manualSubStatus');
            const submitBtn = document.getElementById('manualAddSubBtn');

            if (statusEl) statusEl.textContent = 'Adding subject...';
            submitBtn.disabled = true;

            try {
                const payload = { course_code, subject_name, academic_year: yr };
                if (semester) payload.semester = semester;
                if (faculty_id) payload.faculty_id = Number(faculty_id);

                const res = await fetchWithAuth('/api/hod/subjects', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Failed to add subject');

                if (statusEl) statusEl.textContent = data.message;
                manualAddSubjectForm.reset();
                await loadSetupSection();
                loadSubjects(selectedAnalyticsYear);
                loadAnalytics(selectedAnalyticsYear);
            } catch (err) {
                if (statusEl) statusEl.textContent = 'Error: ' + err.message;
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    // Year Students Search & Modal (Add / Edit Student)
    const setupStudentSearchInput = document.getElementById('setupStudentSearchInput');
    if (setupStudentSearchInput) {
        setupStudentSearchInput.addEventListener('input', renderSetupStudentsTable);
    }
    const refreshSetupStudentsBtn = document.getElementById('refreshSetupStudentsBtn');
    if (refreshSetupStudentsBtn) {
        refreshSetupStudentsBtn.addEventListener('click', loadSetupStudents);
    }

    const hodStudentModal = document.getElementById('hodStudentModal');
    const hodStudentForm = document.getElementById('hodStudentForm');
    function openHodStudentModal(student = null) {
        if (!hodStudentModal || !hodStudentForm) return;
        const isEdit = Boolean(student && student.user_id);
        const curYear = setupYearSelect ? setupYearSelect.value : '3';

        document.getElementById('stuModalUserId').value = isEdit ? String(student.user_id) : '';
        document.getElementById('stuModalTitle').textContent = isEdit ? `Edit student: ${student.name}` : 'Add student manually';
        document.getElementById('stuModalSubtitle').textContent = isEdit
            ? 'Update academic identity, year, or contact details'
            : `Create a new student account in Year ${curYear} and auto-enroll`;
        document.getElementById('stuModalName').value = isEdit ? (student.name || '') : '';
        document.getElementById('stuModalRoll').value = isEdit ? (student.roll_number || '') : '';
        document.getElementById('stuModalEmail').value = isEdit ? (student.email || '') : '';
        document.getElementById('stuModalYear').value = isEdit && student.academic_year ? String(student.academic_year) : String(curYear);
        document.getElementById('stuModalClass').value = isEdit ? (student.class || '') : `IT-${curYear}`;
        document.getElementById('stuModalSemester').value = isEdit ? (student.semester || '') : `${Number(curYear) * 2 - 1}th Sem`;
        document.getElementById('stuModalPhone').value = isEdit ? (student.phone || '') : '';
        document.getElementById('stuModalBloodGroup').value = isEdit ? (student.blood_group || '') : '';
        document.getElementById('stuModalParentName').value = isEdit ? (student.parent_name || '') : '';
        document.getElementById('stuModalParentPhone').value = isEdit ? (student.parent_phone || '') : '';
        document.getElementById('stuModalAddress').value = isEdit ? (student.address || '') : '';

        const statusEl = document.getElementById('stuModalStatus');
        const credBox = document.getElementById('stuModalCredBox');
        if (statusEl) { statusEl.classList.add('hidden'); statusEl.textContent = ''; }
        if (credBox) { credBox.classList.add('hidden'); credBox.textContent = ''; }

        hodStudentModal.classList.remove('hidden');
        hodStudentModal.style.display = 'flex';
    }

    function closeHodStudentModal() {
        if (!hodStudentModal) return;
        hodStudentModal.classList.add('hidden');
        hodStudentModal.style.display = 'none';
    }

    const openAddStudentModalBtn = document.getElementById('openAddStudentModalBtn');
    if (openAddStudentModalBtn) openAddStudentModalBtn.addEventListener('click', () => openHodStudentModal(null));
    const closeStuModalBtn = document.getElementById('closeStuModalBtn');
    if (closeStuModalBtn) closeStuModalBtn.addEventListener('click', closeHodStudentModal);
    const cancelStuModalBtn = document.getElementById('cancelStuModalBtn');
    if (cancelStuModalBtn) cancelStuModalBtn.addEventListener('click', closeHodStudentModal);
    if (hodStudentModal) {
        hodStudentModal.addEventListener('click', (e) => {
            if (e.target === hodStudentModal) closeHodStudentModal();
        });
    }

    if (hodStudentForm) {
        hodStudentForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const userId = document.getElementById('stuModalUserId').value.trim();
            const isEdit = Boolean(userId);
            const saveBtn = document.getElementById('saveStuModalBtn');
            const statusEl = document.getElementById('stuModalStatus');
            const credBox = document.getElementById('stuModalCredBox');

            const payload = {
                name: document.getElementById('stuModalName').value.trim(),
                roll_number: document.getElementById('stuModalRoll').value.trim(),
                email: document.getElementById('stuModalEmail').value.trim(),
                academic_year: Number(document.getElementById('stuModalYear').value),
                class: document.getElementById('stuModalClass').value.trim(),
                semester: document.getElementById('stuModalSemester').value.trim(),
                phone: document.getElementById('stuModalPhone').value.trim(),
                blood_group: document.getElementById('stuModalBloodGroup').value,
                parent_name: document.getElementById('stuModalParentName').value.trim(),
                parent_phone: document.getElementById('stuModalParentPhone').value.trim(),
                address: document.getElementById('stuModalAddress').value.trim()
            };

            if (statusEl) statusEl.classList.add('hidden');
            if (credBox) credBox.classList.add('hidden');
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';

            try {
                const url = isEdit ? `/api/hod/students/${encodeURIComponent(userId)}` : '/api/hod/students';
                const res = await fetchWithAuth(url, {
                    method: isEdit ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Failed to save student');

                if (statusEl) {
                    statusEl.textContent = data.message;
                    statusEl.className = 'text-xs text-primary font-semibold';
                    statusEl.classList.remove('hidden');
                }
                if (!isEdit && data.temp_password && credBox) {
                    credBox.textContent = `New Student Login -> ID: ${payload.roll_number} (${payload.email}) | Temporary Password: ${data.temp_password}`;
                    credBox.classList.remove('hidden');
                }
                await loadSetupStudents();
                loadAnalytics(selectedAnalyticsYear);
                if (isEdit) {
                    setTimeout(closeHodStudentModal, 900);
                }
            } catch (err) {
                if (statusEl) {
                    statusEl.textContent = 'Error: ' + err.message;
                    statusEl.className = 'text-xs text-secondary font-semibold';
                    statusEl.classList.remove('hidden');
                }
            } finally {
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save student';
            }
        });
    }

    // ==========================================
    // 6. BULK DATA VAULT (REMOVE / DOWNLOAD / RESTORE BY YEAR, FACULTY, SUBJECT)
    // ==========================================
    let cachedVaultSummary = { years: [], faculty: [], subjects: [], bin: [] };

    const vaultScopeSelect = document.getElementById('vaultScopeSelect');
    const vaultTargetSelect = document.getElementById('vaultTargetSelect');
    const vaultTargetPreview = document.getElementById('vaultTargetPreview');
    const vaultActionStatus = document.getElementById('vaultActionStatus');
    const vaultBinStatus = document.getElementById('vaultBinStatus');

    function setVaultStatus(el, msg, isError = false) {
        if (!el) return;
        el.textContent = msg;
        el.className = isError ? 'hod-cred-alert text-secondary' : 'hod-cred-alert text-primary';
        el.classList.remove('hidden');
    }

    function updateVaultTargetPreview() {
        if (!vaultScopeSelect || !vaultTargetSelect || !vaultTargetPreview) return;
        const scope = vaultScopeSelect.value;
        document.querySelectorAll('.vault-scope-pill').forEach(p => {
            p.classList.toggle('active', p.dataset.scope === scope);
        });
        const target = vaultTargetSelect.value;
        if (!target) {
            vaultTargetPreview.innerHTML = '<span>No target selected.</span>';
            return;
        }
        if (scope === 'year') {
            const yr = (cachedVaultSummary.years || []).find(y => String(y.year) === String(target));
            vaultTargetPreview.innerHTML = yr
                ? `<span class="hod-stat-chip">Batch: <strong>Year ${Number(yr.year)}</strong></span>
                   <span class="hod-stat-chip">Students: <strong>${Number(yr.students)}</strong></span>
                   <span class="hod-stat-chip">Subjects: <strong>${Number(yr.subjects)}</strong></span>
                   <span class="hod-stat-chip">Attendance records: <strong>${Number(yr.attendance)}</strong></span>`
                : '<span>Select a year.</span>';
        } else if (scope === 'faculty') {
            const f = (cachedVaultSummary.faculty || []).find(x => String(x.user_id) === String(target));
            vaultTargetPreview.innerHTML = f
                ? `<span class="hod-stat-chip">Teacher: <strong>${escapeHtml(f.name)}</strong></span>
                   <span class="hod-stat-chip">Subjects linked: <strong>${Number(f.subjects_count)}</strong></span>
                   <span class="hod-stat-chip">Assignments created: <strong>${Number(f.assignments_count)}</strong></span>
                   <span class="text-xs text-muted">Subjects &amp; student marks remain intact if teacher is archived</span>`
                : '<span>Select a faculty member.</span>';
        } else if (scope === 'subject') {
            const s = (cachedVaultSummary.subjects || []).find(x => String(x.subject_id) === String(target));
            vaultTargetPreview.innerHTML = s
                ? `<span class="hod-stat-chip">Course: <strong>${escapeHtml(s.course_code)} (Yr ${Number(s.academic_year)})</strong></span>
                   <span class="hod-stat-chip">Enrolled: <strong>${Number(s.enrolled_count)}</strong></span>
                   <span class="hod-stat-chip">Attendance: <strong>${Number(s.attendance_count)}</strong></span>
                   <span class="hod-stat-chip">Marks: <strong>${Number(s.marks_count)}</strong></span>`
                : '<span>Select a subject.</span>';
        }
    }

    function populateVaultTargets() {
        if (!vaultScopeSelect || !vaultTargetSelect) return;
        const scope = vaultScopeSelect.value;
        const prev = vaultTargetSelect.value;
        vaultTargetSelect.innerHTML = '';

        if (scope === 'year') {
            (cachedVaultSummary.years || []).forEach(y => {
                const opt = document.createElement('option');
                opt.value = String(y.year);
                opt.textContent = `Year ${y.year} (${y.students} students, ${y.subjects} subjects)`;
                vaultTargetSelect.appendChild(opt);
            });
        } else if (scope === 'faculty') {
            const list = cachedVaultSummary.faculty || [];
            if (list.length === 0) {
                const opt = document.createElement('option');
                opt.value = '';
                opt.textContent = 'No faculty found in department';
                vaultTargetSelect.appendChild(opt);
            } else {
                list.forEach(f => {
                    const opt = document.createElement('option');
                    opt.value = String(f.user_id);
                    opt.textContent = `${f.name} (${f.email}) - ${f.subjects_count} subjects`;
                    vaultTargetSelect.appendChild(opt);
                });
            }
        } else if (scope === 'subject') {
            const list = cachedVaultSummary.subjects || [];
            if (list.length === 0) {
                const opt = document.createElement('option');
                opt.value = '';
                opt.textContent = 'No subjects found in department';
                vaultTargetSelect.appendChild(opt);
            } else {
                list.forEach(s => {
                    const opt = document.createElement('option');
                    opt.value = String(s.subject_id);
                    opt.textContent = `Yr ${s.academic_year} | ${s.course_code} - ${s.subject_name} (${s.enrolled_count} stu, ${s.attendance_count} att)`;
                    vaultTargetSelect.appendChild(opt);
                });
            }
        }

        if (prev && Array.from(vaultTargetSelect.options).some(o => o.value === prev)) {
            vaultTargetSelect.value = prev;
        }
        updateVaultTargetPreview();
    }

    function formatVaultSummaryCounts(summary) {
        if (!summary || typeof summary !== 'object') return '-';
        const parts = [];
        if (summary.students) parts.push(`${summary.students} students`);
        if (summary.faculty) parts.push(`${summary.faculty} faculty`);
        if (summary.subjects) parts.push(`${summary.subjects} subjects`);
        if (summary.primary_subjects) parts.push(`${summary.primary_subjects} primary sub`);
        if (summary.enrollments) parts.push(`${summary.enrollments} enrollments`);
        if (summary.attendance_records) parts.push(`${summary.attendance_records} attendance`);
        if (summary.internal_marks) parts.push(`${summary.internal_marks} marks`);
        if (summary.assignments) parts.push(`${summary.assignments} assignments`);
        return parts.length > 0 ? parts.join(', ') : 'Empty archive';
    }

    function bindBinActionHandlers(tbody, statusEl) {
        if (!tbody) return;

        tbody.querySelectorAll('.vault-bin-restore-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const binId = btn.dataset.binId;
                btn.disabled = true;
                btn.textContent = 'Restoring...';
                try {
                    const res = await fetchWithAuth(`/api/hod/vault/bin/${encodeURIComponent(binId)}/restore`, { method: 'POST' });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.message || 'Restore failed');
                    setVaultStatus(statusEl, data.message);
                    await Promise.all([loadVaultSummary(), loadSubjects(selectedAnalyticsYear), loadAnalytics(selectedAnalyticsYear)]);
                    if (currentTabName === 'setup') loadSetupSection();
                    if (currentTabName === 'facSetup') loadFacultySetupSection();
                } catch (err) {
                    setVaultStatus(statusEl, 'Restore error: ' + err.message, true);
                } finally {
                    btn.disabled = false;
                    btn.textContent = 'Restore';
                }
            });
        });

        tbody.querySelectorAll('.vault-bin-dl-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const binId = btn.dataset.binId;
                btn.disabled = true;
                try {
                    await downloadAuthenticatedFile(`/api/hod/vault/bin/${encodeURIComponent(binId)}/download`, `CampusX_Vault_Bin_${binId}.json`);
                } catch (err) {
                    setVaultStatus(statusEl, 'Download error: ' + err.message, true);
                } finally {
                    btn.disabled = false;
                }
            });
        });

        tbody.querySelectorAll('.vault-bin-purge-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const binId = btn.dataset.binId;
                if (!confirm('Permanently delete this archived snapshot? This cannot be undone unless you downloaded the JSON archive.')) return;
                btn.disabled = true;
                try {
                    const res = await fetchWithAuth(`/api/hod/vault/bin/${encodeURIComponent(binId)}`, { method: 'DELETE' });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.message || 'Purge failed');
                    setVaultStatus(statusEl, data.message);
                    await loadVaultSummary();
                } catch (err) {
                    setVaultStatus(statusEl, 'Purge error: ' + err.message, true);
                } finally {
                    btn.disabled = false;
                }
            });
        });
    }

    function renderFacultyBinTable() {
        const tbody = document.getElementById('facSetupBinTableBody');
        const badge = document.getElementById('facBinCountBadge');
        const facBinStatus = document.getElementById('facBinStatus');
        const facBin = (Array.isArray(cachedVaultSummary.bin) ? cachedVaultSummary.bin : [])
            .filter(item => item.scope_type === 'faculty');
        if (badge) badge.textContent = String(facBin.length);
        if (!tbody) return;

        tbody.innerHTML = '';
        if (facBin.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="p-6 text-center text-xs text-muted">Faculty recycle bin is empty.</td></tr>';
            return;
        }

        facBin.forEach(item => {
            const tr = document.createElement('tr');
            const summaryText = formatVaultSummaryCounts(item.summary);
            tr.innerHTML = `
                <td class="text-sm font-medium text-primary">${escapeHtml(item.title)}</td>
                <td class="text-xs text-secondary">${escapeHtml(summaryText)}</td>
                <td class="text-xs text-muted font-mono">${escapeHtml(item.deleted_at || '')}</td>
                <td class="text-center">
                    <div style="display:flex; flex-wrap:wrap; gap:0.35rem; justify-content:center;">
                        <button type="button" class="btn btn-primary btn-sm vault-bin-restore-btn" data-bin-id="${Number(item.bin_id)}">Restore</button>
                        <button type="button" class="btn btn-secondary btn-sm vault-bin-dl-btn" data-bin-id="${Number(item.bin_id)}">Download</button>
                        <button type="button" class="btn btn-secondary btn-sm hod-btn-danger-outline vault-bin-purge-btn" data-bin-id="${Number(item.bin_id)}">Delete</button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        bindBinActionHandlers(tbody, facBinStatus);
    }

    function renderVaultBinTable() {
        const tbody = document.getElementById('vaultBinTableBody');
        const badge = document.getElementById('sidebarVaultBadge');
        const bin = Array.isArray(cachedVaultSummary.bin) ? cachedVaultSummary.bin : [];
        if (badge) badge.textContent = String(bin.length);

        renderFacultyBinTable();
        if (!tbody) return;

        tbody.innerHTML = '';
        if (bin.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-xs text-muted">No archived snapshots in the vault bin yet.</td></tr>';
            return;
        }

        bin.forEach(item => {
            const tr = document.createElement('tr');
            const scopeLabel = item.scope_type ? item.scope_type.toUpperCase() : 'ARCHIVE';
            const summaryText = formatVaultSummaryCounts(item.summary);
            tr.innerHTML = `
                <td><span class="badge badge-neutral">${escapeHtml(scopeLabel)}</span></td>
                <td class="text-sm font-medium text-primary">${escapeHtml(item.title)}</td>
                <td class="text-xs text-secondary">${escapeHtml(summaryText)}</td>
                <td class="text-xs text-muted font-mono">${escapeHtml(item.deleted_at || '')}</td>
                <td class="text-center">
                    <div style="display:flex; flex-wrap:wrap; gap:0.35rem; justify-content:center;">
                        <button type="button" class="btn btn-primary btn-sm vault-bin-restore-btn" data-bin-id="${Number(item.bin_id)}">Restore all</button>
                        <button type="button" class="btn btn-secondary btn-sm vault-bin-dl-btn" data-bin-id="${Number(item.bin_id)}">Download</button>
                        <button type="button" class="btn btn-secondary btn-sm hod-btn-danger-outline vault-bin-purge-btn" data-bin-id="${Number(item.bin_id)}">Purge</button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        bindBinActionHandlers(tbody, vaultBinStatus);
    }

    async function loadVaultSummary() {
        try {
            const res = await fetchWithAuth('/api/hod/vault/summary');
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Failed to load vault summary');
            cachedVaultSummary = data;
            populateVaultTargets();
            renderVaultBinTable();
        } catch (err) {
            console.error('Vault summary error:', err);
            setVaultStatus(vaultActionStatus, 'Unable to load vault summary: ' + err.message, true);
        }
    }

    if (vaultScopeSelect) vaultScopeSelect.addEventListener('change', populateVaultTargets);
    if (vaultTargetSelect) vaultTargetSelect.addEventListener('change', updateVaultTargetPreview);
    document.querySelectorAll('.vault-scope-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            if (!vaultScopeSelect) return;
            const sc = pill.dataset.scope || 'year';
            if (vaultScopeSelect.value !== sc) {
                vaultScopeSelect.value = sc;
                populateVaultTargets();
            }
        });
    });

    const vaultRefreshBtn = document.getElementById('vaultRefreshBtn');
    const vaultBinRefreshBtn = document.getElementById('vaultBinRefreshBtn');
    if (vaultRefreshBtn) vaultRefreshBtn.addEventListener('click', loadVaultSummary);
    if (vaultBinRefreshBtn) vaultBinRefreshBtn.addEventListener('click', loadVaultSummary);

    const vaultDownloadJsonBtn = document.getElementById('vaultDownloadJsonBtn');
    if (vaultDownloadJsonBtn) {
        vaultDownloadJsonBtn.addEventListener('click', async () => {
            const scope = vaultScopeSelect ? vaultScopeSelect.value : '';
            const target = vaultTargetSelect ? vaultTargetSelect.value : '';
            if (!scope || !target) return alert('Select a target first.');
            vaultDownloadJsonBtn.disabled = true;
            vaultDownloadJsonBtn.textContent = 'Preparing JSON...';
            try {
                const url = `/api/hod/vault/export?scope=${encodeURIComponent(scope)}&target=${encodeURIComponent(target)}&format=download`;
                await downloadAuthenticatedFile(url, `CampusX_${scope}_${target}.json`);
                setVaultStatus(vaultActionStatus, 'Restorable JSON archive downloaded successfully.');
            } catch (err) {
                setVaultStatus(vaultActionStatus, 'JSON export error: ' + err.message, true);
            } finally {
                vaultDownloadJsonBtn.disabled = false;
                vaultDownloadJsonBtn.textContent = 'Download JSON archive';
            }
        });
    }

    const vaultDownloadExcelBtn = document.getElementById('vaultDownloadExcelBtn');
    if (vaultDownloadExcelBtn) {
        vaultDownloadExcelBtn.addEventListener('click', async () => {
            const scope = vaultScopeSelect ? vaultScopeSelect.value : '';
            const target = vaultTargetSelect ? vaultTargetSelect.value : '';
            if (!scope || !target) return alert('Select a target first.');
            vaultDownloadExcelBtn.disabled = true;
            vaultDownloadExcelBtn.textContent = 'Generating Excel...';
            try {
                const res = await fetchWithAuth(`/api/hod/vault/export?scope=${encodeURIComponent(scope)}&target=${encodeURIComponent(target)}&format=json`);
                const snapshot = await res.json();
                if (!res.ok) throw new Error(snapshot.message || 'Export failed');

                const d = snapshot.data || {};
                const wb = XLSX.utils.book_new();
                const addSheet = (rows, sheetName) => {
                    if (Array.isArray(rows) && rows.length > 0) {
                        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName.slice(0, 31));
                    }
                };
                if (d.faculty) addSheet([d.faculty], 'Faculty');
                if (d.subject) addSheet([d.subject], 'Subject');
                addSheet(d.students, 'Students');
                addSheet(d.subjects, 'Subjects');
                addSheet(d.primary_subjects, 'Primary_Subjects');
                addSheet(d.faculty_subjects, 'Faculty_Links');
                addSheet(d.enrollments, 'Enrollments');
                addSheet(d.attendance_records, 'Attendance');
                addSheet(d.internal_marks, 'Internal_Marks');
                addSheet(d.assignments, 'Assignments');
                addSheet(d.assignment_submissions, 'Submissions');
                if (wb.SheetNames.length === 0) {
                    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ Info: 'No records present in this scope.' }]), 'Summary');
                }
                const safeTitle = String(snapshot.title || scope).replace(/[^a-zA-Z0-9_-]+/g, '_');
                XLSX.writeFile(wb, `CampusX_${scope}_${safeTitle}.xlsx`);
                setVaultStatus(vaultActionStatus, `Excel workbook exported for ${snapshot.title}.`);
            } catch (err) {
                setVaultStatus(vaultActionStatus, 'Excel export error: ' + err.message, true);
            } finally {
                vaultDownloadExcelBtn.disabled = false;
                vaultDownloadExcelBtn.textContent = 'Download Excel (.xlsx)';
            }
        });
    }

    const vaultRemoveBtn = document.getElementById('vaultRemoveBtn');
    if (vaultRemoveBtn) {
        vaultRemoveBtn.addEventListener('click', async () => {
            const scope = vaultScopeSelect ? vaultScopeSelect.value : '';
            const target = vaultTargetSelect ? vaultTargetSelect.value : '';
            if (!scope || !target) return alert('Select a target first.');
            const targetLabel = vaultTargetSelect.options[vaultTargetSelect.selectedIndex]?.textContent || target;
            if (!confirm(`Archive and REMOVE all data for "${targetLabel}"?\n\nEverything will be safely saved in the Vault Bin so you can restore it anytime in 1 click.`)) {
                return;
            }
            vaultRemoveBtn.disabled = true;
            vaultRemoveBtn.textContent = 'Archiving & removing...';
            try {
                const res = await fetchWithAuth('/api/hod/vault/remove', {
                    method: 'POST',
                    body: JSON.stringify({ scope, target })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Removal failed');
                setVaultStatus(vaultActionStatus, data.message);
                await Promise.all([loadVaultSummary(), loadSubjects(selectedAnalyticsYear), loadAnalytics(selectedAnalyticsYear)]);
            } catch (err) {
                setVaultStatus(vaultActionStatus, 'Remove error: ' + err.message, true);
            } finally {
                vaultRemoveBtn.disabled = false;
                vaultRemoveBtn.textContent = 'Remove all data (Move to Vault Bin)';
            }
        });
    }

    const vaultRestoreFileBtn = document.getElementById('vaultRestoreFileBtn');
    const vaultRestoreFileInput = document.getElementById('vaultRestoreFileInput');
    const vaultRestoreFileStatus = document.getElementById('vaultRestoreFileStatus');
    if (vaultRestoreFileBtn && vaultRestoreFileInput) {
        vaultRestoreFileBtn.addEventListener('click', async () => {
            const file = vaultRestoreFileInput.files && vaultRestoreFileInput.files[0];
            if (!file) return alert('Please select a downloaded CampusX .json archive file first.');
            vaultRestoreFileBtn.disabled = true;
            vaultRestoreFileBtn.textContent = 'Restoring...';
            try {
                const text = await file.text();
                const archive = JSON.parse(text);
                const res = await fetchWithAuth('/api/hod/vault/restore-file', {
                    method: 'POST',
                    body: JSON.stringify({ archive })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'File restore failed');
                const c = data.restored || {};
                setVaultStatus(
                    vaultRestoreFileStatus,
                    `${data.message} (Restored: ${c.students || 0} students, ${c.faculty || 0} faculty, ${c.subjects || 0} subjects, ${c.attendance_records || 0} attendance, ${c.internal_marks || 0} marks, ${c.assignments || 0} assignments)`
                );
                vaultRestoreFileInput.value = '';
                await Promise.all([loadVaultSummary(), loadSubjects(selectedAnalyticsYear), loadAnalytics(selectedAnalyticsYear)]);
            } catch (err) {
                setVaultStatus(vaultRestoreFileStatus, 'Restore error: ' + err.message, true);
            } finally {
                vaultRestoreFileBtn.disabled = false;
                vaultRestoreFileBtn.textContent = 'Restore from archive file';
            }
        });
    }

    // Load initial Vault Bin badge count cleanly
    loadVaultSummary();

    // ==========================================
    // 7. PARENT WHATSAPP ALERT (OPENS IN DEDICATED PAGE)
    // ==========================================
    window.openWhatsAppModal = function (studentId, subjectId) {
        const params = new URLSearchParams();
        if (studentId) params.set('student_id', String(studentId));
        if (subjectId) params.set('subject_id', String(subjectId));
        window.open(`/parent-alert?${params.toString()}`, '_blank');
    };
});
