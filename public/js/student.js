document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('student')) return;

    let studentRegisterData = null;

    // Tab Elements
    const tabDash = document.getElementById('tabDashboard');
    const tabReg = document.getElementById('tabStudentRegister');
    const secDash = document.getElementById('dashboardSection');
    const secReg = document.getElementById('studentRegisterSection');

    if (tabDash && tabReg) {
        tabDash.addEventListener('click', () => {
            tabDash.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md bg-black text-white transition-all shadow-sm";
            tabReg.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md text-gray-600 hover:text-black transition-all";
            secDash.classList.remove('hidden');
            secReg.classList.add('hidden');
        });

        tabReg.addEventListener('click', () => {
            tabReg.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md bg-black text-white transition-all shadow-sm";
            tabDash.className = "flex-1 py-2.5 text-center text-sm font-semibold rounded-md text-gray-600 hover:text-black transition-all";
            secReg.classList.remove('hidden');
            secDash.classList.add('hidden');

            if (!studentRegisterData) {
                loadStudentRegister();
            }
        });
    }


    // Load Dashboard Overview Data
    try {
        const res = await fetchWithAuth('/api/student/dashboard');
        const data = await res.json();

        // Populate student info
        if (data.studentInfo) {
            document.getElementById('studentName').textContent = data.studentInfo.name || localStorage.getItem('userName');
            document.getElementById('studentRoll').textContent = `Roll: ${data.studentInfo.roll_number || 'N/A'}`;
            document.getElementById('studentDept').textContent = `Dept: ${data.studentInfo.department || 'IT'}`;
            document.getElementById('studentClass').textContent = `Class: ${data.studentInfo.class || 'IT'}`;
        }

        // Populate overall attendance
        const attended = data.overall.attended_classes || 0;
        const total = data.overall.total_classes || 0;
        const percentage = total > 0 ? parseFloat(((attended / total) * 100).toFixed(1)) : 0;

        document.getElementById('overallPercentage').textContent = `${percentage}%`;
        document.getElementById('overallFraction').textContent = `(${attended}/${total} classes)`;

        const isGood = percentage >= 75;
        const bar = document.getElementById('overallBar');
        bar.style.width = `${percentage}%`;
        bar.style.backgroundColor = isGood ? '#10b981' : '#f43f5e';
        bar.className = 'progress-bar-fill';

        const statusText = document.getElementById('attendanceStatusText');
        if (total === 0) {
            statusText.textContent = 'No classes recorded yet';
            statusText.className = 'text-gray-500';
        } else if (isGood) {
            statusText.textContent = 'Satisfactory Attendance (≥ 75%)';
            statusText.className = 'text-black font-bold';
        } else {
            statusText.textContent = 'Warning: Attendance Below 75%';
            statusText.className = 'text-rose-500 font-bold';
        }

        // Populate Subject Breakdown
        const subjectsTbody = document.getElementById('subjectsTable');
        subjectsTbody.innerHTML = '';
        if (!data.subjects || data.subjects.length === 0) {
            subjectsTbody.innerHTML = '<tr><td colspan="4" class="px-6 py-6 text-center text-gray-500">No course enrollments found.</td></tr>';
        } else {
            data.subjects.forEach(sub => {
                const subAttended = sub.attended_classes || 0;
                const subTotal = sub.total_classes || 0;
                const subPercent = subTotal > 0 ? parseFloat(((subAttended / subTotal) * 100).toFixed(1)) : 0;

                const tr = document.createElement('tr');
                tr.className = 'hover:bg-gray-50 transition-colors';
                tr.innerHTML = `
                    <td class="px-6 py-3.5 font-medium text-gray-900">
                        <div>${sub.subject_name}</div>
                        <div class="text-xs font-mono text-gray-500">${sub.course_code}</div>
                    </td>
                    <td class="px-6 py-3.5 text-xs text-gray-600">${sub.faculty_name || 'N/A'}</td>
                    <td class="px-6 py-3.5 text-xs text-gray-700">${subAttended} / ${subTotal}</td>
                    <td class="px-6 py-3.5 text-right font-bold text-black">${subPercent}%</td>
                `;
                subjectsTbody.appendChild(tr);
            });
        }



    } catch (err) {
        console.error(err);
        alert('Error fetching student dashboard');
    }

    async function loadStudentRegister() {
        try {
            const res = await fetchWithAuth('/api/student/register');
            if (!res.ok) throw new Error('Failed to fetch student register');
            studentRegisterData = await res.json();

            renderStudentRegisterTable();
        } catch (err) {
            console.error(err);
            alert('Error fetching personal attendance register');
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

        // Build Header: Subject Details | Date 1 | Date 2 ... | Attended / Total | Percentage
        let headerHTML = `
            <tr>
                <th class="px-4 py-3 sticky left-0 bg-gray-100 z-20 shadow-sm border-r border-gray-200 min-w-[200px]">Subject</th>
                <th class="px-4 py-3 sticky left-[200px] bg-gray-100 z-20 shadow-sm border-r border-gray-200 min-w-[140px]">Faculty</th>
        `;

        if (dates.length === 0) {
            headerHTML += `<th class="px-4 py-3 text-center">No Class Dates Recorded</th>`;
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

        // Build Body
        tbody.innerHTML = '';
        if (subjects.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${dates.length + 4}" class="px-6 py-8 text-center text-gray-500 font-sans">No enrolled subjects found.</td></tr>`;
            return;
        }

        subjects.forEach(sub => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-gray-50 transition-colors border-b border-gray-200';

            const subMatrix = studentRegisterData.subjectMatrix[sub.subject_id] || {};

            let attended = 0;
            let total = 0;

            let rowHTML = `
                <td class="px-4 py-3 font-sans font-semibold text-gray-900 sticky left-0 bg-white z-10 border-r border-gray-200">
                    <div>${sub.subject_name}</div>
                    <div class="text-xs font-mono text-gray-500 font-normal">${sub.course_code}</div>
                </td>
                <td class="px-4 py-3 font-sans text-gray-600 text-xs sticky left-[200px] bg-white z-10 border-r border-gray-200">${sub.faculty_name || 'N/A'}</td>
            `;

            if (dates.length === 0) {
                rowHTML += `<td class="px-4 py-3 text-center text-gray-400">-</td>`;
            } else {
                dates.forEach(d => {
                    const status = subMatrix[d];
                    let badge = '';
                    if (status && status.toLowerCase() === 'present') {
                        total++;
                        attended++;
                        badge = `<span class="font-bold text-black">P</span>`;
                    } else if (status && status.toLowerCase() === 'absent') {
                        total++;
                        badge = '';
                    }
                    rowHTML += `<td class="px-3 py-3 text-center border-r border-gray-200">${badge}</td>`;
                });
            }

            const pct = total > 0 ? parseFloat(((attended / total) * 100).toFixed(1)) : 0;
            const pctStyle = pct >= 75 ? 'text-black font-extrabold' : 'text-rose-500 font-bold';

            rowHTML += `
                <td class="px-4 py-3 text-center font-sans border-l border-gray-300 bg-gray-50 text-gray-800">${attended} / ${total}</td>
                <td class="px-4 py-3 text-right font-sans ${pctStyle}">${pct}%</td>
            `;

            tr.innerHTML = rowHTML;
            tbody.appendChild(tr);
        });
    }


});

