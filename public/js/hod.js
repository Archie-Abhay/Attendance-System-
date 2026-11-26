document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth('hod')) return;

    let currentLowAttendanceStudents = [];
    let currentReportData = null;

    // Navigation Tab Switching & History Router
    const tabAnalyticsBtn = document.getElementById('tabAnalyticsBtn');
    const tabReportsBtn = document.getElementById('tabReportsBtn');
    const analyticsTab = document.getElementById('analyticsTab');
    const reportsTab = document.getElementById('reportsTab');

    const tabConfig = {
        'analytics': { btn: tabAnalyticsBtn, tab: analyticsTab },
        'reports': { btn: tabReportsBtn, tab: reportsTab }
    };
    let currentTabName = 'analytics';

    function navigateToTab(tabName, pushState = true) {
        if (!tabConfig[tabName]) tabName = 'analytics';
        currentTabName = tabName;

        if (tabAnalyticsBtn) tabAnalyticsBtn.classList.remove('active');
        if (tabReportsBtn) tabReportsBtn.classList.remove('active');
        if (analyticsTab) analyticsTab.classList.add('hidden');
        if (reportsTab) reportsTab.classList.add('hidden');

        const target = tabConfig[tabName];
        if (target.btn) target.btn.classList.add('active');
        if (target.tab) target.tab.classList.remove('hidden');

        if (tabName === 'reports') {
            loadReports();
        }

        if (pushState) {
            history.pushState({ tab: tabName, isPortal: true }, '', '#' + tabName);
        }
    }

    if (tabAnalyticsBtn) tabAnalyticsBtn.addEventListener('click', () => navigateToTab('analytics', true));
    if (tabReportsBtn) tabReportsBtn.addEventListener('click', () => navigateToTab('reports', true));

    const backToAnalyticsBtn = document.getElementById('backToAnalyticsBtn');
    if (backToAnalyticsBtn) {
        backToAnalyticsBtn.addEventListener('click', () => navigateToTab('analytics', true));
    }

    // Guard against accidental back navigation to login page
    try {
        history.replaceState({ isExitGuard: true }, '', location.pathname);
        const initialHash = (location.hash || '').replace('#', '');
        const validTabs = ['analytics', 'reports'];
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
            currentLowAttendanceStudents = data.lowAttendanceStudents || [];
            const defaultersTbody = document.getElementById('defaultersTable');
            defaultersTbody.innerHTML = '';
            if (!data.lowAttendanceStudents || data.lowAttendanceStudents.length === 0) {
                defaultersTbody.innerHTML = '<tr><td colspan="6" class="px-6 py-8 text-center text-muted">No student attendance defaulters below 75%.</td></tr>';
            } else {
                data.lowAttendanceStudents.forEach(student => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td class="px-6 py-3.5 font-mono text-contrast text-xs">${student.roll_number || 'N/A'}</td>
                        <td class="px-6 py-3.5 font-medium text-contrast">${student.name}</td>
                        <td class="px-6 py-3.5 text-xs text-muted">${student.subject_name}</td>
                        <td class="px-6 py-3.5 text-xs text-muted">${student.attended_classes} / ${student.total_classes}</td>
                        <td class="px-6 py-3.5 text-right font-bold text-contrast">${student.percentage}%</td>
                        <td class="px-6 py-3.5 text-center">
                            <button onclick="openWhatsAppModal('${student.roll_number || ''}', '${escape(student.name)}', '${escape(student.subject_name)}', '${student.percentage}')" 
                                class="btn btn-secondary btn-sm" style="font-size:12px; padding:3px 10px;">
                                Notify parent
                            </button>
                        </td>
                    `;
                    defaultersTbody.appendChild(tr);
                });
            }

            // Populate faculty stats
            const facultyTbody = document.getElementById('facultyStatsTable');
            facultyTbody.innerHTML = '';
            if (!data.facultyStats || data.facultyStats.length === 0) {
                facultyTbody.innerHTML = '<tr><td colspan="4" class="px-6 py-8 text-center text-muted">No faculty activity recorded.</td></tr>';
            } else {
                data.facultyStats.forEach(stat => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td class="px-6 py-3.5 font-medium text-contrast">${stat.faculty_name}</td>
                        <td class="px-6 py-3.5 text-xs text-muted">${stat.course_code} - ${stat.subject_name}</td>
                        <td class="px-6 py-3.5 text-xs text-contrast font-semibold">${stat.classes_conducted}</td>
                        <td class="px-6 py-3.5 text-right text-xs text-contrast font-semibold">${stat.total_attendance_entries}</td>
                    `;
                    facultyTbody.appendChild(tr);
                });
            }

            // Render Interactive Visual Charts
            renderHodCharts(stats, data.facultyStats || []);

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

    // ==========================================
    // 1. ONE-CLICK PDF DEFAULTER NOTICE EXPORT
    // ==========================================
    const downloadDefaulterPdfBtn = document.getElementById('downloadDefaulterPdfBtn');
    if (downloadDefaulterPdfBtn) {
        downloadDefaulterPdfBtn.addEventListener('click', () => {
            if (!currentLowAttendanceStudents || currentLowAttendanceStudents.length === 0) {
                alert('No students currently below the 75% attendance threshold.');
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
                    <h3 style="margin: 6px 0; font-size: 15px; font-weight: bold; color: #dc2626;">OFFICIAL CONSOLIDATED ATTENDANCE DEFAULTER NOTICE (&lt; 75%)</h3>
                    <p style="margin: 0; font-size: 12px; color: #4b5563;">
                        Department Defaulters List | Date: <strong>${dateStr}</strong> | Total Defaulters: <strong>${currentLowAttendanceStudents.length}</strong>
                    </p>
                </div>
                
                <p style="font-size: 11px; color: #374151; margin-bottom: 14px;">
                    This is an official notice to inform that the following students have attendance below the mandatory 75% threshold in the respective subject(s). In accordance with academic guidelines, students who fail to meet 75% attendance are liable to be debarred from taking end-semester/sessional examinations.
                </p>

                <table style="width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 30px;">
                    <thead>
                        <tr style="background-color: #f3f4f6; border-bottom: 2px solid #000;">
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: center; width: 35px;">#</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: left; width: 130px;">Roll Number</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: left;">Student Name</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: left;">Subject Name</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: center; width: 100px;">Attended / Total</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: right; width: 90px;">Attendance %</th>
                            <th style="padding: 6px 8px; border: 1px solid #d1d5db; text-align: center; width: 90px;">Action Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${currentLowAttendanceStudents.map((s, idx) => `
                            <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#fafafa'};">
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: center;">${idx + 1}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; font-family: monospace; font-weight: bold;">${s.roll_number || 'N/A'}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; font-weight: 500;">${s.name}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb;">${s.subject_name}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: center;">${s.attended_classes} / ${s.total_classes}</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: right; font-weight: bold; color: #dc2626;">${s.percentage}%</td>
                                <td style="padding: 6px 8px; border: 1px solid #e5e7eb; text-align: center; font-size: 10px; font-weight: bold; color: #dc2626;">DEBARRED RISK</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>

                <div style="margin-top: 50px; display: flex; justify-content: space-between; font-size: 12px; padding: 0 20px;">
                    <div style="text-align: center;">
                        <div style="border-top: 1px solid #000; width: 180px; padding-top: 6px; font-weight: bold;">Academic In-Charge</div>
                        <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">Dept. of Information Technology, REC Bijnor</div>
                    </div>
                    <div style="text-align: center;">
                        <div style="border-top: 1px solid #000; width: 180px; padding-top: 6px; font-weight: bold;">Head of Department (HOD)</div>
                        <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">Dept. of Information Technology, REC Bijnor</div>
                    </div>
                </div>
            `;

            const opt = {
                margin: 10,
                filename: `Consolidated_Defaulter_Notice_${Date.now()}.pdf`,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 2 },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };

            downloadDefaulterPdfBtn.textContent = 'Generating PDF...';
            downloadDefaulterPdfBtn.disabled = true;

            html2pdf().set(opt).from(container).save().then(() => {
                downloadDefaulterPdfBtn.textContent = 'Download defaulter notice (PDF)';
                downloadDefaulterPdfBtn.disabled = false;
            }).catch(err => {
                console.error(err);
                alert('Unable to generate PDF notice: ' + err.message);
                downloadDefaulterPdfBtn.textContent = 'Download defaulter notice (PDF)';
                downloadDefaulterPdfBtn.disabled = false;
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
                { 'NAAC Criteria': 'Identified At-Risk Students (< 75%)', 'Sub-Metric': defaulters.length }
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
    let hodPieChartInstance = null;
    let hodBarChartInstance = null;
    let cachedHodStats = null;
    let cachedFacultyStats = null;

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
    // 5. PARENT WHATSAPP ALERT (OPENS IN DEDICATED PAGE)
    // ==========================================
    window.openWhatsAppModal = function (roll, nameEncoded, subjectEncoded, pct) {
        const name = unescape(nameEncoded);
        const subject = unescape(subjectEncoded);
        const url = `/parent-alert?roll=${encodeURIComponent(roll)}&name=${encodeURIComponent(name)}&subject=${encodeURIComponent(subject)}&pct=${encodeURIComponent(pct)}`;
        window.open(url, '_blank');
    };
});
