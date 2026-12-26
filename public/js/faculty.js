document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('faculty')) return;

    const dateInput = document.getElementById('attendanceDate');
    if (dateInput) dateInput.valueAsDate = new Date();

    let currentStudents = [];
    let registerData = null;
    let currentMarksStudents = [];
    let currentMarksSubjectId = null;
    let currentReviewAssignmentId = null;
    let selectedFacultyThreshold = 75;
    let currentRegStartDate = '';
    let currentRegEndDate = '';

    // Tab Navigation & Back Button Router
    const tabMark = document.getElementById('tabMarkAttendance');
    const tabReg = document.getElementById('tabRegisterView');
    const tabDefaulters = document.getElementById('tabDefaultersView');
    const tabMarks = document.getElementById('tabMarksView');
    const tabAsgn = document.getElementById('tabAssignmentsView');
    const secMark = document.getElementById('markAttendanceSection');
    const secReg = document.getElementById('registerViewSection');
    const secDefaulters = document.getElementById('defaultersSection');
    const secMarks = document.getElementById('marksSection');
    const secAsgn = document.getElementById('assignmentSection');

    const tabConfig = {
        'mark': { tab: tabMark, sec: secMark },
        'register': { tab: tabReg, sec: secReg },
        'defaulters': { tab: tabDefaulters, sec: secDefaulters },
        'marks': { tab: tabMarks, sec: secMarks },
        'assignments': { tab: tabAsgn, sec: secAsgn }
    };
    let currentTabName = 'mark';

    function navigateToTab(tabName, pushState = true) {
        if (!tabConfig[tabName]) tabName = 'mark';
        currentTabName = tabName;

        [tabMark, tabReg, tabDefaulters, tabMarks, tabAsgn].forEach(t => {
            if (t) t.classList.remove('active');
        });
        [secMark, secReg, secDefaulters, secMarks, secAsgn].forEach(s => {
            if (s) s.classList.add('hidden');
        });

        const target = tabConfig[tabName];
        if (target.tab) target.tab.classList.add('active');
        if (target.sec) target.sec.classList.remove('hidden');

        if (tabName === 'defaulters') {
            const defSel = document.getElementById('defClassSelect');
            const regSel = document.getElementById('regClassSelect');
            if (defSel && !defSel.value && regSel && regSel.value) {
                defSel.value = regSel.value;
            }
            if (registerData) renderFacultyDefaulters();
        } else if (tabName === 'assignments') {
            loadFacultyAssignments();
        }

        if (pushState) {
            history.pushState({ tab: tabName, isPortal: true }, '', '#' + tabName);
        }
    }

    if (tabMark) tabMark.addEventListener('click', () => navigateToTab('mark', true));
    if (tabReg) tabReg.addEventListener('click', () => navigateToTab('register', true));
    if (tabDefaulters) tabDefaulters.addEventListener('click', () => navigateToTab('defaulters', true));
    if (tabMarks) tabMarks.addEventListener('click', () => navigateToTab('marks', true));
    if (tabAsgn) tabAsgn.addEventListener('click', () => navigateToTab('assignments', true));

    // In-app Back button handlers
    document.querySelectorAll('.back-to-attendance-btn').forEach(btn => {
        btn.addEventListener('click', () => navigateToTab('mark', true));
    });

    const backAttBtn = document.getElementById('backAttendanceSelectionBtn');
    if (backAttBtn) {
        backAttBtn.addEventListener('click', () => {
            const area = document.getElementById('attendanceArea');
            if (area) area.classList.add('hidden');
            const sel = document.getElementById('classSelect');
            if (sel) sel.scrollIntoView({ behavior: 'smooth' });
        });
    }

    const backRegBtn = document.getElementById('backRegisterSelectBtn');
    if (backRegBtn) {
        backRegBtn.addEventListener('click', () => {
            const area = document.getElementById('registerArea');
            if (area) area.classList.add('hidden');
            const sel = document.getElementById('regClassSelect');
            if (sel) sel.scrollIntoView({ behavior: 'smooth' });
        });
    }

    const backMarksBtn = document.getElementById('backMarksSelectBtn');
    if (backMarksBtn) {
        backMarksBtn.addEventListener('click', () => {
            const area = document.getElementById('marksArea');
            if (area) area.classList.add('hidden');
            const sel = document.getElementById('marksClassSelect');
            if (sel) sel.scrollIntoView({ behavior: 'smooth' });
        });
    }

    const closeReviewBtn = document.getElementById('closeReviewBtn');
    if (closeReviewBtn) {
        closeReviewBtn.addEventListener('click', () => {
            const card = document.getElementById('submissionsReviewCard');
            if (card) card.classList.add('hidden');
            if (window.location.hash === '#assignments-review') {
                history.pushState({ tab: 'assignments', isPortal: true }, '', '#assignments');
            }
        });
    }

    // Guard against accidental back navigation to login page
    try {
        history.replaceState({ isExitGuard: true }, '', location.pathname);
        const initialHash = (location.hash || '').replace('#', '');
        const validTabs = ['mark', 'register', 'defaulters', 'marks', 'assignments'];
        const startTab = validTabs.includes(initialHash) ? initialHash : 'mark';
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
                if (e.state.tab !== 'assignments' || !e.state.review) {
                    const card = document.getElementById('submissionsReviewCard');
                    if (card) card.classList.add('hidden');
                }
                navigateToTab(e.state.tab, false);
            } else {
                const currentHash = (location.hash || '').replace('#', '');
                if (validTabs.includes(currentHash)) {
                    navigateToTab(currentHash, false);
                } else {
                    navigateToTab('mark', false);
                }
            }
        });
    } catch (err) {
        console.warn('History API warning:', err);
    }

    let allAssignedClasses = [];
    let selectedFacultyYear = '';
    const facultyGlobalYearSelect = document.getElementById('facultyGlobalYearSelect');
    const facultyYearLockCard = document.getElementById('facultyYearLockCard');
    const facultyWorkspaceContent = document.getElementById('facultyWorkspaceContent');
    const facultyAssignedYearsHint = document.getElementById('facultyAssignedYearsHint');
    const markYearSelect = document.getElementById('markYearSelect');
    const markClassSelect = document.getElementById('classSelect');
    const loadStudentsBtn = document.getElementById('loadStudentsBtn');
    const markYearHint = document.getElementById('markYearHint');

    function resetAllSectionsForYearChange() {
        currentStudents = [];
        registerData = null;
        currentMarksStudents = [];
        currentMarksSubjectId = null;
        currentReviewAssignmentId = null;

        const attArea = document.getElementById('attendanceArea');
        const studentsTbody = document.getElementById('studentsList');
        if (attArea) attArea.classList.add('hidden');
        if (studentsTbody) studentsTbody.innerHTML = '';

        const regArea = document.getElementById('registerArea');
        if (regArea) regArea.classList.add('hidden');

        const defBody = document.getElementById('facDefaulterTableBody');
        if (defBody) {
            defBody.innerHTML = '<tr><td colspan="6" class="text-center p-6 text-muted">Select a subject and click Load / Refresh Defaulters to view attendance below the criteria.</td></tr>';
        }
        const badgeEl = document.getElementById('facDefaulterCountBadge');
        if (badgeEl) badgeEl.textContent = '0 defaulters';
        const sideBadgeEl = document.getElementById('facSidebarDefaulterBadge');
        if (sideBadgeEl) sideBadgeEl.textContent = '0';

        const mArea = document.getElementById('marksArea');
        if (mArea) mArea.classList.add('hidden');

        const reviewCard = document.getElementById('submissionsReviewCard');
        if (reviewCard) reviewCard.classList.add('hidden');
    }

    function populateMarkAttendanceSubjects(yearValue, autoLoadStudents = false) {
        if (!markClassSelect) return;
        const yr = String(yearValue || '').trim();
        currentStudents = [];
        const attArea = document.getElementById('attendanceArea');
        const tbody = document.getElementById('studentsList');
        if (attArea) attArea.classList.add('hidden');
        if (tbody) tbody.innerHTML = '';

        markClassSelect.innerHTML = '';

        if (!yr) {
            markClassSelect.disabled = true;
            if (loadStudentsBtn) loadStudentsBtn.disabled = true;
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = 'Select year first';
            markClassSelect.appendChild(opt);
            if (markYearHint) {
                markYearHint.textContent = 'Select an academic year (1st to 4th Year) first to unlock assigned subjects and load students.';
            }
            return;
        }

        const yearSubjects = allAssignedClasses.filter(c => String(c.academic_year || '') === yr);
        if (yearSubjects.length === 0) {
            markClassSelect.disabled = true;
            if (loadStudentsBtn) loadStudentsBtn.disabled = true;
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = `No subjects assigned in Year ${yr}`;
            markClassSelect.appendChild(opt);
            if (markYearHint) {
                markYearHint.textContent = `No subjects are assigned to you in Year ${yr}. Select another year or contact HOD.`;
            }
            return;
        }

        markClassSelect.disabled = false;
        if (loadStudentsBtn) loadStudentsBtn.disabled = false;
        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = `Select Year ${yr} subject`;
        markClassSelect.appendChild(defaultOpt);

        yearSubjects.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.subject_id;
            opt.textContent = `Yr ${c.academic_year} • ${c.course_code} - ${c.subject_name}`;
            markClassSelect.appendChild(opt);
        });

        markClassSelect.value = String(yearSubjects[0].subject_id);
        if (markYearHint) {
            markYearHint.textContent = `Year ${yr} active (${yearSubjects.length} subject${yearSubjects.length === 1 ? '' : 's'}). Switching year updates all dashboard data immediately.`;
        }
        if (autoLoadStudents && dateInput && dateInput.value) {
            loadClassStudents();
        }
    }

    function populateFacultySubjectDropdowns(yearFilter = '', autoLoadMarkStudents = false) {
        const filtered = yearFilter
            ? allAssignedClasses.filter(c => String(c.academic_year || '') === String(yearFilter))
            : [];

        const activeMarkYear = yearFilter || '';
        populateMarkAttendanceSubjects(activeMarkYear, autoLoadMarkStudents);

        const dropdownIds = ['regClassSelect', 'defClassSelect', 'marksClassSelect', 'asgnSubjectSelect'];
        dropdownIds.forEach(id => {
            const sel = document.getElementById(id);
            if (!sel) return;
            const placeholderText = sel.options[0] ? sel.options[0].textContent : 'Select subject';
            sel.innerHTML = `<option value="">${escapeHtml(placeholderText)}</option>`;

            if (!yearFilter) {
                const emptyOpt = document.createElement('option');
                emptyOpt.value = '';
                emptyOpt.disabled = true;
                emptyOpt.textContent = 'Select academic year first';
                sel.appendChild(emptyOpt);
                return;
            }

            if (filtered.length === 0) {
                const emptyOpt = document.createElement('option');
                emptyOpt.value = '';
                emptyOpt.disabled = true;
                emptyOpt.textContent = `No subjects assigned in Year ${yearFilter}`;
                sel.appendChild(emptyOpt);
                return;
            }

            filtered.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.subject_id;
                const yrPrefix = c.academic_year ? `Yr ${c.academic_year} • ` : '';
                opt.textContent = `${yrPrefix}${c.course_code} - ${c.subject_name}`;
                sel.appendChild(opt);
            });
        });
    }

    function setActiveFacultyYear(rawYear) {
        const yr = ['1', '2', '3', '4'].includes(String(rawYear || '').trim()) ? String(rawYear).trim() : '';
        selectedFacultyYear = yr;

        if (facultyGlobalYearSelect && facultyGlobalYearSelect.value !== yr) {
            facultyGlobalYearSelect.value = yr;
        }
        if (markYearSelect && markYearSelect.value !== yr) {
            markYearSelect.value = yr;
        }
        document.querySelectorAll('.fac-year-btn').forEach(b => {
            b.className = (b.dataset.year || '') === yr && yr !== ''
                ? 'btn btn-primary btn-sm fac-year-btn'
                : 'btn btn-secondary btn-sm fac-year-btn';
        });

        resetAllSectionsForYearChange();

        if (!yr) {
            if (facultyYearLockCard) facultyYearLockCard.classList.remove('hidden');
            if (facultyWorkspaceContent) facultyWorkspaceContent.classList.add('hidden');
            populateFacultySubjectDropdowns('', false);
            return;
        }

        if (facultyYearLockCard) facultyYearLockCard.classList.add('hidden');
        if (facultyWorkspaceContent) facultyWorkspaceContent.classList.remove('hidden');

        populateFacultySubjectDropdowns(yr, true);

        const yearSubjects = allAssignedClasses.filter(c => String(c.academic_year || '') === yr);
        if (currentTabName === 'register' && yearSubjects.length > 0) {
            const regSel = document.getElementById('regClassSelect');
            if (regSel) {
                regSel.value = String(yearSubjects[0].subject_id);
                loadSubjectRegister('register');
            }
        } else if (currentTabName === 'defaulters' && yearSubjects.length > 0) {
            const defSel = document.getElementById('defClassSelect');
            if (defSel) {
                defSel.value = String(yearSubjects[0].subject_id);
                loadSubjectRegister('defaulters');
            }
        } else if (currentTabName === 'assignments') {
            loadFacultyAssignments();
        }
    }

    document.querySelectorAll('.fac-year-btn').forEach(btn => {
        btn.addEventListener('click', () => setActiveFacultyYear(btn.dataset.year || ''));
    });

    if (facultyGlobalYearSelect) {
        facultyGlobalYearSelect.addEventListener('change', () => setActiveFacultyYear(facultyGlobalYearSelect.value));
    }

    if (markYearSelect) {
        markYearSelect.addEventListener('change', () => setActiveFacultyYear(markYearSelect.value));
    }

    if (markClassSelect) {
        markClassSelect.addEventListener('change', () => {
            if (!selectedFacultyYear || !markClassSelect.value) {
                currentStudents = [];
                const attArea = document.getElementById('attendanceArea');
                if (attArea) attArea.classList.add('hidden');
                if (loadStudentsBtn) loadStudentsBtn.disabled = !markClassSelect.value;
                return;
            }
            if (loadStudentsBtn) loadStudentsBtn.disabled = false;
            if (dateInput && dateInput.value) {
                loadClassStudents();
            }
        });
    }

    if (dateInput) {
        dateInput.addEventListener('change', () => {
            if (selectedFacultyYear && markClassSelect && markClassSelect.value && dateInput.value) {
                loadClassStudents();
            }
        });
    }

    // Load assigned classes and show available assigned years hint (keep workspace locked until Year selected)
    try {
        const res = await fetchWithAuth('/api/faculty/classes');
        const classes = await res.json();
        allAssignedClasses = Array.isArray(classes) ? classes : [];
        const assignedYears = [...new Set(allAssignedClasses.map(c => Number(c.academic_year)).filter(y => y >= 1 && y <= 4))].sort();
        if (facultyAssignedYearsHint) {
            facultyAssignedYearsHint.textContent = assignedYears.length > 0
                ? `Select 1st to 4th Year first to unlock dashboard (Your assigned years: ${assignedYears.map(y => `Year ${y}`).join(', ')})`
                : 'No subjects assigned yet. Select any year or contact your HOD.';
        }
        setActiveFacultyYear('');
    } catch (err) {
        console.error(err);
        alert('Error loading assigned classes');
    }

    if (loadStudentsBtn) loadStudentsBtn.addEventListener('click', loadClassStudents);

    const loadRegBtn = document.getElementById('loadRegisterBtn');
    if (loadRegBtn) loadRegBtn.addEventListener('click', () => loadSubjectRegister('register'));

    const regClassSelect = document.getElementById('regClassSelect');
    if (regClassSelect) regClassSelect.addEventListener('change', () => {
        if (regClassSelect.value) loadSubjectRegister('register');
    });

    const defClassSelect = document.getElementById('defClassSelect');
    if (defClassSelect) defClassSelect.addEventListener('change', () => {
        if (defClassSelect.value) loadSubjectRegister('defaulters');
    });

    const clearRegDatesBtn = document.getElementById('clearRegDatesBtn');
    if (clearRegDatesBtn) {
        clearRegDatesBtn.addEventListener('click', () => {
            const sInp = document.getElementById('regStartDate');
            const eInp = document.getElementById('regEndDate');
            if (sInp) sInp.value = '';
            if (eInp) eInp.value = '';
            if (regClassSelect && regClassSelect.value) {
                loadSubjectRegister('register');
            }
        });
    }

    document.getElementById('markAll').addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        document.querySelectorAll('.attendance-check').forEach(checkbox => {
            checkbox.checked = isChecked;
        });
    });

    document.getElementById('submitAttendanceBtn').addEventListener('click', async () => {
        const subject_id = document.getElementById('classSelect').value;
        const date = document.getElementById('attendanceDate').value;

        if (!subject_id || !date) return alert('Please select class and date');

        const records = currentStudents.map(student => {
            const checkbox = document.getElementById(`student_${student.user_id}`);
            return {
                student_id: student.user_id,
                status: checkbox && checkbox.checked ? 'Present' : 'Absent'
            };
        });

        try {
            const res = await fetchWithAuth('/api/faculty/attendance', {
                method: 'POST',
                body: JSON.stringify({ subject_id, date, records })
            });
            const data = await res.json();
            if (res.ok) {
                alert('Attendance successfully saved/updated!');
                loadClassStudents(); // Refresh view
            } else {
                alert(data.message || 'Failed to save attendance');
            }
        } catch (err) {
            console.error(err);
            alert('Server error while saving attendance');
        }
    });

    async function loadClassStudents() {
        const yr = markYearSelect ? markYearSelect.value : '';
        const subject_id = document.getElementById('classSelect').value;
        const date = document.getElementById('attendanceDate').value;

        if (!yr) {
            const attArea = document.getElementById('attendanceArea');
            if (attArea) attArea.classList.add('hidden');
            return alert('Please select an academic year (1st to 4th Year) first.');
        }
        if (!subject_id) return alert('Please select a subject for Year ' + yr);
        if (!date) return alert('Please select a date');

        try {
            const res = await fetchWithAuth(`/api/faculty/classes/${subject_id}/students?date=${date}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Failed to load class roster');
            currentStudents = Array.isArray(data) ? data : [];

            const classSelect = document.getElementById('classSelect');
            const selectedText = classSelect.options[classSelect.selectedIndex].text;
            document.getElementById('selectedInfo').textContent = `${selectedText} | Date: ${date}`;

            renderStudents();
            document.getElementById('attendanceArea').classList.remove('hidden');
        } catch (err) {
            console.error(err);
            alert('Failed to load class roster: ' + err.message);
        }
    }

    function renderStudents() {
        const tbody = document.getElementById('studentsList');
        tbody.innerHTML = '';

        if (currentStudents.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="px-6 py-8 text-center text-slate-400">No students enrolled in this class.</td></tr>`;
            return;
        }

        let allPresent = true;
        const activeSubjectId = document.getElementById('classSelect').value;

        currentStudents.forEach(student => {
            const isPresent = student.attendance_status ? (student.attendance_status.toLowerCase() === 'present') : true;
            if (!isPresent) allPresent = false;

            const tr = document.createElement('tr');
            tr.className = 'hover:bg-gray-50 transition-colors';
            tr.innerHTML = `
                <td class="px-6 py-3.5 font-mono text-gray-700 text-xs">${escapeHtml(student.roll_number || 'N/A')}</td>
                <td class="px-6 py-3.5 font-medium text-gray-900">
                    <button type="button" class="student-card-trigger text-left font-medium hover:underline cursor-pointer" style="background:none;border:none;padding:0;color:inherit;" title="View student card in this subject">${escapeHtml(student.name)}</button>
                </td>
                <td class="px-6 py-3.5 text-xs text-gray-500">${escapeHtml(student.class || 'IT')}</td>
                <td class="px-6 py-3.5 text-right">
                    <label class="inline-flex items-center space-x-2 cursor-pointer bg-gray-50 px-2.5 py-1 rounded border border-gray-300">
                        <input type="checkbox" id="student_${Number(student.user_id)}" ${isPresent ? 'checked' : ''} class="attendance-check w-4 h-4 text-black border-gray-400 focus:ring-black">
                        <span class="text-xs font-semibold ${isPresent ? 'text-black' : 'text-gray-500'}">Present</span>
                    </label>
                </td>
            `;
            tr.querySelector('.student-card-trigger').addEventListener('click', () => openStudentCard(activeSubjectId, student.user_id));
            tbody.appendChild(tr);
        });

        document.getElementById('markAll').checked = allPresent && currentStudents.length > 0;
    }

    async function loadSubjectRegister(source = 'register') {
        const isDefSource = source === 'defaulters';
        const subject_id = isDefSource
            ? (document.getElementById('defClassSelect')?.value || document.getElementById('regClassSelect')?.value || '')
            : document.getElementById('regClassSelect').value;
        if (!subject_id) return alert('Please select a subject');

        const startDate = (isDefSource
            ? (document.getElementById('defStartDate')?.value || '')
            : (document.getElementById('regStartDate')?.value || '')).trim();
        const endDate = (isDefSource
            ? (document.getElementById('defEndDate')?.value || '')
            : (document.getElementById('regEndDate')?.value || '')).trim();
        if (startDate && endDate && startDate > endDate) {
            alert('From date cannot be after To date.');
            return;
        }

        // Keep Register and Defaulters selectors and dates in sync
        const regSel = document.getElementById('regClassSelect');
        const defSel = document.getElementById('defClassSelect');
        if (regSel && regSel.value !== subject_id) regSel.value = subject_id;
        if (defSel && defSel.value !== subject_id) defSel.value = subject_id;
        const regStart = document.getElementById('regStartDate');
        const regEnd = document.getElementById('regEndDate');
        const defStart = document.getElementById('defStartDate');
        const defEnd = document.getElementById('defEndDate');
        if (regStart && defStart) {
            if (isDefSource) regStart.value = startDate; else defStart.value = startDate;
        }
        if (regEnd && defEnd) {
            if (isDefSource) regEnd.value = endDate; else defEnd.value = endDate;
        }

        const queryParams = new URLSearchParams();
        if (startDate) queryParams.set('start_date', startDate);
        if (endDate) queryParams.set('end_date', endDate);
        const queryString = queryParams.toString();

        try {
            const url = queryString
                ? `/api/faculty/classes/${subject_id}/register?${queryString}`
                : `/api/faculty/classes/${subject_id}/register`;
            const res = await fetchWithAuth(url);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Failed to fetch register');
            registerData = data;
            currentRegStartDate = startDate;
            currentRegEndDate = endDate;

            const rangeLabel = (startDate || endDate)
                ? ` | Range: ${startDate || 'Start'} to ${endDate || 'Today'}`
                : ' | Full semester';

            // Populate header stats
            document.getElementById('regSubjectTitle').textContent = `${registerData.subject.course_code} - ${registerData.subject.subject_name}`;
            document.getElementById('regFacultySubtitle').textContent = `Faculty: ${registerData.subject.faculty_name || 'N/A'}${rangeLabel}`;
            document.getElementById('regTotalStudents').textContent = registerData.summary.total_students;
            document.getElementById('regTotalClasses').textContent = registerData.summary.total_dates;
            document.getElementById('regOverallAvg').textContent = `${registerData.summary.overall_percentage}%`;

            renderRegisterTable();
            renderFacultyDefaulters();
            document.getElementById('registerArea').classList.remove('hidden');
        } catch (err) {
            console.error(err);
            alert('Error loading subject register matrix: ' + err.message);
        }
    }

    function getFilteredFacultyDefaulters() {
        if (!registerData || !Array.isArray(registerData.students)) return [];
        const datesCount = (registerData.dates || []).length;
        if (datesCount === 0) return [];
        return registerData.students
            .filter(s => s.percentage < selectedFacultyThreshold)
            .sort((a, b) => a.percentage - b.percentage || String(a.roll_number || '').localeCompare(String(b.roll_number || '')));
    }

    function renderFacultyDefaulters() {
        const card = document.getElementById('facultyDefaultersCard');
        const tbody = document.getElementById('facDefaulterTableBody');
        const headingEl = document.getElementById('facDefaulterHeading');
        const badgeEl = document.getElementById('facDefaulterCountBadge');
        const subEl = document.getElementById('facDefaulterSub');
        if (!card || !tbody || !registerData) return;

        if (headingEl) headingEl.textContent = String(selectedFacultyThreshold);
        const datesCount = (registerData.dates || []).length;
        const defaulters = getFilteredFacultyDefaulters();

        if (badgeEl) {
            badgeEl.textContent = `${defaulters.length} defaulter${defaulters.length === 1 ? '' : 's'}`;
        }
        const sideBadgeEl = document.getElementById('facSidebarDefaulterBadge');
        if (sideBadgeEl) {
            sideBadgeEl.textContent = String(defaulters.length);
        }
        if (subEl) {
            const rangeNote = (currentRegStartDate || currentRegEndDate)
                ? `Range: ${currentRegStartDate || 'Start'} to ${currentRegEndDate || 'Today'}`
                : 'All recorded classes';
            subEl.textContent = `${registerData.subject.course_code} - ${registerData.subject.subject_name} (${rangeNote})`;
        }

        tbody.innerHTML = '';
        if (datesCount === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-xs text-muted">No classes recorded in the selected date range yet.</td></tr>';
            return;
        }
        if (defaulters.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-xs text-muted">Great news! No students below ${escapeHtml(selectedFacultyThreshold)}% attendance.</td></tr>`;
            return;
        }

        const subjectId = registerData.subject ? registerData.subject.subject_id : document.getElementById('regClassSelect').value;
        defaulters.forEach(s => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="font-mono text-xs text-primary">${escapeHtml(s.roll_number || 'N/A')}</td>
                <td class="font-medium text-primary">
                    <button type="button" class="student-card-trigger text-left font-medium hover:underline cursor-pointer" style="background:none;border:none;padding:0;color:inherit;">${escapeHtml(s.name)}</button>
                </td>
                <td class="text-xs text-secondary">${escapeHtml(s.class || 'IT')}</td>
                <td class="text-xs text-secondary">${s.attended_classes} / ${s.total_classes}</td>
                <td class="text-right font-bold" style="color: #f43f5e;">${s.percentage}%</td>
                <td class="text-center"><span class="badge badge-danger">Below ${escapeHtml(selectedFacultyThreshold)}%</span></td>
            `;
            tr.querySelector('.student-card-trigger').addEventListener('click', () => openStudentCard(subjectId, s.user_id));
            tbody.appendChild(tr);
        });
    }

    const facThresholdInput = document.getElementById('facDefaulterThreshold');
    const facThresholdDecBtn = document.getElementById('facThresholdDecBtn');
    const facThresholdIncBtn = document.getElementById('facThresholdIncBtn');
    const applyFacThresholdBtn = document.getElementById('applyFacThresholdBtn');
    const loadDefaultersBtn = document.getElementById('loadDefaultersBtn');

    function setFacultyThreshold(rawVal, syncInputText = true) {
        const clamped = Math.min(100, Math.max(0, Math.round(Number(rawVal))));
        if (!Number.isFinite(clamped)) return;
        selectedFacultyThreshold = clamped;
        if (syncInputText && facThresholdInput) facThresholdInput.value = String(clamped);
        if (registerData) {
            renderRegisterTable();
            renderFacultyDefaulters();
        } else {
            const headingEl = document.getElementById('facDefaulterHeading');
            if (headingEl) headingEl.textContent = String(selectedFacultyThreshold);
        }
    }

    function applyFacultyThresholdChange() {
        if (!facThresholdInput) return;
        const raw = facThresholdInput.value.trim();
        const val = Number(raw);
        if (raw === '' || !Number.isFinite(val) || val < 0 || val > 100) {
            alert('Please enter a valid percentage between 0 and 100.');
            facThresholdInput.value = String(selectedFacultyThreshold);
            return;
        }
        setFacultyThreshold(val, true);
    }

    if (facThresholdDecBtn) {
        facThresholdDecBtn.addEventListener('click', () => setFacultyThreshold(selectedFacultyThreshold - 1, true));
    }
    if (facThresholdIncBtn) {
        facThresholdIncBtn.addEventListener('click', () => setFacultyThreshold(selectedFacultyThreshold + 1, true));
    }
    if (facThresholdInput) {
        facThresholdInput.addEventListener('input', () => {
            const raw = facThresholdInput.value.trim();
            if (raw === '') return;
            const val = Number(raw);
            if (!Number.isFinite(val)) return;
            if (val > 100) {
                setFacultyThreshold(100, true);
            } else if (val < 0) {
                setFacultyThreshold(0, true);
            } else {
                setFacultyThreshold(val, false);
            }
        });
        facThresholdInput.addEventListener('blur', () => {
            if (facThresholdInput.value.trim() === '') {
                facThresholdInput.value = String(selectedFacultyThreshold);
            } else {
                setFacultyThreshold(facThresholdInput.value, true);
            }
        });
        facThresholdInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                applyFacultyThresholdChange();
            }
        });
    }
    if (applyFacThresholdBtn) applyFacThresholdBtn.addEventListener('click', applyFacultyThresholdChange);
    if (loadDefaultersBtn) {
        loadDefaultersBtn.addEventListener('click', () => {
            applyFacultyThresholdChange();
            loadSubjectRegister('defaulters');
        });
    }

    function renderRegisterTable() {
        if (!registerData) return;

        const headerRow = document.getElementById('regTableHeader');
        const tbody = document.getElementById('regTableBody');

        const dates = registerData.dates || [];
        const students = registerData.students || [];

        // Construct table header
        let headerHTML = `
            <tr>
                <th class="px-4 py-3 sticky left-0 bg-gray-100 z-20 shadow-sm border-r border-gray-200 min-w-[120px]">Roll No</th>
                <th class="px-4 py-3 sticky left-[120px] bg-gray-100 z-20 shadow-sm border-r border-gray-200 min-w-[180px]">Student Name</th>
        `;

        if (dates.length === 0) {
            headerHTML += `<th class="px-4 py-3 text-center">No Dates Recorded</th>`;
        } else {
            dates.forEach(d => {
                const dateObj = new Date(d);
                const formattedDate = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
                headerHTML += `<th class="px-3 py-3 text-center min-w-[65px] border-r border-gray-200" title="${escapeHtml(d)}">${escapeHtml(formattedDate)}</th>`;
            });
        }

        headerHTML += `
                <th class="px-4 py-3 text-center border-l border-gray-300 bg-gray-100 min-w-[90px]">Attended</th>
                <th class="px-4 py-3 text-right bg-gray-100 min-w-[80px]">Percentage</th>
            </tr>
        `;
        headerRow.innerHTML = headerHTML;

        // Construct table body
        tbody.innerHTML = '';
        if (students.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${dates.length + 4}" class="px-6 py-8 text-center text-gray-500 font-sans">No enrolled students found.</td></tr>`;
            return;
        }

        const registerSubjectId = registerData.subject ? registerData.subject.subject_id : document.getElementById('regClassSelect').value;

        students.forEach(student => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-gray-50 transition-colors border-b border-gray-200';

            let rowHTML = `
                <td class="px-4 py-3 font-mono font-medium text-gray-800 sticky left-0 bg-white z-10 border-r border-gray-200">${escapeHtml(student.roll_number || 'N/A')}</td>
                <td class="px-4 py-3 font-sans font-semibold text-gray-900 sticky left-[120px] bg-white z-10 border-r border-gray-200">
                    <button type="button" class="student-card-trigger text-left font-semibold hover:underline cursor-pointer" style="background:none;border:none;padding:0;color:inherit;" title="View student card in this subject">${escapeHtml(student.name)}</button>
                </td>
            `;

            if (dates.length === 0) {
                rowHTML += `<td class="px-4 py-3 text-center text-gray-400">-</td>`;
            } else {
                dates.forEach(d => {
                    const status = student.attendanceMap ? student.attendanceMap[d] : null;
                    let badge = '';
                    if (status && status.toLowerCase() === 'present') {
                        badge = `<span class="font-bold text-black">P</span>`;
                    } else if (status && status.toLowerCase() === 'absent') {
                        badge = '';
                    }
                    rowHTML += `<td class="px-3 py-3 text-center border-r border-gray-200">${badge}</td>`;
                });
            }

            const pctStyle = student.percentage >= selectedFacultyThreshold ? 'text-black font-extrabold' : 'text-rose-500 font-bold';

            rowHTML += `
                <td class="px-4 py-3 text-center font-sans border-l border-gray-300 bg-gray-50 text-gray-800">${student.attended_classes} / ${student.total_classes}</td>
                <td class="px-4 py-3 text-right font-sans ${pctStyle}">${student.percentage}%</td>
            `;

            tr.innerHTML = rowHTML;
            tr.querySelector('.student-card-trigger').addEventListener('click', () => openStudentCard(registerSubjectId, student.user_id));
            tbody.appendChild(tr);
        });
    }

    // ==========================================
    // Internal Marks Management (CT & TA)
    // ==========================================
    const loadMarksBtn = document.getElementById('loadMarksBtn');
    const marksClassSelect = document.getElementById('marksClassSelect');
    const marksArea = document.getElementById('marksArea');
    const globalMaxCt1 = document.getElementById('globalMaxCt1');
    const globalMaxCt2 = document.getElementById('globalMaxCt2');
    const globalMaxTa = document.getElementById('globalMaxTa');
    const saveMarksBtn = document.getElementById('saveMarksBtn');
    const marksSaveStatus = document.getElementById('marksSaveStatus');

    function updateMaxMarksLabels() {
        const m1 = parseFloat(globalMaxCt1.value) || 0;
        const m2 = parseFloat(globalMaxCt2.value) || 0;
        const mt = parseFloat(globalMaxTa.value) || 0;
        const totalMax = m1 + m2 + mt;

        const cleanM1 = Number.isInteger(m1) ? m1 : parseFloat(m1.toFixed(1));
        const cleanM2 = Number.isInteger(m2) ? m2 : parseFloat(m2.toFixed(1));
        const cleanMt = Number.isInteger(mt) ? mt : parseFloat(mt.toFixed(1));
        const cleanTotalMax = Number.isInteger(totalMax) ? totalMax : parseFloat(totalMax.toFixed(1));

        const lbl1 = document.getElementById('lblMaxCt1');
        const lbl2 = document.getElementById('lblMaxCt2');
        const lblt = document.getElementById('lblMaxTa');
        const lblTotal = document.getElementById('lblMaxTotal');

        if (lbl1) lbl1.textContent = `/ ${cleanM1}`;
        if (lbl2) lbl2.textContent = `/ ${cleanM2}`;
        if (lblt) lblt.textContent = `/ ${cleanMt}`;
        if (lblTotal) lblTotal.textContent = `/ ${cleanTotalMax}`;

        document.querySelectorAll('.student-mark-ct1').forEach(inp => inp.setAttribute('max', m1));
        document.querySelectorAll('.student-mark-ct2').forEach(inp => inp.setAttribute('max', m2));
        document.querySelectorAll('.student-mark-ta').forEach(inp => inp.setAttribute('max', mt));

        document.querySelectorAll('#marksTableBody tr').forEach(row => {
            updateRowTotal(row);
        });
    }

    if (globalMaxCt1) globalMaxCt1.addEventListener('input', updateMaxMarksLabels);
    if (globalMaxCt2) globalMaxCt2.addEventListener('input', updateMaxMarksLabels);
    if (globalMaxTa) globalMaxTa.addEventListener('input', updateMaxMarksLabels);

    function updateRowTotal(row) {
        const ct1Inp = row.querySelector('.student-mark-ct1');
        const ct2Inp = row.querySelector('.student-mark-ct2');
        const taInp = row.querySelector('.student-mark-ta');
        const totalSpan = row.querySelector('.student-mark-total');

        if (!ct1Inp || !ct2Inp || !taInp || !totalSpan) return;

        const v1 = ct1Inp.value.trim() !== '' ? parseFloat(ct1Inp.value) : null;
        const v2 = ct2Inp.value.trim() !== '' ? parseFloat(ct2Inp.value) : null;
        const vt = taInp.value.trim() !== '' ? parseFloat(taInp.value) : null;

        const m1 = parseFloat(globalMaxCt1.value) || 0;
        const m2 = parseFloat(globalMaxCt2.value) || 0;
        const mt = parseFloat(globalMaxTa.value) || 0;

        ct1Inp.style.borderColor = (v1 !== null && v1 > m1) ? '#ef4444' : '';
        ct2Inp.style.borderColor = (v2 !== null && v2 > m2) ? '#ef4444' : '';
        taInp.style.borderColor = (vt !== null && vt > mt) ? '#ef4444' : '';

        if (v1 === null && v2 === null && vt === null) {
            totalSpan.textContent = 'NA';
            totalSpan.className = 'student-mark-total font-semibold text-gray-400';
        } else {
            const sum = (v1 || 0) + (v2 || 0) + (vt || 0);
            const totalMax = m1 + m2 + mt;
            const cleanSum = Number.isInteger(sum) ? sum : parseFloat(sum.toFixed(1));
            const cleanTotalMax = Number.isInteger(totalMax) ? totalMax : parseFloat(totalMax.toFixed(1));
            totalSpan.textContent = `${cleanSum} / ${cleanTotalMax}`;
            totalSpan.className = 'student-mark-total font-bold text-black';
        }
    }

    function validateInputAgainstMax(inputElem, type, row) {
        const raw = inputElem.value.trim();
        if (raw === '') {
            inputElem.style.borderColor = '';
            updateRowTotal(row);
            return true;
        }
        const val = parseFloat(raw);
        let maxVal = 30;
        let fieldName = 'CT1';
        if (type === 'ct1') {
            maxVal = parseFloat(globalMaxCt1.value) || 30;
            fieldName = 'CT1';
        } else if (type === 'ct2') {
            maxVal = parseFloat(globalMaxCt2.value) || 30;
            fieldName = 'CT2';
        } else if (type === 'ta') {
            maxVal = parseFloat(globalMaxTa.value) || 10;
            fieldName = 'TA';
        }

        if (val > maxVal) {
            alert(`Marks maximum marks se zyada nahi ho sakte!\n\n${fieldName} Maximum Marks: ${maxVal}\nAapne enter kiya: ${val}`);
            inputElem.value = '';
            inputElem.style.borderColor = '#ef4444';
            inputElem.focus();
            updateRowTotal(row);
            return false;
        } else if (val < 0) {
            alert('Marks negative nahi ho sakte!');
            inputElem.value = '';
            inputElem.style.borderColor = '#ef4444';
            inputElem.focus();
            updateRowTotal(row);
            return false;
        } else {
            inputElem.style.borderColor = '';
            updateRowTotal(row);
            return true;
        }
    }

    if (loadMarksBtn) {
        loadMarksBtn.addEventListener('click', async () => {
            const subjectId = marksClassSelect.value;
            if (!subjectId) {
                alert('Please select a subject first.');
                return;
            }

            loadMarksBtn.textContent = 'Loading...';
            loadMarksBtn.disabled = true;

            try {
                const res = await fetchWithAuth(`/api/faculty/classes/${subjectId}/marks`);
                if (!res.ok) throw new Error('Failed to load marks');
                const data = await res.json();

                currentMarksSubjectId = subjectId;
                currentMarksStudents = data.students || [];

                document.getElementById('marksSubjectTitle').textContent = `${data.subject.course_code} - ${data.subject.subject_name}`;
                document.getElementById('marksSubtitle').textContent = `Total Students: ${currentMarksStudents.length} | Enter marks below or leave blank for NA`;

                if (globalMaxCt1) globalMaxCt1.value = data.subject.max_ct1 !== null ? parseFloat(data.subject.max_ct1) : 30;
                if (globalMaxCt2) globalMaxCt2.value = data.subject.max_ct2 !== null ? parseFloat(data.subject.max_ct2) : 30;
                if (globalMaxTa) globalMaxTa.value = data.subject.max_ta !== null ? parseFloat(data.subject.max_ta) : 10;

                updateMaxMarksLabels();

                const tbody = document.getElementById('marksTableBody');
                tbody.innerHTML = '';

                if (currentMarksStudents.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-gray-500">No students enrolled in this subject.</td></tr>';
                } else {
                    currentMarksStudents.forEach((s, idx) => {
                        const tr = document.createElement('tr');
                        tr.id = `mark-row-${s.user_id}`;
                        tr.className = 'hover:bg-gray-50';

                        const ct1Val = (s.ct1 !== null && s.ct1 !== undefined) ? parseFloat(s.ct1) : '';
                        const ct2Val = (s.ct2 !== null && s.ct2 !== undefined) ? parseFloat(s.ct2) : '';
                        const taVal = (s.ta !== null && s.ta !== undefined) ? parseFloat(s.ta) : '';

                        tr.innerHTML = `
                            <td class="text-center font-mono text-xs text-gray-500">${idx + 1}</td>
                            <td class="font-mono text-xs font-semibold text-gray-900">${escapeHtml(s.roll_number || 'N/A')}</td>
                            <td class="text-sm font-medium text-gray-900">
                                <button type="button" class="student-card-trigger text-left font-medium hover:underline cursor-pointer" style="background:none;border:none;padding:0;color:inherit;" title="View student card in this subject">${escapeHtml(s.name)}</button>
                            </td>
                            <td class="text-center">
                                <input type="number" step="0.5" min="0" max="${escapeHtml(globalMaxCt1.value)}" 
                                    class="form-control text-center student-mark-ct1 mx-auto" 
                                    style="max-width: 100px; padding: 4px 8px;"
                                    placeholder="NA" value="${escapeHtml(ct1Val)}">
                            </td>
                            <td class="text-center">
                                <input type="number" step="0.5" min="0" max="${escapeHtml(globalMaxCt2.value)}" 
                                    class="form-control text-center student-mark-ct2 mx-auto" 
                                    style="max-width: 100px; padding: 4px 8px;"
                                    placeholder="NA" value="${escapeHtml(ct2Val)}">
                            </td>
                            <td class="text-center">
                                <input type="number" step="0.5" min="0" max="${escapeHtml(globalMaxTa.value)}" 
                                    class="form-control text-center student-mark-ta mx-auto" 
                                    style="max-width: 100px; padding: 4px 8px;"
                                    placeholder="NA" value="${escapeHtml(taVal)}">
                            </td>
                            <td class="text-center">
                                <span class="student-mark-total font-semibold text-gray-400">NA</span>
                            </td>
                        `;

                        tbody.appendChild(tr);
                        tr.querySelector('.student-card-trigger').addEventListener('click', () => openStudentCard(currentMarksSubjectId, s.user_id));

                        const ct1Inp = tr.querySelector('.student-mark-ct1');
                        const ct2Inp = tr.querySelector('.student-mark-ct2');
                        const taInp = tr.querySelector('.student-mark-ta');

                        ct1Inp.addEventListener('input', () => updateRowTotal(tr));
                        ct1Inp.addEventListener('change', () => validateInputAgainstMax(ct1Inp, 'ct1', tr));

                        ct2Inp.addEventListener('input', () => updateRowTotal(tr));
                        ct2Inp.addEventListener('change', () => validateInputAgainstMax(ct2Inp, 'ct2', tr));

                        taInp.addEventListener('input', () => updateRowTotal(tr));
                        taInp.addEventListener('change', () => validateInputAgainstMax(taInp, 'ta', tr));

                        updateRowTotal(tr);
                    });
                }

                marksArea.classList.remove('hidden');
                marksArea.scrollIntoView({ behavior: 'smooth' });
            } catch (err) {
                console.error(err);
                alert('Error loading marks sheet: ' + err.message);
            } finally {
                loadMarksBtn.textContent = 'Load Students & Marks';
                loadMarksBtn.disabled = false;
            }
        });
    }

    if (saveMarksBtn) {
        saveMarksBtn.addEventListener('click', async () => {
            if (!currentMarksSubjectId || currentMarksStudents.length === 0) {
                alert('No marks to save.');
                return;
            }

            const m1 = parseFloat(globalMaxCt1.value) || 30;
            const m2 = parseFloat(globalMaxCt2.value) || 30;
            const mt = parseFloat(globalMaxTa.value) || 10;

            const marksData = [];
            let hasOverMax = false;
            let invalidDetails = '';
            let invalidInput = null;

            for (const s of currentMarksStudents) {
                const row = document.getElementById(`mark-row-${s.user_id}`);
                if (!row) continue;

                const ct1Inp = row.querySelector('.student-mark-ct1');
                const ct2Inp = row.querySelector('.student-mark-ct2');
                const taInp = row.querySelector('.student-mark-ta');

                const ct1 = ct1Inp.value.trim() !== '' ? parseFloat(ct1Inp.value) : null;
                const ct2 = ct2Inp.value.trim() !== '' ? parseFloat(ct2Inp.value) : null;
                const ta = taInp.value.trim() !== '' ? parseFloat(taInp.value) : null;

                if (ct1 !== null && ct1 > m1) {
                    hasOverMax = true;
                    invalidDetails = `Student ${s.name} (${s.roll_number}): CT1 marks (${ct1}) Max Marks (${m1}) se zyada hai.`;
                    invalidInput = ct1Inp;
                    break;
                }
                if (ct2 !== null && ct2 > m2) {
                    hasOverMax = true;
                    invalidDetails = `Student ${s.name} (${s.roll_number}): CT2 marks (${ct2}) Max Marks (${m2}) se zyada hai.`;
                    invalidInput = ct2Inp;
                    break;
                }
                if (ta !== null && ta > mt) {
                    hasOverMax = true;
                    invalidDetails = `Student ${s.name} (${s.roll_number}): TA marks (${ta}) Max Marks (${mt}) se zyada hai.`;
                    invalidInput = taInp;
                    break;
                }

                marksData.push({
                    student_id: s.user_id,
                    ct1,
                    ct2,
                    ta
                });
            }

            if (hasOverMax) {
                alert(`Marks maximum marks se zyada nahi ho sakte!\n\n${invalidDetails}\nKripya sahi marks bharein.`);
                if (invalidInput) {
                    invalidInput.focus();
                    invalidInput.style.borderColor = '#ef4444';
                }
                return;
            }

            saveMarksBtn.textContent = 'Saving...';
            saveMarksBtn.disabled = true;
            marksSaveStatus.textContent = 'Saving marks to database...';

            try {
                const res = await fetchWithAuth('/api/faculty/marks', {
                    method: 'POST',
                    body: JSON.stringify({
                        subject_id: currentMarksSubjectId,
                        max_ct1: m1,
                        max_ct2: m2,
                        max_ta: mt,
                        marks: marksData
                    })
                });

                const result = await res.json();
                if (res.ok) {
                    marksSaveStatus.textContent = result.message || 'Marks saved successfully.';
                    marksSaveStatus.style.color = 'var(--text-primary)';
                    alert('Marks saved successfully.');
                } else {
                    throw new Error(result.message || 'Failed to save marks');
                }
            } catch (err) {
                console.error(err);
                marksSaveStatus.textContent = 'Unable to save marks';
                marksSaveStatus.style.color = 'var(--text-secondary)';
                alert('Unable to save marks: ' + err.message);
            } finally {
                saveMarksBtn.textContent = 'Save marks';
                saveMarksBtn.disabled = false;
            }
        });
    }

    // ==========================================
    // EXCEL IMPORT / EXPORT & PDF DEFAULTER EXPORT
    // ==========================================

    // 1. Export Marks to Excel
    const exportMarksExcelBtn = document.getElementById('exportMarksExcelBtn');
    if (exportMarksExcelBtn) {
        exportMarksExcelBtn.addEventListener('click', () => {
            if (!currentMarksStudents || currentMarksStudents.length === 0) {
                alert('No marks data loaded to export.');
                return;
            }

            const m1 = globalMaxCt1 ? globalMaxCt1.value : 30;
            const m2 = globalMaxCt2 ? globalMaxCt2.value : 30;
            const mt = globalMaxTa ? globalMaxTa.value : 10;
            const mTotal = (parseFloat(m1) || 0) + (parseFloat(m2) || 0) + (parseFloat(mt) || 0);

            const rows = currentMarksStudents.map((s, idx) => {
                const row = document.getElementById(`mark-row-${s.user_id}`);
                const ct1 = row ? row.querySelector('.student-mark-ct1').value.trim() : (s.ct1 !== null ? s.ct1 : '');
                const ct2 = row ? row.querySelector('.student-mark-ct2').value.trim() : (s.ct2 !== null ? s.ct2 : '');
                const ta = row ? row.querySelector('.student-mark-ta').value.trim() : (s.ta !== null ? s.ta : '');
                const total = (ct1 !== '' || ct2 !== '' || ta !== '') ? ((parseFloat(ct1) || 0) + (parseFloat(ct2) || 0) + (parseFloat(ta) || 0)) : '';

                return {
                    'S.No': idx + 1,
                    'Roll Number': s.roll_number || 'N/A',
                    'Student Name': s.name,
                    [`CT1 (Max ${m1})`]: ct1 !== '' ? parseFloat(ct1) : '',
                    [`CT2 (Max ${m2})`]: ct2 !== '' ? parseFloat(ct2) : '',
                    [`TA (Max ${mt})`]: ta !== '' ? parseFloat(ta) : '',
                    [`Total (Max ${mTotal})`]: total
                };
            });

            const ws = XLSX.utils.json_to_sheet(rows);
            ws['!cols'] = [
                { wch: 6 },
                { wch: 18 },
                { wch: 28 },
                { wch: 14 },
                { wch: 14 },
                { wch: 14 },
                { wch: 16 }
            ];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Internal_Marks");
            const filename = `Internal_Marks_${document.getElementById('marksSubjectTitle').textContent.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`;
            XLSX.writeFile(wb, filename);
        });
    }

    // 1.5 Download CT / TA Upload Format Template
    function downloadMarksUploadTemplate() {
        const m1 = parseFloat(globalMaxCt1 ? globalMaxCt1.value : 30) || 30;
        const m2 = parseFloat(globalMaxCt2 ? globalMaxCt2.value : 30) || 30;
        const mt = parseFloat(globalMaxTa ? globalMaxTa.value : 10) || 10;

        const hasStudents = Array.isArray(currentMarksStudents) && currentMarksStudents.length > 0;
        const rows = hasStudents
            ? currentMarksStudents.map((s, idx) => ({
                'S.No': idx + 1,
                'Roll Number': s.roll_number || '',
                'Student Name': s.name || '',
                [`CT1 (Max ${m1})`]: '',
                [`CT2 (Max ${m2})`]: '',
                [`TA (Max ${mt})`]: ''
            }))
            : [
                {
                    'S.No': 1,
                    'Roll Number': '2201001',
                    'Student Name': 'Example Student 1',
                    [`CT1 (Max ${m1})`]: 24,
                    [`CT2 (Max ${m2})`]: 26,
                    [`TA (Max ${mt})`]: 9
                },
                {
                    'S.No': 2,
                    'Roll Number': '2201002',
                    'Student Name': 'Example Student 2',
                    [`CT1 (Max ${m1})`]: '',
                    [`CT2 (Max ${m2})`]: 21,
                    [`TA (Max ${mt})`]: 8
                }
            ];

        const guideRows = [
            { Column: 'Roll Number', Requirement: 'Required (must match enrolled student roll number)', Example: '2201001' },
            { Column: 'Student Name', Requirement: 'Optional (for your reference only)', Example: 'Example Student 1' },
            { Column: `CT1 (Max ${m1})`, Requirement: `Optional numeric value 0 to ${m1} (leave blank for NA)`, Example: '24' },
            { Column: `CT2 (Max ${m2})`, Requirement: `Optional numeric value 0 to ${m2} (leave blank for NA)`, Example: '26' },
            { Column: `TA (Max ${mt})`, Requirement: `Optional numeric value 0 to ${mt} (leave blank for NA)`, Example: '9' }
        ];

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 6 }, { wch: 18 }, { wch: 28 }, { wch: 15 }, { wch: 15 }, { wch: 15 }];
        XLSX.utils.book_append_sheet(wb, ws, 'Marks_Upload_Template');

        const wsGuide = XLSX.utils.json_to_sheet(guideRows);
        wsGuide['!cols'] = [{ wch: 20 }, { wch: 52 }, { wch: 22 }];
        XLSX.utils.book_append_sheet(wb, wsGuide, 'Format_Guide');

        const titleSlug = hasStudents && document.getElementById('marksSubjectTitle')
            ? document.getElementById('marksSubjectTitle').textContent.replace(/[^a-zA-Z0-9_-]/g, '_')
            : 'Sample';
        XLSX.writeFile(wb, `CT_Marks_Upload_Template_${titleSlug}.xlsx`);
    }

    const downloadMarksTemplateBtn = document.getElementById('downloadMarksTemplateBtn');
    if (downloadMarksTemplateBtn) {
        downloadMarksTemplateBtn.addEventListener('click', downloadMarksUploadTemplate);
    }
    const downloadMarksAreaTemplateBtn = document.getElementById('downloadMarksAreaTemplateBtn');
    if (downloadMarksAreaTemplateBtn) {
        downloadMarksAreaTemplateBtn.addEventListener('click', downloadMarksUploadTemplate);
    }

    // 2. Import Marks from Excel/CSV
    const importMarksExcelBtn = document.getElementById('importMarksExcelBtn');
    const marksFileInput = document.getElementById('marksFileInput');

    if (importMarksExcelBtn && marksFileInput) {
        importMarksExcelBtn.addEventListener('click', () => {
            if (!currentMarksStudents || currentMarksStudents.length === 0) {
                alert('Please select and load a subject first.');
                return;
            }
            marksFileInput.value = '';
            marksFileInput.click();
        });

        marksFileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (evt) => {
                try {
                    const data = new Uint8Array(evt.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheetName = workbook.SheetNames[0];
                    const sheet = workbook.Sheets[sheetName];
                    const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });

                    if (!json || json.length === 0) {
                        alert('Excel sheet is empty.');
                        return;
                    }

                    const m1 = parseFloat(globalMaxCt1.value) || 30;
                    const m2 = parseFloat(globalMaxCt2.value) || 30;
                    const mt = parseFloat(globalMaxTa.value) || 10;

                    let matchedCount = 0;
                    let overMaxCount = 0;

                    json.forEach(row => {
                        let roll = '';
                        for (let key in row) {
                            if (/roll/i.test(key)) {
                                roll = String(row[key]).trim();
                                break;
                            }
                        }
                        if (!roll) return;

                        const student = currentMarksStudents.find(s => s.roll_number && String(s.roll_number).trim() === roll);
                        if (!student) return;

                        const tr = document.getElementById(`mark-row-${student.user_id}`);
                        if (!tr) return;

                        let ct1Val = null, ct2Val = null, taVal = null;
                        for (let key in row) {
                            const val = row[key];
                            if (val === '' || val === null || val === undefined) continue;
                            const num = parseFloat(val);
                            if (isNaN(num)) continue;

                            if (/ct[\s_-]*1/i.test(key)) ct1Val = num;
                            else if (/ct[\s_-]*2/i.test(key)) ct2Val = num;
                            else if (/^ta(?:\b|[\s_(])/i.test(key.trim())) taVal = num;
                        }

                        const ct1Inp = tr.querySelector('.student-mark-ct1');
                        const ct2Inp = tr.querySelector('.student-mark-ct2');
                        const taInp = tr.querySelector('.student-mark-ta');

                        if (ct1Val !== null) {
                            if (ct1Val > m1) { overMaxCount++; ct1Inp.value = ''; }
                            else { ct1Inp.value = ct1Val; }
                        }
                        if (ct2Val !== null) {
                            if (ct2Val > m2) { overMaxCount++; ct2Inp.value = ''; }
                            else { ct2Inp.value = ct2Val; }
                        }
                        if (taVal !== null) {
                            if (taVal > mt) { overMaxCount++; taInp.value = ''; }
                            else { taInp.value = taVal; }
                        }

                        updateRowTotal(tr);
                        matchedCount++;
                    });

                    if (overMaxCount > 0) {
                        alert(`Notice: ${overMaxCount} marks in the file exceeded the maximum allowed and were left empty.`);
                    }

                    alert(`Marks imported for ${matchedCount} students from spreadsheet. Review the values and click Save marks to update.`);
                } catch (err) {
                    console.error(err);
                    alert('Unable to read spreadsheet: ' + err.message);
                }
            };
            reader.readAsArrayBuffer(file);
        });
    }

    // 3. Export Attendance Register to Excel
    const exportRegisterExcelBtn = document.getElementById('exportRegisterExcelBtn');
    if (exportRegisterExcelBtn) {
        exportRegisterExcelBtn.addEventListener('click', () => {
            if (!registerData || !registerData.students || registerData.students.length === 0) {
                alert('Please load a subject register first.');
                return;
            }

            const dates = registerData.dates || [];
            const rows = registerData.students.map((s, idx) => {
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

                item['Classes Attended'] = s.attended_classes;
                item['Total Classes'] = s.total_classes;
                item['Attendance %'] = `${s.percentage}%`;
                item['Status'] = s.percentage >= selectedFacultyThreshold
                    ? 'Satisfactory'
                    : `Short Attendance (< ${selectedFacultyThreshold}%)`;

                return item;
            });

            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Attendance_Register");
            const rangeTag = (currentRegStartDate || currentRegEndDate)
                ? `_${currentRegStartDate || 'start'}_to_${currentRegEndDate || 'today'}`
                : '';
            const filename = `Attendance_Register_${registerData.subject.course_code}${rangeTag}_${Date.now()}.xlsx`;
            XLSX.writeFile(wb, filename);
        });
    }

    // 4. One-Click Subject Defaulter PDF Export (Custom 0-100% Criteria + Non-Blank PDF)
    function generateFacultyDefaulterPdf(triggerBtn) {
        if (!registerData || !registerData.students || registerData.students.length === 0) {
            alert('Please load a subject register first.');
            return;
        }
        if ((registerData.dates || []).length === 0) {
            alert('No attendance lectures recorded in the selected date range.');
            return;
        }

        const defaulters = getFilteredFacultyDefaulters();
        if (defaulters.length === 0) {
            alert(`Great news! Is subject me koi bhi student ${selectedFacultyThreshold}% se kam attendance par nahi hai.`);
            return;
        }

        const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const deptName = registerData.subject.department || localStorage.getItem('userDept') || 'Information Technology';
        const rangeText = (currentRegStartDate || currentRegEndDate)
            ? ` | Period: <strong>${escapeHtml(currentRegStartDate || 'Start')} to ${escapeHtml(currentRegEndDate || 'Today')}</strong>`
            : '';

        exportDefaulterNoticePdf({
            department: deptName === 'IT' ? 'Information Technology' : deptName,
            heading: `OFFICIAL ATTENDANCE DEFAULTER NOTICE (< ${selectedFacultyThreshold}%)`,
            metaHtml: `Subject: <strong>${escapeHtml(registerData.subject.course_code)} - ${escapeHtml(registerData.subject.subject_name)}</strong> | Faculty: <strong>${escapeHtml(registerData.subject.faculty_name || 'N/A')}</strong>${rangeText} | Date: <strong>${escapeHtml(dateStr)}</strong>`,
            introText: `The following students have attendance below ${selectedFacultyThreshold}% in ${registerData.subject.course_code} (${registerData.subject.subject_name}). They are strictly advised to meet the undersigned faculty immediately and attend upcoming classes regularly.`,
            headers: [
                { label: '#', align: 'center', width: '28px' },
                { label: 'Roll Number', align: 'left', width: '104px' },
                { label: 'Student Name', align: 'left' },
                { label: 'Class', align: 'center', width: '68px' },
                { label: 'Attended', align: 'center', width: '72px' },
                { label: 'Pct (%)', align: 'right', width: '62px' },
                { label: 'Status', align: 'center', width: '76px' }
            ],
            rows: defaulters.map((s, idx) => [
                { text: idx + 1 },
                { text: s.roll_number || 'N/A', style: 'font-family:monospace; font-weight:700;' },
                { text: s.name, style: 'font-weight:600;' },
                { text: s.class || 'IT' },
                { text: `${s.attended_classes} / ${s.total_classes}` },
                { text: `${s.percentage}%`, style: 'font-weight:700; color:#dc2626;' },
                { text: 'DEFAULTER', style: 'font-size:10px; font-weight:700; color:#dc2626;' }
            ]),
            signLeftTitle: 'Subject Faculty Signature',
            signLeftSub: registerData.subject.faculty_name || 'Faculty In-Charge',
            signRightTitle: 'Head of Department (HOD)',
            signRightSub: `Dept. of ${deptName}, REC Bijnor`,
            filename: `Defaulter_Notice_${registerData.subject.course_code}_${selectedFacultyThreshold}pct.pdf`,
            triggerBtn
        });
    }

    const exportSubjectDefaulterPdfBtn = document.getElementById('exportSubjectDefaulterPdfBtn');
    if (exportSubjectDefaulterPdfBtn) {
        exportSubjectDefaulterPdfBtn.addEventListener('click', () => generateFacultyDefaulterPdf(exportSubjectDefaulterPdfBtn));
    }
    const downloadFacDefaultersCardPdfBtn = document.getElementById('downloadFacDefaultersCardPdfBtn');
    if (downloadFacDefaultersCardPdfBtn) {
        downloadFacDefaultersCardPdfBtn.addEventListener('click', () => generateFacultyDefaulterPdf(downloadFacDefaultersCardPdfBtn));
    }

    // ==========================================
    // 5. ASSIGNMENT MANAGEMENT & SUBMISSIONS
    // ==========================================
    const asgnDueDateInput = document.getElementById('asgnDueDateInput');
    if (asgnDueDateInput) {
        const nextWeek = new Date();
        nextWeek.setDate(nextWeek.getDate() + 7);
        nextWeek.setHours(23, 59, 0, 0);
        const pad = n => String(n).padStart(2, '0');
        asgnDueDateInput.value = `${nextWeek.getFullYear()}-${pad(nextWeek.getMonth() + 1)}-${pad(nextWeek.getDate())}T${pad(nextWeek.getHours())}:${pad(nextWeek.getMinutes())}`;
    }

    const createAssignmentForm = document.getElementById('createAssignmentForm');
    const publishAssignmentBtn = document.getElementById('publishAssignmentBtn');
    const refreshAssignmentsBtn = document.getElementById('refreshAssignmentsBtn');

    if (createAssignmentForm) {
        createAssignmentForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const subject_id = document.getElementById('asgnSubjectSelect').value;
            const title = document.getElementById('asgnTitleInput').value.trim();
            const description = document.getElementById('asgnDescInput').value.trim();
            const due_date = document.getElementById('asgnDueDateInput').value;
            const fileInput = document.getElementById('asgnFileInput');

            if (!subject_id || !title || !due_date) {
                alert('Please select Subject, Title, and Due Date.');
                return;
            }

            publishAssignmentBtn.textContent = 'Publishing...';
            publishAssignmentBtn.disabled = true;

            const postPayload = async (file_name, file_data) => {
                try {
                    const res = await fetchWithAuth('/api/faculty/assignments', {
                        method: 'POST',
                        body: JSON.stringify({
                            subject_id,
                            title,
                            description,
                            due_date,
                            file_name,
                            file_data
                        })
                    });

                    const data = await res.json();
                    if (!res.ok) throw new Error(data.message || 'Failed to create assignment');

                    alert(`Assignment published successfully. Enrolled students (${data.enrolledCount || 0}) can now view details and download the question paper from their portal.`);
                    createAssignmentForm.reset();
                    if (asgnDueDateInput) {
                        const nextWeek = new Date();
                        nextWeek.setDate(nextWeek.getDate() + 7);
                        nextWeek.setHours(23, 59, 0, 0);
                        const pad = n => String(n).padStart(2, '0');
                        asgnDueDateInput.value = `${nextWeek.getFullYear()}-${pad(nextWeek.getMonth() + 1)}-${pad(nextWeek.getDate())}T${pad(nextWeek.getHours())}:${pad(nextWeek.getMinutes())}`;
                    }
                    loadFacultyAssignments();
                } catch (err) {
                    console.error(err);
                    alert('Error creating assignment: ' + err.message);
                } finally {
                    publishAssignmentBtn.textContent = 'Publish assignment';
                    publishAssignmentBtn.disabled = false;
                }
            };

            const file = fileInput.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = () => {
                    postPayload(file.name, reader.result);
                };
                reader.onerror = () => {
                    alert('Unable to read uploaded question file.');
                    publishAssignmentBtn.textContent = 'Publish assignment';
                    publishAssignmentBtn.disabled = false;
                };
                reader.readAsDataURL(file);
            } else {
                postPayload(null, null);
            }
        });
    }

    if (refreshAssignmentsBtn) {
        refreshAssignmentsBtn.addEventListener('click', loadFacultyAssignments);
    }

    async function loadFacultyAssignments() {
        const tbody = document.getElementById('facultyAssignmentsTableBody');
        if (!tbody) return;

        tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-gray-500">Loading assignments...</td></tr>';

        try {
            const res = await fetchWithAuth('/api/faculty/assignments');
            if (!res.ok) throw new Error('Failed to load assignments');
            const data = await res.json();

            const filteredData = selectedFacultyYear
                ? (Array.isArray(data) ? data.filter(a => String(a.academic_year || '') === String(selectedFacultyYear)) : [])
                : (Array.isArray(data) ? data : []);

            tbody.innerHTML = '';
            if (filteredData.length === 0) {
                const emptyText = selectedFacultyYear
                    ? `No assignments created for Year ${selectedFacultyYear} yet.`
                    : 'No assignments created yet. Use the form above to publish your first assignment!';
                tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-gray-500">${escapeHtml(emptyText)}</td></tr>`;
                return;
            }

            filteredData.forEach(a => {
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-gray-50 transition-colors';

                const enrolled = a.total_students || 0;
                const submitted = a.submitted_count || 0;
                const pending = a.pending_count || 0;
                const yrLabel = a.academic_year ? `Yr ${a.academic_year} • ` : '';

                tr.innerHTML = `
                    <td class="font-medium text-contrast">
                        <div>${escapeHtml(yrLabel + a.course_code)}</div>
                        <div class="text-xs text-muted">${escapeHtml(a.subject_name)}</div>
                    </td>
                    <td class="font-bold text-contrast">
                        <div>${escapeHtml(a.title)}</div>
                        ${a.file_url ? `<button type="button" class="text-xs text-secondary hover:underline flex items-center gap-1 mt-1 auth-asgn-download-btn" style="background:none;border:none;padding:0;cursor:pointer;"><span>Download questions (PDF)</span></button>` : ''}
                    </td>
                    <td class="text-xs text-muted font-mono">${escapeHtml(a.due_date)}</td>
                    <td class="text-center font-bold text-contrast">${enrolled}</td>
                    <td class="text-center"><span class="badge badge-success">${submitted}</span></td>
                    <td class="text-center"><span class="badge badge-warning">${pending}</span></td>
                    <td class="text-center">
                        <button type="button" class="btn btn-secondary btn-sm whitespace-nowrap font-semibold review-submissions-btn">
                            Review submissions
                        </button>
                    </td>
                `;
                const facDlBtn = tr.querySelector('.auth-asgn-download-btn');
                if (facDlBtn) {
                    facDlBtn.addEventListener('click', async () => {
                        facDlBtn.disabled = true;
                        try {
                            await downloadAuthenticatedFile(a.file_url, a.file_name || 'Assignment_Questions.pdf');
                        } catch (err) {
                            alert('Error downloading attachment: ' + err.message);
                        } finally {
                            facDlBtn.disabled = false;
                        }
                    });
                }
                tr.querySelector('.review-submissions-btn').addEventListener('click', () => {
                    openSubmissionsReview(a.assignment_id, a.title, a.course_code);
                });
                tbody.appendChild(tr);
            });

        } catch (err) {
            console.error(err);
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-secondary">Unable to load assignments: ${escapeHtml(err.message)}</td></tr>`;
        }
    }

    window.openSubmissionsReview = async function (assignment_id, titleText, codeText) {
        history.pushState({ tab: 'assignments', review: true, isPortal: true }, '', '#assignments-review');
        currentReviewAssignmentId = assignment_id;
        const card = document.getElementById('submissionsReviewCard');
        const titleElem = document.getElementById('reviewAssignmentTitle');
        const subTitleElem = document.getElementById('reviewAssignmentSubtitle');
        const tbody = document.getElementById('assignmentStudentsTableBody');

        if (titleElem) titleElem.textContent = `Review: ${titleText || ''}`;
        if (subTitleElem) subTitleElem.textContent = `Subject: ${codeText || ''} | Track student submissions below`;
        if (card) card.classList.remove('hidden');

        tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-secondary">Loading student submission records...</td></tr>';
        card.scrollIntoView({ behavior: 'smooth' });

        try {
            const res = await fetchWithAuth(`/api/faculty/assignments/${assignment_id}/students`);
            if (!res.ok) throw new Error('Failed to load submission records');
            const data = await res.json();

            tbody.innerHTML = '';
            const students = data.students || [];
            const assignmentSubjectId = data.assignment ? data.assignment.subject_id : null;

            if (students.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-secondary">No students enrolled in this subject.</td></tr>';
                return;
            }

            students.forEach((s, idx) => {
                const tr = document.createElement('tr');
                tr.id = `asgn-student-row-${s.user_id}`;

                let statusBadge = '';
                if (s.submission_status === 'Submitted') {
                    statusBadge = `<span class="badge badge-success">Submitted</span>`;
                } else if (s.submission_status === 'Late') {
                    statusBadge = `<span class="badge badge-warning">Submitted late</span>`;
                } else {
                    statusBadge = `<span class="badge badge-danger">Pending</span>`;
                }

                tr.innerHTML = `
                    <td class="text-center font-mono text-xs text-muted">${idx + 1}</td>
                    <td class="font-mono text-xs font-bold text-contrast">${escapeHtml(s.roll_number || 'N/A')}</td>
                    <td class="text-sm font-medium text-contrast">
                        <button type="button" class="student-card-trigger text-left font-medium hover:underline cursor-pointer" style="background:none;border:none;padding:0;color:inherit;" title="View student card in this subject">${escapeHtml(s.name)}</button>
                    </td>
                    <td class="text-xs text-muted">${escapeHtml(s.class || 'IT - 3')}</td>
                    <td class="text-center status-col">${statusBadge}</td>
                    <td class="text-xs text-muted font-mono">${escapeHtml(s.submission_date || '-')}</td>
                    <td class="text-center space-x-1">
                        <button type="button" class="btn btn-primary btn-sm mark-submitted-btn" style="font-size:12px; padding:3px 8px;">
                            Mark submitted
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm mark-pending-btn" style="font-size:12px; padding:3px 8px;">
                            Mark pending
                        </button>
                    </td>
                `;
                tr.querySelector('.student-card-trigger').addEventListener('click', () => {
                    if (assignmentSubjectId) openStudentCard(assignmentSubjectId, s.user_id);
                });
                tr.querySelector('.mark-submitted-btn').addEventListener('click', () => updateSubmissionStatus(assignment_id, s.user_id, 'Submitted'));
                tr.querySelector('.mark-pending-btn').addEventListener('click', () => updateSubmissionStatus(assignment_id, s.user_id, 'Pending'));
                tbody.appendChild(tr);
            });

        } catch (err) {
            console.error(err);
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-secondary">Unable to load submissions: ${escapeHtml(err.message)}</td></tr>`;
        }
    };

    window.updateSubmissionStatus = async function (assignment_id, student_id, status) {
        try {
            const res = await fetchWithAuth(`/api/faculty/assignments/${assignment_id}/status`, {
                method: 'POST',
                body: JSON.stringify({ student_id, status })
            });

            if (!res.ok) throw new Error('Failed to update status');

            const row = document.getElementById(`asgn-student-row-${student_id}`);
            if (row) {
                const statusCol = row.querySelector('.status-col');
                if (status === 'Submitted') {
                    statusCol.innerHTML = `<span class="badge badge-success">Submitted</span>`;
                } else if (status === 'Late') {
                    statusCol.innerHTML = `<span class="badge badge-warning">Submitted late</span>`;
                } else {
                    statusCol.innerHTML = `<span class="badge badge-danger">Pending</span>`;
                }
            }

            loadFacultyAssignments();

        } catch (err) {
            console.error(err);
            alert('Error updating status: ' + err.message);
        }
    };

    const markAllSubmittedBtn = document.getElementById('markAllSubmittedBtn');
    if (markAllSubmittedBtn) {
        markAllSubmittedBtn.addEventListener('click', async () => {
            if (!currentReviewAssignmentId) return;

            if (!confirm('Mark all enrolled students as submitted for this assignment?')) {
                return;
            }

            try {
                markAllSubmittedBtn.disabled = true;
                const res = await fetchWithAuth(`/api/faculty/assignments/${currentReviewAssignmentId}/mark-all`, {
                    method: 'POST'
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Failed to mark all submitted');

                document.querySelectorAll('#assignmentStudentsTableBody tr .status-col').forEach(col => {
                    col.innerHTML = `<span class="badge badge-success">Submitted</span>`;
                });
                loadFacultyAssignments();
                alert('All enrolled students have been marked as submitted.');
            } catch (err) {
                console.error(err);
                alert('Error updating statuses: ' + err.message);
            } finally {
                markAllSubmittedBtn.disabled = false;
            }
        });
    }

    // ==========================================
    // 6. STUDENT SUBJECT CARD MODAL
    // ==========================================
    const studentCardModal = document.getElementById('studentCardModal');
    const closeStudentCardBtn = document.getElementById('closeStudentCardBtn');

    function closeStudentCardModal() {
        if (studentCardModal) {
            studentCardModal.style.display = 'none';
            studentCardModal.classList.add('hidden');
        }
    }

    if (closeStudentCardBtn) {
        closeStudentCardBtn.addEventListener('click', closeStudentCardModal);
    }
    if (studentCardModal) {
        studentCardModal.addEventListener('click', (e) => {
            if (e.target === studentCardModal) closeStudentCardModal();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && studentCardModal.style.display === 'flex') {
                closeStudentCardModal();
            }
        });
    }

    async function openStudentCard(subjectId, studentId) {
        if (!subjectId || !studentId || !studentCardModal) return;

        const nameEl = document.getElementById('scStudentName');
        const badgeEl = document.getElementById('scSubjectBadge');
        const metaEl = document.getElementById('scStudentMeta');
        const bodyEl = document.getElementById('studentCardBody');

        nameEl.textContent = 'Loading student card...';
        badgeEl.textContent = '...';
        metaEl.textContent = '';
        bodyEl.innerHTML = '<p class="text-sm text-secondary">Fetching attendance, marks, and assignment records...</p>';
        studentCardModal.classList.remove('hidden');
        studentCardModal.style.display = 'flex';

        try {
            const res = await fetchWithAuth(`/api/faculty/classes/${subjectId}/students/${studentId}/card`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Unable to load student card');

            const stu = data.student || {};
            const sub = data.subject || {};
            const att = data.attendance || { total_classes: 0, attended_classes: 0, percentage: 0, logs: [] };
            const mrk = data.marks || {};
            const asgns = data.assignments || [];

            nameEl.textContent = stu.name || 'Student';
            badgeEl.textContent = `${sub.course_code || ''} - ${sub.subject_name || ''}`;
            metaEl.textContent = `Roll: ${stu.roll_number || 'N/A'} | ${stu.class || 'IT'} | ${stu.semester || ''} | ${stu.email || ''}`;

            const max1 = parseFloat(sub.max_ct1) || 30;
            const max2 = parseFloat(sub.max_ct2) || 30;
            const maxT = parseFloat(sub.max_ta) || 10;
            const maxTotal = max1 + max2 + maxT;
            const ct1Val = mrk.ct1 !== null && mrk.ct1 !== undefined ? parseFloat(mrk.ct1) : null;
            const ct2Val = mrk.ct2 !== null && mrk.ct2 !== undefined ? parseFloat(mrk.ct2) : null;
            const taVal = mrk.ta !== null && mrk.ta !== undefined ? parseFloat(mrk.ta) : null;
            const hasAnyMark = ct1Val !== null || ct2Val !== null || taVal !== null;
            const totalObt = hasAnyMark ? ((ct1Val || 0) + (ct2Val || 0) + (taVal || 0)) : null;

            const submittedCount = asgns.filter(a => a.submission_status === 'Submitted' || a.submission_status === 'Late').length;
            const coolGreenStyle = 'background: rgba(16, 185, 129, 0.14); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.45);';
            const coolRedStyle = 'background: rgba(244, 63, 94, 0.14); color: #f43f5e; border: 1px solid rgba(244, 63, 94, 0.45);';
            const neutralCardStyle = 'border: 1px solid var(--border-main); background: var(--bg-surface-elevated);';

            const attCardStyle = att.total_classes === 0 ? neutralCardStyle : (att.percentage >= 75 ? coolGreenStyle : coolRedStyle);
            const marksPct = (totalObt !== null && maxTotal > 0) ? (totalObt / maxTotal) * 100 : null;
            const marksCardStyle = marksPct === null ? neutralCardStyle : (marksPct >= 40 ? coolGreenStyle : coolRedStyle);
            const asgnAllDone = asgns.length > 0 && submittedCount === asgns.length;
            const asgnCardStyle = asgns.length === 0 ? neutralCardStyle : (asgnAllDone ? coolGreenStyle : coolRedStyle);

            const asgnRows = asgns.length === 0
                ? '<tr><td colspan="5" class="text-center text-xs text-muted p-4">No assignments posted for this subject.</td></tr>'
                : asgns.map(a => {
                    let pillStyle = coolRedStyle;
                    if (a.submission_status === 'Submitted') {
                        pillStyle = coolGreenStyle;
                    } else if (a.submission_status === 'Late') {
                        pillStyle = 'background: rgba(245, 158, 11, 0.14); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.45);';
                    }
                    const isSub = a.submission_status === 'Submitted';
                    const isLate = a.submission_status === 'Late';
                    const isPend = a.submission_status === 'Pending';
                    return `
                        <tr>
                            <td class="text-xs font-semibold text-primary">${escapeHtml(a.title)}</td>
                            <td class="text-xs font-mono text-muted">${escapeHtml(a.due_date || '-')}</td>
                            <td class="text-center"><span class="badge" style="${pillStyle}">${escapeHtml(a.submission_status)}</span></td>
                            <td class="text-xs font-mono text-muted">${escapeHtml(a.submission_date || '-')}</td>
                            <td class="text-center">
                                <div class="flex items-center justify-center gap-1 flex-wrap">
                                    <button type="button" class="btn btn-sm card-asgn-status-btn" data-asgn-id="${Number(a.assignment_id)}" data-status="Submitted" ${isSub ? 'disabled' : ''} style="font-size:11px; padding:3px 7px; ${isSub ? 'opacity:0.5; cursor:default;' : coolGreenStyle}">Submitted</button>
                                    <button type="button" class="btn btn-sm card-asgn-status-btn" data-asgn-id="${Number(a.assignment_id)}" data-status="Late" ${isLate ? 'disabled' : ''} style="font-size:11px; padding:3px 7px;">Late</button>
                                    <button type="button" class="btn btn-sm card-asgn-status-btn" data-asgn-id="${Number(a.assignment_id)}" data-status="Pending" ${isPend ? 'disabled' : ''} style="font-size:11px; padding:3px 7px; ${isPend ? 'opacity:0.5; cursor:default;' : coolRedStyle}">Pending</button>
                                </div>
                            </td>
                        </tr>
                    `;
                }).join('');

            const attRows = att.logs.length === 0
                ? '<p class="text-xs text-muted">No attendance recorded yet in this subject.</p>'
                : `<div class="flex flex-wrap gap-2">${att.logs.slice(0, 30).map(l => {
                    const chipStyle = l.status === 'Present' ? coolGreenStyle : coolRedStyle;
                    return `<span class="badge font-mono" style="${chipStyle}">${escapeHtml(l.date)}: ${escapeHtml(l.status === 'Present' ? 'P' : 'A')}</span>`;
                }).join('')}</div>`;

            bodyEl.innerHTML = `
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 1rem;">
                    <div style="padding: 1rem; border-radius: var(--radius-md); display: flex; flex-direction: column; justify-content: space-between; gap: 0.45rem; ${attCardStyle}">
                        <div class="text-xs uppercase font-semibold tracking-wider" style="opacity: 0.85;">Subject attendance</div>
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-2xl font-bold" style="line-height: 1.1;">${att.percentage}%</span>
                            <span class="badge" style="${att.total_classes === 0 ? '' : (att.percentage >= 75 ? coolGreenStyle : coolRedStyle)}">${att.attended_classes} / ${att.total_classes}</span>
                        </div>
                    </div>
                    <div style="padding: 1rem; border-radius: var(--radius-md); display: flex; flex-direction: column; justify-content: space-between; gap: 0.35rem; ${marksCardStyle}">
                        <div class="text-xs uppercase font-semibold tracking-wider" style="opacity: 0.85;">Internal marks</div>
                        <div class="text-xl font-bold" style="line-height: 1.2;">
                            ${totalObt !== null ? `${totalObt} / ${maxTotal}` : 'NA'}
                        </div>
                        <div class="text-xs" style="opacity: 0.85;">
                            CT1: ${ct1Val !== null ? ct1Val : 'NA'}/${max1} &bull; CT2: ${ct2Val !== null ? ct2Val : 'NA'}/${max2} &bull; TA: ${taVal !== null ? taVal : 'NA'}/${maxT}
                        </div>
                    </div>
                    <div style="padding: 1rem; border-radius: var(--radius-md); display: flex; flex-direction: column; justify-content: space-between; gap: 0.35rem; ${asgnCardStyle}">
                        <div class="text-xs uppercase font-semibold tracking-wider" style="opacity: 0.85;">Assignments</div>
                        <div class="text-2xl font-bold" style="line-height: 1.1;">${submittedCount} / ${asgns.length}</div>
                        <div class="text-xs" style="opacity: 0.85;">Submitted in this subject</div>
                    </div>
                </div>

                <div style="padding: 1rem 1.15rem; border-radius: var(--radius-md); border: 1px solid var(--border-main); background: var(--bg-surface-elevated);">
                    <h4 class="text-xs font-bold text-primary uppercase tracking-wider mb-3">Personal &amp; Guardian Details</h4>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0.85rem 1.25rem;">
                        <div>
                            <span class="text-xs text-muted uppercase block" style="font-size: 0.7rem; letter-spacing: 0.04em; margin-bottom: 2px;">Student Phone</span>
                            <strong class="text-sm font-mono text-primary">${escapeHtml(stu.phone || 'Not filled')}</strong>
                        </div>
                        <div>
                            <span class="text-xs text-muted uppercase block" style="font-size: 0.7rem; letter-spacing: 0.04em; margin-bottom: 2px;">Date of Birth</span>
                            <strong class="text-sm font-mono text-primary">${escapeHtml(stu.date_of_birth || 'Not filled')}</strong>
                        </div>
                        <div>
                            <span class="text-xs text-muted uppercase block" style="font-size: 0.7rem; letter-spacing: 0.04em; margin-bottom: 2px;">Blood Group</span>
                            <strong class="text-sm text-primary">${escapeHtml(stu.blood_group || 'Not filled')}</strong>
                        </div>
                        <div>
                            <span class="text-xs text-muted uppercase block" style="font-size: 0.7rem; letter-spacing: 0.04em; margin-bottom: 2px;">Parent / Guardian</span>
                            <strong class="text-sm text-primary">${escapeHtml(stu.parent_name || 'Not filled')}</strong>
                        </div>
                        <div>
                            <span class="text-xs text-muted uppercase block" style="font-size: 0.7rem; letter-spacing: 0.04em; margin-bottom: 2px;">Parent Phone</span>
                            <strong class="text-sm font-mono text-primary">${escapeHtml(stu.parent_phone || 'Not filled')}</strong>
                        </div>
                        <div style="grid-column: 1 / -1;">
                            <span class="text-xs text-muted uppercase block" style="font-size: 0.7rem; letter-spacing: 0.04em; margin-bottom: 2px;">Residential Address</span>
                            <strong class="text-sm text-primary" style="word-break: break-word;">${escapeHtml(stu.address || 'Not filled')}</strong>
                        </div>
                    </div>
                </div>

                <div>
                    <h4 class="text-sm font-bold text-primary mb-2">Assignment submissions</h4>
                    <div class="table-wrapper" style="max-height: 220px;">
                        <table class="table">
                            <thead>
                                <tr>
                                    <th>Title</th>
                                    <th>Due date</th>
                                    <th class="text-center">Status</th>
                                    <th>Submitted at</th>
                                    <th class="text-center">Update</th>
                                </tr>
                            </thead>
                            <tbody>${asgnRows}</tbody>
                        </table>
                    </div>
                </div>

                <div>
                    <h4 class="text-sm font-bold text-primary mb-2">Recent attendance log (latest 30)</h4>
                    ${attRows}
                </div>
            `;

            bodyEl.querySelectorAll('.card-asgn-status-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const assignmentId = Number(btn.getAttribute('data-asgn-id'));
                    const nextStatus = btn.getAttribute('data-status');
                    if (!assignmentId || !nextStatus) return;
                    btn.disabled = true;
                    try {
                        const res = await fetchWithAuth(`/api/faculty/assignments/${assignmentId}/status`, {
                            method: 'POST',
                            body: JSON.stringify({ student_id: Number(studentId), status: nextStatus })
                        });
                        const result = await res.json();
                        if (!res.ok) throw new Error(result.message || 'Failed to update status');

                        const bgRow = document.getElementById(`asgn-student-row-${studentId}`);
                        if (bgRow && Number(currentReviewAssignmentId) === assignmentId) {
                            const statusCol = bgRow.querySelector('.status-col');
                            if (statusCol) {
                                if (nextStatus === 'Submitted') statusCol.innerHTML = `<span class="badge badge-success">Submitted</span>`;
                                else if (nextStatus === 'Late') statusCol.innerHTML = `<span class="badge badge-warning">Submitted late</span>`;
                                else statusCol.innerHTML = `<span class="badge badge-danger">Pending</span>`;
                            }
                        }
                        loadFacultyAssignments();
                        await openStudentCard(subjectId, studentId);
                    } catch (err) {
                        console.error(err);
                        alert('Error updating assignment status: ' + err.message);
                        btn.disabled = false;
                    }
                });
            });
        } catch (err) {
            console.error(err);
            nameEl.textContent = 'Unable to load student card';
            bodyEl.innerHTML = `<p class="text-sm text-secondary">${escapeHtml(err.message)}</p>`;
        }
    }
});

