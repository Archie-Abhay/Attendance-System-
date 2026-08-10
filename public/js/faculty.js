document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('faculty')) return;

    const dateInput = document.getElementById('attendanceDate');
    if (dateInput) dateInput.valueAsDate = new Date();

    let currentStudents = [];
    let registerData = null;

    // Tab Navigation
    const tabMark = document.getElementById('tabMarkAttendance');
    const tabReg = document.getElementById('tabRegisterView');
    const secMark = document.getElementById('markAttendanceSection');
    const secReg = document.getElementById('registerViewSection');

    if (tabMark && tabReg) {
        tabMark.addEventListener('click', () => {
            tabMark.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md bg-black text-white transition-all shadow-sm";
            tabReg.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md text-gray-600 hover:text-black transition-all";
            secMark.classList.remove('hidden');
            secReg.classList.add('hidden');
        });

        tabReg.addEventListener('click', () => {
            tabReg.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md bg-black text-white transition-all shadow-sm";
            tabMark.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md text-gray-600 hover:text-black transition-all";
            secReg.classList.remove('hidden');
            secMark.classList.add('hidden');
        });
    }

    // Load assigned classes
    try {
        const res = await fetchWithAuth('/api/faculty/classes');
        const classes = await res.json();
        const select = document.getElementById('classSelect');
        const regSelect = document.getElementById('regClassSelect');
        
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
});

