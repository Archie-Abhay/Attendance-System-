document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('student')) return;

    let studentRegisterData = null;
    let studentMarksData = null;
    let studentAssignmentsData = null;
    let studentProfileLoaded = false;

    // View & Tab Elements
    const tabHub = document.getElementById('tabHub');
    const tabAttendance = document.getElementById('tabAttendance');
    const tabMarks = document.getElementById('tabMarks');
    const tabAssignments = document.getElementById('tabAssignments');
    const tabProfile = document.getElementById('tabProfile');

    const viewHub = document.getElementById('hubView');
    const viewAttendance = document.getElementById('attendanceView');
    const viewMarks = document.getElementById('marksView');
    const viewAssignments = document.getElementById('assignmentsView');
    const viewProfile = document.getElementById('profileView');

    const modules = {
        'hub': { tab: tabHub, view: viewHub },
        'attendance': { tab: tabAttendance, view: viewAttendance },
        'marks': { tab: tabMarks, view: viewMarks },
        'assignments': { tab: tabAssignments, view: viewAssignments },
        'profile': { tab: tabProfile, view: viewProfile }
    };
    let currentModule = 'hub';

    function navigateToModule(modName, pushState = true) {
        if (!modules[modName]) modName = 'hub';
        currentModule = modName;

        // Reset all tabs
        [tabHub, tabAttendance, tabMarks, tabAssignments, tabProfile].forEach(t => {
            if (t) t.classList.remove('active');
        });
        // Hide all views
        [viewHub, viewAttendance, viewMarks, viewAssignments, viewProfile].forEach(v => {
            if (v) v.classList.add('hidden');
        });

        // Activate selected
        const active = modules[modName];
        if (active.tab) active.tab.classList.add('active');
        if (active.view) active.view.classList.remove('hidden');

        // Lazy load module data if not already fetched
        if (modName === 'attendance') {
            if (!studentRegisterData) loadStudentRegister();
        } else if (modName === 'marks') {
            if (!studentMarksData) loadStudentMarks();
        } else if (modName === 'assignments') {
            if (!studentAssignmentsData) loadStudentAssignments();
        } else if (modName === 'profile') {
            if (!studentProfileLoaded) loadStudentProfile();
        }

        if (pushState) {
            history.pushState({ module: modName, isPortal: true }, '', '#' + modName);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Top Tabs event listeners
    if (tabHub) tabHub.addEventListener('click', () => navigateToModule('hub', true));
    if (tabAttendance) tabAttendance.addEventListener('click', () => navigateToModule('attendance', true));
    if (tabMarks) tabMarks.addEventListener('click', () => navigateToModule('marks', true));
    if (tabAssignments) tabAssignments.addEventListener('click', () => navigateToModule('assignments', true));
    if (tabProfile) tabProfile.addEventListener('click', () => navigateToModule('profile', true));

    // Hub 3 Clickable Cards listeners
    const cardAtt = document.getElementById('clickCardAttendance');
    if (cardAtt) cardAtt.addEventListener('click', () => navigateToModule('attendance', true));

    const cardMarks = document.getElementById('clickCardMarks');
    if (cardMarks) cardMarks.addEventListener('click', () => navigateToModule('marks', true));

    const cardAsgns = document.getElementById('clickCardAssignments');
    if (cardAsgns) cardAsgns.addEventListener('click', () => navigateToModule('assignments', true));

    document.querySelectorAll('.to-attendance-btn').forEach(btn => {
        btn.addEventListener('click', () => navigateToModule('attendance', true));
    });

    // In-app "← Back to Dashboard Hub" buttons
    document.querySelectorAll('.back-to-hub-btn').forEach(btn => {
        btn.addEventListener('click', () => navigateToModule('hub', true));
    });

    // Guard against accidental back navigation to login page
    try {
        history.replaceState({ isExitGuard: true }, '', location.pathname);
        const initialHash = (location.hash || '').replace('#', '');
        const validModules = ['hub', 'attendance', 'marks', 'assignments', 'profile'];
        const startMod = validModules.includes(initialHash) ? initialHash : 'hub';
        history.pushState({ module: startMod, isPortal: true }, '', '#' + startMod);
        navigateToModule(startMod, false);

        window.addEventListener('popstate', (e) => {
            if (e.state && e.state.isExitGuard) {
                const leave = confirm("Leave this portal? Any unsaved progress will be lost.");
                if (leave) {
                    logout();
                } else {
                    history.pushState({ module: currentModule, isPortal: true }, '', '#' + currentModule);
                }
                return;
            }

            if (e.state && e.state.module) {
                navigateToModule(e.state.module, false);
            } else {
                const currentHash = (location.hash || '').replace('#', '');
                if (validModules.includes(currentHash)) {
                    navigateToModule(currentHash, false);
                } else {
                    navigateToModule('hub', false);
                }
            }
        });
    } catch (err) {
        console.warn('History API warning:', err);
    }

    // ==========================================
    // 1. Load Dashboard Overview Data
    // ==========================================
    async function loadDashboard() {
        try {
            const res = await fetchWithAuth('/api/student/dashboard');
            if (!res.ok) {
                console.warn('Dashboard fetch returned non-ok status:', res.status);
                if (res.status === 401 || res.status === 403) return;
                throw new Error('Unable to fetch dashboard data (Status ' + res.status + ')');
            }
            const data = await res.json();

            // Populate student info
            const info = data.studentInfo || {};
            const nameElem = document.getElementById('studentName');
            if (nameElem) nameElem.textContent = info.name || localStorage.getItem('userName') || 'Student';

            const rollElem = document.getElementById('studentRoll');
            if (rollElem) rollElem.textContent = `Roll: ${info.roll_number || localStorage.getItem('userRoll') || 'N/A'}`;

            const deptElem = document.getElementById('studentDept');
            if (deptElem) deptElem.textContent = `Dept: ${info.department || localStorage.getItem('userDept') || 'IT'}`;

            const yrElem = document.getElementById('studentYearBadge');
            const stuYr = info.academic_year || localStorage.getItem('userYear');
            if (yrElem) yrElem.textContent = stuYr ? `Year: ${stuYr}` : 'Year: --';

            const classElem = document.getElementById('studentClass');
            if (classElem) classElem.textContent = `Class: ${info.class || localStorage.getItem('userClass') || 'IT'}`;

            // Populate overall attendance
            const overall = data.overall || {};
            const attended = parseInt(overall.attended_classes, 10) || 0;
            const total = parseInt(overall.total_classes, 10) || 0;
            const percentage = total > 0 ? parseFloat(((attended / total) * 100).toFixed(1)) : 0;

            const pctElem = document.getElementById('overallPercentage');
            if (pctElem) pctElem.textContent = `${percentage}%`;

            const fracElem = document.getElementById('overallFraction');
            if (fracElem) fracElem.textContent = `(${attended}/${total} classes)`;

            // Update Hub Attendance Card metrics
            const hubAttBadge = document.getElementById('hubAttendanceBadge');
            if (hubAttBadge) hubAttBadge.textContent = `${percentage}%`;

            const hubAttStatus = document.getElementById('hubAttendanceStatus');
            const topAttBadge = document.getElementById('topAttendanceBadge');

            const isGood = percentage >= 75;
            const bar = document.getElementById('overallBar');
            if (bar) {
                bar.style.width = `${Math.min(100, percentage)}%`;
                bar.style.backgroundColor = isGood ? '#10b981' : '#f43f5e';
            }

            const statusText = document.getElementById('attendanceStatusText');
            if (total === 0) {
                if (statusText) {
                    statusText.textContent = 'No classes recorded yet';
                    statusText.className = 'text-gray-500 font-bold';
                }
                if (hubAttStatus) hubAttStatus.textContent = 'No classes yet';
                if (topAttBadge) {
                    topAttBadge.textContent = 'No records';
                    topAttBadge.className = 'badge mt-2';
                    topAttBadge.removeAttribute('style');
                }
            } else if (isGood) {
                if (statusText) {
                    statusText.textContent = 'Satisfactory (75% or higher)';
                    statusText.className = 'text-primary font-bold';
                }
                if (hubAttStatus) {
                    hubAttStatus.textContent = 'Satisfactory';
                    hubAttStatus.className = 'badge badge-success';
                }
                if (topAttBadge) {
                    topAttBadge.textContent = 'Satisfactory';
                    topAttBadge.className = 'badge badge-success mt-2';
                    topAttBadge.removeAttribute('style');
                }
            } else {
                if (statusText) {
                    statusText.textContent = 'Below 75% requirement';
                    statusText.className = 'text-primary font-bold';
                }
                if (hubAttStatus) {
                    hubAttStatus.textContent = 'Below 75%';
                    hubAttStatus.className = 'badge badge-danger';
                }
                if (topAttBadge) {
                    topAttBadge.textContent = 'Below 75%';
                    topAttBadge.className = 'badge badge-danger mt-2';
                    topAttBadge.removeAttribute('style');
                }
            }

            // Populate Subject Breakdown in Attendance Module
            const subjectsTbody = document.getElementById('subjectsTable');
            if (subjectsTbody) {
                subjectsTbody.innerHTML = '';
                const subjects = data.subjects || [];
                if (subjects.length === 0) {
                    subjectsTbody.innerHTML = '<tr><td colspan="4" class="px-6 py-6 text-center text-gray-500">No course enrollments found.</td></tr>';
                } else {
                    subjects.forEach(sub => {
                        const subAttended = parseInt(sub.attended_classes, 10) || 0;
                        const subTotal = parseInt(sub.total_classes, 10) || 0;
                        const subPercent = subTotal > 0 ? parseFloat(((subAttended / subTotal) * 100).toFixed(1)) : 0;

                        const tr = document.createElement('tr');
                        tr.className = 'hover:bg-gray-50 transition-colors';
                        tr.innerHTML = `
                            <td class="px-6 py-3.5 font-medium text-gray-900">
                                <div>${escapeHtml(sub.subject_name)}</div>
                                <div class="text-xs font-mono text-gray-500">${escapeHtml(sub.course_code)}</div>
                            </td>
                            <td class="px-6 py-3.5 text-xs text-gray-600">${escapeHtml(sub.faculty_name || 'N/A')}</td>
                            <td class="px-6 py-3.5 text-xs text-gray-700">${subAttended} / ${subTotal}</td>
                            <td class="px-6 py-3.5 text-right font-bold text-black">${subPercent}%</td>
                        `;
                        subjectsTbody.appendChild(tr);
                    });
                }
            }

            // Render visual Chart.js analytics
            renderAttendanceChart(data.subjects || []);

        } catch (err) {
            console.error('Error fetching student dashboard:', err);
            const statusText = document.getElementById('attendanceStatusText');
            if (statusText) statusText.textContent = 'Unable to refresh dashboard automatically';
        }
    }

    // ==========================================
    // 2. Load Date-wise Register Matrix
    // ==========================================
    async function loadStudentRegister() {
        try {
            const res = await fetchWithAuth('/api/student/register');
            if (!res.ok) throw new Error('Failed to fetch student register');
            studentRegisterData = await res.json();

            renderStudentRegisterTable();
        } catch (err) {
            console.error(err);
        }
    }

    function renderStudentRegisterTable() {
        if (!studentRegisterData) return;
        const dates = studentRegisterData.dates || [];
        renderSubjectMatrixGrid(dates);
    }

    function renderSubjectMatrixGrid(dates) {
        const headerRow = document.getElementById('studentRegTableHeader');
        const tbody = document.getElementById('studentRegTableBody');
        const subjects = studentRegisterData.subjects || [];

        let headerHTML = `
            <tr>
                <th class="px-4 py-3 sticky left-0 z-20 min-w-[200px]" style="background: var(--table-header-bg); color: var(--table-header-text); border-color: var(--table-border);">Subject</th>
                <th class="px-4 py-3 sticky left-[200px] z-20 min-w-[140px]" style="background: var(--table-header-bg); color: var(--table-header-text); border-color: var(--table-border);">Faculty</th>
        `;

        if (dates.length === 0) {
            headerHTML += `<th class="px-4 py-3 text-center">No class dates recorded</th>`;
        } else {
            dates.forEach(d => {
                const dateObj = new Date(d);
                const formattedDate = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
                headerHTML += `<th class="px-3 py-3 text-center min-w-[65px]" style="border-color: var(--table-border);" title="${escapeHtml(d)}">${escapeHtml(formattedDate)}</th>`;
            });
        }

        headerHTML += `
                <th class="px-4 py-3 text-center min-w-[90px]" style="background: var(--table-header-bg); border-color: var(--table-border);">Attended</th>
                <th class="px-4 py-3 text-right min-w-[80px]" style="background: var(--table-header-bg); border-color: var(--table-border);">Percentage</th>
            </tr>
        `;
        headerRow.innerHTML = headerHTML;

        tbody.innerHTML = '';
        if (subjects.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${dates.length + 4}" class="px-6 py-8 text-center text-secondary">No enrolled subjects found.</td></tr>`;
            return;
        }

        subjects.forEach(sub => {
            const tr = document.createElement('tr');

            const subMatrix = studentRegisterData.subjectMatrix[sub.subject_id] || {};

            let attended = 0;
            let total = 0;

            let rowHTML = `
                <td class="px-4 py-3 font-semibold sticky left-0 z-10" style="background: var(--bg-surface); border-color: var(--table-border); color: var(--text-primary);">
                    <div>${escapeHtml(sub.subject_name)}</div>
                    <div class="text-xs font-mono text-muted font-normal">${escapeHtml(sub.course_code)}</div>
                </td>
                <td class="px-4 py-3 text-xs sticky left-[200px] z-10" style="background: var(--bg-surface); border-color: var(--table-border); color: var(--text-secondary);">${escapeHtml(sub.faculty_name || 'Not assigned')}</td>
            `;

            if (dates.length === 0) {
                rowHTML += `<td class="px-4 py-3 text-center text-muted">-</td>`;
            } else {
                dates.forEach(d => {
                    const status = subMatrix[d];
                    let badge = '';
                    if (status && status.toLowerCase() === 'present') {
                        total++;
                        attended++;
                        badge = `<span class="badge badge-success" style="padding: 1px 6px;">P</span>`;
                    } else if (status && status.toLowerCase() === 'absent') {
                        total++;
                        badge = `<span class="text-muted">-</span>`;
                    }
                    rowHTML += `<td class="px-3 py-3 text-center" style="border-color: var(--table-border);">${badge}</td>`;
                });
            }

            const pct = total > 0 ? parseFloat(((attended / total) * 100).toFixed(1)) : 0;
            const pctBadge = pct >= 75 ? `<span class="badge badge-success">${pct}%</span>` : `<span class="badge badge-danger">${pct}%</span>`;

            rowHTML += `
                <td class="px-4 py-3 text-center text-secondary" style="border-color: var(--table-border);">${attended} / ${total}</td>
                <td class="px-4 py-3 text-right" style="border-color: var(--table-border);">${pctBadge}</td>
            `;

            tr.innerHTML = rowHTML;
            tbody.appendChild(tr);
        });
    }

    // ==========================================
    // 3. Load Internal Marks (CT & TA)
    // ==========================================
    async function loadStudentMarks() {
        const tbody = document.getElementById('studentMarksTableBody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-secondary">Loading internal marks report...</td></tr>';

        try {
            const res = await fetchWithAuth('/api/student/marks');
            if (!res.ok) throw new Error('Failed to fetch marks');
            const data = await res.json();
            studentMarksData = data;

            tbody.innerHTML = '';
            if (!data || data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-secondary">No course enrollments found.</td></tr>';
                return;
            }

            data.forEach(sub => {
                const tr = document.createElement('tr');
                tr.style.borderColor = 'var(--table-border)';

                const ct1Num = (sub.ct1 !== null && sub.ct1 !== undefined) ? parseFloat(sub.ct1) : null;
                const ct2Num = (sub.ct2 !== null && sub.ct2 !== undefined) ? parseFloat(sub.ct2) : null;
                const taNum = (sub.ta !== null && sub.ta !== undefined) ? parseFloat(sub.ta) : null;

                const max1 = parseFloat(sub.max_ct1) || 30;
                const max2 = parseFloat(sub.max_ct2) || 30;
                const maxT = parseFloat(sub.max_ta) || 10;
                const maxTotal = max1 + max2 + maxT;

                const cleanMax1 = Number.isInteger(max1) ? max1 : parseFloat(max1.toFixed(1));
                const cleanMax2 = Number.isInteger(max2) ? max2 : parseFloat(max2.toFixed(1));
                const cleanMaxT = Number.isInteger(maxT) ? maxT : parseFloat(maxT.toFixed(1));
                const cleanMaxTotal = Number.isInteger(maxTotal) ? maxTotal : parseFloat(maxTotal.toFixed(1));

                const ct1Badge = (ct1Num !== null)
                    ? `<span class="font-bold text-contrast">${ct1Num}</span> <span class="text-xs text-muted">/ ${cleanMax1}</span>`
                    : `<span class="badge badge-neutral">NA</span>`;

                const ct2Badge = (ct2Num !== null)
                    ? `<span class="font-bold text-contrast">${ct2Num}</span> <span class="text-xs text-muted">/ ${cleanMax2}</span>`
                    : `<span class="badge badge-neutral">NA</span>`;

                const taBadge = (taNum !== null)
                    ? `<span class="font-bold text-contrast">${taNum}</span> <span class="text-xs text-muted">/ ${cleanMaxT}</span>`
                    : `<span class="badge badge-neutral">NA</span>`;

                let totalBadge = `<span class="badge badge-neutral">NA</span>`;
                if (ct1Num !== null || ct2Num !== null || taNum !== null) {
                    const sumObtained = (ct1Num || 0) + (ct2Num || 0) + (taNum || 0);
                    const cleanSum = Number.isInteger(sumObtained) ? sumObtained : parseFloat(sumObtained.toFixed(1));
                    totalBadge = `<span class="font-bold text-contrast">${cleanSum}</span> <span class="text-xs text-muted">/ ${cleanMaxTotal}</span>`;
                }

                tr.innerHTML = `
                    <td class="font-mono text-xs font-semibold text-contrast" style="border-color: var(--table-border);">${escapeHtml(sub.course_code)}</td>
                    <td class="text-sm font-medium text-contrast" style="border-color: var(--table-border);">${escapeHtml(sub.subject_name)}</td>
                    <td class="text-xs text-muted" style="border-color: var(--table-border);">${escapeHtml(sub.faculty_name || 'Not assigned')}</td>
                    <td class="text-center" style="border-color: var(--table-border);">${ct1Badge}</td>
                    <td class="text-center" style="border-color: var(--table-border);">${ct2Badge}</td>
                    <td class="text-center" style="border-color: var(--table-border);">${taBadge}</td>
                    <td class="text-center" style="border-color: var(--table-border);">${totalBadge}</td>
                `;

                tbody.appendChild(tr);
            });
        } catch (err) {
            console.error(err);
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-secondary">Unable to load marks: ${escapeHtml(err.message)}</td></tr>`;
        }
    }

    // ==========================================
    // 4. Load Course Assignments
    // ==========================================
    async function loadStudentAssignments() {
        const listElem = document.getElementById('topAssignmentsList');
        const badgeElem = document.getElementById('activeAssignmentCountBadge');
        const hubBadgeElem = document.getElementById('hubAssignmentCountBadge');
        const hubPendingText = document.getElementById('hubPendingCountText');

        if (!listElem) return;

        try {
            const res = await fetchWithAuth('/api/student/assignments');
            if (!res.ok) throw new Error('Failed to load assignments');
            const assignments = await res.json();
            studentAssignmentsData = assignments;

            const pendingCount = assignments.filter(a => a.submission_status === 'Pending').length;

            if (badgeElem) {
                badgeElem.textContent = `${pendingCount} pending`;
                badgeElem.className = pendingCount > 0 ? 'badge badge-warning' : 'badge badge-success';
            }

            if (hubBadgeElem) {
                hubBadgeElem.textContent = `${assignments.length} total`;
            }

            if (hubPendingText) {
                hubPendingText.textContent = `${pendingCount} pending submission`;
                hubPendingText.className = pendingCount > 0 ? 'font-bold text-contrast' : 'font-bold text-muted';
            }

            listElem.innerHTML = '';

            if (assignments.length === 0) {
                listElem.innerHTML = `
                    <div class="empty-state">
                        <p class="empty-title">No course assignments posted</p>
                        <p class="empty-desc">You are completely up to date with your course submissions.</p>
                    </div>
                `;
                return;
            }

            assignments.forEach(a => {
                const item = document.createElement('div');
                item.className = 'p-5 flex flex-wrap sm:flex-nowrap justify-between items-start gap-4 transition-colors';
                item.style.borderBottom = '1px solid var(--border-color)';

                let statusBadge = '';
                if (a.submission_status === 'Submitted') {
                    statusBadge = `<span class="badge badge-success">Submitted</span>`;
                } else if (a.submission_status === 'Late') {
                    statusBadge = `<span class="badge badge-warning">Submitted late</span>`;
                } else if (a.isOverdue) {
                    statusBadge = `<span class="badge badge-danger">${escapeHtml(a.timeMessage)}</span>`;
                } else {
                    statusBadge = `<span class="badge badge-neutral">${escapeHtml(a.timeMessage)}</span>`;
                }

                let downloadBtn = '';
                if (a.file_url) {
                    const safeDownload = escapeHtml(a.file_name || 'Assignment_Questions.pdf');
                    downloadBtn = `
                        <button type="button" data-download-name="${safeDownload}"
                            class="btn btn-secondary btn-sm flex items-center gap-1.5 whitespace-nowrap auth-asgn-download-btn">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            <span>Download question paper</span>
                        </button>
                    `;
                }

                item.innerHTML = `
                    <div class="space-y-1.5 flex-1 min-w-[240px]">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="badge badge-neutral">${escapeHtml(a.course_code)}</span>
                            <span class="text-xs text-muted font-medium">${escapeHtml(a.subject_name)} &bull; Faculty: <strong class="text-contrast">${escapeHtml(a.faculty_name || 'In-Charge')}</strong></span>
                        </div>
                        <h4 class="text-base font-bold text-contrast">${escapeHtml(a.title)}</h4>
                        ${a.description ? `<p class="text-xs text-muted leading-relaxed">${escapeHtml(a.description)}</p>` : ''}
                        <div class="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted">
                            <span>Deadline: <strong class="text-contrast">${escapeHtml(a.due_date)}</strong></span>
                        </div>
                    </div>
                    <div class="flex flex-col sm:items-end gap-2.5 shrink-0 w-full sm:w-auto">
                        <div>${statusBadge}</div>
                        ${downloadBtn}
                    </div>
                `;

                const dlBtn = item.querySelector('.auth-asgn-download-btn');
                if (dlBtn) {
                    dlBtn.addEventListener('click', async () => {
                        dlBtn.disabled = true;
                        try {
                            await downloadAuthenticatedFile(a.file_url, a.file_name || 'Assignment_Questions.pdf');
                        } catch (err) {
                            alert('Error downloading attachment: ' + err.message);
                        } finally {
                            dlBtn.disabled = false;
                        }
                    });
                }

                listElem.appendChild(item);
            });

        } catch (err) {
            console.error('Error loading assignments:', err);
            listElem.innerHTML = `<div class="p-6 text-center text-secondary text-xs">Unable to load assignments: ${escapeHtml(err.message)}</div>`;
        }
    }

    // ==========================================
    // 4b. Load & Save Personal Information
    // ==========================================
    let cachedProfileData = null;

    function setProfileEditMode(isEditing) {
        const displayGrid = document.getElementById('profileDisplayGrid');
        const form = document.getElementById('studentProfileForm');
        const pencilBtn = document.getElementById('editProfilePencilBtn');
        const cancelBtn = document.getElementById('cancelEditProfileBtn');
        const statusEl = document.getElementById('profSaveStatus');

        if (!displayGrid || !form) return;

        if (isEditing) {
            displayGrid.classList.add('hidden');
            form.classList.remove('hidden');
            if (pencilBtn) pencilBtn.classList.add('hidden');
            if (cancelBtn) {
                const hasAnySaved = cachedProfileData && (
                    cachedProfileData.phone || cachedProfileData.date_of_birth ||
                    cachedProfileData.blood_group || cachedProfileData.parent_name ||
                    cachedProfileData.parent_phone || cachedProfileData.address
                );
                cancelBtn.classList.toggle('hidden', !hasAnySaved);
            }
            if (statusEl) statusEl.classList.add('hidden');
        } else {
            displayGrid.classList.remove('hidden');
            form.classList.add('hidden');
            if (pencilBtn) pencilBtn.classList.remove('hidden');
            if (cancelBtn) cancelBtn.classList.add('hidden');
        }
    }

    function populateProfileFields(p) {
        cachedProfileData = p;

        document.getElementById('profReadName').textContent = p.name || '--';
        document.getElementById('profReadRoll').textContent = p.roll_number || '--';
        document.getElementById('profReadEmail').textContent = p.email || '--';
        document.getElementById('profReadDept').textContent = p.department || 'IT';
        document.getElementById('profReadClass').textContent = p.class || '--';
        document.getElementById('profReadSemester').textContent = p.semester || '--';

        document.getElementById('viewProfPhone').textContent = p.phone || 'Not provided';
        document.getElementById('viewProfDob').textContent = p.date_of_birth || 'Not provided';
        document.getElementById('viewProfBloodGroup').textContent = p.blood_group || 'Not provided';
        document.getElementById('viewProfParentName').textContent = p.parent_name || 'Not provided';
        document.getElementById('viewProfParentPhone').textContent = p.parent_phone || 'Not provided';
        document.getElementById('viewProfUpdatedAt').textContent = p.updated_at || 'Not saved yet';
        document.getElementById('viewProfAddress').textContent = p.address || 'Not provided';

        document.getElementById('profPhone').value = p.phone || '';
        document.getElementById('profDob').value = p.date_of_birth || '';
        document.getElementById('profBloodGroup').value = p.blood_group || '';
        document.getElementById('profParentName').value = p.parent_name || '';
        document.getElementById('profParentPhone').value = p.parent_phone || '';
        document.getElementById('profAddress').value = p.address || '';
    }

    async function loadStudentProfile() {
        try {
            const res = await fetchWithAuth('/api/student/profile');
            if (!res.ok) throw new Error('Unable to load profile');
            const p = await res.json();
            studentProfileLoaded = true;
            populateProfileFields(p);

            const hasAnySaved = Boolean(
                p.phone || p.date_of_birth || p.blood_group || p.parent_name || p.parent_phone || p.address
            );
            setProfileEditMode(!hasAnySaved);
        } catch (err) {
            console.error('Error loading personal info:', err);
        }
    }

    const editProfilePencilBtn = document.getElementById('editProfilePencilBtn');
    if (editProfilePencilBtn) {
        editProfilePencilBtn.addEventListener('click', () => {
            const banner = document.getElementById('profGlobalBanner');
            if (banner) banner.classList.add('hidden');
            if (cachedProfileData) populateProfileFields(cachedProfileData);
            setProfileEditMode(true);
        });
    }

    const cancelEditProfileBtn = document.getElementById('cancelEditProfileBtn');
    if (cancelEditProfileBtn) {
        cancelEditProfileBtn.addEventListener('click', () => {
            if (cachedProfileData) populateProfileFields(cachedProfileData);
            setProfileEditMode(false);
        });
    }

    const studentProfileForm = document.getElementById('studentProfileForm');
    if (studentProfileForm) {
        studentProfileForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('saveProfileBtn');
            const statusEl = document.getElementById('profSaveStatus');
            const banner = document.getElementById('profGlobalBanner');
            statusEl.classList.add('hidden');
            if (banner) banner.classList.add('hidden');
            btn.disabled = true;
            btn.textContent = 'Saving...';

            try {
                const res = await fetchWithAuth('/api/student/profile', {
                    method: 'PUT',
                    body: JSON.stringify({
                        phone: document.getElementById('profPhone').value.trim(),
                        date_of_birth: document.getElementById('profDob').value,
                        blood_group: document.getElementById('profBloodGroup').value,
                        parent_name: document.getElementById('profParentName').value.trim(),
                        parent_phone: document.getElementById('profParentPhone').value.trim(),
                        address: document.getElementById('profAddress').value.trim()
                    })
                });
                const data = await res.json();
                if (res.ok) {
                    await loadStudentProfile();
                    if (banner) {
                        banner.textContent = data.message || 'Personal information saved successfully!';
                        banner.classList.remove('hidden');
                    }
                } else {
                    statusEl.textContent = data.message || 'Unable to save.';
                    statusEl.style.color = '#f43f5e';
                    statusEl.classList.remove('hidden');
                }
            } catch (err) {
                statusEl.textContent = 'Server error saving personal information.';
                statusEl.style.color = '#f43f5e';
                statusEl.classList.remove('hidden');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Save personal information';
            }
        });
    }

    // ==========================================
    // 5. Visual Performance Chart (Chart.js)
    // ==========================================
    let cachedSubjects = null;
    let attendanceChartInstance = null;

    function renderAttendanceChart(subjects, retries = 10) {
        if (subjects) cachedSubjects = subjects;
        const subjectsToRender = subjects || cachedSubjects;
        if (!subjectsToRender) return;

        const canvas = document.getElementById('studentAttendanceChart');
        if (!canvas) return;

        if (!window.Chart) {
            if (retries > 0) {
                setTimeout(() => renderAttendanceChart(subjectsToRender, retries - 1), 250);
            }
            return;
        }

        if (attendanceChartInstance) {
            attendanceChartInstance.destroy();
        }

        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const labels = subjectsToRender.map(s => s.course_code || s.subject_name.substring(0, 10));
        const percentages = subjectsToRender.map(s => {
            const att = parseInt(s.attended_classes, 10) || 0;
            const tot = parseInt(s.total_classes, 10) || 0;
            return tot > 0 ? parseFloat(((att / tot) * 100).toFixed(1)) : 0;
        });

        const backgroundColors = percentages.map(p => {
            if (isDark) {
                return p >= 75 ? 'rgba(225, 220, 201, 0.88)' : 'rgba(180, 85, 75, 0.85)';
            } else {
                return p >= 75 ? 'rgba(65, 45, 21, 0.90)' : 'rgba(180, 85, 75, 0.85)';
            }
        });

        const borderColors = percentages.map(p => {
            if (isDark) {
                return p >= 75 ? '#E1DCC9' : 'rgba(220, 95, 85, 1)';
            } else {
                return p >= 75 ? '#1F150C' : 'rgba(160, 60, 50, 1)';
            }
        });

        const textColor = isDark ? '#E1DCC9' : '#000000';
        const gridColor = isDark ? 'rgba(65, 45, 21, 0.35)' : 'rgba(65, 45, 21, 0.15)';

        attendanceChartInstance = new Chart(canvas, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'Attendance %',
                        data: percentages,
                        backgroundColor: backgroundColors,
                        borderColor: borderColors,
                        borderWidth: 1.5,
                        borderRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        ticks: {
                            callback: v => v + '%',
                            color: textColor
                        },
                        grid: {
                            color: gridColor
                        }
                    },
                    x: {
                        ticks: {
                            color: textColor
                        },
                        grid: {
                            display: false
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: ctx => `Attendance: ${ctx.parsed.y}% ${ctx.parsed.y >= 75 ? '(Satisfactory)' : '(Below 75% requirement)'}`
                        }
                    }
                }
            }
        });
    }

    window.addEventListener('campusx-theme-changed', () => {
        if (cachedSubjects) {
            renderAttendanceChart(cachedSubjects);
        }
    });

    // Always trigger data loading on startup
    loadDashboard();
    loadStudentAssignments();
});
