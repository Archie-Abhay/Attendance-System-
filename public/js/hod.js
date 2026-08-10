document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('hod')) return;


    // Navigation Tab Switching
    const tabAnalyticsBtn = document.getElementById('tabAnalyticsBtn');
    const tabReportsBtn = document.getElementById('tabReportsBtn');
    const analyticsTab = document.getElementById('analyticsTab');
    const reportsTab = document.getElementById('reportsTab');

    tabAnalyticsBtn.addEventListener('click', () => {
        tabAnalyticsBtn.className = 'py-2.5 px-4 border-b-2 border-black text-black font-bold text-sm';
        tabReportsBtn.className = 'py-2.5 px-4 border-b-2 border-transparent text-gray-500 hover:text-black font-semibold text-sm';
        analyticsTab.classList.remove('hidden');
        reportsTab.classList.add('hidden');
    });

    tabReportsBtn.addEventListener('click', () => {
        tabReportsBtn.className = 'py-2.5 px-4 border-b-2 border-black text-black font-bold text-sm';
        tabAnalyticsBtn.className = 'py-2.5 px-4 border-b-2 border-transparent text-gray-500 hover:text-black font-semibold text-sm';
        reportsTab.classList.remove('hidden');
        analyticsTab.classList.add('hidden');
        loadReports();
    });


    // Load Analytics initially
    loadSubjects();
    loadAnalytics();

    document.getElementById('applyFiltersBtn').addEventListener('click', loadReports);
    document.getElementById('resetFiltersBtn').addEventListener('click', () => {
        document.getElementById('filterStudent').value = '';
        document.getElementById('filterSubject').value = '';
        document.getElementById('reportsTableHeader').innerHTML = '';
        document.getElementById('reportsTable').innerHTML = '';
        document.getElementById('reportCount').textContent = '0';
    });

    async function loadSubjects() {
        try {
            const res = await fetchWithAuth('/api/hod/subjects');
            const subjects = await res.json();
            const select = document.getElementById('filterSubject');
            subjects.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.subject_id;
                opt.textContent = `${c.course_code} - ${c.subject_name}`;
                select.appendChild(opt);
            });
        } catch (err) {
            console.error(err);
            alert('Error loading subjects list');
        }
    }

    async function loadAnalytics() {
        try {
            const res = await fetchWithAuth('/api/hod/analytics');
            const data = await res.json();

            // Populate overall stats
            const stats = data.overallStats || {};
            document.getElementById('overallDeptPercentage').textContent = `${stats.percentage || 0}%`;
            document.getElementById('overallDeptRatio').textContent = `${stats.presentRecords || 0} / ${stats.totalRecords || 0}`;
            document.getElementById('totalStudentsCount').textContent = stats.totalStudents || 0;
            document.getElementById('totalFacultyCount').textContent = stats.totalFaculty || 0;
            document.getElementById('totalSubjectsCount').textContent = stats.totalSubjects || 0;

            // Populate defaulters (<75%)
            const defaultersTbody = document.getElementById('defaultersTable');
            defaultersTbody.innerHTML = '';
            if (!data.lowAttendanceStudents || data.lowAttendanceStudents.length === 0) {
                defaultersTbody.innerHTML = '<tr><td colspan="5" class="px-6 py-8 text-center text-gray-500">No student attendance defaulters below 75%.</td></tr>';
            } else {
                data.lowAttendanceStudents.forEach(student => {
                    const tr = document.createElement('tr');
                    tr.className = 'hover:bg-gray-50 transition-colors';
                    tr.innerHTML = `
                        <td class="px-6 py-3.5 font-mono text-gray-700 text-xs">${student.roll_number || 'N/A'}</td>
                        <td class="px-6 py-3.5 font-medium text-gray-900">${student.name}</td>
                        <td class="px-6 py-3.5 text-xs text-gray-600">${student.subject_name}</td>
                        <td class="px-6 py-3.5 text-xs text-gray-600">${student.attended_classes} / ${student.total_classes}</td>
                        <td class="px-6 py-3.5 text-right font-bold text-black">${student.percentage}%</td>
                    `;
                    defaultersTbody.appendChild(tr);
                });
            }

            // Populate faculty stats
            const facultyTbody = document.getElementById('facultyStatsTable');
            facultyTbody.innerHTML = '';
            if (!data.facultyStats || data.facultyStats.length === 0) {
                facultyTbody.innerHTML = '<tr><td colspan="4" class="px-6 py-8 text-center text-gray-500">No faculty stats available.</td></tr>';
            } else {
                data.facultyStats.forEach(stat => {
                    const tr = document.createElement('tr');
                    tr.className = 'hover:bg-gray-50 transition-colors';
                    tr.innerHTML = `
                        <td class="px-6 py-3.5 font-medium text-gray-900">${stat.faculty_name}</td>
                        <td class="px-6 py-3.5 text-xs text-gray-600">${stat.course_code} - ${stat.subject_name}</td>
                        <td class="px-6 py-3.5 text-xs text-gray-700 font-semibold">${stat.classes_conducted}</td>
                        <td class="px-6 py-3.5 text-right text-xs text-black font-semibold">${stat.total_attendance_entries}</td>
                    `;
                    facultyTbody.appendChild(tr);
                });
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
                    headerHTML += `<th class="px-3 py-3 text-center min-w-[65px] border-r border-gray-200" title="${d}">${formattedDate}</th>`;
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
                    <td class="px-4 py-3 font-mono font-medium text-gray-800 sticky left-0 bg-white z-10 border-r border-gray-200">${stu.roll_number || 'N/A'}</td>
                    <td class="px-4 py-3 font-sans font-semibold text-gray-900 sticky left-[120px] bg-white z-10 border-r border-gray-200">${stu.name}</td>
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


});
