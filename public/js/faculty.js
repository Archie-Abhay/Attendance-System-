document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('faculty')) return;

    const dateInput = document.getElementById('attendanceDate');
    if (dateInput) dateInput.valueAsDate = new Date();

    let currentStudents = [];
    let registerData = null;

    // Tab Navigation & Back Button Router
    const tabMark = document.getElementById('tabMarkAttendance');
    const tabReg = document.getElementById('tabRegisterView');
    const tabMarks = document.getElementById('tabMarksView');
    const tabAsgn = document.getElementById('tabAssignmentsView');
    const secMark = document.getElementById('markAttendanceSection');
    const secReg = document.getElementById('registerViewSection');
    const secMarks = document.getElementById('marksSection');
    const secAsgn = document.getElementById('assignmentSection');

    const tabConfig = {
        'mark': { tab: tabMark, sec: secMark },
        'register': { tab: tabReg, sec: secReg },
        'marks': { tab: tabMarks, sec: secMarks },
        'assignments': { tab: tabAsgn, sec: secAsgn }
    };
    let currentTabName = 'mark';

    function navigateToTab(tabName, pushState = true) {
        if (!tabConfig[tabName]) tabName = 'mark';
        currentTabName = tabName;

        [tabMark, tabReg, tabMarks, tabAsgn].forEach(t => {
            if (t) t.classList.remove('active');
        });
        [secMark, secReg, secMarks, secAsgn].forEach(s => {
            if (s) s.classList.add('hidden');
        });

        const target = tabConfig[tabName];
        if (target.tab) target.tab.classList.add('active');
        if (target.sec) target.sec.classList.remove('hidden');

        if (tabName === 'assignments') {
            loadFacultyAssignments();
        }

        if (pushState) {
            history.pushState({ tab: tabName, isPortal: true }, '', '#' + tabName);
        }
    }

    if (tabMark) tabMark.addEventListener('click', () => navigateToTab('mark', true));
    if (tabReg) tabReg.addEventListener('click', () => navigateToTab('register', true));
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
        const validTabs = ['mark', 'register', 'marks', 'assignments'];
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

    // Load assigned classes
    try {
        const res = await fetchWithAuth('/api/faculty/classes');
        const classes = await res.json();
        const select = document.getElementById('classSelect');
        const regSelect = document.getElementById('regClassSelect');
        const marksSelect = document.getElementById('marksClassSelect');
        const asgnSelect = document.getElementById('asgnSubjectSelect');

        classes.forEach(c => {
            const opt1 = document.createElement('option');
            opt1.value = c.subject_id;
            opt1.textContent = `${c.course_code} - ${c.subject_name}`;
            select.appendChild(opt1);

            if (regSelect) {
                const opt2 = document.createElement('option');
                opt2.value = c.subject_id;
                opt2.textContent = `${c.course_code} - ${c.subject_name}`;
                regSelect.appendChild(opt2);
            }

            if (marksSelect) {
                const opt3 = document.createElement('option');
                opt3.value = c.subject_id;
                opt3.textContent = `${c.course_code} - ${c.subject_name}`;
                marksSelect.appendChild(opt3);
            }

            if (asgnSelect) {
                const opt4 = document.createElement('option');
                opt4.value = c.subject_id;
                opt4.textContent = `${c.course_code} - ${c.subject_name}`;
                asgnSelect.appendChild(opt4);
            }
        });
    } catch (err) {
        console.error(err);
        alert('Error loading assigned classes');
    }

    document.getElementById('loadStudentsBtn').addEventListener('click', loadClassStudents);

    const loadRegBtn = document.getElementById('loadRegisterBtn');
    if (loadRegBtn) loadRegBtn.addEventListener('click', loadSubjectRegister);

    const regClassSelect = document.getElementById('regClassSelect');
    if (regClassSelect) regClassSelect.addEventListener('change', loadSubjectRegister);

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
        const subject_id = document.getElementById('classSelect').value;
        const date = document.getElementById('attendanceDate').value;

        if (!subject_id) return alert('Please select a class');
        if (!date) return alert('Please select a date');

        try {
            const res = await fetchWithAuth(`/api/faculty/classes/${subject_id}/students?date=${date}`);
            currentStudents = await res.json();

            const classSelect = document.getElementById('classSelect');
            const selectedText = classSelect.options[classSelect.selectedIndex].text;
            document.getElementById('selectedInfo').textContent = `${selectedText} | Date: ${date}`;

            renderStudents();
            document.getElementById('attendanceArea').classList.remove('hidden');
        } catch (err) {
            console.error(err);
            alert('Failed to load class roster');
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

        currentStudents.forEach(student => {
            const isPresent = student.attendance_status ? (student.attendance_status.toLowerCase() === 'present') : true;
            if (!isPresent) allPresent = false;

            const tr = document.createElement('tr');
            tr.className = 'hover:bg-gray-50 transition-colors';
            tr.innerHTML = `
                <td class="px-6 py-3.5 font-mono text-gray-700 text-xs">${student.roll_number || 'N/A'}</td>
                <td class="px-6 py-3.5 font-medium text-gray-900">${student.name}</td>
                <td class="px-6 py-3.5 text-xs text-gray-500">${student.class || 'IT'}</td>
                <td class="px-6 py-3.5 text-right">
                    <label class="inline-flex items-center space-x-2 cursor-pointer bg-gray-50 px-2.5 py-1 rounded border border-gray-300">
                        <input type="checkbox" id="student_${student.user_id}" ${isPresent ? 'checked' : ''} class="attendance-check w-4 h-4 text-black border-gray-400 focus:ring-black">
                        <span class="text-xs font-semibold ${isPresent ? 'text-black' : 'text-gray-500'}">Present</span>
                    </label>
                </td>
            `;
            tbody.appendChild(tr);
        });

        document.getElementById('markAll').checked = allPresent && currentStudents.length > 0;
    }

    async function loadSubjectRegister() {
        const subject_id = document.getElementById('regClassSelect').value;
        if (!subject_id) return alert('Please select a subject');

        try {
            const res = await fetchWithAuth(`/api/faculty/classes/${subject_id}/register`);
            if (!res.ok) throw new Error('Failed to fetch register');
            registerData = await res.json();

            // Populate header stats
            document.getElementById('regSubjectTitle').textContent = `${registerData.subject.course_code} - ${registerData.subject.subject_name}`;
            document.getElementById('regFacultySubtitle').textContent = `Faculty: ${registerData.subject.faculty_name || 'N/A'}`;
            document.getElementById('regTotalStudents').textContent = registerData.summary.total_students;
            document.getElementById('regTotalClasses').textContent = registerData.summary.total_dates;
            document.getElementById('regOverallAvg').textContent = `${registerData.summary.overall_percentage}%`;

            renderRegisterTable();
            document.getElementById('registerArea').classList.remove('hidden');
        } catch (err) {
            console.error(err);
            alert('Error loading subject register matrix');
        }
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
                headerHTML += `<th class="px-3 py-3 text-center min-w-[65px] border-r border-gray-200" title="${d}">${formattedDate}</th>`;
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

        students.forEach(student => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-gray-50 transition-colors border-b border-gray-200';

            let rowHTML = `
                <td class="px-4 py-3 font-mono font-medium text-gray-800 sticky left-0 bg-white z-10 border-r border-gray-200">${student.roll_number || 'N/A'}</td>
                <td class="px-4 py-3 font-sans font-semibold text-gray-900 sticky left-[120px] bg-white z-10 border-r border-gray-200">${student.name}</td>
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

            const pctStyle = student.percentage >= 75 ? 'text-black font-extrabold' : 'text-rose-500 font-bold';

            rowHTML += `
                <td class="px-4 py-3 text-center font-sans border-l border-gray-300 bg-gray-50 text-gray-800">${student.attended_classes} / ${student.total_classes}</td>
                <td class="px-4 py-3 text-right font-sans ${pctStyle}">${student.percentage}%</td>
            `;

            tr.innerHTML = rowHTML;
            tbody.appendChild(tr);
        });
    }

    // ==========================================
    // Internal Marks Management (CT & TA)
    // ==========================================
    let currentMarksStudents = [];
    let currentMarksSubjectId = null;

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
                            <td class="font-mono text-xs font-semibold text-gray-900">${s.roll_number || 'N/A'}</td>
                            <td class="text-sm font-medium text-gray-900">${s.name}</td>
                            <td class="text-center">
                                <input type="number" step="0.5" min="0" max="${globalMaxCt1.value}" 
                                    class="form-control text-center student-mark-ct1 mx-auto" 
                                    style="max-width: 100px; padding: 4px 8px;"
                                    placeholder="NA" value="${ct1Val}">
                            </td>
                            <td class="text-center">
                                <input type="number" step="0.5" min="0" max="${globalMaxCt2.value}" 
                                    class="form-control text-center student-mark-ct2 mx-auto" 
                                    style="max-width: 100px; padding: 4px 8px;"
                                    placeholder="NA" value="${ct2Val}">
                            </td>
                            <td class="text-center">
                                <input type="number" step="0.5" min="0" max="${globalMaxTa.value}" 
                                    class="form-control text-center student-mark-ta mx-auto" 
                                    style="max-width: 100px; padding: 4px 8px;"
                                    placeholder="NA" value="${taVal}">
                            </td>
                            <td class="text-center">
                                <span class="student-mark-total font-semibold text-gray-400">NA</span>
                            </td>
                        `;

                        tbody.appendChild(tr);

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
                            else if (/ta/i.test(key)) taVal = num;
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
                item['Status'] = s.percentage >= 75 ? 'Satisfactory' : 'Short Attendance (< 75%)';

                return item;
            });

            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Attendance_Register");
            const filename = `Attendance_Register_${registerData.subject.course_code}_${Date.now()}.xlsx`;
            XLSX.writeFile(wb, filename);
        });
    }

    // 4. One-Click Subject Defaulter PDF Export
    const exportSubjectDefaulterPdfBtn = document.getElementById('exportSubjectDefaulterPdfBtn');
    if (exportSubjectDefaulterPdfBtn) {
        exportSubjectDefaulterPdfBtn.addEventListener('click', () => {
            if (!registerData || !registerData.students || registerData.students.length === 0) {
                alert('Please load a subject register first.');
                return;
            }

            const defaulters = registerData.students.filter(s => s.percentage < 75);
            if (defaulters.length === 0) {
                alert('Great news! Is subject me koi bhi student 75% se kam attendance par nahi hai.');
                return;
            }

            const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

            const container = document.createElement('div');
            container.style.padding = '24px';
            container.style.fontFamily = 'Arial, sans-serif';
            container.style.color = '#111';

            container.innerHTML = `
                <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 16px;">
                    <h1 style="margin: 0 0 4px 0; font-size: 20px; text-transform: uppercase; font-weight: 800; letter-spacing: 0.5px; color: #1e3a8a;">REC BIJNOR</h1>
                    <h2 style="margin: 0; font-size: 14px; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px; color: #374151;">DEPARTMENT OF INFORMATION TECHNOLOGY</h2>
                    <h3 style="margin: 6px 0; font-size: 15px; font-weight: bold; color: #dc2626;">OFFICIAL ATTENDANCE DEFAULTER NOTICE (&lt; 75%)</h3>
                    <p style="margin: 0; font-size: 12px; color: #4b5563;">
                        Subject: <strong>${registerData.subject.course_code} - ${registerData.subject.subject_name}</strong> | Faculty: <strong>${registerData.subject.faculty_name || 'N/A'}</strong> | Date: <strong>${dateStr}</strong>
                    </p>
                </div>
                
                <p style="font-size: 11px; color: #374151; margin-bottom: 12px;">
                    The following students have failed to maintain the mandatory 75% minimum attendance requirement in this course. They are strictly advised to meet the undersigned faculty immediately.
                </p>

                <table style="width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 30px;">
                    <thead>
                        <tr style="background-color: #f3f4f6; border-bottom: 2px solid #000;">
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: center; width: 35px;">#</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: left; width: 130px;">Roll Number</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: left;">Student Name</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: center; width: 90px;">Class / Dept</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: center; width: 100px;">Attended / Total</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: right; width: 90px;">Attendance %</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: center; width: 90px;">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${defaulters.map((s, idx) => `
                            <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#fafafa'};">
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: center;">${idx + 1}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; font-family: monospace; font-weight: bold;">${s.roll_number || 'N/A'}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; font-weight: 500;">${s.name}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: center;">${s.class || 'IT - 3'}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: center;">${s.attended_classes} / ${s.total_classes}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: right; font-weight: bold; color: #dc2626;">${s.percentage}%</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: center; font-size: 10px; font-weight: bold; color: #dc2626;">DEFAULTER</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>

                <div style="margin-top: 50px; display: flex; justify-content: space-between; font-size: 12px; padding: 0 20px;">
                    <div style="text-align: center;">
                        <div style="border-top: 1px solid #000; width: 180px; padding-top: 6px; font-weight: bold;">Subject Faculty Signature</div>
                        <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">(${registerData.subject.faculty_name || 'Faculty In-Charge'})</div>
                    </div>
                    <div style="text-align: center;">
                        <div style="border-top: 1px solid #000; width: 180px; padding-top: 6px; font-weight: bold;">Head of Department (HOD)</div>
                        <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">Dept. of Information Technology, REC Bijnor</div>
                    </div>
                </div>
            `;

            const opt = {
                margin: 10,
                filename: `Defaulter_Notice_${registerData.subject.course_code}.pdf`,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 2 },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };

            exportSubjectDefaulterPdfBtn.textContent = 'Generating PDF...';
            exportSubjectDefaulterPdfBtn.disabled = true;

            html2pdf().set(opt).from(container).save().then(() => {
                exportSubjectDefaulterPdfBtn.textContent = 'Defaulter notice (PDF)';
                exportSubjectDefaulterPdfBtn.disabled = false;
            }).catch(err => {
                console.error(err);
                alert('Unable to generate PDF notice: ' + err.message);
                exportSubjectDefaulterPdfBtn.textContent = 'Defaulter notice (PDF)';
                exportSubjectDefaulterPdfBtn.disabled = false;
            });
        });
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

    let currentReviewAssignmentId = null;

    async function loadFacultyAssignments() {
        const tbody = document.getElementById('facultyAssignmentsTableBody');
        if (!tbody) return;

        tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-gray-500">Loading assignments...</td></tr>';

        try {
            const res = await fetchWithAuth('/api/faculty/assignments');
            if (!res.ok) throw new Error('Failed to load assignments');
            const data = await res.json();

            tbody.innerHTML = '';
            if (!data || data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-gray-500">No assignments created yet. Use the form above to publish your first assignment!</td></tr>';
                return;
            }

            data.forEach(a => {
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-gray-50 transition-colors';

                const enrolled = a.total_students || 0;
                const submitted = a.submitted_count || 0;
                const pending = a.pending_count || 0;

                tr.innerHTML = `
                    <td class="font-medium text-contrast">
                        <div>${a.course_code}</div>
                        <div class="text-xs text-muted">${a.subject_name}</div>
                    </td>
                    <td class="font-bold text-contrast">
                        <div>${a.title}</div>
                        ${a.file_url ? `<a href="${a.file_url}" download class="text-xs text-secondary hover:underline flex items-center gap-1 mt-1"><span>Download questions (PDF)</span></a>` : ''}
                    </td>
                    <td class="text-xs text-muted font-mono">${a.due_date}</td>
                    <td class="text-center font-bold text-contrast">${enrolled}</td>
                    <td class="text-center"><span class="badge badge-success">${submitted}</span></td>
                    <td class="text-center"><span class="badge badge-warning">${pending}</span></td>
                    <td class="text-center">
                        <button onclick="openSubmissionsReview(${a.assignment_id}, '${escape(a.title)}', '${escape(a.course_code)}')" 
                            class="btn btn-secondary btn-sm whitespace-nowrap font-semibold">
                            Review submissions
                        </button>
                    </td>
                `;
                tbody.appendChild(tr);
            });

        } catch (err) {
            console.error(err);
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-secondary">Unable to load assignments: ${err.message}</td></tr>`;
        }
    }

    window.openSubmissionsReview = async function (assignment_id, titleEncoded, codeEncoded) {
        history.pushState({ tab: 'assignments', review: true, isPortal: true }, '', '#assignments-review');
        currentReviewAssignmentId = assignment_id;
        const card = document.getElementById('submissionsReviewCard');
        const titleElem = document.getElementById('reviewAssignmentTitle');
        const subTitleElem = document.getElementById('reviewAssignmentSubtitle');
        const tbody = document.getElementById('assignmentStudentsTableBody');

        if (titleElem) titleElem.textContent = `Review: ${unescape(titleEncoded)}`;
        if (subTitleElem) subTitleElem.textContent = `Subject: ${unescape(codeEncoded)} | Track student submissions below`;
        if (card) card.classList.remove('hidden');

        tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-secondary">Loading student submission records...</td></tr>';
        card.scrollIntoView({ behavior: 'smooth' });

        try {
            const res = await fetchWithAuth(`/api/faculty/assignments/${assignment_id}/students`);
            if (!res.ok) throw new Error('Failed to load submission records');
            const data = await res.json();

            tbody.innerHTML = '';
            const students = data.students || [];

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
                    <td class="font-mono text-xs font-bold text-contrast">${s.roll_number || 'N/A'}</td>
                    <td class="text-sm font-medium text-contrast">${s.name}</td>
                    <td class="text-xs text-muted">${s.class || 'IT - 3'}</td>
                    <td class="text-center status-col">${statusBadge}</td>
                    <td class="text-xs text-muted font-mono">${s.submission_date || '-'}</td>
                    <td class="text-center space-x-1">
                        <button onclick="updateSubmissionStatus(${assignment_id}, ${s.user_id}, 'Submitted')" 
                            class="btn btn-primary btn-sm" style="font-size:12px; padding:3px 8px;">
                            Mark submitted
                        </button>
                        <button onclick="updateSubmissionStatus(${assignment_id}, ${s.user_id}, 'Pending')" 
                            class="btn btn-secondary btn-sm" style="font-size:12px; padding:3px 8px;">
                            Mark pending
                        </button>
                    </td>
                `;
                tbody.appendChild(tr);
            });

        } catch (err) {
            console.error(err);
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-secondary">Unable to load submissions: ${err.message}</td></tr>`;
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

            const rows = document.querySelectorAll('#assignmentStudentsTableBody tr');
            for (const r of rows) {
                const studentId = r.id.replace('asgn-student-row-', '');
                if (studentId) {
                    await window.updateSubmissionStatus(currentReviewAssignmentId, parseInt(studentId, 10), 'Submitted');
                }
            }
            alert('All enrolled students have been marked as submitted.');
        });
    }
});

