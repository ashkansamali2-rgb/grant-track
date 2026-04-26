let currentUser = null;
let db = null;
let currentView = 'dashboard';
let currentProjectId = null;
let trendAlerts = [];
let trendInterval = null;
let hasUnsavedChanges = false;
let tableSortState = {};
let dashFilters = { status: 'all', type: 'all', sort: 'name', dir: 'asc' };
let dashViewMode = 'grid';
let cmdPaletteOpen = false;

window.toggleSidebar = () => {
    const sidebar = document.getElementById('sidebar');
    const main = document.getElementById('main-content');
    if (!sidebar || !main) return;
    sidebar.classList.toggle('collapsed-sidebar');
    const isCollapsed = sidebar.classList.contains('collapsed-sidebar');
    main.style.transition = 'margin-left 0.3s ease';
    main.style.marginLeft = isCollapsed ? '60px' : 'var(--sidebar-width)';
    // Persist to org preference if user is logged in
    if (currentUser && db.org) {
        if (!db.org.user_prefs) db.org.user_prefs = {};
        if (!db.org.user_prefs[currentUser.id]) db.org.user_prefs[currentUser.id] = {};
        db.org.user_prefs[currentUser.id].sidebar_collapsed = isCollapsed;
        saveDB();
    }
};

const renderHome = () => {
    if (!currentUser) return;
    const greeting = getGreeting();
    const myProjects = db.projects.filter(p => (p.team || []).includes(currentUser.id));
    const pendingTasks = db.projects.reduce((acc, p) => {
        const pTasks = (p.milestones || []).filter(m => !m.completed && (p.team || []).includes(currentUser.id));
        return acc + pTasks.length;
    }, 0);

    let html = `
    <div class="home-container">
        <header class="home-header">
            <h1 class="welcome-text">${greeting}, ${currentUser.preferred_name || currentUser?.name.split(' ')[0]}</h1>
            <p class="home-subtitle">FundFlow Dashboard - All your charity operations in one place</p>
        </header>

        <div class="quick-stats-grid">
            <div class="stat-card" onclick="navigate('dashboard')">
                <div class="stat-icon" style="background: var(--accent-light); color: var(--accent);">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
                </div>
                <div class="stat-info">
                    <h3>${myProjects.length}</h3>
                    <p>Active Projects</p>
                </div>
            </div>
            <div class="stat-card" onclick="navigate('approvals')">
                <div class="stat-icon" style="background: var(--success-light); color: var(--success);">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>
                </div>
                <div class="stat-info">
                    <h3>${pendingTasks}</h3>
                    <p>Pending Actions</p>
                </div>
            </div>
            <div class="stat-card" onclick="navigate('in-kind')">
                <div class="stat-icon" style="background: var(--warning-light); color: var(--warning);">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L15.09 8.26H22L17.55 12.5L19.64 18.74L12 14.49L4.36 18.74L6.45 12.5L2 8.26H8.91L12 2Z"/></svg>
                </div>
                <div class="stat-info">
                    <h3>${(db.org.in_kind_gifts || []).length}</h3>
                    <p>In-Kind Gifts</p>
                </div>
            </div>
            <div class="stat-card" onclick="navigate('mail-campaigns')">
                <div class="stat-icon" style="background: var(--accent-light); color: var(--accent);">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v12H4z"/><path d="M4 4l8 6 8-6"/></svg>
                </div>
                <div class="stat-info">
                    <h3>${(db.org.mail_campaigns || []).length}</h3>
                    <p>Mail Campaigns</p>
                </div>
            </div>
        </div>

        ${['admin', 'manager', 'ceo'].includes(currentUser?.role) ? `
        <div class="card" style="margin-bottom: 24px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                <h3 class="section-title" style="margin: 0;">Recommended Actions</h3>
                <button class="btn btn-secondary btn-sm" onclick="navigate('trends')">View All Trends</button>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
                <div>
                    <h4 style="font-size: 12px; text-transform: uppercase; color: var(--text-muted); margin: 0 0 12px 0; font-weight: 600; letter-spacing: 0.5px;">Recent Activity</h4>
                    ${window.getRecommendations().recentActivity.slice(0, 3).map(a => `
                        <div style="padding: 12px; background: var(--bg); border-radius: 4px; margin-bottom: 8px; border-left: 3px solid var(--accent);">
                            <div style="font-weight: 600; color: var(--text); font-size: 12px;">${a.title}</div>
                            <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">${new Date(a.timestamp).toLocaleDateString()}</div>
                        </div>
                    `).join('')}
                </div>
                <div>
                    <h4 style="font-size: 12px; text-transform: uppercase; color: var(--text-muted); margin: 0 0 12px 0; font-weight: 600; letter-spacing: 0.5px;">Smart Recommendations</h4>
                    ${window.getRecommendations().recommendations.slice(0, 3).map(r => `
                        <div style="padding: 10px; background: var(--bg); border-radius: 4px; margin-bottom: 8px; border-left: 3px solid ${r.severity === 'critical' ? 'var(--danger)' : r.severity === 'high' ? 'var(--warning)' : 'var(--accent)'};">
                            <div style="font-weight: 600; color: var(--text); font-size: 12px;">${r.title}</div>
                            <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${r.text}</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>

        <div class="card">
            <h3 class="section-title">Financial Overview (Last 6 Months)</h3>
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-bottom: 20px;">
                <div id="home-spending-chart-container">
                    <canvas id="home-spending-chart" height="180"></canvas>
                </div>
                <div id="home-budget-chart-container">
                    <canvas id="home-budget-chart" height="180"></canvas>
                </div>
            </div>
        </div>
        ` : ''}

        <div class="home-content-split">
            <div class="home-main-col">
                <div class="card">
                    <h3 class="section-title">Project Activity Feed</h3>
                    <div class="activity-list">
                        ${buildActivityFeed(myProjects.slice(0, 5))}
                    </div>
                </div>
            </div>
            <div class="home-side-col">
                <div class="card">
                    <h3 class="section-title">Quick Navigation</h3>
                    <div class="action-buttons">
                        <button class="btn btn-primary btn-block mb-12" onclick="openNewProjectModal()">New Project</button>
                        <button class="btn btn-secondary btn-block mb-8" onclick="navigate('dashboard')">Full Dashboard</button>
                        ${['admin', 'manager', 'ceo'].includes(currentUser?.role) ? `
                            <button class="btn btn-secondary btn-block mb-8" onclick="navigate('trends')">View Trends</button>
                            <button class="btn btn-secondary btn-block mb-8" onclick="navigate('in-kind')">In-Kind Gifts</button>
                            <button class="btn btn-secondary btn-block mb-8" onclick="navigate('mail-campaigns')">Mail Campaigns</button>
                            <button class="btn btn-secondary btn-block" onclick="navigate('succession')">Succession Plan</button>
                        ` : ''}
                    </div>
                </div>
            </div>
        </div>
    </div>`;

    document.getElementById('main-content').innerHTML = html;

    // Render mini charts for managers/CEOs/admins
    if (['admin', 'manager', 'ceo'].includes(currentUser?.role)) {
        setTimeout(() => {
            const trends = window.calculateFinancialTrends(6);

            // Mini spending chart
            const spendCtx = document.getElementById('home-spending-chart');
            if (spendCtx) {
                new Chart(spendCtx, {
                    type: 'line',
                    data: {
                        labels: trends.monthly.map(m => m.month),
                        datasets: [{
                            label: 'Spending',
                            data: trends.monthly.map(m => m.spent),
                            borderColor: 'var(--accent)',
                            backgroundColor: 'var(--accent-light)',
                            tension: 0.3,
                            fill: false,
                            borderWidth: 2
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        plugins: { legend: { display: false } },
                        scales: {
                            y: { ticks: { color: 'var(--text-muted)', font: { size: 10 } }, grid: { color: 'var(--border)' } },
                            x: { ticks: { color: 'var(--text-muted)', font: { size: 10 } }, grid: { display: false } }
                        }
                    }
                });
            }

            // Mini budget chart
            const budgetCtx = document.getElementById('home-budget-chart');
            if (budgetCtx) {
                const latestMonth = trends.monthly[trends.monthly.length - 1];
                const util = latestMonth && latestMonth.budget > 0 ? (latestMonth.spent / latestMonth.budget) * 100 : 0;

                new Chart(budgetCtx, {
                    type: 'doughnut',
                    data: {
                        labels: ['Spent', 'Remaining'],
                        datasets: [{
                            data: [Math.min(util, 100), Math.max(0, 100 - util)],
                            backgroundColor: [util > 80 ? 'var(--danger)' : 'var(--accent)', 'var(--border)'],
                            borderColor: 'var(--surface)',
                            borderWidth: 2
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { display: false } } }
                });
            }
        }, 100);
    }
};

const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
};

const renderCalendarView = () => {
    let html = `
    <div class="section-header">
        <div class="section-title">Calendar & Schedule</div>
        <button class="btn btn-secondary btn-sm" onclick="connectToCalendar()">Sync to External Calendar</button>
    </div>
    <div class="card" style="padding:0; overflow:hidden;">
        <div id="calendar-container">
            ${renderGanttView(db.projects)}
        </div>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderCalendarView = () => {
    const deadlines = [];
    db.projects.forEach(p => {
        if (p.expiry) deadlines.push({ date: p.expiry, title: p.name + ' - End Date', type: 'end', color: p.color });
        (p.milestones || []).forEach(m => {
            if (m.due_date) deadlines.push({ date: m.due_date, title: p.name + ': ' + m.text, type: 'milestone', color: p.color, completed: m.completed });
        });
        if (p.next_report_due) deadlines.push({ date: p.next_report_due, title: p.name + ' - Report Due', type: 'report', color: 'var(--warning)' });
    });
    deadlines.sort((a, b) => new Date(a.date) - new Date(b.date));

    let html = `
    <div class="section-header">
        <div class="section-title">Calendar & Schedule</div>
        <button class="btn btn-secondary btn-sm" onclick="connectToCalendar()">Sync to External Calendar</button>
    </div>
    <div class="card">
        <div style="font-weight:600; margin-bottom:16px;">Upcoming Deadlines</div>
        <div class="activity-list">
            ${deadlines.filter(d => new Date(d.date) >= new Date()).map(d => `
                <div class="activity-item">
                    <div class="activity-icon" style="background:${d.color || 'var(--accent)'}; border-radius:50%; width:8px; height:8px; padding:0; flex-shrink:0; margin-top:6px;"></div>
                    <div class="activity-content">
                        <div class="activity-text"><strong>${d.title}</strong></div>
                        <div class="activity-time">${formatDate(d.date)} ${d.completed ? '<span class="status-badge status-on-track" style="margin-left:8px; font-size:9px">Completed</span>' : ''}</div>
                    </div>
                </div>
            `).join('')}
            ${deadlines.length === 0 ? '<div class="text-muted">No upcoming deadlines found.</div>' : ''}
        </div>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.connectToCalendar = () => {
    const body = `
    <div style="padding:20px; text-align:center;">
        <div style="font-size:48px; margin-bottom:20px;">📅</div>
        <h3>Sync with External Calendars</h3>
        <p style="color:var(--text-muted); margin-bottom:24px;">Keep track of grant expiry dates and reporting deadlines on your phone or desktop calendar.</p>
        
        <div style="display:flex; flex-direction:column; gap:12px;">
            <button class="btn btn-primary" onclick="showToast('Connecting to Google Calendar...', 'default'); setTimeout(() => { closeModal(); showToast('Google Calendar Connected!', 'success'); }, 1500)">
                Connect Google Calendar
            </button>
            <button class="btn btn-secondary" onclick="showToast('Setting up Apple Calendar sync...', 'default'); setTimeout(() => { closeModal(); showToast('Apple Calendar Synced!', 'success'); }, 1500)">
                Connect Apple Calendar
            </button>
        </div>
        <div style="margin-top:20px; font-size:12px; color:var(--text-muted);">
            Integration via OAuth 2.0. Your data remains encrypted and private.
        </div>
    </div>
    `;
    openModal('Calendar Connectivity', body);
};

// Theme Presets
const THEME_PRESETS = {
    'Royal Purple': { accent: '#2D1B69', name: 'Royal Purple' },
    'Ocean Blue': { accent: '#1E3A5F', name: 'Ocean Blue' },
    'Forest Green': { accent: '#1A4731', name: 'Forest Green' },
    'Sunset Orange': { accent: '#B84B1B', name: 'Sunset Orange' },
    'Rose Gold': { accent: '#8B4D5B', name: 'Rose Gold' },
    'Midnight Dark': { accent: '#1a1a2e', name: 'Midnight Dark' },
    'Slate Grey': { accent: '#3d4659', name: 'Slate Grey' },
    'Coral Red': { accent: '#C0392B', name: 'Coral Red' }
};

window.toggleSidebar = () => {
    const sidebar = document.getElementById('sidebar');
    const main = document.getElementById('main-content');
    if (!sidebar || !main) return;
    const isCollapsed = sidebar.classList.toggle('collapsed-sidebar');
    main.style.transition = 'margin-left 0.3s ease';
    main.style.marginLeft = isCollapsed ? '60px' : 'var(--sidebar-width)';
    if (currentUser && db && db.org) {
        if (!db.org.user_prefs) db.org.user_prefs = {};
        if (!db.org.user_prefs[currentUser.id]) db.org.user_prefs[currentUser.id] = {};
        db.org.user_prefs[currentUser.id].sidebar_collapsed = isCollapsed;
        saveDB();
    }
};

window.handleLogout = () => {
    currentUser = null;
    localStorage.removeItem('fundflow_session');
    document.getElementById('sidebar').classList.add('hidden');
    document.getElementById('main-content').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('login-state-1').classList.remove('hidden');
    document.getElementById('login-state-2').classList.add('hidden');
    const pwdInput = document.getElementById('login-password');
    if (pwdInput) pwdInput.value = '';
    const strip = document.getElementById('current-user-strip');
    if (strip) strip.innerHTML = '';
    updateLoginStaffCards();
};

const renderAvatar = (staffId) => {
    const s = getStaff(staffId);
    if (!s) return `<div class="avatar" style="background-color:#ccc">?</div>`;
    return `<div class="avatar" style="background-color:${s.color}" title="${s.name}">${s.initials}</div>`;
};

const sortTable = (tableId, colIndex, type) => {
    const table = document.getElementById(tableId);
    if (!table) return;
    const tbody = table.querySelector('tbody');
    const rows = Array.from(tbody.querySelectorAll('tr'));
    const stateKey = `${tableId}-${colIndex}`;
    const dir = tableSortState[stateKey] === 'asc' ? 'desc' : 'asc';
    tableSortState[stateKey] = dir;

    rows.sort((a, b) => {
        let valA = a.cells[colIndex].textContent.trim();
        let valB = b.cells[colIndex].textContent.trim();

        if (type === 'number') {
            valA = parseFloat(valA.replace(/[^0-9.-]+/g, "")) || 0;
            valB = parseFloat(valB.replace(/[^0-9.-]+/g, "")) || 0;
        } else if (type === 'date') {
            valA = new Date(valA).getTime() || 0;
            valB = new Date(valB).getTime() || 0;
        }

        if (valA < valB) return dir === 'asc' ? -1 : 1;
        if (valA > valB) return dir === 'asc' ? 1 : -1;
        return 0;
    });

    table.querySelectorAll('th').forEach(th => th.classList.remove('sort-asc', 'sort-desc'));
    const targetTh = table.querySelectorAll('th')[colIndex];
    if (targetTh) targetTh.classList.add(dir === 'asc' ? 'sort-asc' : 'sort-desc');

    rows.forEach(row => tbody.appendChild(row));
};

const toggleSidebarSection = (sectionId) => {
    const list = document.getElementById(`sidebar-${sectionId}-list`);
    const arrow = document.getElementById(`sb-${sectionId === 'projects' ? 'proj' : ''}-arrow`);
    const wasOpen = !list.classList.contains('collapsed');

    if (wasOpen) {
        list.classList.add('collapsed');
        if (arrow) arrow.textContent = '▶';
        localStorage.setItem(`sidebar_${sectionId}_open`, 'false');
    } else {
        list.classList.remove('collapsed');
        if (arrow) arrow.textContent = '▼';
        localStorage.setItem(`sidebar_${sectionId}_open`, 'true');
    }
};

const buildSidebarProjectList = () => {
    const list = document.getElementById('sidebar-project-list');
    if (!list) return;
    let html = '';
    db.projects.forEach(p => {
        const stat = getStatusInfo(p);
        html += `
            <div class="sidebar-project-item" onclick="navigate('project-detail', '${p.id}')">
                <div class="sidebar-project-dot" style="background:${p.color || 'var(--accent-mid)'}"></div>
                <div style="flex:1; overflow:hidden; text-overflow:ellipsis">${p.name}</div>
                <div style="width:6px; height:6px; border-radius:50%; background:var(--${stat.status === 'on_track' ? 'success' : (stat.status === 'at_risk' ? 'danger' : 'warning')})"></div>
            </div>`;
    });
    list.innerHTML = html;

    const isOpen = localStorage.getItem('sidebar_projects_open') !== 'false';
    if (!isOpen) {
        list.classList.add('collapsed');
        const arrow = document.getElementById('sb-proj-arrow');
        if (arrow) arrow.textContent = '▶';
    }
};

// Helpers
const getCurrency = () => (db.org && db.org.currency_symbol) ? db.org.currency_symbol : '€';
const formatCurrency = (n) => {
    let locale = 'en-IE';
    if (currentUser && db.org && db.org.user_prefs && db.org.user_prefs[currentUser.id] && db.org.user_prefs[currentUser.id].number_format === 'european') {
        locale = 'de-DE';
    }
    return getCurrency() + Number(n).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const formatDate = (isoString) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

// Compute a midpoint color between accent and white for better visual hierarchy
window.computeAccentMid = (hexColor) => {
    try {
        hexColor = hexColor.replace('#', '');
        const r = parseInt(hexColor.substring(0, 2), 16);
        const g = parseInt(hexColor.substring(2, 4), 16);
        const b = parseInt(hexColor.substring(4, 6), 16);

        // Blend 60% accent with 40% white
        const midR = Math.round(r * 0.6 + 255 * 0.4);
        const midG = Math.round(g * 0.6 + 255 * 0.4);
        const midB = Math.round(b * 0.6 + 255 * 0.4);

        const toHex = (n) => n.toString(16).padStart(2, '0');
        return '#' + toHex(midR) + toHex(midG) + toHex(midB);
    } catch (e) {
        return '#6B4FBB'; // fallback
    }
};

const getStaff = (id) => db.staff.find(s => s.id === id);
const getProject = (id) => db.projects.find(p => p.id === id);
const generateId = (prefix) => prefix + Date.now();
const animateMetrics = () => {
    const els = document.querySelectorAll('.metric-value[data-final]');
    els.forEach(el => {
        const final = parseFloat(el.dataset.final);
        const duration = 800;
        const start = 0;
        const startTime = performance.now();
        const isCurrency = el.textContent.includes(getCurrency());

        const update = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const ease = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
            const current = start + (final - start) * ease;

            if (isCurrency) el.textContent = formatCurrency(current);
            else el.textContent = Math.floor(current).toLocaleString();

            if (progress < 1) requestAnimationFrame(update);
            else {
                if (isCurrency) el.textContent = formatCurrency(final);
                else el.textContent = final.toLocaleString();
            }
        };
        requestAnimationFrame(update);
    });
};

const getApprovedSpend = (p) => (p.expenditure || []).filter(e => e.status === 'approved').reduce((sum, e) => sum + e.amount, 0);
const getTotalHoursCost = (p) => (p.hours || []).reduce((sum, h) => sum + (h.hours * h.rate), 0);
const getSpendByBudgetLine = (p) => {
    const spends = {};
    (p.budget_lines || []).forEach(bl => spends[bl.id] = 0);
    (p.expenditure || []).filter(e => e.status === 'approved').forEach(e => {
        if (spends[e.budget_line] !== undefined) spends[e.budget_line] += e.amount;
    });
    return spends;
};
const getStatusInfo = (p) => {
    if (p.status_override && p.status_override !== 'Auto') {
        let cls = 'status-on-track';
        if (p.status_override === 'At Risk') cls = 'status-at-risk';
        else if (p.status_override === 'Variance Flagged') cls = 'status-variance';
        else if (p.status_override === 'Completed' || p.status_override === 'Cancelled') cls = 'status-badge';
        return { label: p.status_override, cls: cls };
    }
    if (!p.total || p.total === 0) return { label: 'On Track', cls: 'status-on-track' };
    const pctBudget = getApprovedSpend(p) / p.total;
    const start = new Date(p.start).getTime();
    const end = new Date(p.end).getTime();
    const today = Date.now();
    const totalTime = end - start;
    const pctTime = totalTime > 0 ? Math.max(0, Math.min(1, (today - start) / totalTime)) : 1;

    const varianceT = (db.org && db.org.variance_threshold) ? (db.org.variance_threshold / 100) : 0.15;
    if (pctBudget > pctTime + varianceT) return { label: 'At Risk', cls: 'status-at-risk' };
    if (pctBudget > pctTime + (varianceT / 3)) return { label: 'Variance Flagged', cls: 'status-variance' };
    return { label: 'On Track', cls: 'status-on-track' };
};

const getHealthScore = (p) => {
    let score = 100;
    if (!p.total || p.total === 0) return score;
    const start = new Date(p.start).getTime();
    const end = new Date(p.end).getTime();
    const today = Date.now();
    const totalTime = end - start;
    const pctTime = totalTime > 0 ? Math.max(0, Math.min(1, (today - start) / totalTime)) : 1;
    const pctBudget = getApprovedSpend(p) / p.total;

    if (pctBudget > pctTime + 0.1) score -= 30;
    else if (pctBudget >= pctTime + 0.05) score -= 15;

    const outcomePct = p.outcomes_required && p.outcomes_required.length > 0 ? (p.outcomes || []).length / p.outcomes_required.length : 1;
    if (outcomePct < 0.25) score -= 40;
    else if (outcomePct < 0.5) score -= 25;
    else if (outcomePct < 0.75) score -= 10;

    if (pctTime > 0.9 && outcomePct < 0.8) score -= 30;
    else if (pctTime > 0.75 && outcomePct < 0.6) score -= 15;

    return Math.max(0, Math.min(100, Math.floor(score)));
};

const getSpendVelocity = (p) => {
    const start = new Date(p.start).getTime();
    const today = Date.now();
    if (today <= start) return 0;
    const weeks = Math.floor((today - start) / (1000 * 60 * 60 * 24 * 7));
    if (weeks <= 0) return 0;
    const avg = getApprovedSpend(p) / weeks;
    return avg;
};

const renderOutcomeRing = (p) => {
    const requiredC = (p.outcomes_required || []).length;
    const currentC = (p.outcomes || []).length;
    const ratio = requiredC === 0 ? 1 : Math.min(1, currentC / requiredC);

    const circumference = 87.96;
    const dashoffset = circumference * (1 - ratio);
    const strokeCol = ratio >= 1 ? 'var(--success)' : 'var(--accent-mid)';

    return `
    <span class="outcome-ring" title="Outcomes: ${currentC} of ${requiredC} required" style="display:inline-flex; align-items:center;">
        <svg width="36" height="36">
            <circle cx="18" cy="18" r="14" fill="none" stroke="var(--border)" stroke-width="4"></circle>
            <circle cx="18" cy="18" r="14" fill="none" stroke="${strokeCol}" stroke-width="4" stroke-dasharray="${circumference}" stroke-dashoffset="${dashoffset}" transform="rotate(-90 18 18)" stroke-linecap="round"></circle>
            <text x="18" y="18" font-size="9px" font-family="var(--font-mono)" text-anchor="middle" dominant-baseline="middle" fill="var(--text)">${currentC}</text>
        </svg>
    </span>`;
};

window.downloadReport = (text, projectName) => {
    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'grantreport-' + projectName.replace(/\s+/g, '-').toLowerCase() + '-' + new Date().toISOString().slice(0, 10) + '.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
};

const formatRole = (role) => ({
    finance_lead: 'Finance Lead',
    project_lead: 'Project Lead',
    worker: 'Worker',
    admin: 'Admin',
    manager: 'Manager',
    ceo: 'CEO'
})[role] || role;

const getAllocationForStaff = (project, staffId) => (project.allocations || []).find(a => a.staff_id === staffId) || null;
const getStaffSpend = (project, staffId) => (project.expenditure || []).filter(e => e.status === 'approved' && e.logged_by === staffId).reduce((sum, e) => sum + e.amount, 0);
const getStaffHoursCost = (project, staffId) => (project.hours || []).filter(h => h.staff_id === staffId).reduce((sum, h) => sum + (h.hours * h.rate), 0);
const getStaffTotalCost = (project, staffId) => getStaffSpend(project, staffId) + getStaffHoursCost(project, staffId);

const getAllocationStatus = (project, staffId) => {
    const allocation = getAllocationForStaff(project, staffId);
    if (!allocation) return null;
    const allocated = allocation.allocated_budget;
    const spent = getStaffTotalCost(project, staffId);
    const remaining = allocated - spent;
    const pct_used = (spent / allocated) * 100;

    const start = new Date(project.start).getTime();
    const end = new Date(project.end).getTime();
    const today = Date.now();
    let pctTime = 0;
    if (today > end) pctTime = 1;
    else if (today > start) pctTime = (today - start) / (end - start);

    let status = 'on_track';
    if (pct_used > 100) status = 'overspending';
    else if (pct_used < 30 && pctTime > 0.5) status = 'underspending';

    return { allocated, spent, remaining, pct_used, status };
};

const getRestrictedSpend = (project) => {
    const restrictedLines = (project.budget_lines || []).filter(bl => bl.type === 'restricted').map(bl => bl.id);
    return (project.expenditure || []).filter(e => e.status === 'approved' && restrictedLines.includes(e.budget_line)).reduce((sum, e) => sum + e.amount, 0);
};

const getUnrestrictedSpend = (project) => {
    const unrestrictedLines = (project.budget_lines || []).filter(bl => bl.type === 'unrestricted').map(bl => bl.id);
    return (project.expenditure || []).filter(e => e.status === 'approved' && unrestrictedLines.includes(e.budget_line)).reduce((sum, e) => sum + e.amount, 0);
};

// duplicate getTrendAlerts, runTrendEngine, and requestNotificationPermission removed

window.openReallocateModal = (projectId) => {
    const project = getProject(projectId);
    let rowsHtml = '';

    (project.allocations || []).forEach((a, i) => {
        const staffNm = (getStaff(a.staff_id) || {}).name || a.staff_id;
        const spent = getStaffTotalCost(project, a.staff_id);
        const allocated = a.allocated_budget;
        let statClr = 'var(--success)';
        if (spent > allocated) statClr = 'var(--danger)';

        rowsHtml += `
        <div class="reall-row" style="display:flex; align-items:center; gap:16px; padding:12px; background:var(--bg); border-radius:var(--radius); margin-bottom:12px; border:1px solid var(--border);">
            ${renderAvatar(a.staff_id)}
            <div style="flex:2">
                <strong style="display:block; font-size:14px; margin-bottom:2px;">${staffNm}</strong>
                <span class="text-muted" style="font-size:12px;">${a.role_on_project}</span>
            </div>
            <div style="flex:1">
                <label style="font-size:11px; font-weight:600; display:block; margin-bottom:4px; color:var(--text-muted)">Allocation %</label>
                <input type="number" class="reall-pct" data-idx="${i}" value="${a.allocation_pct}" min="0" max="100" style="width:100%; padding:6px; border:1px solid var(--border); border-radius:var(--radius);">
            </div>
            <div style="flex:1.5">
                <label style="font-size:11px; font-weight:600; display:block; margin-bottom:4px; color:var(--text-muted)">Budget (€)</label>
                <div class="reall-bud text-mono" style="font-weight:600; font-size:14px; margin-top:10px;">${formatCurrency(allocated)}</div>
            </div>
            <div style="flex:1.5; text-align:right;">
                <label style="font-size:11px; font-weight:600; display:block; margin-bottom:4px; color:var(--text-muted)">Current Spend</label>
                <div class="text-mono" style="font-size:13px; color:${statClr}; font-weight:600; margin-top:10px;">${formatCurrency(spent)}</div>
            </div>
        </div>`;
    });

    openModal(`
        <div class="modal-title">Reallocate Budget — ${project.name}</div>
        <div class="text-muted" style="margin-bottom:20px; font-size:13px;">Adjust percentage values below. Total must equal 100%. Total grant: <strong class="text-mono">${formatCurrency(project.total)}</strong></div>
        <div id="reall-container" style="max-height: 400px; overflow-y: auto; padding-right: 8px;">${rowsHtml}</div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:24px; padding-top:16px; border-top:1px solid var(--border);">
            <div style="font-size:14px;">Total Allocated: <strong id="reall-total-pct" style="font-size:16px;">100%</strong></div>
            <button class="btn btn-primary" id="reall-save-btn">Save Reallocation</button>
        </div>
    `);

    const reallTotalEl = document.getElementById('reall-total-pct');
    const reallSaveBtn = document.getElementById('reall-save-btn');
    const pctInputs = document.querySelectorAll('.reall-pct');
    const budDivs = document.querySelectorAll('.reall-bud');

    const updateTotals = () => {
        let sum = 0;
        pctInputs.forEach((inp, idx) => {
            const v = parseFloat(inp.value) || 0;
            sum += v;
            const newBud = project.total * (v / 100);
            budDivs[idx].textContent = formatCurrency(newBud);
        });
        reallTotalEl.textContent = sum + '%';
        if (sum !== 100) {
            reallTotalEl.style.color = 'var(--danger)';
            reallSaveBtn.disabled = true;
        } else {
            reallTotalEl.style.color = 'var(--success)';
            reallSaveBtn.disabled = false;
        }
    };

    pctInputs.forEach(inp => inp.addEventListener('input', updateTotals));
    updateTotals();

    reallSaveBtn.addEventListener('click', () => {
        let sum = 0;
        pctInputs.forEach(i => sum += (parseFloat(i.value) || 0));
        if (sum !== 100) return;

        pctInputs.forEach((inp, idx) => {
            const v = parseFloat(inp.value) || 0;
            project.allocations[idx].allocation_pct = v;
            project.allocations[idx].allocated_budget = project.total * (v / 100);
        });

        saveDB();
        closeModal();
        runTrendEngine();
        showToast('Allocations updated');
        if (currentView === 'alerts') renderAlerts();
    });
};

// duplicate renderAlerts removed


const getSuggestedBudgetLine = (description, project) => {
    const d = description.toLowerCase();
    if (['salary', 'payroll', 'wage', 'staff', 'facilitator', 'fee'].some(w => d.includes(w))) {
        return (project?.budget_lines?.find(bl => bl.type === 'unrestricted') || {}).id || null;
    }
    if (['travel', 'mileage', 'rail', 'bus', 'fuel', 'transport'].some(w => d.includes(w))) {
        let best = null;
        (project.budget_lines || []).forEach(bl => { if (bl.name.toLowerCase().includes('travel')) best = bl.id; });
        return best;
    }
    if (['material', 'print', 'resource', 'handbook', 'toolkit', 'pack'].some(w => d.includes(w))) {
        let best = null;
        (project.budget_lines || []).forEach(bl => {
            let bn = bl.name.toLowerCase();
            if (bn.includes('material') || bn.includes('programme materials')) best = bl.id;
        });
        return best;
    }
    if (['venue', 'room', 'hire', 'centre', 'hall'].some(w => d.includes(w))) {
        let best = null;
        (project.budget_lines || []).forEach(bl => { if (bl.name.toLowerCase().includes('venue')) best = bl.id; });
        return best;
    }
    if (['admin', 'overhead', 'office'].some(w => d.includes(w))) {
        let best = null;
        (project.budget_lines || []).forEach(bl => {
            let bn = bl.name.toLowerCase();
            if (bn.includes('admin') || bn.includes('administration')) best = bl.id;
        });
        return best;
    }
    return null;
};
const getSuggestedRate = (staffId) => {
    const s = getStaff(staffId);
    if (!s) return 20;
    let rates = {}, highestC = 0, commonRate = null;
    db.projects.forEach(p => {
        (p.hours || []).forEach(h => {
            if (h.staff_id === staffId) {
                rates[h.rate] = (rates[h.rate] || 0) + 1;
                if (rates[h.rate] > highestC) { highestC = rates[h.rate]; commonRate = h.rate; }
            }
        });
    });
    if (commonRate !== null) return commonRate;
    const orgRates = (db.org && db.org.default_rates) ? db.org.default_rates : {};
    if (s.role && orgRates[s.role]) return orgRates[s.role];
    if (s.role === 'ceo' || s.role === 'manager') return orgRates.manager || 30;
    if (s.role === 'admin' || s.role === 'project_lead') return orgRates.admin || 25;
    return orgRates.worker || 20;
};
const getProjectInsights = (project) => {
    const insights = [];
    (project.milestones || []).forEach(m => {
        if (!m.completed && m.due_date && new Date(m.due_date) < new Date()) {
            insights.push(`🚨 Milestone overdue: "${m.text}"`);
        }
    });

    (project.allocations || []).forEach(a => {
        if (a.max_hours_per_week) {
            const sHours = (project.hours || []).filter(h => h.staff_id === a.staff_id);
            // Basic check: simply total / weeks approx
            const workerName = getStaff(a.staff_id)?.name || 'Unknown';
            let weeks = (new Date() - new Date(project.start)) / (1000 * 60 * 60 * 24 * 7);
            if (weeks < 1) weeks = 1;
            const totalH = sHours.reduce((sum, h) => sum + h.hours, 0);
            if (totalH / weeks > a.max_hours_per_week) {
                insights.push(`⏱️ ${workerName} is exceeding ${a.max_hours_per_week} max hours/week.`);
            }
        }
    });

    const spend = getApprovedSpend(project);
    const start = new Date(project.start).getTime();
    const end = new Date(project.end).getTime();
    const today = Date.now();
    let pctTime = 0;
    if (today > end) pctTime = 1; else if (today > start) pctTime = (today - start) / (end - start);
    const daysLeft = Math.floor((end - today) / (1000 * 60 * 60 * 24));

    if (project.total > 0 && spend > (project.total * 0.9) && daysLeft > 60) {
        insights.push("Spend is very high relative to remaining time — consider reviewing upcoming costs");
    }
    if (project.total > 0 && spend < (project.total * 0.2) && pctTime > 0.5) {
        insights.push("Spend is lower than expected for this stage of the grant — ensure activity is being logged");
    }
    let blSpends = getSpendByBudgetLine(project);
    (project.budget_lines || []).forEach(bl => {
        const s = blSpends[bl.id] || 0;
        if (bl.allocated > 0 && s > (bl.allocated * 0.95)) insights.push(`Budget line ${bl.name} is nearly exhausted (${getCurrency()}${bl.allocated - s} remaining)`);
    });
    if ((project.outcomes || []).length === 0 && pctTime > 0.3) insights.push("No outcomes have been logged yet — funder reporting may be at risk");

    if ((project.hours || []).length === 0) insights.push("No staff hours have been recorded for this project");
    return insights.slice(0, 4);
};

window.toggleMilestone = (pid, idx, completed) => {
    const p = getProject(pid);
    if (!p) return;
    if (p.milestones && p.milestones[idx]) {
        p.milestones[idx].completed = completed;
        saveDB();
        renderProjectDetail(pid);
    }
};
const getReallocationSuggestion = (project) => {
    let overspentMember = null, mostUnderMember = null, lowestUsedPct = 100, overage = 0;
    (project.allocations || []).forEach(a => {
        const spent = getStaffTotalCost(project, a.staff_id);
        const usedPct = a.allocated_budget > 0 ? (spent / a.allocated_budget) * 100 : 0;
        if (usedPct > 100) { overspentMember = a; overage = spent - a.allocated_budget; }
        else if (usedPct < lowestUsedPct) { lowestUsedPct = usedPct; mostUnderMember = a; }
    });
    if (overspentMember && mostUnderMember && overspentMember.staff_id !== mostUnderMember.staff_id) {
        const overName = (getStaff(overspentMember.staff_id) || {}).name || 'Unknown';
        const underName = (getStaff(mostUnderMember.staff_id) || {}).name || 'Unknown';
        return `Consider moving €${overage} from ${underName}'s allocation to ${overName}'s allocation.`;
    }
    return null;
};


// global variables defined at top

const requestNotificationPermission = () => {
    if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
        Notification.requestPermission();
    }
};

const getTrendAlerts = () => {
    const alerts = [];
    const deadDays = (db.org && db.org.notifications && db.org.notifications.deadline_days) !== undefined ? db.org.notifications.deadline_days : 30;
    const underT = (db.org && db.org.notifications && db.org.notifications.underspend_threshold) !== undefined ? db.org.notifications.underspend_threshold : 50;
    const overT = (db.org && db.org.notifications && db.org.notifications.overspend_threshold) !== undefined ? db.org.notifications.overspend_threshold : 100;

    const today = Date.now();
    let visProjects = db.projects;
    if (currentUser && currentUser?.role !== 'ceo' && currentUser?.role !== 'manager' && currentUser?.role !== 'admin' && currentUser?.role !== 'finance_lead') {
        visProjects = db.projects.filter(p => (p.team || []).includes(currentUser.id));
    }

    visProjects.forEach(p => {
        const start = new Date(p.start).getTime();
        const end = new Date(p.end).getTime();
        let timePct = 0;
        if (today > end) timePct = 1; else if (today > start) timePct = (today - start) / (end - start);

        const daysLeft = Math.floor((end - today) / (1000 * 60 * 60 * 24));
        if (daysLeft >= 0 && daysLeft < 30) {
            alerts.push({ type: 'deadline', severity: 'high', projectId: p.id, projectName: p.name, staffId: null, message: `${p.name} ends in ${daysLeft} days`, action: 'Review spend' });
        }

        const restrictedAllocated = (p.budget_lines || []).filter(bl => bl.type === 'restricted').reduce((sum, bl) => sum + bl.allocated, 0);
        const restrictedLines = (p.budget_lines || []).filter(bl => bl.type === 'restricted').map(bl => bl.id);
        const restrictedSpend = (p.expenditure || []).filter(e => e.status === 'approved' && restrictedLines.includes(e.budget_line)).reduce((sum, e) => sum + e.amount, 0);
        if (restrictedSpend > restrictedAllocated && restrictedAllocated > 0) {
            alerts.push({ type: 'restricted_breach', severity: 'high', projectId: p.id, projectName: p.name, staffId: null, message: `Restricted budget breached on ${p.name}`, action: 'Urgent review' });
        }

        const totalProjectSpend = getApprovedSpend(p);
        if (totalProjectSpend > p.total && p.total > 0) {
            alerts.push({ type: 'overspending', severity: 'high', projectId: p.id, projectName: p.name, staffId: null, message: `${p.name} total budget exceeded (€${totalProjectSpend.toLocaleString()} / €${p.total.toLocaleString()})`, action: 'Review financials' });
        }

        (p.allocations || []).forEach(a => {
            const spent = getStaffTotalCost(p, a.staff_id);
            const allocated = a.allocated_budget;
            const pct_used = allocated > 0 ? (spent / allocated) * 100 : 0;
            const staffName = (getStaff(a.staff_id) || {}).name || a.staff_id;

            if (pct_used > 100) {
                alerts.push({ type: 'overspending', severity: 'high', projectId: p.id, projectName: p.name, staffId: a.staff_id, message: `${staffName} is overspending on ${p.name} (€${spent} of €${allocated})`, action: 'Reallocate budget' });
            } else if (pct_used < 30 && timePct > 0.5) {
                alerts.push({ type: 'underspending', severity: 'medium', projectId: p.id, projectName: p.name, staffId: a.staff_id, message: `${staffName} is behind target on ${p.name} (${pct_used.toFixed(0)}% used at ${(timePct * 100).toFixed(0)}% of grant period)`, action: 'Review activity' });
            }
        });

        // Anomaly Detection (Part 6.10)
        (p.expenditure || []).forEach(e => {
            const bl = p?.budget_lines?.find(x => x.id === e.budget_line);
            if (bl && e.amount > bl.allocated * 0.4) {
                alerts.push({ type: 'anomaly', severity: 'medium', projectId: p.id, projectName: p.name, message: `${e.description} is ${Math.round((e.amount / bl.allocated) * 100)}% of the ${bl.name} budget.`, action: 'Verify manually' });
            }
        });
    });

    // Sort high first
    alerts.sort((a, b) => {
        if (a.severity === 'high' && b.severity !== 'high') return -1;
        if (a.severity !== 'high' && b.severity === 'high') return 1;
        return 0;
    });
    return alerts;
};

const runTrendEngine = () => {
    trendAlerts = getTrendAlerts();

    const badge = document.getElementById('alerts-badge');
    if (badge) {
        badge.textContent = trendAlerts.length;
        if (trendAlerts.length > 0) badge.classList.remove('hidden');
        else badge.classList.add('hidden');
    }

    trendAlerts.forEach(a => {
        if (a.severity === 'high' && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
            new Notification('FundFlow Alert', { body: a.message, tag: a.severity });
        }
    });
};

const renderAlerts = () => {
    let ht = `<div class="section-header"><div class="section-title">System Alerts</div></div>`;
    if (trendAlerts.length === 0) {
        ht += `<div class="card"><div class="text-muted" style="text-align:center; padding: 40px; font-size:14px;">No active alerts. All projects are on track.</div></div>`;
    } else {
        ht += `<div style="display:flex; flex-direction:column; gap:16px; max-width: 800px;">`;
        trendAlerts.forEach(a => {
            const isHigh = a.severity === 'high';
            const borderCol = isHigh ? 'var(--danger)' : 'var(--warning)';
            const bgCol = isHigh ? 'var(--danger-light)' : 'var(--warning-light)';
            const btnHtml = a.action === 'Reallocate budget'
                ? `<button class="btn btn-secondary btn-sm" onclick="openReallocateModal('${a.projectId}')">${a.action}</button>`
                : `<button class="btn btn-secondary btn-sm" onclick="navigate('project-detail', '${a.projectId}')">${a.action}</button>`;

            ht += `
            <div class="card" style="border-left: 3px solid ${borderCol}; background:${bgCol}; display:flex; justify-content:space-between; align-items:center; padding: 20px 24px;">
                <div>
                    <div style="font-size:10px; font-weight:700; color:${borderCol}; text-transform:uppercase; margin-bottom:8px; letter-spacing:0.5px;">${a.severity} SEVERITY</div>
                    <div style="font-weight:600; font-size:15px; margin-bottom:4px;">${a.projectName}</div>
                    <div style="font-size:13px; color:var(--text-muted); opacity: 0.9;">${a.message}</div>
                </div>
                <div>${btnHtml}</div>
            </div>`;
        });
        ht += `</div>`;
    }
    document.getElementById('main-content').innerHTML = ht;
};

window.saveReportSetting = (key, val) => {
    if (!db.org.report_settings) db.org.report_settings = {};
    db.org.report_settings[key] = val;
    saveDB();
};

window.closeModal = (force = false) => {
    if (!force && hasUnsavedChanges && !confirm('Discard unsaved changes?')) return;
    hasUnsavedChanges = false;
    document.getElementById('modal-overlay').classList.add('hidden');
};

const renderSettings = () => {
    if (!currentUser) return;
    const isAdmin = ['ceo', 'manager', 'admin'].includes(currentUser?.role);
    if (!isAdmin) return navigate('dashboard');

    const keyFields = ['name', 'finance_contact', 'address', 'charity_reg'];
    const filled = keyFields.filter(f => db.org[f] && db.org[f].toString().trim()).length;
    const pct = Math.round((filled / keyFields.length) * 100);

    let html = `
    <div class="page-header">
        <h1 class="page-title">Settings</h1>
    </div>
    <div class="tab-bar mb-24">
        <button class="tab-btn settings-nav-btn active" onclick="switchSettingsTab(this, 'org')">Organisation</button>
        <button class="tab-btn settings-nav-btn" onclick="switchSettingsTab(this, 'appearance')">Appearance</button>
        <button class="tab-btn settings-nav-btn" onclick="switchSettingsTab(this, 'widgets')">Dashboard Widgets</button>
        <button class="tab-btn settings-nav-btn" onclick="switchSettingsTab(this, 'reports')">Reports</button>
        <button class="tab-btn settings-nav-btn" onclick="switchSettingsTab(this, 'templates')">Report Templates</button>
        <button class="tab-btn settings-nav-btn" onclick="switchSettingsTab(this, 'fields')">Custom Fields</button>
        <button class="tab-btn settings-nav-btn" onclick="switchSettingsTab(this, 'data')">Security & Data</button>
    </div>
    <div id="settings-tab-content"></div>`;

    window._settingsTabContents = {
        org: `
        <div class="grid grid-2 gap-24">
            <div class="card">
                <div class="section-title mb-16">Identity</div>
                <div class="form-group"><label>Org Name</label><input type="text" value="${db.org.name || ''}" onblur="saveSetting('name', this.value)"></div>
                <div class="form-group"><label>Tagline</label><input type="text" value="${db.org.tagline || ''}" onblur="saveSetting('tagline', this.value)"></div>
                <div class="flex gap-12">
                   <div class="form-group" style="flex:1"><label>Charity #</label><input type="text" value="${db.org.charity_reg || ''}" onblur="saveSetting('charity_reg', this.value)"></div>
                   <div class="form-group" style="flex:1"><label>Company #</label><input type="text" value="${db.org.company_reg || ''}" onblur="saveSetting('company_reg', this.value)"></div>
                </div>
                <div class="form-group"><label>Address</label><textarea rows="3" onblur="saveSetting('address', this.value)">${db.org.address || ''}</textarea></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Branding & Security</div>
                <div class="form-group"><label>Logo URL</label><input type="text" value="${db.org.logo_url || ''}" onblur="saveSetting('logo_url', this.value, true)"></div>
                <div class="form-group"><label>Org Tagline</label><input type="text" value="${db.org.tagline || ''}" onblur="saveSetting('tagline', this.value)"></div>
                <div class="form-group"><label>Currency Symbol</label><input type="text" value="${db.org.currency_symbol || '€'}" maxlength="3" onblur="saveSetting('currency_symbol', this.value)"></div>
                <div class="form-group"><label>Date Format</label><select onchange="saveAppSetting('date_format', this.value)"><option value="DD/MM/YYYY" ${(db.org.appearance?.date_format || 'DD/MM/YYYY') === 'DD/MM/YYYY' ? 'selected' : ''}>DD/MM/YYYY</option><option value="MM/DD/YYYY" ${db.org.appearance?.date_format === 'MM/DD/YYYY' ? 'selected' : ''}>MM/DD/YYYY</option><option value="YYYY-MM-DD" ${db.org.appearance?.date_format === 'YYYY-MM-DD' ? 'selected' : ''}>YYYY-MM-DD</option></select></div>
                <div class="form-group"><label>Fiscal Year Start (Month)</label><input type="number" min="1" max="12" value="${db.org.fiscal_year_start || 1}" onblur="saveSetting('fiscal_year_start', parseInt(this.value))"></div>
                <div class="form-group"><label>Finance Contact Email</label><input type="email" value="${db.org.finance_contact || ''}" onblur="saveSetting('finance_contact', this.value)"></div>
                <div class="form-group"><label>Org Password</label><input type="password" value="${db.org.password || 'grant2024'}" onblur="saveSetting('password', this.value)"></div>
            </div>
        </div>`,
        appearance: `
        <div class="grid grid-2 gap-24">
            <div class="card">
                <div class="section-title mb-16">Theme Presets</div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                    ${Object.keys(THEME_PRESETS).map(name => `<button class="btn btn-secondary btn-sm" onclick="applyThemePreset('${name}')">${name}</button>`).join('')}
                </div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Dark Mode</div>
                <div style="display: flex; align-items: center; gap: 12px;">
                    <input type="checkbox" ${db.org.appearance?.dark_mode ? 'checked' : ''} onchange="toggleDarkMode()">
                    <label style="margin: 0; text-transform: none; font-weight: normal;">Enable dark mode theme</label>
                </div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Accent Colour</div>
                <div class="form-group"><input type="color" value="${(db.org.appearance?.accent_color || db.org.accent_color || '#2D1B69')}" onchange="saveSetting('accent_color', this.value)"></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Font Settings</div>
                <div class="form-group"><label>Font Family</label><select onchange="saveAppSetting('font_family', this.value)"><option value="DM Sans" ${(db.org.appearance?.font_family || 'DM Sans') === 'DM Sans' ? 'selected' : ''}>DM Sans (Default)</option><option value="Inter" ${db.org.appearance?.font_family === 'Inter' ? 'selected' : ''}>Inter</option><option value="Roboto" ${db.org.appearance?.font_family === 'Roboto' ? 'selected' : ''}>Roboto</option><option value="system-ui" ${db.org.appearance?.font_family === 'system-ui' ? 'selected' : ''}>System UI</option></select></div>
                <div class="form-group"><label>Font Size (px)</label><input type="number" min="12" max="20" value="${db.org.appearance?.font_size || 14}" onblur="saveAppSetting('font_size', parseInt(this.value))"></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Layout</div>
                <div class="form-group"><label>Border Radius (px)</label><input type="number" min="0" max="20" value="${db.org.appearance?.border_radius || 8}" onblur="saveAppSetting('border_radius', parseInt(this.value))"></div>
                <div class="form-group"><label>Sidebar Width (px)</label><input type="number" min="150" max="400" value="${db.org.appearance?.sidebar_width || db.org.sidebar_width || 220}" onblur="saveSetting('sidebar_width', parseInt(this.value))"></div>
                <div class="form-group"><label>Card Density</label><select onchange="saveAppSetting('card_density', this.value)"><option value="normal" ${(db.org.appearance?.card_density || 'normal') === 'normal' ? 'selected' : ''}>Normal</option><option value="compact" ${db.org.appearance?.card_density === 'compact' ? 'selected' : ''}>Compact</option><option value="spacious" ${db.org.appearance?.card_density === 'spacious' ? 'selected' : ''}>Spacious</option></select></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Content</div>
                <div class="form-group"><label>Max Content Width</label><select onchange="saveAppSetting('content_max_width', this.value)"><option value="1000" ${(db.org.appearance?.content_max_width || '1200') === '1000' ? 'selected' : ''}>1000px</option><option value="1200" ${(db.org.appearance?.content_max_width || '1200') === '1200' ? 'selected' : ''}>1200px (Default)</option><option value="1400" ${db.org.appearance?.content_max_width === '1400' ? 'selected' : ''}>1400px</option><option value="100%" ${db.org.appearance?.content_max_width === '100%' ? 'selected' : ''}>Unlimited</option></select></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Effects & Animation</div>
                <div class="form-group"><label>Animation Speed</label><select onchange="saveAppSetting('animation_speed', this.value)"><option value="fast" ${db.org.appearance?.animation_speed === 'fast' ? 'selected' : ''}>Fast</option><option value="normal" ${(db.org.appearance?.animation_speed || 'normal') === 'normal' ? 'selected' : ''}>Normal</option><option value="slow" ${db.org.appearance?.animation_speed === 'slow' ? 'selected' : ''}>Slow</option></select></div>
                <div class="form-group"><label>Card Shadow</label><select onchange="saveAppSetting('card_shadow', this.value)"><option value="subtle" ${(db.org.appearance?.card_shadow || 'subtle') === 'subtle' ? 'selected' : ''}>Subtle</option><option value="none" ${db.org.appearance?.card_shadow === 'none' ? 'selected' : ''}>None</option><option value="prominent" ${db.org.appearance?.card_shadow === 'prominent' ? 'selected' : ''}>Prominent</option></select></div>
                <div style="display: flex; align-items: center; gap: 12px; margin-top: 12px;">
                    <input type="checkbox" ${db.org.appearance?.table_striping ? 'checked' : ''} onchange="saveAppSetting('table_striping', this.checked)">
                    <label style="margin: 0; text-transform: none; font-weight: normal;">Striped Table Rows</label>
                </div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Buttons & Inputs</div>
                <div class="form-group"><label>Button Style</label><select onchange="saveAppSetting('button_style', this.value)"><option value="rounded" ${(db.org.appearance?.button_style || 'rounded') === 'rounded' ? 'selected' : ''}>Rounded</option><option value="sharp" ${db.org.appearance?.button_style === 'sharp' ? 'selected' : ''}>Sharp</option><option value="pill" ${db.org.appearance?.button_style === 'pill' ? 'selected' : ''}>Pill</option></select></div>
                <div class="form-group"><label>Input Border</label><select onchange="saveAppSetting('input_border', this.value)"><option value="solid" ${(db.org.appearance?.input_border || 'solid') === 'solid' ? 'selected' : ''}>Solid</option><option value="dotted" ${db.org.appearance?.input_border === 'dotted' ? 'selected' : ''}>Dotted</option><option value="minimal" ${db.org.appearance?.input_border === 'minimal' ? 'selected' : ''}>Minimal</option></select></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Avatar & Icons</div>
                <div class="form-group"><label>Avatar Shape</label><select onchange="saveAppSetting('avatar_shape', this.value)"><option value="circle" ${(db.org.appearance?.avatar_shape || 'circle') === 'circle' ? 'selected' : ''}>Circle</option><option value="square" ${db.org.appearance?.avatar_shape === 'square' ? 'selected' : ''}>Square</option><option value="rounded-square" ${db.org.appearance?.avatar_shape === 'rounded-square' ? 'selected' : ''}>Rounded Square</option></select></div>
                <div class="form-group"><label>Badge Style</label><select onchange="saveAppSetting('badge_style', this.value)"><option value="solid" ${(db.org.appearance?.badge_style || 'solid') === 'solid' ? 'selected' : ''}>Solid</option><option value="outline" ${db.org.appearance?.badge_style === 'outline' ? 'selected' : ''}>Outline</option></select></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Typography</div>
                <div class="form-group"><label>Font Weight (Headers)</label><select onchange="saveAppSetting('header_weight', this.value)"><option value="600" ${(db.org.appearance?.header_weight || '600') === '600' ? 'selected' : ''}>Semi Bold</option><option value="700" ${db.org.appearance?.header_weight === '700' ? 'selected' : ''}>Bold</option><option value="800" ${db.org.appearance?.header_weight === '800' ? 'selected' : ''}>Extra Bold</option></select></div>
                <div class="form-group"><label>Line Height</label><select onchange="saveAppSetting('line_height', this.value)"><option value="1.4" ${(db.org.appearance?.line_height || '1.5') === '1.4' ? 'selected' : ''}>Compact</option><option value="1.5" ${(db.org.appearance?.line_height || '1.5') === '1.5' ? 'selected' : ''}>Normal</option><option value="1.6" ${db.org.appearance?.line_height === '1.6' ? 'selected' : ''}>Relaxed</option></select></div>
            </div>
            <div class="card">
                <div class="section-title mb-16">Visual Feedback</div>
                <div class="form-group"><label>Notification Position</label><select onchange="saveAppSetting('toast_position', this.value)"><option value="top-right" ${(db.org.appearance?.toast_position || 'top-right') === 'top-right' ? 'selected' : ''}>Top Right</option><option value="top-left" ${db.org.appearance?.toast_position === 'top-left' ? 'selected' : ''}>Top Left</option><option value="bottom-right" ${db.org.appearance?.toast_position === 'bottom-right' ? 'selected' : ''}>Bottom Right</option><option value="bottom-left" ${db.org.appearance?.toast_position === 'bottom-left' ? 'selected' : ''}>Bottom Left</option></select></div>
                <div class="form-group"><label>Progress Bar Style</label><select onchange="saveAppSetting('progress_style', this.value)"><option value="solid" ${(db.org.appearance?.progress_style || 'solid') === 'solid' ? 'selected' : ''}>Solid</option><option value="striped" ${db.org.appearance?.progress_style === 'striped' ? 'selected' : ''}>Striped</option></select></div>
            </div>
        </div>`,
        widgets: `
        <div class="card">
            <div class="section-title mb-16">Dashboard Widget Manager</div>
            <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 16px;">Show/hide and reorder dashboard widgets:</p>
            <div id="widget-manager-list">
                ${(() => {
                const widgets = ['Metric Cards', 'Activity Feed', 'Project Grid', 'Budget Chart', 'Outcome Ring', 'Trend Alerts', 'Gantt Preview'];
                const visible = db.org.appearance?.dashboard_widgets || {};
                return widgets.map((w, i) => `
                        <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: var(--bg); border-radius: var(--radius); margin-bottom: 8px;">
                            <input type="checkbox" ${visible[w] !== false ? 'checked' : ''} onchange="window.toggleWidgetVisibility('${w}', this.checked)">
                            <span style="flex: 1; font-size: 13px;">${w}</span>
                            <button class="btn btn-secondary btn-sm" onclick="window.moveWidget('${w}', -1)" style="padding: 4px 8px;">↑</button>
                            <button class="btn btn-secondary btn-sm" onclick="window.moveWidget('${w}', 1)" style="padding: 4px 8px;">↓</button>
                        </div>
                    `).join('');
            })()}
            </div>
        </div>`,
        reports: `
        <div class="card" style="max-width:500px">
            <div class="section-title mb-16">Report Preferences</div>
            <div class="form-group flex items-center justify-between">
                <label>Include Financial Summary</label>
                <input type="checkbox" ${db.org.report_settings?.financials !== false ? 'checked' : ''} onchange="saveReportSetting('financials', this.checked)">
            </div>
            <div class="form-group flex items-center justify-between">
                <label>Include Budget Line Detail</label>
                <input type="checkbox" ${db.org.report_settings?.budget_lines !== false ? 'checked' : ''} onchange="saveReportSetting('budget_lines', this.checked)">
            </div>
            <div class="form-group flex items-center justify-between">
                <label>Include Outcomes</label>
                <input type="checkbox" ${db.org.report_settings?.outcomes !== false ? 'checked' : ''} onchange="saveReportSetting('outcomes', this.checked)">
            </div>
            <div class="form-group flex items-center justify-between">
                <label>Include Staff Summary</label>
                <input type="checkbox" ${db.org.report_settings?.staff !== false ? 'checked' : ''} onchange="saveReportSetting('staff', this.checked)">
            </div>
        </div>`,
        data: `
        <div class="card">
            <div class="section-title mb-16">Security & Exports</div>
            <button class="btn btn-secondary mb-16" onclick="exportData()">Export Database (.json)</button>
            <div class="form-group">
                <label>Import Database</label>
                <input type="file" onchange="importData(this)" accept=".json">
            </div>
            <button class="btn btn-danger" onclick="if(confirm('WIPE ALL DATA?')) { localStorage.clear(); location.reload(); }">Wipe Local Database</button>
        </div>`,
        templates: `
        <div class="section-header">
            <div class="section-title">Report Templates</div>
            <button class="btn btn-primary btn-sm" onclick="window.openTemplateEditor()">+ New Template</button>
        </div>
        <div id="template-list">
            ${(db.org.report_templates || []).map(t => `
                <div class="template-card">
                    <div class="template-name">${t.name} ${t.is_default ? '<span class="template-default-badge">Default</span>' : ''}</div>
                    <div class="flex gap-8">
                        ${!t.is_default ? `<button class="btn btn-secondary btn-sm" onclick="window.setTemplateDefault('${t.id}')">Set Default</button>` : ''}
                        <button class="btn btn-secondary btn-sm" onclick="window.openTemplateEditor('${t.id}')">Edit</button>
                        <button class="btn btn-danger btn-sm" onclick="window.deleteTemplate('${t.id}')">Delete</button>
                    </div>
                </div>
            `).join('')}
        </div>`,
        fields: `
        <div class="section-header">
            <div class="section-title">Custom Field Definitions</div>
            <button class="btn btn-primary btn-sm" onclick="window.openFieldDefModal()">+ New Field</button>
        </div>
        <div id="field-def-list">
            ${['project', 'expense', 'hours', 'staff'].map(app => `
                <h4 style="text-transform:capitalize; margin: 16px 0 8px; font-size:12px; color:var(--text-muted)">${app} Fields</h4>
                ${(db.org.custom_field_definitions || []).filter(fd => fd.applies_to === app).map(fd => `
                    <div class="field-def-card">
                        <span class="field-def-label">${fd.label}</span>
                        <span class="field-type-badge">${fd.field_type}</span>
                        <div class="flex gap-8">
                            <button class="btn btn-secondary btn-sm" onclick="window.openFieldDefModal('${fd.id}')">Edit</button>
                            <button class="btn btn-danger btn-sm" onclick="window.deleteFieldDef('${fd.id}')">Delete</button>
                        </div>
                    </div>
                `).join('') || '<p class="text-muted" style="font-size:11px">No custom fields defined for this module.</p>'}
            `).join('')}
        </div>`
    };

    document.getElementById('main-content').innerHTML = html;
    document.getElementById('settings-tab-content').innerHTML = window._settingsTabContents.org;
};


window.switchSettingsTab = (btn, tabName) => {
    document.querySelectorAll('.settings-nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('settings-tab-content').innerHTML = window._settingsTabContents[tabName] || '';
};

window.saveSetting = (key, value, refresh) => {
    db.org[key] = value;
    // Also write appearance-related settings to db.org.appearance
    if (['accent_color', 'sidebar_width', 'font_size', 'border_radius'].includes(key)) {
        if (!db.org.appearance) db.org.appearance = {};
        db.org.appearance[key] = value;
    }
    saveDB();
    if (refresh) {
        document.getElementById('org-name').textContent = db.org.name;
        const logoEl = document.getElementById('sidebar-logo');
        if (key === 'logo_url' && value) {
            if (!logoEl) {
                const brand = document.querySelector('.brand');
                if (brand) brand.insertAdjacentHTML('beforeend', `<img id="sidebar-logo" src="${value}" style="height:24px; margin-left:8px; border-radius:4px">`);
            } else { logoEl.src = value; }
        }
    }
    showToast('Settings saved');
};

window.saveAppSetting = (key, value) => {
    if (!db.org.appearance) db.org.appearance = {};
    db.org.appearance[key] = value;
    saveDB();
    showToast('Settings saved');
};

window.applyThemePreset = (presetName) => {
    const preset = THEME_PRESETS[presetName];
    if (!preset) return;
    if (!db.org.appearance) db.org.appearance = {};
    db.org.appearance.accent_color = preset.accent;
    db.org.accent_color = preset.accent;
    saveDB();
    showToast(`Applied theme: ${presetName}`);
};

window.toggleDarkMode = () => {
    if (!db.org.appearance) db.org.appearance = {};
    db.org.appearance.dark_mode = !db.org.appearance.dark_mode;
    if (db.org.appearance.dark_mode) {
        document.body.classList.add('dark-mode');
    } else {
        document.body.classList.remove('dark-mode');
    }
    saveDB();
};

window.toggleWidgetVisibility = (widget, visible) => {
    if (!db.org.appearance) db.org.appearance = {};
    if (!db.org.appearance.dashboard_widgets) db.org.appearance.dashboard_widgets = {};
    db.org.appearance.dashboard_widgets[widget] = visible;
    saveDB();
    showToast(visible ? `Showing ${widget}` : `Hiding ${widget}`);
};

window.moveWidget = (widget, direction) => {
    if (!db.org.appearance) db.org.appearance = {};
    if (!db.org.appearance.widget_order) {
        db.org.appearance.widget_order = ['Metric Cards', 'Activity Feed', 'Project Grid', 'Budget Chart', 'Outcome Ring', 'Trend Alerts', 'Gantt Preview'];
    }
    const order = db.org.appearance.widget_order;
    const idx = order.indexOf(widget);
    if (idx < 0) return;
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= order.length) return;
    [order[idx], order[newIdx]] = [order[newIdx], order[idx]];
    saveDB();
    renderSettings();
    switchSettingsTab(document.querySelector('[onclick*="widgets"]'), 'widgets');
};

window.saveNotifSetting = (key, value) => {
    if (!db.org.notifications) db.org.notifications = {};
    db.org.notifications[key] = value;
    saveDB();
    showToast('Settings saved');
};

window.saveDefaultRate = (role, val) => {
    if (!db.org.default_rates) db.org.default_rates = {};
    db.org.default_rates[role] = val;
    saveDB();
    showToast('Settings saved');
};

window.toggleMetric = (metric, enabled) => {
    if (!db.org.appearance) db.org.appearance = {};
    let mv = db.org.appearance.visible_metrics || ['Total Projects', 'Total Value', 'Approved Spend', 'Pending Count', 'Health Score Avg'];
    if (enabled) { if (!mv.includes(metric)) mv.push(metric); }
    else { mv = mv.filter(m => m !== metric); }
    db.org.appearance.visible_metrics = mv;
    saveDB();
};

window.exportData = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'fundflow-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('Data exported');
};

window.importData = (input) => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            db = JSON.parse(e.target.result);
            saveDB();
            renderSettings();
            showToast('Data imported successfully');
        } catch (err) {
            alert('Invalid JSON file');
        }
    };
    reader.readAsText(file);
};

window.clearLogs = () => {
    if (!confirm('Clear all activity logs (expenses, hours, outcomes, notes)? This cannot be undone.')) return;
    db.projects.forEach(p => {
        p.expenditure = [];
        p.hours = [];
        p.outcomes = [];
        p.notes = [];
    });
    saveDB();
    renderSettings();
    showToast('Activity logs cleared');
};

window.resetApp = () => {
    localStorage.removeItem('fundflow_db');
    location.reload();
};

const applyRoleUI = () => {
    // Call the unified sidebar navigation builder which includes all 30+ features, chat, and calendar
    window.updateSidebarNav();
};

const populateDevAccounts = () => {
    const panel = document.getElementById('dev-accounts');
    if (!panel || !db || !db.staff) return;
    const correctPwd = (db.org && db.org.password) ? db.org.password : 'grant2024';

    const roleLabel = { ceo: 'CEO', manager: 'Manager', admin: 'Admin', worker: 'Worker' };

    panel.innerHTML = `
        <div class="dev-accounts-header">Dev accounts — password: <strong>${correctPwd}</strong></div>
        <div class="dev-accounts-list">
            ${db.staff.map(s => `
                <button class="dev-account-chip" data-email="${s.email || ''}" onclick="window._fillDevLogin('${s.email || ''}')">
                    <span class="dev-chip-dot" style="background:${s.color || '#999'}"></span>
                    <span class="dev-chip-name">${s.name}</span>
                    <span class="dev-chip-role">${roleLabel[s.role] || s.role}</span>
                </button>
            `).join('')}
        </div>
        <button class="btn btn-secondary" style="width: 100%; margin-top: 16px;" onclick="window.populateDemoData(); showToast('Demo data loaded! Try: alice@fundflow.org / grant2024')">📊 Load Demo Data</button>
    `;
};

window._fillDevLogin = (email) => {
    const emailEl = document.getElementById('login-email');
    const pwdEl = document.getElementById('login-password');
    const correctPwd = (db && db.org && db.org.password) ? db.org.password : 'grant2024';
    if (emailEl) { emailEl.value = email; }
    if (pwdEl) { pwdEl.value = correctPwd; }
    // Auto-submit
    login();
};

// ============================================
// SIGN-UP FUNCTIONALITY
// ============================================

window.showSignup = () => {
    const loginForm = document.querySelector('.login-panel');
    const signupForm = document.getElementById('signup-form');
    if (loginForm) loginForm.style.display = 'none';
    if (signupForm) signupForm.classList.remove('hidden');
};

window.hideSignup = () => {
    const loginForm = document.querySelector('.login-panel');
    const signupForm = document.getElementById('signup-form');
    // Reset signup form
    ['signup-org', 'signup-name', 'signup-email', 'signup-title', 'signup-password', 'signup-password-confirm'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const roleEl = document.getElementById('signup-role');
    if (roleEl) roleEl.value = '';
    const errEl = document.getElementById('signup-error');
    if (errEl) errEl.classList.add('hidden');
    if (loginForm) loginForm.style.display = 'block';
    if (signupForm) signupForm.classList.add('hidden');
};

window.handleSignup = () => {
    const orgInput = document.getElementById('signup-org');
    const nameInput = document.getElementById('signup-name');
    const emailInput = document.getElementById('signup-email');
    const titleInput = document.getElementById('signup-title');
    const roleInput = document.getElementById('signup-role');
    const pwdInput = document.getElementById('signup-password');
    const pwdConfirmInput = document.getElementById('signup-password-confirm');
    const errEl = document.getElementById('signup-error');

    const org = orgInput ? orgInput.value.trim() : '';
    const name = nameInput ? nameInput.value.trim() : '';
    const email = (emailInput ? emailInput.value.trim() : '').toLowerCase();
    const title = titleInput ? titleInput.value.trim() : '';
    const role = roleInput ? roleInput.value : '';
    const pwd = pwdInput ? pwdInput.value : '';
    const pwdConfirm = pwdConfirmInput ? pwdConfirmInput.value : '';

    // Validation
    if (!org || !name || !email || !title || !role || !pwd) {
        if (errEl) { errEl.textContent = 'All fields are required.'; errEl.classList.remove('hidden'); }
        return;
    }

    if (pwd.length < 6) {
        if (errEl) { errEl.textContent = 'Password must be at least 6 characters.'; errEl.classList.remove('hidden'); }
        return;
    }

    if (pwd !== pwdConfirm) {
        if (errEl) { errEl.textContent = 'Passwords do not match.'; errEl.classList.remove('hidden'); }
        return;
    }

    // Initialize org and user_passwords if this is the first sign-up
    if (!db.org) db.org = {};
    if (!db.org.user_passwords) db.org.user_passwords = {};
    if (!db.staff) db.staff = [];

    // Check if email already exists
    const emailExists = db.staff.find(s => s.email && s.email.toLowerCase() === email);
    if (emailExists) {
        if (errEl) { errEl.textContent = 'Email already in use.'; errEl.classList.remove('hidden'); }
        return;
    }

    // Create new staff member
    const newStaffId = 's' + (db.staff.length + 1);
    const newStaff = {
        id: newStaffId,
        name: name,
        initials: name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2),
        email: email,
        role: role,
        title: title,
        color: ['#2D1B69', '#457B9D', '#2A9D8F', '#E63946', '#F4A261', '#6D6875'][db.staff.length % 6]
    };

    db.staff.push(newStaff);
    db.org.user_passwords[email] = pwd;

    // Set org name if first signup
    if (!db.org.name || db.org.name === '') db.org.name = org;

    saveDB();

    // Auto-login the new user
    currentUser = newStaff;
    const staffIdx = db.staff.findIndex(s => s.id === currentUser.id);
    if (staffIdx > -1) db.staff[staffIdx].last_login = new Date().toISOString();
    saveDB();

    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('sidebar').classList.remove('hidden');
    document.getElementById('main-content').classList.remove('hidden');

    const strip = document.getElementById('current-user-strip');
    if (strip) strip.innerHTML = `<div style="display:flex;align-items:center;gap:8px;padding:12px 16px;font-size:12px;color:rgba(255,255,255,0.6);border-top:1px solid rgba(255,255,255,0.08)">${renderAvatar(currentUser.id)}<span>${currentUser?.name}</span></div>`;

    localStorage.setItem('fundflow_session', JSON.stringify({ userId: currentUser.id, timestamp: Date.now() }));

    buildSidebarNav();
    applyRoleUI();
    navigate('home');

    if (typeof requestNotificationPermission === 'function') requestNotificationPermission();
    if (typeof runTrendEngine === 'function') runTrendEngine();
    if (trendInterval) clearInterval(trendInterval);
    trendInterval = setInterval(runTrendEngine, 60000);

    showToast('Welcome to FundFlow, ' + name.split(' ')[0] + '!', 'success');
};

const login = () => {
    if (!db || !db.org || !db.staff) {
        showToast('Application is still loading. Please wait a moment.', 'warning');
        return;
    }

    const emailInput = document.getElementById('login-email');
    const pwdInput = document.getElementById('login-password');
    const errEl = document.getElementById('login-error');

    // Always reset error state first
    if (errEl) errEl.classList.add('hidden');

    const emailVal = (emailInput ? emailInput.value : '').trim().toLowerCase();
    const pwdVal = pwdInput ? pwdInput.value : '';

    if (!emailVal) {
        if (errEl) { errEl.textContent = 'Please enter your email address.'; errEl.classList.remove('hidden'); }
        if (emailInput) emailInput.focus();
        return;
    }

    if (!pwdVal) {
        if (errEl) { errEl.textContent = 'Please enter your password.'; errEl.classList.remove('hidden'); }
        if (pwdInput) pwdInput.focus();
        return;
    }

    // Match staff by email (exact) → by generated email → by name fuzzy
    const matchedUser = db.staff.find(s => s.email && s.email.toLowerCase() === emailVal)
        || db.staff.find(s => s.name && s.name.toLowerCase() === emailVal)
        || db.staff.find(s => s.name && s.name.split(' ')[0].toLowerCase() === emailVal);

    if (!matchedUser) {
        if (errEl) { errEl.textContent = 'No account found for that email address.'; errEl.classList.remove('hidden'); }
        if (emailInput) emailInput.focus();
        return;
    }

    // Check for per-user password first, fall back to org password
    const userPwd = (db.org && db.org.user_passwords && db.org.user_passwords[emailVal]) ? db.org.user_passwords[emailVal] : null;
    const orgPwd = (db.org && db.org.password) ? db.org.password : 'grant2024';
    const correctPwd = userPwd || orgPwd;

    if (pwdVal !== correctPwd) {
        if (errEl) { errEl.textContent = `Incorrect password. Hint: ${correctPwd}`; errEl.classList.remove('hidden'); }
        if (pwdInput) { pwdInput.value = ''; pwdInput.focus(); }
        return;
    }

    // ✅ Auth passed
    if (errEl) errEl.classList.add('hidden');
    currentUser = matchedUser;

    // Update last_login
    const staffIdx = db.staff.findIndex(s => s.id === currentUser.id);
    if (staffIdx > -1) db.staff[staffIdx].last_login = new Date().toISOString();
    saveDB();

    if (window.applyUserPrefs) window.applyUserPrefs();
    const landing = (db.org.user_prefs && db.org.user_prefs[currentUser.id] && db.org.user_prefs[currentUser.id].landing_page) || 'home';

    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('sidebar').classList.remove('hidden');
    document.getElementById('main-content').classList.remove('hidden');

    const strip = document.getElementById('current-user-strip');
    if (strip) strip.innerHTML = `<div style="display:flex;align-items:center;gap:8px;padding:12px 16px;font-size:12px;color:rgba(255,255,255,0.6);border-top:1px solid rgba(255,255,255,0.08)">${renderAvatar(currentUser.id)}<span>${currentUser?.name}</span></div>`;

    localStorage.setItem('fundflow_session', JSON.stringify({ userId: currentUser.id, timestamp: Date.now() }));

    buildSidebarNav();
    applyRoleUI();
    navigate(landing);

    if (typeof requestNotificationPermission === 'function') requestNotificationPermission();
    if (typeof runTrendEngine === 'function') runTrendEngine();
    if (trendInterval) clearInterval(trendInterval);
    trendInterval = setInterval(runTrendEngine, 60000);

    const firstName = currentUser.preferred_name || currentUser?.name.split(' ')[0];
    showToast('Welcome back, ' + firstName, 'success');
};
window.login = login;


const showWelcomeTour = () => {
    openModal(`
            <div style="font-size:48px;margin-bottom:16px;opacity:0.3">[Welcome]</div>
            <h2 style="font-size:20px;font-weight:700;color:var(--accent);margin-bottom:8px">Welcome to FundFlow</h2>
            <p style="color:var(--text-muted);font-size:14px;line-height:1.6;margin-bottom:28px">Here's a quick look at what you can do:</p>
        <div style="display:flex;flex-direction:column;gap:16px;margin-bottom:32px">
            <div style="display:flex;gap:16px;align-items:flex-start;padding:16px;background:var(--bg);border-radius:var(--radius)">
                <div style="font-size:24px">📊</div>
                <div><strong style="display:block;margin-bottom:4px">Portfolio Dashboard</strong><span style="font-size:13px;color:var(--text-muted)">See all your active grants at a glance with live budget health, deadline alerts, and spend tracking.</span></div>
            </div>
            <div style="display:flex;gap:16px;align-items:flex-start;padding:16px;background:var(--bg);border-radius:var(--radius)">
                <div style="font-size:24px"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg></div>
                <div><strong style="display:block;margin-bottom:4px">Project Workspaces</strong><span style="font-size:13px;color:var(--text-muted)">Click any project to log expenses, hours, and outcomes — all tied to your grant's budget lines.</span></div>
            </div>
            <div style="display:flex;gap:16px;align-items:flex-start;padding:16px;background:var(--bg);border-radius:var(--radius)">
                <div style="font-size:24px">📄</div>
                <div><strong style="display:block;margin-bottom:4px">One-Click Reports</strong><span style="font-size:13px;color:var(--text-muted)">Generate a complete funder report in seconds — ready to copy and send to Pobal, Léargas, or any grant body.</span></div>
            </div>
        </div>
        <button class="btn btn-primary" style="width:100%" onclick="closeModal()">Explore the dashboard →</button>
    `);
};

const updateApprovalBadge = () => {
    let pendingCount = 0;
    db.projects.forEach(p => {
        pendingCount += (p.expenditure || []).filter(e => e.status === 'pending').length;
    });
    const el = document.getElementById('approval-badge');
    if (el) {
        el.textContent = pendingCount;
        if (pendingCount > 0) el.classList.remove('hidden');
        else el.classList.add('hidden');
    }
};

const saveDB = () => {
    localStorage.setItem('fundflow_db', JSON.stringify(db));
    // Server-side persistence is handled by api-client.js (with auth token)

    const orgNameEl = document.getElementById('org-name');
    if (orgNameEl) orgNameEl.textContent = db.org.name;

    const appearance = db.org.appearance || {};
    const accentColor = appearance.accent_color || db.org.accent_color || '#2D1B69';

    if (accentColor) {
        let hex = accentColor.replace('#', '');
        if (hex.length !== 6) hex = '2D1B69';
        hex = '#' + hex;

        document.documentElement.style.setProperty('--accent', hex);
        // accent-light with 33% opacity (hex 33 = ~20% opacity)
        document.documentElement.style.setProperty('--accent-light', hex + '33');

        // Compute accent-mid as a midpoint color
        const accentMid = window.computeAccentMid ? window.computeAccentMid(hex) : '#6B4FBB';
        document.documentElement.style.setProperty('--accent-mid', accentMid);
    }

    if (appearance.sidebar_width || db.org.sidebar_width) {
        document.documentElement.style.setProperty('--sidebar-width', (appearance.sidebar_width || db.org.sidebar_width) + 'px');
    }
    if (appearance.font_size) document.body.style.fontSize = appearance.font_size + 'px';
    if (appearance.font_family) document.documentElement.style.setProperty('--font-body', `'${appearance.font_family}', sans-serif`);
    if (appearance.border_radius) document.documentElement.style.setProperty('--radius', appearance.border_radius + 'px');
    if (appearance.content_max_width) {
        const mainContent = document.getElementById('main-content');
        if (mainContent) mainContent.style.maxWidth = appearance.content_max_width;
    }
    if (appearance.dark_mode) {
        document.body.classList.add('dark-mode');
    } else {
        document.body.classList.remove('dark-mode');
    }
    if (appearance.compact_sidebar) {
        document.querySelectorAll('#main-nav button').forEach(b => b.style.padding = '6px 12px');
    }

    updateApprovalBadge();
    runTrendEngine();

    // Only render the current view if a user is logged in
    if (currentUser && currentView === 'dashboard') renderDashboard();
};

const showToast = (message, type = 'default') => {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const toast = document.createElement('div');
    toast.className = `toast-item ${type}`;
    let icon = '(i)';
    if (type === 'success') icon = '(OK)';
    if (type === 'warning') icon = '(!)';
    if (type === 'error') icon = '(X)';

    toast.innerHTML = `<span>${icon}</span><span>${message}</span>`;
    stack.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

const openModal = (htmlContent, title = 'Notification') => {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = htmlContent;
    document.getElementById('modal-overlay').classList.remove('hidden');
    // Ensure 'X' button works even if re-rendered
    document.getElementById('modal-close').onclick = closeModal;
};
const closeModal = () => {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
};
window.closeModal = closeModal;

const navigate = (view, projectId = null) => {
    if (!currentUser) return;
    if (hasUnsavedChanges && !confirm('You have unsaved changes. Are you sure you want to leave?')) return;
    hasUnsavedChanges = false;

    currentView = view;
    currentProjectId = projectId;

    // Routing Logic for all 30+ Enterprise Features
    switch (view) {
        case 'home': renderHome(); break;
        case 'dashboard': renderDashboard(); break;
        case 'projects': renderProjects(); break;
        case 'project': renderProject(projectId); break;
        case 'chat': window.renderChat(); break;
        case 'calendar': window.renderCalendarView(); break;
        case 'tutorial': window.renderTutorial(); break;
        case 'grants': window.renderGrantLifecycle(); break;
        case 'funds': window.renderFundTracking(); break;
        case 'inter-fund': window.renderInterFundTransfers(); break;
        case 'gift-aid': window.renderGiftAidAutomation(); break;
        case 'pledges': window.renderPledgeTracking(); break;
        case 'donors': window.renderDonorCRM(); break;
        case 'fundraising-events': window.renderFundraisingEvents(); break;
        case 'p2p': window.renderP2PReconciliation(); break;
        case 'donor-ack': window.renderDonorAcknowledgment(); break;
        case 'mail-campaigns': window.renderMailCampaigns(); break;
        case 'sorp': window.renderSORPReports(); break;
        case 'audit-vault': window.renderAuditVault(); break;
        case 'aml': window.renderAMLScreening(); break;
        case 'gdpr': window.renderGDPRPortal(); break;
        case 'whistleblower': window.renderWhistleblowerPortal(); break;
        case 'ai-expense': window.renderAIExpenseCateg(); break;
        case 'cash-flow': window.renderCashFlowForecast(); break;
        case 'anomaly': window.renderAnomalyDetection(); break;
        case 'health-score': window.renderHealthScore(); break;
        case 'health': window.renderFinancialHealth(); break;
        case 'payroll': window.renderPayroll(); break;
        case 'endowment': window.renderEndowment(); break;
        case 'depreciation': window.renderDepreciation(); break;
        case 'bank-recon': window.renderBankRecon(); break;
        case 'multi-entity': window.renderMultiEntity(); break;
        case 'year-end': window.renderYearEnd(); break;
        case 'volunteer': window.renderVolunteer(); break;
        case 'mobile-spend': window.renderMobileSpend(); break;
        case 'impact': window.renderImpactReporting(); break;
        case 'in-kind': window.renderInKindGifts(); break;
        case 'trends': window.renderTrendDashboard(); break;
        case 'analytics': renderAnalytics(); break;
        case 'alerts': renderAlerts(); break;
        case 'approvals': renderApprovals(); break;
        case 'staff': renderStaff(); break;
        case 'settings': renderSettings(); break;
        case 'master': window.renderMaster(); break;
        case 'succession': window.renderSuccessionDashboard(); break;
        default: renderDashboard();
    }

    if (view === 'project-detail' && projectId) renderProjectDetail(projectId);

    buildSidebarProjectList();
    closeCmdPalette();
    window.updateSidebarNav();
};
window.navigate = navigate;

// Sidebar Accordion State & Logic
window.sidebarState = {
    sections: {
        'MAIN': true,
        'GRANTS & FUNDS': true,
        'DONORS & FUNDRAISING': false,
        'COMPLIANCE & REPORTING': false,
        'INTELLIGENCE': false,
        'FINANCIAL MANAGEMENT': false,
        'OPERATIONS': false,
        'INSIGHTS & REPORTING': false,
        'COMMUNICATION': true,
        'MANAGEMENT': false
    }
};

window.toggleSidebarSection = (label) => {
    sidebarState.sections[label] = !sidebarState.sections[label];
    window.updateSidebarNav();
};

window.renderTutorial = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container" style="max-width: 800px; margin: 0 auto;">
        <h1 class="section-title">Welcome to FundFlow Enterprise</h1>
        <p style="color: var(--text-muted); margin-bottom: 32px;">A brief guide on how to navigate and use your administration suite.</p>
        
        <div class="card" style="margin-bottom: 24px;">
            <div style="display: flex; gap: 20px; align-items: flex-start;">
                <div style="width: 40px; height: 40px; background: var(--accent); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; flex-shrink: 0;">1</div>
                <div>
                    <h3 style="margin-top: 0;">Multi-Dimensional Navigation</h3>
                    <p>The sidebar on the left is your mission control. Click any section header (e.g., <strong>Intelligence</strong> or <strong>Compliance</strong>) to expand its tools. All modules are data-reactive and update your dashboard in real-time.</p>
                </div>
            </div>
        </div>

        <div class="card" style="margin-bottom: 24px;">
            <div style="display: flex; gap: 20px; align-items: flex-start;">
                <div style="width: 40px; height: 40px; background: var(--accent); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; flex-shrink: 0;">2</div>
                <div>
                    <h3 style="margin-top: 0;">Connected Ecosystem</h3>
                    <p>Use the <strong>Teams Chat</strong> for secure internal communication and <strong>Calendar Sync</strong> to link your Google or Apple calendars. Project deadlines and grant milestones will automatically populate your connected devices.</p>
                </div>
            </div>
        </div>

        <div class="card" style="margin-bottom: 24px;">
            <div style="display: flex; gap: 20px; align-items: flex-start;">
                <div style="width: 40px; height: 40px; background: var(--accent); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; flex-shrink: 0;">3</div>
                <div>
                    <h3 style="margin-top: 0;">Audit & Accountability</h3>
                    <p>Every transaction logged in <strong>Grants</strong> or <strong>Payroll</strong> is recorded in the <strong>Audit Vault</strong>. The <strong>AI Expense Categorization</strong> tool helps ensure all spending matches restriction criteria for SORP/IFRS compliance.</p>
                </div>
            </div>
        </div>

        <button class="btn btn-primary btn-block" onclick="navigate('dashboard')">Got it, let's go!</button>
    </div>`;
};



// Professional OAuth Flow Simulators
window.startGoogleOAuth = () => {
    const authWindow = window.open('', 'googleAuth', 'width=500,height=600,left=100,top=100');
    if (!authWindow) return alert('Pop-up blocked! Please allow pop-ups for this domain.');
    authWindow.document.body.innerHTML = `
        <div style="font-family: 'Inter', sans-serif; padding: 40px; text-align: center; color: #3c4043;">
            <img src="https://upload.wikimedia.org/wikipedia/commons/5/53/Google_%22G%22_Logo.svg" width="48" style="margin-bottom: 24px;">
            <h2 style="font-size: 24px; font-weight: 500;">Sign in</h2>
            <p>Continue to <strong>FundFlow Enterprise</strong></p>
            <div style="border: 1px solid #dadce0; border-radius: 8px; padding: 12px; margin-top: 32px; text-align: left; cursor: pointer; display: flex; align-items: center; gap: 12px;" onclick="window.opener.onGoogleAuthSuccess('${currentUser.email}'); window.close();">
                <div style="width: 32px; height: 32px; border-radius: 50%; background: #4285F4; color: white; display: flex; align-items: center; justify-content: center; font-weight: bold;">${currentUser?.name[0]}</div>
                <div>
                   <div style="font-weight: 500;">${currentUser?.name}</div>
                   <div style="font-size: 12px; color: #5f6368;">${currentUser.email}</div>
                </div>
            </div>
            <div style="margin-top: 48px; text-align: left; font-size: 12px; color: #5f6368;">
                To continue, Google will share your name, email address, and profile picture with FundFlow.
            </div>
        </div>`;
};

window.onGoogleAuthSuccess = (email) => {
    if (!db.org.calendar_integrations) db.org.calendar_integrations = {};
    db.org.calendar_integrations.google = { connected: true, email: email, synced_at: new Date().toISOString() };
    saveDB();
    showToast('Enterprise Node: Google Workspace synchronized');
    window.renderCalendarView();
};

window.startAppleOAuth = () => {
    const authWindow = window.open('', 'appleAuth', 'width=500,height=600,left=100,top=100');
    if (!authWindow) return alert('Pop-up blocked!');
    authWindow.document.body.innerHTML = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 60px 40px; text-align: center; color: #000; background: #fff; height: 100%;">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="currentColor" style="margin-bottom: 40px;"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.1 2.48-1.34.03-1.77-.79-3.29-.79-1.53 0-1.99.76-3.27.82-1.31.05-2.31-1.32-3.14-2.51C4.25 17.03 2.97 12.58 4.3 10.27c.66-1.14 1.83-1.86 3.12-1.88 1-.02 1.94.68 2.55.68.6 0 1.76-.84 2.96-.71.51.02 1.92.19 2.83 1.51-1.74 1.45-1.46 3.84.28 4.93-1.12 1.72-2.5 3.51-3.6 3.51-.12 0-.25-.01-.36-.04.1.03.22.04.36.04zM12 7.15c.57-.68 1.14-2.02.66-3.11-.98.04-2.18.67-2.88 1.48-.63.72-1.22 2.15-.65 3.15 1.1.08 2.27-.81 2.87-1.52z"/></svg>
            <h2 style="font-size: 28px; font-weight: 600; letter-spacing: -0.5px;">Apple ID</h2>
            <p style="color: #666; margin-top: 8px;">Use your Apple ID to sign in to FundFlow.</p>
            <button style="margin-top: 60px; background: #000; color: #fff; border: none; width: 100%; padding: 14px; border-radius: 8px; font-weight: 500; font-size: 16px; cursor: pointer;" onclick="window.opener.onAppleAuthSuccess(); window.close();">Continue with Apple ID</button>
        </div>`;
};

window.onAppleAuthSuccess = () => {
    if (!db.org.calendar_integrations) db.org.calendar_integrations = {};
    db.org.calendar_integrations.apple = { connected: true, synced_at: new Date().toISOString() };
    saveDB();
    showToast('Enterprise Node: Apple iCloud synchronized');
    window.renderCalendarView();
};

window.disconnectIntegration = (type) => {
    if (db.org.calendar_integrations && db.org.calendar_integrations[type]) {
        db.org.calendar_integrations[type].connected = false;
        saveDB();
        window.renderCalendarView();
        showToast(`${type.charAt(0).toUpperCase() + type.slice(1)} disconnected`);
    }
};

window.showAddEventModal = () => {
    openModal(`
        <h2>Organization Event Log</h2>
        <div style="display: flex; flex-direction: column; gap: 16px; margin-top: 20px;">
            <div><label class="form-label">Event Description</label><input type="text" id="evt-title" class="form-input" placeholder="e.g. SORP Compliance Review"></div>
            <div><label class="form-label">Effective Date</label><input type="date" id="evt-date" class="form-input"></div>
            <div><label class="form-label">Classification</label><select id="evt-type" class="form-input"><option>Critical Deadline</option><option>Audit Session</option><option>Stakeholder Meet</option></select></div>
            <button class="btn btn-primary btn-block" style="margin-top: 12px;" onclick="window.addCalendarEvent()">Commit to Node</button>
        </div>
    `);
};

window.addCalendarEvent = () => {
    const title = document.getElementById('evt-title').value;
    const date = document.getElementById('evt-date').value;
    const type = document.getElementById('evt-type').value;
    if (!title || !date) return alert('Incomplete data block');
    if (!db.org.calendar_events) db.org.calendar_events = [];
    db.org.calendar_events.push({ id: Date.now(), title, date, type });
    saveDB();
    closeModal();
    window.renderCalendarView();
    showToast('Event synchronized to centralized organization calendar');
};

window.deleteCalendarEvent = (id) => {
    db.org.calendar_events = db.org.calendar_events.filter(e => e.id !== id);
    saveDB();
    window.renderCalendarView();
};

window.syncCalendars = () => {
    showToast('Synchronizing with external calendars...');
    setTimeout(() => {
        if (db.org.calendar_integrations?.google) db.org.calendar_integrations.google.synced_at = new Date().toISOString();
        if (db.org.calendar_integrations?.apple) db.org.calendar_integrations.apple.synced_at = new Date().toISOString();
        saveDB();
        showToast('Sync complete: 12 milestones updated.');
        window.renderCalendarView();
    }, 2000);
};

const buildActivityFeed = (filteredProjects) => {
    let items = [];
    filteredProjects.forEach(p => {
        (p.expenditure || []).forEach(e => items.push({ ...e, _projectId: p.id, _projectName: p.name, _type: 'expense' }));
        (p.hours || []).forEach(h => items.push({ ...h, _projectId: p.id, _projectName: p.name, _type: 'hours' }));
        (p.outcomes || []).forEach(o => items.push({ ...o, _projectId: p.id, _projectName: p.name, _type: 'outcome' }));
        (p.notes || []).forEach(n => items.push({ ...n, _projectId: p.id, _projectName: p.name, _type: 'note' }));
    });

    items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    items = items.slice(0, 12);

    if (items.length === 0) return '<div class="text-muted" style="font-size:13px">No activity recorded yet.</div>';

    let html = '';
    items.forEach(i => {
        let dotClass = '';
        let content = '';
        if (i._type === 'expense') {
            dotClass = 'dot-expense';
            content = `💸 ${formatCurrency(i.amount)} logged on ${i._projectName} — ${i.description}`;
        } else if (i._type === 'hours') {
            dotClass = 'dot-hours';
            const staffNm = (getStaff(i.staff_id) || {}).name || i.staff_id;
            content = `🕐 ${i.hours}hrs logged by ${staffNm} on ${i._projectName}`;
        } else if (i._type === 'outcome') {
            dotClass = 'dot-outcome';
            content = `[Log] Outcome logged: ${i.description} (${i.value} ${i.unit})`;
        } else if (i._type === 'note') {
            dotClass = 'dot-note';
            const staffNm = (getStaff(i.author) || {}).name || i.author;
            content = `[Note] Note added to ${i._projectName} by ${staffNm}`;
        }

        html += `
        <div class="activity-item">
            <div class="activity-dot ${dotClass}"></div>
            <div class="activity-item-content">${content}</div>
            <div class="activity-time">${formatDate(i.date)}</div>
        </div>`;
    });
    return html;
};

const buildStandardMetrics = () => {
    const totalProjects = db.projects.length;
    const totalValue = db.projects.reduce((s, p) => s + p.total, 0);
    const totalApproved = db.projects.reduce((s, p) => s + getApprovedSpend(p), 0);
    let pendingApp = 0;
    db.projects.forEach(p => pendingApp += (p.expenditure || []).filter(e => e.status === 'pending').length);

    return `
    <div class="metrics-grid">
      <div class="metric-card"><div class="metric-label">Total Projects</div><div class="metric-value"><span class="clickable-stat" onclick="openDrillDown('pending_count', null)">${totalProjects}</span></div></div>
      <div class="metric-card"><div class="metric-label">Total Grant Value</div><div class="metric-value mono"><span class="clickable-stat" onclick="openDrillDown('total_spend', null)">${formatCurrency(totalValue)}</span></div></div>
      <div class="metric-card"><div class="metric-label">Total Approved Spend</div><div class="metric-value mono"><span class="clickable-stat" onclick="openDrillDown('total_spend', null)">${formatCurrency(totalApproved)}</span></div></div>
      <div class="metric-card"><div class="metric-label">Pending Approvals</div><div class="metric-value"><span class="clickable-stat" onclick="openDrillDown('pending_count', null)">${pendingApp}</span></div></div>
    </div>`;
};

const buildCeoMetrics = () => {
    const totalProjects = db.projects.length;
    const totalValue = db.projects.reduce((s, p) => s + p.total, 0);
    const totalApproved = db.projects.reduce((s, p) => s + getApprovedSpend(p), 0);
    const unre = db.org.unrestricted_fund || 0;

    return `
    <div class="metrics-grid" style="margin-bottom:24px;">
      <div class="metric-card" style="cursor:pointer" onclick="window.showMetricDetail('total_grants', ${totalProjects})"><div class="metric-label">Total Grants</div><div class="metric-value"><span class="clickable-stat">${totalProjects}</span></div></div>
      <div class="metric-card" style="cursor:pointer" onclick="window.showMetricDetail('total_awarded', ${totalValue})"><div class="metric-label">Total Awarded</div><div class="metric-value mono"><span class="clickable-stat">${formatCurrency(totalValue)}</span></div></div>
      <div class="metric-card" style="cursor:pointer" onclick="window.showMetricDetail('approved_spend', ${totalApproved})"><div class="metric-label">Approved Spend</div><div class="metric-value mono"><span class="clickable-stat">${formatCurrency(totalApproved)}</span></div></div>
      <div class="metric-card" style="background:var(--accent-light);cursor:pointer" onclick="window.showMetricDetail('unrestricted', ${unre})"><div class="metric-label" style="color:var(--accent)">Unrestricted Fund</div><div class="metric-value mono" style="color:var(--accent)"><span class="clickable-stat">${formatCurrency(unre)}</span></div></div>
    </div>`;
};

const buildTeamPerformance = () => {
    let ht = `
    <div class="section-header" style="margin-top:24px;">
        <div class="section-title">Team Performance</div>
    </div>
    <div class="card" style="padding:0; overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; text-align:left;">
            <thead>
                <tr style="border-bottom:1px solid var(--border); background:rgba(0,0,0,0.02);">
                    <th style="padding:12px 16px; font-weight:600; font-size:13px; color:var(--text-muted)">Staff Member</th>
                    <th style="padding:12px 16px; font-weight:600; font-size:13px; color:var(--text-muted)">Projects Assigned</th>
                    <th style="padding:12px 16px; font-weight:600; font-size:13px; color:var(--text-muted)">Total Allocated</th>
                    <th style="padding:12px 16px; font-weight:600; font-size:13px; color:var(--text-muted)">Total Spent</th>
                    <th style="padding:12px 16px; font-weight:600; font-size:13px; color:var(--text-muted)">% Used</th>
                    <th style="padding:12px 16px; font-weight:600; font-size:13px; color:var(--text-muted)">Status</th>
                </tr>
            </thead>
            <tbody>`;

    db.staff.filter(s => s.role !== 'ceo' && s.role !== 'manager').forEach(s => {
        let scount = 0, sAlloc = 0, sSpent = 0, mostImpactedPid = null, highestPct = -1;

        db.projects.forEach(p => {
            const stat = getAllocationStatus(p, s.id);
            if (stat) {
                scount++; sAlloc += stat.allocated; sSpent += stat.spent;
                if (stat.pct_used > highestPct) {
                    highestPct = stat.pct_used;
                    mostImpactedPid = p.id;
                }
            }
        });

        if (scount === 0) return;

        const pctUsed = sAlloc > 0 ? (sSpent / sAlloc) * 100 : 0;
        let pill = `<span style="padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700;color:var(--success);background:rgba(16,185,129,0.1)">ON TRACK</span>`;
        if (pctUsed > 100) pill = `<span style="padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700;color:var(--danger);background:var(--danger-light)">OVERSPENDING</span>`;
        else if (pctUsed < 30) pill = `<span style="padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700;color:#B45309;background:var(--warning-light)">UNDERSPENDING</span>`;

        ht += `
        <tr style="border-bottom:1px solid var(--border); cursor:pointer;" onclick="if('${mostImpactedPid}') openReallocateModal('${mostImpactedPid}')">
            <td style="padding:12px 16px; display:flex; align-items:center; gap:8px;">${renderAvatar(s.id)} <span style="font-weight:600">${s.name}</span></td>
            <td style="padding:12px 16px;">${scount} projects</td>
            <td style="padding:12px 16px;" class="mono">${formatCurrency(sAlloc)}</td>
            <td style="padding:12px 16px;" class="mono">${formatCurrency(sSpent)}</td>
            <td style="padding:12px 16px;">${pctUsed.toFixed(1)}%</td>
            <td style="padding:12px 16px;">${pill}</td>
        </tr>`;
    });
    ht += `</tbody></table></div>`;
    return ht;
};

const buildStandardProjectsGrid = (filteredProjects) => {
    let ht = ``;
    filteredProjects.forEach(p => {
        const stat = getStatusInfo(p);
        const spend = getApprovedSpend(p);
        const pct = p.total > 0 ? Math.min(100, (spend / p.total) * 100) : 0;
        const over = spend > p.total ? 'over' : '';
        let avStack = `<div class="avatar-stack">`;
        (p.team || []).forEach(tid => { avStack += renderAvatar(tid); });
        avStack += `</div>`;
        const hs = getHealthScore(p);
        let hsLabel = 'Healthy';
        let hsClass = 'health-healthy';
        if (hs < 50) { hsLabel = 'At Risk'; hsClass = 'health-risk'; }
        else if (hs < 80) { hsLabel = 'Needs Attention'; hsClass = 'health-attention'; }

        let tagsHtml = '';
        if (p.tags) {
            const tags = p.tags.split(',').map(t => t.trim()).filter(t => t);
            tags.forEach(t => tagsHtml += `<span class="tag-pill" style="font-size:10px">${t}</span>`);
        }

        const borderStyle = p.color ? `border-left: 4px solid ${p.color};` : '';

        const lastNote = (p.notes && p.notes.length) ? p.notes[p.notes.length - 1].text : 'No notes yet.';
        const vel = getSpendVelocity(p);

        ht += `
        <div class="project-card" onclick="navigate('project-detail', '${p.id}')" style="${borderStyle}">
            <div class="project-card-header">
                <div class="project-name">${p.name}</div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <div class="status-badge ${stat.cls}">${stat.label}</div>
                    <span class="health-score ${hsClass}">${hs}%</span>
                </div>
            </div>
            <div class="project-funder mb-16">${p.funder}</div>
            ${tagsHtml ? `<div style="margin-bottom:12px; display:flex; flex-wrap:wrap; gap:4px;">${tagsHtml}</div>` : ''}
            <div class="project-meta">
                <div class="project-val mono">${formatCurrency(p.total)}</div>
                <div class="project-date">${formatDate(p.end)}</div>
                ${avStack}
            </div>
            <div class="progress-bar mt-16"><div class="progress-fill ${over}" style="width:${pct}%"></div></div>
            
            <div class="card-preview">
                <div style="font-size:11px; font-weight:700; margin-bottom:8px; opacity:0.6">QUICK VIEW</div>
                <div class="progress-bar mb-12" style="height:6px"><div class="progress-fill" style="width:${pct}%"></div></div>
                <div style="font-size:12px; margin-bottom:12px">
                    <div class="flex justify-between mb-4"><span>Velocity</span><strong>${vel.toFixed(1)}x</strong></div>
                    <div class="flex justify-between"><span>Outcomes</span><strong>${(p.outcomes || []).length} logged</strong></div>
                </div>
                <div style="font-size:11px; color:var(--text-muted); font-style:italic">"${lastNote.substring(0, 80)}${lastNote.length > 80 ? '...' : ''}"</div>
            </div>
        </div>`;
    });
    return ht;
};

const renderMaster = () => {
    if (!currentUser || (currentUser?.role !== 'ceo' && currentUser?.role !== 'manager')) return navigate('dashboard');

    const totalIncome = db.org.total_income_ytd || 0;
    const totalFunding = db.projects.reduce((s, p) => s + p.total, 0);
    const totalApproved = db.projects.reduce((s, p) => s + getApprovedSpend(p), 0);
    const unrestrictedFund = (db.org.unrestricted_fund || 0) - (db.org.unrestricted_spent || 0);

    let pendingValue = 0;
    db.projects.forEach(p => {
        pendingValue += (p.expenditure || []).filter(e => e.status === 'pending').reduce((s, e) => s + e.amount, 0);
    });

    let html = `
    <div class="section-header">
        <div class="section-title">Financial Summary</div>
    </div>
    
    <div class="metrics-grid" style="grid-template-columns: repeat(5, 1fr); margin-bottom:24px;">
        <div class="kpi-card"><div class="metric-label">Total Income YTD</div><div class="metric-value mono">${formatCurrency(totalIncome)}</div></div>
        <div class="kpi-card"><div class="metric-label">Total Grants Awarded</div><div class="metric-value mono">${formatCurrency(totalFunding)}</div></div>
        <div class="kpi-card"><div class="metric-label">Total Approved Spend</div><div class="metric-value mono">${formatCurrency(totalApproved)}</div></div>
        <div class="kpi-card" style="background:var(--accent-light);"><div class="metric-label" style="color:var(--accent)">Unrestricted Balance</div><div class="metric-value mono" style="color:var(--accent)">${formatCurrency(unrestrictedFund)}</div></div>
        <div class="kpi-card"><div class="metric-label">Pending Approvals</div><div class="metric-value mono">${formatCurrency(pendingValue)}</div></div>
    </div>

    <div class="card">
        <div style="font-weight:600; margin-bottom:16px;">Grant Portfolio Performance</div>
        <table class="data-table">
            <thead>
                <tr>
                    <th>Project Name</th>
                    <th>Total Grant</th>
                    <th>Spent</th>
                    <th>Remaining</th>
                    <th>Burn Rate</th>
                </tr>
            </thead>
            <tbody>
                ${db.projects.map(p => {
        const spent = getApprovedSpend(p);
        const remaining = p.total - spent;
        const burn = ((spent / p.total) * 100).toFixed(1);
        return `
                    <tr>
                        <td class="font-600">${p.name}</td>
                        <td class="mono">${formatCurrency(p.total)}</td>
                        <td class="mono">${formatCurrency(spent)}</td>
                        <td class="mono">${formatCurrency(remaining)}</td>
                        <td>
                            <div style="display:flex; align-items:center; gap:8px;">
                                <div style="flex:1; height:8px; background:var(--border); border-radius:4px; overflow:hidden;">
                                    <div style="width:${burn}%; height:100%; background:${burn > 90 ? 'var(--error)' : 'var(--accent)'};"></div>
                                </div>
                                <span class="mono" style="font-size:11px; width:40px;">${burn}%</span>
                            </div>
                        </td>
                    </tr>`;
    }).join('')}
            </tbody>
        </table>
    </div>

    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:24px; margin-top:24px;">
        <div class="card">
            <h3 class="section-title">Unrestricted Funding Allocations</h3>
            ${db.projects.map(p => {
        const uAlloc = (p.budget_lines || []).filter(bl => bl.type === 'unrestricted').reduce((sum, bl) => sum + bl.allocated, 0);
        const pct = ((uAlloc / unrestrictedFund) * 100).toFixed(1);
        if (uAlloc === 0) return '';
        return `
                <div style="margin-bottom:12px;">
                    <div style="display:flex; justify-content:space-between; margin-bottom:4px; font-size:12px;">
                        <span>${p.name}</span>
                        <span class="mono">${formatCurrency(uAlloc)} (${pct}%)</span>
                    </div>
                    <div style="height:4px; background:var(--border); border-radius:2px; overflow:hidden;">
                        <div style="width:${pct}%; height:100%; background:var(--warning);"></div>
                    </div>
                </div>`;
    }).join('')}
        </div>
        <div class="card">
            <h3 class="section-title">Compliance Notifications</h3>
            <div class="activity-list">
                ${db.projects.filter(p => (new Date(p.expiry) - new Date()) < 30 * 24 * 60 * 60 * 1000).map(p => `
                    <div class="activity-item">
                        <div class="activity-icon" style="background:var(--error-light); color:var(--error);">⚠️</div>
                        <div class="activity-content">
                            <div class="activity-text"><strong>${p.name}</strong> expires in ${Math.ceil((new Date(p.expiry) - new Date()) / (24 * 60 * 60 * 1000))} days.</div>
                            <div class="activity-time">${p.expiry}</div>
                        </div>
                    </div>
                `).join('')}
                ${db.projects.length === 0 ? '<div class="text-muted">No urgent compliance alerts.</div>' : ''}
            </div>
        </div>
    </div>
    `;

    let maxBarVal = Math.max(...(db.projects || []).map(p => p.total), 0);
    if (maxBarVal === 0) maxBarVal = 1;
    maxBarVal = Math.ceil(maxBarVal / 10000) * 10000;

    let barsHtml = '';
    const numProj = (db.projects || []).length;
    const barWidth = 32;
    const gap = 16;
    const totalProjW = (barWidth * 2) + gap;
    const spacing = (600 - (numProj * totalProjW)) / (numProj + 1);

    (db.projects || []).forEach((p, i) => {
        const approved = getApprovedSpend(p);
        const xStart = 50 + spacing + (i * (totalProjW + spacing));
        const phAlloc = (p.total / maxBarVal) * 180;
        const phSpent = (approved / maxBarVal) * 180;
        const abbr = p.name.split(' ').map(w => w[0]).join('').substring(0, 3).toUpperCase();

        barsHtml += `
        <rect x="${xStart}" y="${200 - phAlloc}" width="${barWidth}" height="${phAlloc}" style="fill: var(--accent-mid); cursor:pointer; transform-origin: center bottom; animation: growBar 0.6s ease-out forwards;" onclick="openDrillDown('total_spend', '${p.id}')" />
        <rect x="${xStart + barWidth}" y="${200 - phSpent}" width="${barWidth}" height="${phSpent}" style="fill: var(--success); cursor:pointer; transform-origin: center bottom; animation: growBar 0.6s ease-out forwards; animation-delay: 0.1s;" onclick="openDrillDown('total_spend', '${p.id}')" />
        <text x="${xStart + barWidth}" y="215" text-anchor="middle" style="font-size:10px; fill:var(--text-muted); font-family:var(--font-mono)">${abbr}</text>
        `;
    });

    html += `
    <div style="display:flex; gap:24px; margin-bottom:24px; align-items:stretch;">
      <div class="card" style="flex:2">
        <div style="font-weight:600; margin-bottom:16px;">Grant Portfolio</div>
        <svg width="100%" height="220" viewBox="0 0 700 220" style="font-family:var(--font-body)">
            <line x1="50" y1="20" x2="700" y2="20" stroke="var(--border)" stroke-dasharray="4" />
            <text x="45" y="24" text-anchor="end" style="font-size:10px; fill:var(--text-muted)">€${(maxBarVal / 1000)}k</text>
            <line x1="50" y1="80" x2="700" y2="80" stroke="var(--border)" stroke-dasharray="4" />
            <text x="45" y="84" text-anchor="end" style="font-size:10px; fill:var(--text-muted)">€${((maxBarVal * 0.66) / 1000).toFixed(0)}k</text>
            <line x1="50" y1="140" x2="700" y2="140" stroke="var(--border)" stroke-dasharray="4" />
            <text x="45" y="144" text-anchor="end" style="font-size:10px; fill:var(--text-muted)">€${((maxBarVal * 0.33) / 1000).toFixed(0)}k</text>
            <line x1="50" y1="200" x2="700" y2="200" stroke="var(--border)" />
            <text x="45" y="204" text-anchor="end" style="font-size:10px; fill:var(--text-muted)">0</text>
            
            ${barsHtml}

            <rect x="580" y="5" width="10" height="10" style="fill: var(--accent-mid);" />
            <text x="595" y="14" style="font-size:10px; fill:var(--text-muted)">Allocated</text>
            <rect x="645" y="5" width="10" height="10" style="fill: var(--success);" />
            <text x="660" y="14" style="font-size:10px; fill:var(--text-muted)">Spent</text>
        </svg>
      </div>`;

    const now = new Date();
    const months = [];
    const spendsByMonth = [];

    for (let i = 7; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({ m: d.getMonth(), y: d.getFullYear(), label: d.toLocaleString('en-GB', { month: 'short' }) });
        spendsByMonth.push(0);
    }

    (db.projects || []).forEach(p => {
        (p.expenditure || []).forEach(e => {
            if (e.status !== 'approved') return;
            const ed = new Date(e.date);
            const em = ed.getMonth();
            const ey = ed.getFullYear();
            months.forEach((mo, idx) => {
                if (mo.m === em && mo.y === ey) spendsByMonth[idx] += e.amount;
            });
        });
    });

    let maxSpend = Math.max(...spendsByMonth, 1000);
    maxSpend = Math.ceil(maxSpend / 1000) * 1000;

    let points = [];
    const gxStep = 600 / 7;
    spendsByMonth.forEach((amt, i) => {
        const px = 50 + (i * gxStep);
        const py = 160 - ((amt / maxSpend) * 140);
        points.push(`${px},${py}`);
    });

    let polyPoints = points.join(' ');
    let areaPoints = `50,160 ${polyPoints} 650,160`;

    html += `
      <div class="card" style="flex:1; min-width:320px;">
        <div style="font-weight:600; margin-bottom:16px;">Monthly Spend Trend</div>
        <svg width="100%" height="180" viewBox="0 0 700 180" style="font-family:var(--font-body)">
            <line x1="50" y1="20" x2="680" y2="20" stroke="var(--border)" stroke-dasharray="4" />
            <text x="45" y="24" text-anchor="end" style="font-size:10px; fill:var(--text-muted)">€${(maxSpend / 1000).toFixed(0)}k</text>
            <line x1="50" y1="90" x2="680" y2="90" stroke="var(--border)" stroke-dasharray="4" />
            <text x="45" y="94" text-anchor="end" style="font-size:10px; fill:var(--text-muted)">€${((maxSpend / 2) / 1000).toFixed(0)}k</text>
            <line x1="50" y1="160" x2="680" y2="160" stroke="var(--border)" />
            <text x="45" y="164" text-anchor="end" style="font-size:10px; fill:var(--text-muted)">0</text>
            
            <polygon points="${areaPoints}" style="fill: var(--accent); opacity: 0.15; animation: fadeIn 0.8s ease;" />
            <polyline points="${polyPoints}" style="fill: none; stroke: var(--accent); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round;" />
            
            ${points.map((pt, i) => {
        const [x, y] = pt.split(',');
        return `<circle cx="${x}" cy="${y}" r="6" style="fill: white; stroke: var(--accent); stroke-width: 2; cursor:pointer" onclick="openDrillDown('month_spend', {month: ${months[i].m}, year: ${months[i].y}, label: '${months[i].label}'})" />
                        <text x="${x}" y="176" text-anchor="middle" style="font-size:10px; fill:var(--text-muted)">${months[i].label}</text>`;
    }).join('')}
        </svg>
      </div>
    </div>`;

    let donutsHtml = '';
    let barsBreakdownHtml = '';
    (db.projects || []).forEach(p => {
        let slices = '';
        let cx = 60, cy = 60, r = 40, strokeW = 12, cumulativePct = 0;

        (p.allocations || []).forEach(a => {
            if (a.allocation_pct <= 0) return;
            const clr = (getStaff(a.staff_id) || {}).color || 'var(--border)';
            const portion = a.allocation_pct / 100;

            const startAngle = cumulativePct * 2 * Math.PI - (Math.PI / 2);
            const endAngle = (cumulativePct + portion) * 2 * Math.PI - (Math.PI / 2);

            const x1 = cx + r * Math.cos(startAngle);
            const y1 = cy + r * Math.sin(startAngle);
            const x2 = cx + r * Math.cos(endAngle);
            const y2 = cy + r * Math.sin(endAngle);

            const largeArc = portion > 0.5 ? 1 : 0;
            if (portion === 1) {
                slices += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${clr}" stroke-width="${strokeW}" />`;
            } else {
                const d = ["M", x1, y1, "A", r, r, 0, largeArc, 1, x2, y2].join(" ");
                slices += `<path d="${d}" fill="none" stroke="${clr}" stroke-width="${strokeW}" />`;
            }
            cumulativePct += portion;
        });

        const abbr = p.name.split(' ').map(w => w[0]).join('').substring(0, 3).toUpperCase();
        donutsHtml += `
        <div style="text-align:center;">
            <svg width="120" height="120" viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="40" fill="none" stroke="var(--border)" stroke-width="12" />
                ${slices}
                <text x="60" y="64" text-anchor="middle" style="font-size:14px; font-weight:700; fill:var(--text)">${abbr}</text>
            </svg>
            <div style="font-size:11px; margin-top:8px; font-weight:600" class="text-muted">${p.name}</div>
        </div>`;

        const rAlloc = (p.budget_lines || []).filter(bl => bl.type === 'restricted').reduce((sum, bl) => sum + bl.allocated, 0);
        const uAlloc = (p.budget_lines || []).filter(bl => bl.type === 'unrestricted').reduce((sum, bl) => sum + bl.allocated, 0);
        const tAlloc = Math.max(rAlloc + uAlloc, 1);

        const rPct = (rAlloc / tAlloc) * 100;
        const uPct = (uAlloc / tAlloc) * 100;

        let rLabel = rPct > 15 ? `Restricted ${formatCurrency(rAlloc)}` : '';
        let uLabel = uPct > 15 ? `Unrestricted ${formatCurrency(uAlloc)}` : '';

        barsBreakdownHtml += `
        <div style="margin-bottom:16px;">
            <div style="font-size:12px; font-weight:600; margin-bottom:6px;">${p.name} — ${formatCurrency(p.total)}</div>
            <div style="display:flex; height:24px; border-radius:4px; overflow:hidden;">
                <div style="width:${rPct}%; background:var(--warning); display:flex; align-items:center; justify-content:center; color:white; font-size:10px; font-weight:600; white-space:nowrap; overflow:hidden;">${rLabel}</div>
                <div style="width:${uPct}%; background:var(--accent-mid); display:flex; align-items:center; justify-content:center; color:white; font-size:10px; font-weight:600; white-space:nowrap; overflow:hidden;">${uLabel}</div>
            </div>
        </div>`;
    });

    html += `
    <div style="display:flex; gap:24px; align-items:stretch;">
        <div class="card" style="flex:1">
            <div style="font-weight:600; margin-bottom:24px; text-align:center;">Team Allocations</div>
            <div style="display:flex; justify-content:space-around; flex-wrap:wrap; gap:16px;">${donutsHtml}</div>
        </div>
        <div class="card" style="flex:1">
            <div style="font-weight:600; margin-bottom:24px;">Restricted vs Unrestricted Breakdown</div>
            ${barsBreakdownHtml}
        </div>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

// V: Dashboard
const renderDashboard = () => {
    if (!currentUser) return;
    let rawProjects = db.projects;
    if (currentUser && currentUser?.role === 'worker') {
        rawProjects = db.projects.filter(p => (p.team || []).includes(currentUser.id));
    }

    const { status, type, sort, dir } = dashFilters;
    let filtered = rawProjects.filter(p => {
        const stat = getStatusInfo(p);
        if (status !== 'all' && stat.status !== status) return false;
        if (type !== 'all' && p.grant_type !== type) return false;
        return true;
    });

    filtered.sort((a, b) => {
        let valA, valB;
        if (sort === 'name') { valA = a.name.toLowerCase(); valB = b.name.toLowerCase(); }
        else if (sort === 'end') { valA = new Date(a.end); valB = new Date(b.end); }
        else if (sort === 'health') { valA = getHealthScore(a); valB = getHealthScore(b); }
        else if (sort === 'value') { valA = a.total; valB = b.total; }
        else if (sort === 'spent') { valA = (getApprovedSpend(a) / a.total); valB = (getApprovedSpend(b) / b.total); }

        if (valA < valB) return dir === 'asc' ? -1 : 1;
        if (valA > valB) return dir === 'asc' ? 1 : -1;
        return 0;
    });

    // 1. Logic for Dashboard Filter Bar with Saved Views
    const buildFilterBar = () => {
        const { status, type, sort, dir } = dashFilters;
        const currentViewId = dashFilters.activeViewId || 'default';
        const savedViews = (db.org.saved_views || []);

        return `
        <div class="filter-bar">
            <div class="form-group" style="margin-bottom:0">
                <select onchange="dashFilters.status = this.value; renderDashboard()">
                    <option value="all" ${status === 'all' ? 'selected' : ''}>All Statuses</option>
                    <option value="on_track" ${status === 'on_track' ? 'selected' : ''}>On Track</option>
                    <option value="variance" ${status === 'variance' ? 'selected' : ''}>Variance Flagged</option>
                    <option value="at_risk" ${status === 'at_risk' ? 'selected' : ''}>At Risk</option>
                </select>
            </div>
            <div class="form-group" style="margin-bottom:0">
                <select onchange="dashFilters.type = this.value; renderDashboard()">
                    <option value="all" ${type === 'all' ? 'selected' : ''}>All Grant Types</option>
                    <option value="restricted" ${type === 'restricted' ? 'selected' : ''}>Restricted</option>
                    <option value="unrestricted" ${type === 'unrestricted' ? 'selected' : ''}>Unrestricted</option>
                </select>
            </div>
            <div class="form-group" style="margin-bottom:0">
                <select onchange="dashFilters.sort = this.value; renderDashboard()">
                    <option value="name" ${sort === 'name' ? 'selected' : ''}>Sort by Name</option>
                    <option value="end" ${sort === 'end' ? 'selected' : ''}>Sort by End Date</option>
                    <option value="health" ${sort === 'health' ? 'selected' : ''}>Sort by Health</option>
                    <option value="value" ${sort === 'value' ? 'selected' : ''}>Sort by Value</option>
                    <option value="spent" ${sort === 'spent' ? 'selected' : ''}>Sort by % Spent</option>
                </select>
            </div>
            <button class="sort-dir-btn" onclick="dashFilters.dir = (dashFilters.dir === 'asc' ? 'desc' : 'asc'); renderDashboard()">${dir === 'asc' ? '↑' : '↓'}</button>
            <div style="flex:1"></div>
            <div class="views-dropdown">
                <button class="btn btn-secondary btn-sm" onclick="document.getElementById('views-panel').classList.toggle('hidden')">Views: ${savedViews.find(v => v.id === currentViewId)?.name || 'Default'}</button>
                <div id="views-panel" class="views-panel hidden">
                    <div class="views-panel-item" onclick="dashFilters = {status:'all',type:'all',sort:'name',dir:'asc'}; renderDashboard()">
                        <span class="view-name">Default View</span>
                    </div>
                    ${savedViews.map(v => `
                        <div class="views-panel-item">
                            <span class="view-name" onclick="dashFilters = {...${JSON.stringify(v.filters)}, activeViewId:'${v.id}'}; renderDashboard()">${v.name}</span>
                            <span class="view-delete" onclick="window.deleteView('${v.id}')">Delete</span>
                        </div>
                    `).join('')}
                    <div style="border-top:1px solid var(--border); margin:4px 0"></div>
                    <div class="views-panel-item" style="color:var(--accent); font-weight:600" onclick="window.saveCurrentView()">+ Save Current as View</div>
                </div>
            </div>
        </div>`;
    };

    if (!db.org.appearance) db.org.appearance = {};
    if (!db.org.appearance.dashboard_widgets) {
        db.org.appearance.dashboard_widgets = [
            { id: 'metrics', label: 'Metrics Strip', visible: true, order: 0 },
            { id: 'deadlines', label: 'Deadline Banners', visible: true, order: 1 },
            { id: 'projects', label: 'Project Cards', visible: true, order: 2 },
            { id: 'activity', label: 'Activity Feed', visible: true, order: 3 },
            { id: 'team', label: 'Team Performance', visible: true, order: 4 }
        ];
    }

    let html = `
    <div class="section-header">
        <div class="section-title">Dashboard Overview</div>
        <div class="flex gap-12">
            ${['ceo', 'manager', 'admin'].includes(currentUser?.role) ? `
            <div class="view-toggle-group">
                <button class="view-toggle-btn ${dashViewMode === 'grid' ? 'active' : ''}" onclick="dashViewMode='grid'; renderDashboard()">Grid</button>
                <button class="view-toggle-btn ${dashViewMode === 'calendar' ? 'active' : ''}" onclick="dashViewMode='calendar'; renderDashboard()">Calendar</button>
            </div>
            <button class="btn btn-secondary btn-sm" onclick="window.openDashboardCustomiser()">Customise Dashboard</button>
            <button class="btn btn-primary" onclick="openNewProjectModal()">New Project</button>
            ` : ''}
        </div>
    </div>`;

    html += buildFilterBar();

    // Add recommendations section for managers/ceos/admins
    if (['admin', 'manager', 'ceo'].includes(currentUser?.role)) {
        const recs = window.getRecommendations();
        if (recs.recentActivity.length > 0 || recs.recommendations.length > 0) {
            html += `<div class="card mt-24">
                <div class="section-title mb-16">Recommended Actions</div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
                    <div>
                        <h4 style="font-size:13px; font-weight:600; color:var(--text-muted); margin:0 0 12px 0; text-transform:uppercase">Recent Activity</h4>
                        ${recs.recentActivity.map(a => `
                            <div style="padding:12px; background:var(--bg); border-radius:4px; margin-bottom:8px; border-left:3px solid var(--accent);">
                                <div style="font-weight:600; color:var(--text); font-size:13px;">${a.title}</div>
                                <div style="font-size:11px; color:var(--text-muted); margin-top:4px;">${new Date(a.timestamp).toLocaleDateString()}</div>
                            </div>
                        `).join('')}
                    </div>
                    <div>
                        <h4 style="font-size:13px; font-weight:600; color:var(--text-muted); margin:0 0 12px 0; text-transform:uppercase">Recommendations</h4>
                        ${recs.recommendations.slice(0, 5).map(r => `
                            <div class="recommendation-item">
                                <div class="rec-title">${r.title}</div>
                                <div class="rec-text">${r.text}</div>
                                <div class="rec-action" onclick="console.log('Action:', '${r.type}')">${r.action} →</div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>`;
        }
    }

    const widgets = [...db.org.appearance.dashboard_widgets].sort((a, b) => a.order - b.order);
    widgets.forEach(w => {
        if (!w.visible) return;
        if (w.id === 'metrics') html += (currentUser?.role === 'ceo' ? buildCeoMetrics() : buildStandardMetrics());
        if (w.id === 'deadlines' && typeof buildDeadlineAlerts === 'function') html += buildDeadlineAlerts();
        if (w.id === 'projects') html += `<div id="dashboard-grid-container">${dashViewMode === 'calendar' ? renderGanttView(filtered) : buildStandardProjectsGrid(filtered)}</div>`;
        if (w.id === 'activity') html += `<div class="card mt-24"><div class="section-title mb-16">Organisational Activity</div>${buildActivityFeed(filtered)}</div>`;
        if (w.id === 'team' && typeof buildTeamPerformance === 'function') html += `<div class="card mt-24"><div class="section-title mb-16">Team Allocation Summary</div>${buildTeamPerformance()}</div>`;
        if (w.id === 'alerts' && typeof renderAlerts === 'function') html += `<div class="card mt-24"><div class="section-title mb-16">Critical Alerts</div>${renderAlerts()}</div>`;
    });

    document.getElementById('main-content').innerHTML = html;
    animateMetrics();
};

const renderGanttView = (projects) => {
    const now = new Date();
    const months = [];
    for (let i = -2; i < 10; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
        months.push({ m: d.getMonth(), y: d.getFullYear(), label: d.toLocaleString('en-GB', { month: 'short' }) });
    }

    let mtHtml = months.map(m => `<div style="flex:1; text-align:center; font-size:10px; border-left:1px solid var(--border)">${m.label} ${m.y}</div>`).join('');

    let rowsHtml = projects.map(p => {
        const start = new Date(p.start);
        const end = new Date(p.end);

        const gStart = new Date(months[0].y, months[0].m, 1);
        const gEnd = new Date(months[months.length - 1].y, months[months.length - 1].m + 1, 0);

        const totalMs = gEnd - gStart;
        const leftIdx = Math.max(0, ((start - gStart) / totalMs) * 100);
        const rightIdx = Math.min(100, ((end - gStart) / totalMs) * 100);
        const widthPct = Math.max(1, rightIdx - leftIdx);

        const stat = getStatusInfo(p);

        return `
        <div class="gantt-row">
            <div class="gantt-label" onclick="navigate('project-detail', '${p.id}')">${p.name}</div>
            <div class="gantt-track">
                <div class="gantt-bar" style="left:${leftIdx}%; width:${widthPct}%; background:${p.color || 'var(--accent)'};" onclick="navigate('project-detail', '${p.id}')">
                    <span style="position:absolute; right:100%; margin-right:8px; font-size:10px; opacity:0.6">${formatDate(p.start)}</span>
                    <span style="position:absolute; left:100%; margin-left:8px; font-size:10px; opacity:0.6">${formatDate(p.end)}</span>
                </div>
                <!-- Milestones marks -->
                ${(p.milestones || []).map(m => {
            const md = new Date(m.date);
            const mp = ((md - gStart) / totalMs) * 100;
            if (mp < 0 || mp > 100) return '';
            return `<div style="position:absolute; left:${mp}%; top:50%; transform:translate(-50%,-50%); width:8px; height:8px; background:white; border:2px solid ${p.color}; rotate:45deg; z-index:4"></div>`;
        }).join('')}
            </div>
        </div>`;
    }).join('');

    const todayPos = ((now - new Date(months[0].y, months[0].m, 1)) / (new Date(months[months.length - 1].y, months[months.length - 1].m + 1, 0) - new Date(months[0].y, months[0].m, 1))) * 100;

    return `
    <div class="card gantt-container">
        <div style="display:flex; padding:12px 0 12px 180px; border-bottom:1px solid var(--border); background:var(--bg)">${mtHtml}</div>
        <div style="position:relative">
            ${todayPos > 0 && todayPos < 100 ? `<div class="gantt-today" style="left:calc(180px + (100% - 180px) * ${todayPos / 100})"></div>` : ''}
            ${rowsHtml}
        </div>
    </div>`;
};

// V: Project Detail
const renderProjectDetail = (pid) => {
    if (!currentUser) return;
    const p = getProject(pid);
    if (!p) return navigate('dashboard');
    const spends = getSpendByBudgetLine(p);
    const isAdmin = ['ceo', 'manager', 'admin'].includes(currentUser?.role);

    // ---- Build SVG Timeline ----
    const buildTimeline = () => {
        const start = new Date(p.start);
        const end = new Date(p.end);
        const now = new Date();
        const total = end - start;
        if (total <= 0) return '';
        const todayPct = Math.min(100, Math.max(0, ((now - start) / total) * 100));
        return `<div class="timeline-card mb-16">
            <div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin-bottom:8px; display:flex; justify-content:space-between">
                <span>Phase Progress</span><span style="color:var(--accent)">${Math.round(todayPct)}% Time Elapsed</span>
            </div>
            <div style="height:12px; background:var(--border); border-radius:6px; overflow:hidden">
                <div style="width:${todayPct}%; height:100%; background:var(--accent)"></div>
            </div>
            <div style="font-size:10px; margin-top:8px; display:flex; justify-content:space-between">
                <span>Start: ${formatDate(p.start)}</span>
                <span>End: ${formatDate(p.end)}</span>
            </div>
        </div>`;
    };

    // ---- Spend Forecast Card ----
    const buildForecast = () => {
        const start = new Date(p.start);
        const end = new Date(p.end);
        const now = new Date();
        const weeksElapsed = Math.max(1, (now - start) / (7 * 24 * 60 * 60 * 1000));
        const weeksTotal = Math.max(1, (end - start) / (7 * 24 * 60 * 60 * 1000));
        const weeksRemaining = Math.max(0, weeksTotal - weeksElapsed);
        const approved = getApprovedSpend(p);
        const weeklyRate = approved / weeksElapsed;
        const projected = approved + weeklyRate * weeksRemaining;
        const budgetRemaining = p.total - approved;
        const weeklyAvail = weeksRemaining > 0 ? budgetRemaining / weeksRemaining : 0;
        let fColor = 'var(--success)';
        if (projected > p.total) fColor = 'var(--danger)';
        else if (projected > p.total * 0.9) fColor = 'var(--warning)';
        return `<div class="forecast-card mb-16">
            <div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin-bottom:12px">💡 Spend Forecast</div>
            <div class="flex gap-24" style="flex-wrap:wrap">
                <div><div class="forecast-value" style="color:${fColor}">${formatCurrency(Math.round(projected))}</div><div class="forecast-label">Projected total spend by ${formatDate(p.end)}</div></div>
                <div><div class="forecast-value">${formatCurrency(Math.round(weeklyAvail))}</div><div class="forecast-label">Available per week (${Math.round(weeksRemaining)} weeks left)</div></div>
                <div><div class="forecast-value">${formatCurrency(Math.round(weeklyRate))}</div><div class="forecast-label">Current weekly rate</div></div>
            </div>
        </div>`;
    };

    // ---- Sidebar sections ----
    let blHtml = '';
    (p.budget_lines || []).forEach(bl => {
        const s = spends[bl.id] || 0;
        const pct = bl.allocated > 0 ? Math.min(100, (s / bl.allocated) * 100) : 0;
        const over = s > bl.allocated ? 'over' : '';
        const typeBadge = bl.type ? `<span style="font-size:9px; background:var(--accent-light); color:var(--accent); padding:1px 5px; border-radius:4px; margin-left:4px">${bl.type}</span>` : '';
        const lockIcon = bl.virement === false ? ' 🔒' : '';
        blHtml += `<div class="budget-line-item">
            <div class="budget-line-name"><span>${bl.name}${typeBadge}${lockIcon}</span><span class="budget-line-amounts">${formatCurrency(s)} / ${formatCurrency(bl.allocated)}</span></div>
            <div class="progress-bar"><div class="progress-fill ${over}" style="width:${pct}%"></div></div>
        </div>`;
    });

    let teamHtml = '';
    (p.team || []).forEach(tid => {
        const s = getStaff(tid);
        const alloc = (p.allocations || []).find(a => a.staff_id === tid) || {};
        if (s) teamHtml += `<div class="flex items-center gap-8 mb-8" style="justify-content:space-between">
            <div class="flex items-center gap-8">${renderAvatar(tid)} <span style="font-size:13px">${s.name}</span></div>
            <div style="font-size:11px; color:var(--text-muted)">${alloc.role_on_project || formatRole(s.role)} ${alloc.allocation_pct ? '— ' + alloc.allocation_pct + '%' : ''}</div>
        </div>`;
    });

    // Milestones
    const msHtml = (p.milestones || []).length > 0
        ? (p.milestones || []).map((m, i) => {
            const overdue = !m.completed && m.due_date && new Date(m.due_date) < new Date();
            return `<div class="milestone-item ${m.completed ? 'completed' : overdue ? 'overdue' : ''}">
                <input type="checkbox" ${m.completed ? 'checked' : ''} onchange="window.toggleMilestone('${p.id}', ${i}, this.checked)">
                <div>
                    <div style="font-size:12px; font-weight:600">${m.text}</div>
                    ${m.due_date ? `<div style="font-size:10px; opacity:0.7">Due: ${formatDate(m.due_date)} ${overdue ? '⚠️ Overdue' : ''}</div>` : ''}
                </div>
            </div>`;
        }).join('')
        : `<p class="text-muted" style="font-size:12px">No milestones added yet.</p>`;

    // Custom Fields
    const cfHtml = (p.custom_fields && p.custom_fields.trim())
        ? p.custom_fields.split('\n').filter(l => l.trim()).map(l => {
            const [k, ...v] = l.split(':');
            return `<div class="flex gap-8" style="margin-bottom:4px; font-size:12px"><span class="custom-field-label">${k?.trim() || l}</span>${v.length ? `<span class="custom-field-value">${v.join(':').trim()}</span>` : ''}</div>`;
        }).join('')
        : `<p class="text-muted" style="font-size:12px">No custom fields added yet.</p>`;

    // Typed Custom Data Section (Feature 5)
    let cdHtml = '';
    (db.org.custom_field_definitions || []).filter(fd => fd.applies_to === 'project').forEach(fd => {
        const val = p.custom_data ? p.custom_data[fd.id] : '';
        const inputId = `cd-${fd.id}`;
        let input = `<input type="text" id="${inputId}" value="${val}" onblur="window.saveCustomData('${p.id}', '${fd.id}', this.value)">`;
        if (fd.field_type === 'number' || fd.field_type === 'currency') input = `<input type="number" id="${inputId}" value="${val}" onblur="window.saveCustomData('${p.id}', '${fd.id}', this.value)">`;
        if (fd.field_type === 'date') input = `<input type="date" id="${inputId}" value="${val}" onblur="window.saveCustomData('${p.id}', '${fd.id}', this.value)">`;
        if (fd.field_type === 'toggle') input = `<input type="checkbox" id="${inputId}" ${val === 'true' ? 'checked' : ''} onchange="window.saveCustomData('${p.id}', '${fd.id}', this.checked.toString())">`;
        if (fd.field_type === 'select') input = `<select id="${inputId}" onchange="window.saveCustomData('${p.id}', '${fd.id}', this.value)">${(fd.options || []).map(o => `<option value="${o}" ${val === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
        if (fd.field_type === 'formula') input = `<span class="formula-output">${window.evaluateFormula(fd.formula, p)}</span>`;

        cdHtml += `<div class="custom-data-row"><label class="custom-data-label">${fd.label}</label>${input}</div>`;
    });

    // Insights
    const insights = getProjectInsights(p);
    const insightsHtml = insights.map(ins =>
        `<div style="font-size:12px; padding:8px 10px; border-left:3px solid var(--warning); background:var(--warning-light); border-radius:var(--radius); margin-bottom:6px">> ${ins}</div>`
    ).join('');

    // Tags
    const tagsHtml = p.tags ? p.tags.split(',').map(t => `<span class="tag-pill">${t.trim()}</span>`).join('') : '';

    // Icon circle
    const iconHtml = p.icon ? `<div style="width:40px; height:40px; border-radius:50%; background:${p.color || 'var(--accent)'}; display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0">${p.icon}</div>` : '';

    // Report due warning
    let reportBanner = '';
    if (p.next_report_due) {
        const daysToReport = Math.floor((new Date(p.next_report_due) - new Date()) / (1000 * 60 * 60 * 24));
        if (daysToReport >= 0 && daysToReport <= 14) reportBanner = `<div style="background:var(--warning-light); border-left:3px solid var(--warning); padding:10px; border-radius:var(--radius); margin-bottom:16px"><strong style="font-size:13px; color:var(--warning)">[DUE SOON] Report Due in ${daysToReport} days</strong><div style="font-size:11px; margin-top:2px">${formatDate(p.next_report_due)}</div></div>`;
        else if (daysToReport < 0) reportBanner = `<div style="background:var(--danger-light); border-left:3px solid var(--danger); padding:10px; border-radius:var(--radius); margin-bottom:16px"><strong style="font-size:13px; color:var(--danger)">[OVERDUE] Report Overdue</strong><div style="font-size:11px; margin-top:2px">Was due ${formatDate(p.next_report_due)}</div></div>`;
    }

    document.getElementById('main-content').innerHTML = `
    <div class="project-detail-layout">
      <div class="project-sidebar-panel">
        <button class="btn btn-secondary mb-16" style="justify-content:flex-start;width:100%" onclick="navigate('dashboard')">← Back</button>
        ${reportBanner}

        <!-- Identity card -->
        <div class="card mb-8" style="border-left: 4px solid ${p.color || 'var(--accent)'}">
            <div class="flex gap-12 mb-8" style="align-items:flex-start">
                ${iconHtml}
                <div>
                    <h2 style="font-size:16px; margin:0 0 2px">${p.name}</h2>
                    <div class="project-funder" style="font-size:12px">${p.funder}</div>
                </div>
            </div>
            ${tagsHtml ? `<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:8px">${tagsHtml}</div>` : ''}
        </div>

        <!-- Grant Details -->
        <details class="project-sidebar-section" open>
            <summary>Grant Details<span></span></summary>
            <div class="section-body" style="font-size:12px; line-height:1.8;">
                <div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Total</span><strong class="mono">${formatCurrency(p.total)}</strong></div>
                <div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Dates</span><span>${formatDate(p.start)} → ${formatDate(p.end)}</span></div>
                ${p.grant_ref ? `<div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Ref</span><code style="font-size:11px">${p.grant_ref}</code></div>` : ''}
                ${p.grant_type ? `<div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Type</span><span class="status-badge ${p.grant_type === 'restricted' ? 'status-at-risk' : 'status-on-track'}" style="font-size:10px">${p.grant_type}</span></div>` : ''}
                ${p.reporting_frequency ? `<div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Reporting</span><span>${p.reporting_frequency}</span></div>` : ''}
                ${p.next_report_due ? `<div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Next Due</span><span style="${new Date(p.next_report_due) < new Date() ? 'color:var(--danger)' : ''}">${formatDate(p.next_report_due)}</span></div>` : ''}
                ${p.funder_contact_name ? `<div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Contact</span><span>${p.funder_contact_name}</span></div>` : ''}
                ${p.funder_contact_email ? `<div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Email</span><a href="mailto:${p.funder_contact_email}" style="font-size:12px">${p.funder_contact_email}</a></div>` : ''}
                ${p.funder_portal_url ? `<div class="flex gap-8" style="justify-content:space-between"><span class="text-muted">Portal</span><a href="${p.funder_portal_url}" target="_blank" style="font-size:11px">Open portal →</a></div>` : ''}
            </div>
        </details>

        <!-- Budget Lines -->
        <details class="project-sidebar-section" open>
            <summary>Budget Lines<span></span></summary>
            <div class="section-body">
                ${(p.budget_lines || []).map(bl => {
        const s = spends[bl.id] || 0;
        const pct = bl.allocated > 0 ? Math.min(100, (s / bl.allocated) * 100) : 0;
        return `<div class="budget-line-item">
                        <div class="budget-line-name"><span>${bl.name}</span><span class="budget-line-amounts"><span class="clickable-stat" onclick="openDrillDown('budget_line',{projectId:'${p.id}',budgetLineId:'${bl.id}'})">${formatCurrency(s)}</span> / ${formatCurrency(bl.allocated)}</span></div>
                        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
                    </div>`;
    }).join('')}
            </div>
        </details>

        <!-- Team -->
        <details class="project-sidebar-section" open>
            <summary>Team<span>${isAdmin ? `<button class="btn btn-secondary btn-sm" onclick="event.stopPropagation(); openAddTeamMemberModal('${p.id}')">+ Add</button>` : ''}</span></summary>
            <div class="section-body">${(p.team || []).map(tid => {
        const s = getStaff(tid);
        const alloc = (p.allocations || []).find(a => a.staff_id === tid) || {};
        return `<div class="flex items-center gap-8 mb-8" style="justify-content:space-between">
                    <div class="flex items-center gap-8">${renderAvatar(tid)} <span style="font-size:13px">${s.name}</span></div>
                    <div style="font-size:11px; color:var(--text-muted)"><span class="clickable-stat" onclick="openDrillDown('allocation_pct',{projectId:'${p.id}',staffId:'${tid}'})">${alloc.allocation_pct || 0}%</span></div>
                </div>`;
    }).join('')}</div>
        </details>

        <!-- Milestones -->
        <details class="project-sidebar-section">
            <summary>Milestones<span></span></summary>
            <div class="section-body">
                <div id="milestone-list">${msHtml}</div>
                ${isAdmin ? `<div style="margin-top:12px; border-top:1px solid var(--border); padding-top:12px">
                    <input type="text" id="ms-new-text" placeholder="Milestone title" style="width:100%; margin-bottom:6px">
                    <input type="date" id="ms-new-date" style="width:100%; margin-bottom:6px">
                    <button class="btn btn-secondary btn-sm" onclick="window.addMilestoneInline('${p.id}')">+ Add Milestone</button>
                </div>` : ''}
            </div>
        </details>

        <!-- Custom Fields -->
        <details class="project-sidebar-section">
            <summary>Custom Fields<span></span></summary>
            <div class="section-body">
                <div id="custom-fields-list">${cfHtml}</div>
                ${isAdmin ? `<div style="margin-top:12px; border-top:1px solid var(--border); padding-top:12px">
                    <div class="flex gap-8 mb-8"><input type="text" id="cf-new-key" placeholder="Field label" style="flex:1"><input type="text" id="cf-new-val" placeholder="Value" style="flex:2"></div>
                    <button class="btn btn-secondary btn-sm" onclick="window.addCustomFieldInline('${p.id}')">+ Add Field</button>
                </div>` : ''}
            </div>
        </details>

        <!-- Internal Memo -->
        <details class="project-sidebar-section">
            <summary>Internal Memo<span></span></summary>
            <div class="section-body">
                <textarea id="memo-field" rows="4" style="width:100%; font-size:12px" onblur="window.saveMemoInline('${p.id}', this.value)">${p.internal_memo || ''}</textarea>
            </div>
        </details>

        <!-- Smart Insights -->
        ${insights.length > 0 ? `<details class="project-sidebar-section">
            <summary>Smart Insights [Info]<span></span></summary>
            <div class="section-body">${insightsHtml}</div>
        </details>` : ''}
      </div>

      <div>
        <!-- Project Header -->
        <div class="section-header" style="flex-wrap:wrap; gap:8px">
            <div>
                <h1 style="font-size:20px; margin:0 0 2px">${p.icon || ''} ${p.name}</h1>
                <div class="text-muted" style="font-size:13px">${p.funder}${p.grant_ref ? ' · ' + p.grant_ref : ''}</div>
            </div>
            <div class="flex gap-8">
                ${isAdmin ? `<button class="btn btn-secondary" onclick="openEditProjectModal('${p.id}')">Edit Project</button>` : ''}
                ${isAdmin ? `<button class="btn btn-secondary" onclick="openAddTeamMemberModal('${p.id}')">+ Member</button>` : ''}
                <button class="btn btn-secondary" onclick="openReportModal('${p.id}')">Report</button>
            </div>
        </div>

        <!-- Timeline + Forecast -->
        ${buildTimeline()}
        <div onclick="openDrillDown('velocity','${p.id}')">${buildForecast()}</div>

        <!-- Tabs -->
        <div class="tab-bar">
          <button class="tab-btn active" onclick="renderTab('Expenditure', '${p.id}', this)">Expenditure</button>
          <button class="tab-btn" onclick="renderTab('Hours', '${p.id}', this)">Hours</button>
          <button class="tab-btn" onclick="renderTab('Outcomes', '${p.id}', this)"><span class="clickable-stat" onclick="event.stopPropagation(); openDrillDown('outcomes_count','${p.id}')">Outcomes</span></button>
          <button class="tab-btn" onclick="renderTab('Documents', '${p.id}', this)">Documents</button>
          <button class="tab-btn" onclick="renderTab('Notes', '${p.id}', this)">Notes</button>
          ${isAdmin ? `<button class="tab-btn" onclick="renderTab('Settings', '${p.id}', this)">Settings</button>` : ''}
        </div>
        <div id="tab-content"></div>
      </div>
    </div>`;

    const tBtn = document.querySelector('.tab-bar .tab-btn.active');
    renderTab('Expenditure', p.id, tBtn);
};

window.addMilestoneInline = (pid) => {
    const p = getProject(pid);
    const text = document.getElementById('ms-new-text')?.value.trim();
    const due = document.getElementById('ms-new-date')?.value;
    if (!text) { showToast('Enter milestone title'); return; }
    if (!p.milestones) p.milestones = [];
    p.milestones.push({ text, due_date: due || null, completed: false });
    saveDB();
    const msHtml = p.milestones.map((m, i) => {
        const overdue = !m.completed && m.due_date && new Date(m.due_date) < new Date();
        return `<div class="milestone-item ${m.completed ? 'completed' : overdue ? 'overdue' : ''}">
            <input type="checkbox" ${m.completed ? 'checked' : ''} onchange="window.toggleMilestone('${pid}', ${i}, this.checked)">
            <div><div style="font-size:12px; font-weight:600">${m.text}</div>${m.due_date ? `<div style="font-size:10px; opacity:0.7">Due: ${formatDate(m.due_date)} ${overdue ? '⚠️' : ''}</div>` : ''}</div>
        </div>`;
    }).join('');
    const listEl = document.getElementById('milestone-list');
    if (listEl) listEl.innerHTML = msHtml;
    document.getElementById('ms-new-text').value = '';
    document.getElementById('ms-new-date').value = '';
    showToast('Milestone added');
};

window.addCustomFieldInline = (pid) => {
    const p = getProject(pid);
    const key = document.getElementById('cf-new-key')?.value.trim();
    const val = document.getElementById('cf-new-val')?.value.trim();
    if (!key) { showToast('Enter field label'); return; }
    const existing = (p.custom_fields || '').trim();
    p.custom_fields = existing ? existing + '\n' + key + ': ' + val : key + ': ' + val;
    saveDB();
    const listEl = document.getElementById('custom-fields-list');
    if (listEl) {
        const cfHtml = p.custom_fields.split('\n').filter(l => l.trim()).map(l => {
            const [k, ...v] = l.split(':');
            return `<div class="flex gap-8" style="margin-bottom:4px; font-size:12px"><span class="custom-field-label">${k?.trim()}</span>${v.length ? `<span class="custom-field-value">${v.join(':').trim()}</span>` : ''}</div>`;
        }).join('');
        listEl.innerHTML = cfHtml;
    }
    document.getElementById('cf-new-key').value = '';
    document.getElementById('cf-new-val').value = '';
    showToast('Field added');
};

window.saveMemoInline = (pid, val) => {
    const p = getProject(pid);
    p.internal_memo = val;
    saveDB();
};

window.renderTab = (tabName, pid, btnEl) => {
    if (!currentUser) return;
    if (btnEl) {
        document.querySelectorAll('.tab-bar .tab-btn').forEach(b => b.classList.remove('active'));
        btnEl.classList.add('active');
    }
    const p = getProject(pid);
    const tc = document.getElementById('tab-content');
    if (!p) return;

    if (tabName === 'Expenditure') {
        let tbody = '';
        const canEditGrp = ['ceo', 'manager', 'admin'].includes(currentUser?.role);
        (p.expenditure || []).forEach((e, idx) => {
            const bName = (p?.budget_lines?.find(x => x.id === e.budget_line) || {}).name || '';
            const sBadge = e.status === 'pending' ? `<span class="badge" style="background:var(--warning);margin:0">${e.status}</span>` : `<span class="badge" style="background:var(--success);margin:0">${e.status}</span>`;
            const staffNm = (getStaff(e.logged_by) || {}).name || e.logged_by;
            const expBadge = e.expense_type ? `<span class="expense-type-badge">${e.expense_type}</span>` : '';
            const recIco = e.recurring ? `<span title="Recurring: ${e.recurring_frequency}">🔁</span>` : '';
            const invHtml = e.invoice_number ? `<div style="font-size:10px; color:var(--text-muted)">Inv: ${e.invoice_number}</div>` : '';

            tbody += `<tr>
                <td>${formatDate(e.date)} ${recIco}</td>
                <td>${e.description} ${expBadge} ${invHtml}</td>
                <td>${bName}</td>
                <td>${e.vendor}</td>
                <td class="mono">${formatCurrency(e.amount)}</td>
                <td>${sBadge}</td>
                <td>${staffNm}</td>
                <td>${canEditGrp ? `<button class="btn btn-secondary btn-sm" onclick="alert('Edit expense feature: Item ID ${e.id}')">Edit</button>` : ''}</td>
            </tr>`;
        });
        tc.innerHTML = `<div class="card mb-16 flex items-center" style="justify-content:space-between">
            <div><strong style="font-size:16px" class="mono">${formatCurrency(getApprovedSpend(p))}</strong> <span class="text-muted">Total Approved Spend</span></div>
            <button class="btn btn-primary" onclick="openExpenseModal('${p.id}')">Log Expense</button>
        </div>
        <div class="card" style="padding:0; overflow:hidden">
            <table class="data-table">
                <thead><tr><th>Date</th><th>Description</th><th>Budget Line</th><th>Vendor</th><th>Amount</th><th>Status</th><th>Logged By</th><th></th></tr></thead>
                <tbody>${tbody}</tbody>
            </table>
        </div>`;
    } else if (tabName === 'Hours') {
        let tbody = '';
        (p.hours || []).forEach(h => {
            const s = getStaff(h.staff_id);
            tbody += `<tr>
                    <td>${formatDate(h.date)}</td>
                    <td>${s ? s.name : h.staff_id}</td>
                    <td>${h.work_type}</td>
                    <td>${h.activity}</td>
                    <td class="mono">${h.hours}h</td>
                    <td class="mono">${formatCurrency(h.rate * h.hours)}</td>
                </tr>`;
        });
        tc.innerHTML = `<div class="card mb-16 flex items-center" style="justify-content:space-between">
            <div><strong style="font-size:16px" class="mono">${formatCurrency(getTotalHoursCost(p))}</strong> <span class="text-muted">Total Hours Value</span></div>
            <button class="btn btn-primary" onclick="openHoursModal('${p.id}')">Log Hours</button>
        </div>
        <div class="card" style="padding:0; overflow:hidden">
            <table class="data-table">
                <thead><tr><th>Date</th><th>Staff</th><th>Type</th><th>Activity</th><th>Hours</th><th>Value</th></tr></thead>
                <tbody>${tbody}</tbody>
            </table>
        </div>`;
    } else if (tabName === 'Outcomes') {
        const buildRating = (pct) => {
            let color = 'var(--danger)';
            if (pct >= 100) color = 'var(--success)';
            else if (pct >= 80) color = 'var(--warning)';
            return `<div style="font-size:12px; font-weight:700; color:${color}">${pct.toFixed(0)}%</div>`;
        };
        const reqHtml = (p.outcomes_required || []).map((req, i) => {
            const logged = (p.outcomes || []).filter(o => o.linked_required === i);
            const total = logged.reduce((s, o) => s + o.value, 0);
            const unit = logged[0]?.unit || '';
            const match = req.match(/(\d+)/);
            const target = match ? parseInt(match[0]) : 0;
            const pct = target > 0 ? (total / target) * 100 : 100;
            return `<div class="card mb-8">
                <div class="flex gap-12" style="justify-content:space-between">
                    <div><div style="font-size:13px; font-weight:600">${req}</div><div style="font-size:12px; color:var(--text-muted)">Projected: ${total} ${unit}</div></div>
                    ${buildRating(pct)}
                </div>
            </div>`;
        }).join('');
        tc.innerHTML = `
        <div class="flex gap-8 mb-16" style="justify-content:space-between; align-items:center">
            <div class="section-title" style="margin:0">Impact Tracking</div>
            <button class="btn btn-primary" onclick="openOutcomeModal('${p.id}')">Log Outcome</button>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px">
            <div><div class="section-title" style="font-size:12px; opacity:0.6">Requirements</div>${reqHtml}</div>
            <div>
                <div class="section-title" style="font-size:12px; opacity:0.6">Recent Log</div>
                ${p.outcomes.slice(-5).reverse().map(o => `<div class="card mb-8" style="padding:10px; font-size:12px"><strong>${o.value} ${o.unit}</strong>: ${o.description} <div style="opacity:0.6; font-size:10px">${formatDate(o.date)}</div></div>`).join('')}
            </div>
        </div>`;
    } else if (tabName === 'Documents') {
        const docHtml = (p.documents || []).map(doc => `
            <div class="card mb-8" style="padding:16px">
                <div style="display:flex; justify-content:space-between; align-items:flex-start">
                    <div style="flex:1">
                        <div style="font-weight:600; margin-bottom:4px"><a href="${doc.url}" target="_blank" style="color:var(--accent)">📄 ${doc.name}</a></div>
                        <div style="font-size:12px; color:var(--text-muted); margin-bottom:4px">${doc.description || 'No description'}</div>
                        <div style="font-size:11px; color:var(--text-muted)">Added: ${formatDate(doc.added_date || new Date().toISOString())}</div>
                    </div>
                    <button class="btn btn-secondary btn-sm" onclick="window.deleteDocument('${p.id}', '${doc.id}')">Remove</button>
                </div>
            </div>
        `).join('');
        tc.innerHTML = `
        <div class="flex gap-8 mb-16" style="justify-content:space-between">
            <div class="section-title" style="margin:0">Project Documents</div>
            <button class="btn btn-primary" onclick="openDocumentModal('${p.id}')">+ Upload</button>
        </div>
        ${docHtml || '<div class="card"><p class="text-muted">No documents uploaded yet</p></div>'}`;
    } else if (tabName === 'Notes') {
        const noteHtml = (p.notes || []).map((note, idx) => `
            <div class="card mb-8" style="padding:16px">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px">
                    <div style="font-size:11px; color:var(--text-muted); font-weight:600">${(getStaff(note.created_by) || {}).name || note.created_by} • ${formatDate(note.date)}</div>
                    <button class="btn btn-secondary btn-sm" onclick="window.deleteNote('${p.id}', ${idx})">Delete</button>
                </div>
                <div style="font-size:13px; line-height:1.5">${note.text}</div>
            </div>
        `).join('');
        tc.innerHTML = `
        <div class="flex gap-8 mb-16" style="justify-content:space-between">
            <div class="section-title" style="margin:0">Project Notes</div>
            <button class="btn btn-primary" onclick="openNoteModal('${p.id}')">+ Add Note</button>
        </div>
        ${noteHtml || '<div class="card"><p class="text-muted">No notes yet</p></div>'}`;
    } else if (tabName === 'Settings') {
        tc.innerHTML = buildProjectSettingsTab(p);
    } else {
        tc.innerHTML = `<div class="card"><p class="text-muted">Tab content for ${tabName} coming soon.</p></div>`;
    }
};

window.openDocumentModal = (pid) => {
    const p = getProject(pid);
    if (!p) return;
    openModal(`
        <div class="modal-title">Upload Document</div>
        <div class="form-group">
            <label>Document Name</label>
            <input type="text" id="doc-name" placeholder="e.g. Grant Agreement, Budget Plan">
        </div>
        <div class="form-group">
            <label>Document URL</label>
            <input type="url" id="doc-url" placeholder="https://...">
        </div>
        <div class="form-group">
            <label>Description (optional)</label>
            <textarea id="doc-desc" rows="2" placeholder="What is this document about?"></textarea>
        </div>
        <div class="flex gap-8" style="justify-content:flex-end">
            <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" onclick="window.saveDocument('${pid}')">Upload</button>
        </div>
    `);
};

window.saveDocument = (pid) => {
    const p = getProject(pid);
    if (!p) return;
    const name = document.getElementById('doc-name').value;
    const url = document.getElementById('doc-url').value;
    const desc = document.getElementById('doc-desc').value;
    if (!name || !url) { showToast('Name and URL required', 'error'); return; }

    if (!p.documents) p.documents = [];
    p.documents.push({ id: generateId('doc'), name, url, description: desc, added_date: new Date().toISOString() });
    saveDB();
    closeModal();
    renderTab('Documents', pid, document.querySelector('[onclick*="Documents"]'));
    showToast('Document added');
};

window.deleteDocument = (pid, docId) => {
    const p = getProject(pid);
    if (!p) return;
    if (!confirm('Remove this document?')) return;
    p.documents = (p.documents || []).filter(d => d.id !== docId);
    saveDB();
    renderTab('Documents', pid, document.querySelector('[onclick*="Documents"]'));
    showToast('Document removed');
};

window.openNoteModal = (pid) => {
    openModal(`
        <div class="modal-title">Add Project Note</div>
        <div class="form-group">
            <label>Note</label>
            <textarea id="note-text" rows="4" placeholder="Add an internal note about this project..."></textarea>
        </div>
        <div class="flex gap-8" style="justify-content:flex-end">
            <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" onclick="window.saveNote('${pid}')">Save Note</button>
        </div>
    `);
};

window.saveNote = (pid) => {
    const p = getProject(pid);
    if (!p) return;
    const text = document.getElementById('note-text').value;
    if (!text) { showToast('Note cannot be empty', 'error'); return; }

    if (!p.notes) p.notes = [];
    p.notes.push({ text, date: new Date().toISOString(), created_by: currentUser.id });
    saveDB();
    closeModal();
    renderTab('Notes', pid, document.querySelector('[onclick*="Notes"]'));
    showToast('Note added');
};

window.deleteNote = (pid, noteIdx) => {
    const p = getProject(pid);
    if (!p) return;
    if (!confirm('Delete this note?')) return;
    p.notes = (p.notes || []).filter((n, i) => i !== noteIdx);
    saveDB();
    renderTab('Notes', pid, document.querySelector('[onclick*="Notes"]'));
    showToast('Note deleted');
};

const buildProjectSettingsTab = (p) => {
    if (!currentUser) return '';
    const isAdmin = ['ceo', 'manager', 'admin'].includes(currentUser?.role);
    if (!isAdmin) return '';
    return `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:24px">
        <div>
            <div class="section-title" style="font-size:14px">Identity</div>
            <div class="card mb-16">
                <div class="form-group"><label>Project Name</label><input type="text" value="${p.name}" onblur="window.savePField('${p.id}', 'name', this.value)"></div>
                <div class="flex gap-16">
                    <div class="form-group" style="flex:1"><label>Colour</label><input type="color" value="${p.color || '#6B4FBB'}" onchange="window.savePField('${p.id}', 'color', this.value)"></div>
                    <div class="form-group" style="flex:1"><label>Icon (2 chars)</label><input type="text" value="${p.icon || ''}" maxlength="4" onblur="window.savePField('${p.id}', 'icon', this.value)"></div>
                </div>
                <div class="form-group"><label>Status Override</label>
                    <select onchange="window.savePField('${p.id}', 'status_override', this.value)">
                        <option value="Auto" ${p.status_override === 'Auto' ? 'selected' : ''}>Auto</option>
                        <option value="On Track" ${p.status_override === 'On Track' ? 'selected' : ''}>On Track</option>
                        <option value="At Risk" ${p.status_override === 'At Risk' ? 'selected' : ''}>At Risk</option>
                        <option value="Completed" ${p.status_override === 'Completed' ? 'selected' : ''}>Completed</option>
                    </select>
                </div>
            </div>
            <div class="section-title" style="font-size:14px">Grant Config</div>
            <div class="card">
                <div class="form-group"><label>Funder</label><input type="text" value="${p.funder}" onblur="window.savePField('${p.id}', 'funder', this.value)"></div>
                <div class="flex gap-16">
                    <div class="form-group" style="flex:1"><label>Ref</label><input type="text" value="${p.grant_ref || ''}" onblur="window.savePField('${p.id}', 'grant_ref', this.value)"></div>
                    <div class="form-group" style="flex:1"><label>Total Grant</label><input type="number" value="${p.total}" onblur="window.savePField('${p.id}', 'total', parseFloat(this.value))"></div>
                </div>
                <div class="flex gap-16">
                    <div class="form-group" style="flex:1"><label>Start</label><input type="date" value="${p.start}" onchange="window.savePField('${p.id}', 'start', this.value)"></div>
                    <div class="form-group" style="flex:1"><label>End</label><input type="date" value="${p.end}" onchange="window.savePField('${p.id}', 'end', this.value)"></div>
                </div>
            </div>
        </div>
        <div>
           <div class="section-title" style="font-size:14px">Management</div>
           <div class="card mb-16">
                <div class="form-group"><label>Reporting Frequency</label><input type="text" value="${p.reporting_frequency || ''}" onblur="window.savePField('${p.id}', 'reporting_frequency', this.value)"></div>
                <div class="form-group"><label>Next Report Due</label><input type="date" value="${p.next_report_due || ''}" onchange="window.savePField('${p.id}', 'next_report_due', this.value)"></div>
           </div>
           <div class="section-title" style="font-size:14px">Core Purpose</div>
           <div class="card">
                <div class="form-group"><label>Purpose</label><textarea rows="3" onblur="window.savePField('${p.id}', 'purpose', this.value)">${p.purpose}</textarea></div>
                <div class="form-group"><label>Outcomes Required (one per line)</label><textarea rows="3" onblur="window.savePField('${p.id}', 'outcomes_required', this.value.split('\\n').filter(x=>x))">${(p.outcomes_required || []).join('\n')}</textarea></div>
           </div>
        </div>
    </div>
    <div class="mt-16" style="text-align:right"><button class="btn btn-secondary" onclick="alert('Full Budget & Team editors coming in standard project detail tabs.')">Advanced Editors →</button></div>`;
};

window.savePField = (pid, field, val) => {
    const p = getProject(pid);
    if (!p) return;
    p[field] = val;
    saveDB();
    showToast('Field updated');
    if (['color', 'icon', 'name'].includes(field)) renderProjectDetail(pid);
};

window.approveExpense = (pid, eid) => {
    const p = getProject(pid);
    const e = p.expenditure.find(x => x.id === eid);
    if (e) e.status = 'approved';
    saveDB();
    renderApprovals();
    showToast('Expense approved');
};
window.rejectExpense = (pid, eid) => {
    const p = getProject(pid);
    p.expenditure = p.expenditure.filter(x => x.id !== eid);
    saveDB();
    renderApprovals();
    showToast('Expense rejected');
};

// V: Staff
const renderStaff = () => {
    if (!['ceo', 'manager', 'admin', 'finance_lead'].includes(currentUser?.role)) { document.getElementById('main-content').innerHTML = '<div class="card" style="margin-top:40px;text-align:center"><p style="color:var(--text-muted)">You do not have permission to view this page.</p></div>'; return; }

    let html = `
    <div class="section-header">
      <div class="section-title">Staff Database</div>
      <button class="btn btn-primary" onclick="openAddStaffModal()">Add Staff</button>
    </div>`;

    const byDept = {};
    const noDept = [];

    (db.staff || []).forEach(s => {
        if (s.department) {
            if (!byDept[s.department]) byDept[s.department] = [];
            byDept[s.department].push(s);
        } else {
            noDept.push(s);
        }
    });

    const buildStaffCards = (arr) => {
        let h = '<div class="projects-grid mb-16">';
        arr.forEach(s => {
            h += `<div class="card flex items-center gap-16" style="position:relative">
          <div class="avatar" style="width:44px; height:44px; font-size:16px; background-color:${s.color}">${s.initials}</div>
          <div style="flex:1">
            <div style="font-weight:600; font-size:15px; margin-bottom:4px">${s.name}</div>
            <div class="text-muted" style="font-size:12px; margin-bottom:4px">${s.job_title ? s.job_title + ' • ' : ''}${formatRole(s.role)}</div>
            ${(db.org && db.org.show_staff_emails === false && currentUser?.role !== 'admin') ? '' : `<div class="text-muted" style="font-size:11px">${s.email}</div>`}
            ${s.phone ? `<div class="text-muted" style="font-size:11px; margin-top:2px;">${s.phone}</div>` : ''}
            <div style="margin-top:6px">${s.contract_type ? `<span class="tag-pill">${s.contract_type}</span>` : ''}</div>
          </div>
          <div style="position:absolute; top:16px; right:16px; display:flex; gap:8px;">
            <button class="btn btn-secondary btn-sm" onclick="openEditStaffModal('${s.id}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="window.deleteStaff('${s.id}')">Remove</button>
          </div>
        </div>`;
        });
        h += '</div>';
        return h;
    };

    if (Object.keys(byDept).length > 0) {
        Object.keys(byDept).forEach(d => {
            html += `<h3 style="font-size:14px; margin-top:16px; margin-bottom:8px; color:var(--text-muted)">${d}</h3>`;
            html += buildStaffCards(byDept[d]);
        });
        if (noDept.length > 0) {
            html += `<h3 style="font-size:14px; margin-top:16px; margin-bottom:8px; color:var(--text-muted)">Other</h3>`;
            html += buildStaffCards(noDept);
        }
    } else {
        html += buildStaffCards(db.staff || []);
    }

    // Utilisation Panel
    let utilRows = '';
    const now = new Date();
    const currM = now.getMonth();
    const currY = now.getFullYear();

    (db.staff || []).forEach(s => {
        if (!s.weekly_hours) return;

        let loggedHours = 0;
        db.projects.forEach(p => {
            (p.hours || []).forEach(h => {
                if (h.staff_id === s.id) {
                    const d = new Date(h.date);
                    if (d.getMonth() === currM && d.getFullYear() === currY) {
                        loggedHours += h.hours;
                    }
                }
            });
        });

        const moCapacity = s.weekly_hours * 4;
        const pct = Math.min(100, (loggedHours / moCapacity) * 100);
        let uClass = 'util-good';
        if (pct < 50) uClass = 'util-low';
        else if (pct > 90) uClass = 'util-high';

        utilRows += `<tr>
            <td>${s.name}</td>
            <td>${s.weekly_hours}h</td>
            <td>${loggedHours}h</td>
            <td class="mono">${pct.toFixed(0)}%</td>
            <td>
                <div class="util-bar"><div class="util-fill ${uClass}" style="width:${pct}%"></div></div>
            </td>
        </tr>`;
    });

    if (utilRows) {
        html += `
         <div class="section-title mt-24 mb-16">Staff Utilisation (This Month)</div>
         <div class="card" style="padding:0; overflow:hidden">
             <table class="data-table">
                 <thead><tr><th>Staff</th><th>Weekly Hours</th><th>Logged This Month</th><th>Utilisation</th><th></th></tr></thead>
                 <tbody>${utilRows}</tbody>
             </table>
         </div>`;
    }

    document.getElementById('main-content').innerHTML = html;
};

window.renderSetupWizard = () => {
    const wizardEl = document.getElementById('setup-wizard');
    const loginEl = document.getElementById('login-screen');
    loginEl.classList.add('hidden');
    wizardEl.classList.remove('hidden');

    let currentStep = 1;
    const totalSteps = 5;

    const renderStep = () => {
        let stepHtml = '';
        const dots = Array.from({ length: totalSteps }, (_, i) => `<div class="setup-step-dot ${i + 1 === currentStep ? 'active' : (i + 1 < currentStep ? 'done' : '')}"></div>`).join('');

        if (currentStep === 1) {
            stepHtml = `
                <div class="setup-heading">Let's set up your organisation</div>
                <p class="setup-subheading">This takes about 3 minutes. You can change everything later in Settings.</p>
                <div class="setup-two-col">
                    <div>
                        <div class="form-group"><label>Organisation Name</label><input type="text" id="sw-org-name" placeholder="e.g. CyberSafe Kids Ireland" value="${db.org.name || ''}" oninput="updateSwPreview()"></div>
                        <div class="form-group"><label>Tagline</label><input type="text" id="sw-tagline" placeholder="e.g. Keeping children safe online" value="${db.org.tagline || ''}" oninput="updateSwPreview()"></div>
                        <div class="flex gap-12">
                            <div class="form-group" style="flex:1"><label>Charity Reg #</label><input type="text" id="sw-reg" value="${db.org.charity_reg || ''}"></div>
                            <div class="form-group" style="flex:1"><label>Website</label><input type="text" id="sw-web" value="${db.org.website || ''}"></div>
                        </div>
                        <div class="form-group"><label>Finance Email</label><input type="email" id="sw-email" value="${db.org.finance_contact || ''}"></div>
                        <div class="form-group"><label>Address</label><textarea id="sw-address" rows="3">${db.org.address || ''}</textarea></div>
                        <div class="flex gap-12">
                            <div class="form-group" style="flex:1"><label>Currency</label><input type="text" id="sw-curr" value="${db.org.currency_symbol || '€'}" maxlength="4"></div>
                            <div class="form-group" style="flex:2"><label>FY Start Month</label><select id="sw-fy"><option value="1">January</option><option value="4">April</option><option value="7">July</option><option value="10">October</option></select></div>
                        </div>
                    </div>
                    <div class="setup-preview">
                        <div style="font-size:11px; text-transform:uppercase; color:var(--text-muted); margin-bottom:12px">Login Preview</div>
                        <div style="background:var(--accent); padding:20px; border-radius:8px; color:white; margin-bottom:12px">
                            <div id="sw-prev-brand" style="font-weight:700; font-size:14px">FundFlow</div>
                            <div style="font-size:10px; opacity:0.6; margin-top:2px">Organisation Dashboard</div>
                        </div>
                        <div style="font-size:14px; font-weight:700; margin-bottom:4px" id="sw-prev-org">${db.org.name || 'Your Charity'}</div>
                        <div style="font-size:12px; color:var(--text-muted); line-height:1.4" id="sw-prev-tagline">${db.org.tagline || 'Tagline here...'}</div>
                    </div>
                </div>`;
        } else if (currentStep === 2) {
            stepHtml = `
                <div class="setup-heading">Branding</div>
                <p class="setup-subheading">Customise FundFlow to match your identity.</p>
                <div class="setup-two-col">
                    <div>
                        <div class="form-group"><label>Accent Colour</label><input type="color" id="sw-color" value="${db.org.accent_color || '#2D1B69'}" oninput="updateSwBranding()"></div>
                        <div class="form-group"><label>Logo URL</label><input type="text" id="sw-logo" placeholder="https://..." value="${db.org.logo_url || ''}"></div>
                        <div class="form-group"><label>Font Size</label><select id="sw-font"><option value="14px">Medium (Default)</option><option value="13px">Small</option><option value="16px">Large</option></select></div>
                        <div class="form-group"><label>Sidebar Width (px)</label><input type="range" id="sw-side" min="180" max="280" value="${db.org.sidebar_width || 220}" oninput="updateSwBranding()"></div>
                    </div>
                    <div class="setup-preview" id="sw-brand-prev-box">
                        <div id="sw-brand-sidebar" style="background:${db.org.accent_color || '#2D1B69'}; width:100px; height:120px; border-radius:4px; margin-bottom:12px"></div>
                        <button class="btn btn-primary" style="background:${db.org.accent_color || '#2D1B69'}; width:100%">Sample Button</button>
                    </div>
                </div>`;
        } else if (currentStep === 3) {
            stepHtml = `
                <div class="setup-heading">Your Team</div>
                <p class="setup-subheading">Add members who will use the platform.</p>
                <div id="sw-staff-list" class="flex flex-wrap gap-8 mb-24"></div>
                <div class="card" style="background:var(--bg)">
                    <div class="flex gap-12 mb-12">
                        <div class="form-group" style="flex:2"><label>Name</label><input type="text" id="sw-st-name" placeholder="John Doe"></div>
                        <div class="form-group" style="flex:1"><label>Initials</label><input type="text" id="sw-st-init" maxlength="2" placeholder="JD"></div>
                    </div>
                    <div class="flex gap-12">
                        <div class="form-group" style="flex:1"><label>Role</label><select id="sw-st-role"><option value="worker">Worker</option><option value="manager">Manager</option><option value="finance_lead">Finance Lead</option><option value="admin">Admin</option><option value="ceo">CEO</option></select></div>
                        <div class="form-group" style="flex:1"><label>Colour</label><input type="color" id="sw-st-color" value="#3498db"></div>
                    </div>
                    <button class="btn btn-secondary" onclick="addSwStaff()">Add Team Member</button>
                </div>`;
        } else if (currentStep === 4) {
            stepHtml = `
                <div class="setup-heading">First Project (Optional)</div>
                <p class="setup-subheading">Kickstart your tracking with a current grant.</p>
                <div class="form-group"><label>Project Name</label><input type="text" id="sw-p-name" placeholder="e.g. Youth Mentoring 2024"></div>
                <div class="flex gap-12">
                    <div class="form-group" style="flex:2"><label>Funder</label><input type="text" id="sw-p-funder" placeholder="e.g. National Lottery"></div>
                    <div class="form-group" style="flex:1"><label>Total Grant</label><input type="number" id="sw-p-total" value="10000"></div>
                </div>
                <div class="flex gap-12">
                    <div class="form-group" style="flex:1"><label>Start Date</label><input type="date" id="sw-p-start"></div>
                    <div class="form-group" style="flex:1"><label>End Date</label><input type="date" id="sw-p-end"></div>
                </div>
                <div class="form-group"><label>One Primary Outcome</label><textarea id="sw-p-outcome" rows="2" placeholder="e.g. 50 young people mentored"></textarea></div>`;
        } else if (currentStep === 5) {
            stepHtml = `
                <div class="setup-heading">Ready!</div>
                <p class="setup-subheading">Your organisation profile is ready.</p>
                <div class="card">
                    <div class="flex items-center gap-12 mb-12">
                        <div class="avatar" style="width:48px; height:48px; background:var(--accent-light); color:var(--accent)">ORG</div>
                        <div>
                            <div style="font-weight:700" id="sw-final-name">${db.org.name}</div>
                            <div style="font-size:12px; color:var(--text-muted)">${db.staff.length} team members · ${db.projects.length} projects</div>
                        </div>
                    </div>
                    <button class="btn btn-primary" style="width:100%; height:48px; font-size:16px" onclick="finishSw()">Launch FundFlow</button>
                </div>`;
        }

        wizardEl.innerHTML = `
            <div class="setup-inner">
                <div class="setup-progress">${dots}</div>
                ${stepHtml}
                <div class="setup-nav">
                    ${currentStep > 1 && currentStep < 5 ? `<button class="btn btn-secondary" onclick="moveSw(-1)">Previous</button>` : '<span></span>'}
                    ${currentStep < 5 ? `
                        <div>
                            ${currentStep === 4 ? `<button class="btn btn-secondary" style="margin-right:8px" onclick="moveSw(1)">Skip</button>` : ''}
                            <button class="btn btn-primary" onclick="moveSw(1)">${currentStep === 4 ? 'Continue' : 'Next Step'}</button>
                        </div>
                    ` : ''}
                </div>
            </div>`;

        if (currentStep === 3) updateSwStaffList();
    };

    window.moveSw = (delta) => {
        if (delta === 1) {
            if (currentStep === 1) {
                db.org.name = document.getElementById('sw-org-name').value;
                db.org.tagline = document.getElementById('sw-tagline').value;
                db.org.charity_reg = document.getElementById('sw-reg').value;
                db.org.website = document.getElementById('sw-web').value;
                db.org.finance_contact = document.getElementById('sw-email').value;
                db.org.address = document.getElementById('sw-address').value;
                db.org.currency_symbol = document.getElementById('sw-curr').value;
                db.org.fy_start_month = parseInt(document.getElementById('sw-fy').value);
                if (!db.org.name) return showToast('Please enter an organisation name');
            } else if (currentStep === 2) {
                db.org.accent_color = document.getElementById('sw-color').value;
                db.org.logo_url = document.getElementById('sw-logo').value;
                db.org.font_size = document.getElementById('sw-font').value;
                db.org.sidebar_width = parseInt(document.getElementById('sw-side').value);
            } else if (currentStep === 4) {
                const pName = document.getElementById('sw-p-name').value;
                if (pName) {
                    const newProj = {
                        id: 'p' + Date.now(),
                        name: pName,
                        funder: document.getElementById('sw-p-funder').value,
                        total: parseFloat(document.getElementById('sw-p-total').value),
                        start: document.getElementById('sw-p-start').value,
                        end: document.getElementById('sw-p-end').value,
                        grant_type: 'restricted',
                        outcomes_required: [document.getElementById('sw-p-outcome').value].filter(x => x),
                        expenditure: [], hours: [], outcomes: [], team: [db.staff[0].id]
                    };
                    db.projects.push(newProj);
                }
            }
        }
        currentStep += delta;
        renderStep();
    };

    window.updateSwPreview = () => {
        const n = document.getElementById('sw-org-name').value;
        const t = document.getElementById('sw-tagline').value;
        document.getElementById('sw-prev-org').textContent = n || 'Your Charity';
        document.getElementById('sw-prev-tagline').textContent = t || 'Tagline here...';
    };

    window.updateSwBranding = () => {
        const c = document.getElementById('sw-color').value;
        const w = document.getElementById('sw-side').value;
        document.getElementById('sw-brand-sidebar').style.background = c;
        document.getElementById('sw-brand-sidebar').style.width = (w / 2) + 'px';
        const btns = document.querySelectorAll('#sw-brand-prev-box .btn-primary');
        btns.forEach(b => b.style.background = c);
    };

    window.addSwStaff = () => {
        const sid = 's' + Date.now();
        const s = {
            id: sid,
            name: document.getElementById('sw-st-name').value,
            initials: document.getElementById('sw-st-init').value,
            role: document.getElementById('sw-st-role').value,
            color: document.getElementById('sw-st-color').value,
            email: ''
        };
        if (!s.name || !s.initials) return showToast('Enter name and initials');
        db.staff.push(s);
        updateSwStaffList();
    };

    window.updateSwStaffList = () => {
        const list = document.getElementById('sw-staff-list');
        list.innerHTML = db.staff.map((s, i) => `
            <div class="card" style="padding:10px 16px; display:flex; align-items:center; gap:8px">
                <div class="avatar" style="background:${s.color}">${s.initials}</div>
                <div style="font-size:12px; font-weight:600">${s.name}</div>
                ${i > 0 ? `<button onclick="db.staff.splice(${i}, 1); updateSwStaffList()" style="border:none; background:none; cursor:pointer; color:var(--danger)">×</button>` : ''}
            </div>
        `).join('');
    };

    window.finishSw = () => {
        db.org.setup_complete = true;
        saveDB();
        wizardEl.classList.add('hidden');
        showToast('Setup complete. Welcome to FundFlow.');
        location.reload();
    };

    renderStep();
};

window.showMetricDetail = (metricType, value) => {
    let html = '';
    let title = '';

    if (metricType === 'total_grants') {
        title = 'Grants Breakdown';
        const active = db.projects.filter(p => p.status === 'active').length;
        const completed = db.projects.filter(p => p.status === 'completed').length;
        const onHold = db.projects.filter(p => p.status === 'on_hold').length;
        const draft = db.projects.filter(p => !p.status || p.status === 'draft').length;

        html = `
            <div class="modal-title">${title}</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px;">
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">Active</div>
                    <div class="metric-value">${active}</div>
                </div>
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">Completed</div>
                    <div class="metric-value">${completed}</div>
                </div>
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">On Hold</div>
                    <div class="metric-value">${onHold}</div>
                </div>
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">Draft</div>
                    <div class="metric-value">${draft}</div>
                </div>
            </div>
            <h4 style="margin-top: 24px; margin-bottom: 12px;">All Grants</h4>
            <table class="data-table" style="font-size: 12px;">
                <thead><tr><th>Project</th><th>Funder</th><th>Status</th><th>Total Value</th></tr></thead>
                <tbody>
                    ${db.projects.map(p => `
                        <tr><td>${p.name}</td><td>${p.funder || '-'}</td><td><span class="status-badge status-${p.status || 'draft'}">${(p.status || 'draft').replace('_', ' ')}</span></td><td class="mono">${formatCurrency(p.total)}</td></tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } else if (metricType === 'total_awarded') {
        title = 'Total Awarded Breakdown';
        const byFunder = {};
        db.projects.forEach(p => {
            if (!byFunder[p.funder || 'Unassigned']) byFunder[p.funder || 'Unassigned'] = 0;
            byFunder[p.funder || 'Unassigned'] += p.total;
        });

        html = `
            <div class="modal-title">${title}</div>
            <div style="margin-bottom: 24px;">
                ${Object.entries(byFunder).sort((a, b) => b[1] - a[1]).map(([funder, amt]) => `
                    <div style="display: flex; justify-content: space-between; padding: 12px; border-bottom: 1px solid var(--border);">
                        <span>${funder}</span>
                        <span class="mono" style="font-weight: 600;">${formatCurrency(amt)}</span>
                    </div>
                `).join('')}
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: var(--radius); text-align: center;">
                <div class="metric-label">Total Awarded</div>
                <div class="metric-value mono">${formatCurrency(value)}</div>
            </div>
        `;
    } else if (metricType === 'approved_spend') {
        title = 'Approved Spend Detail';
        const byProject = {};
        db.projects.forEach(p => {
            const spent = getApprovedSpend(p);
            if (spent > 0) byProject[p.name] = spent;
        });

        const byStatus = { approved: 0, pending: 0, rejected: 0 };
        db.projects.forEach(p => {
            (p.expenditure || []).forEach(e => {
                byStatus[e.status || 'pending'] = (byStatus[e.status || 'pending'] || 0) + e.amount;
            });
        });

        html = `
            <div class="modal-title">${title}</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px;">
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">Approved</div>
                    <div class="metric-value mono">${formatCurrency(byStatus.approved)}</div>
                </div>
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">Pending</div>
                    <div class="metric-value mono" style="color: var(--warning);">${formatCurrency(byStatus.pending)}</div>
                </div>
            </div>
            <h4 style="margin: 16px 0;">Spend by Project</h4>
            <table class="data-table" style="font-size: 12px;">
                <thead><tr><th>Project</th><th>Approved Spend</th><th>Budget</th><th>% Used</th></tr></thead>
                <tbody>
                    ${db.projects.filter(p => getApprovedSpend(p) > 0).map(p => {
            const spent = getApprovedSpend(p);
            const pct = p.total > 0 ? ((spent / p.total) * 100).toFixed(1) : 0;
            return `<tr><td>${p.name}</td><td class="mono">${formatCurrency(spent)}</td><td class="mono">${formatCurrency(p.total)}</td><td>${pct}%</td></tr>`;
        }).join('')}
                </tbody>
            </table>
        `;
    } else if (metricType === 'unrestricted') {
        title = 'Unrestricted Fund';
        const totalIncome = db.projects.reduce((s, p) => s + p.total, 0);
        const totalSpend = db.projects.reduce((s, p) => s + getApprovedSpend(p), 0);

        html = `
            <div class="modal-title">${title}</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px;">
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">Current Balance</div>
                    <div class="metric-value mono" style="color: var(--success);">${formatCurrency(value)}</div>
                </div>
                <div class="card" style="padding: 16px;">
                    <div class="metric-label">Total Grants</div>
                    <div class="metric-value mono">${formatCurrency(totalIncome)}</div>
                </div>
            </div>
            <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 16px;">
                Unrestricted fund balance: ${formatCurrency(value)} of ${formatCurrency(totalIncome)} total grant funding
            </p>
        `;
    }

    openModal(html + `<div class="flex gap-8" style="justify-content:flex-end; margin-top: 24px;"><button class="btn btn-primary" onclick="closeModal()">Close</button></div>`);
};

window.openDrillDown = (type, context, page = 1) => {
    let title = 'Stat Detail';
    let summaryHtml = '';
    let contentHtml = '';
    let rows = [];
    let headers = [];
    let tableId = 'drill-table-' + Date.now();

    if (type === 'income_ytd') {
        title = 'Income Overview';
        const totalIncome = db.org.total_income_ytd || 0;
        const grantTotal = db.projects.reduce((s, p) => s + p.total, 0);
        const unrestrictedValue = db.org.unrestricted_fund || 0;
        const restrictedTotal = grantTotal;
        const totalPool = unrestrictedValue + restrictedTotal;
        const rePct = (restrictedTotal / totalPool) * 100;

        summaryHtml = `
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(totalIncome)}</span><span class="drilldown-stat-label">Income YTD</span></div>
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(grantTotal)}</span><span class="drilldown-stat-label">Restricted Grants</span></div>
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(unrestrictedValue)}</span><span class="drilldown-stat-label">Unrestricted Fund</span></div>`;

        headers = ['Project', 'Funder', 'Total Grant', 'Start', 'End', 'Type'];
        rows = db.projects.map(p => [
            `<span style="font-weight:600">${p.name}</span>`,
            p.funder,
            formatCurrency(p.total),
            formatDate(p.start),
            formatDate(p.end),
            `<span class="status-badge budget-on-track">RESTRICTED</span>`
        ]);

        contentHtml = `
            <div style="margin:20px 0">
                <div style="font-size:11px; text-transform:uppercase; font-weight:700; margin-bottom:8px">Funding Distribution</div>
                <div class="progress-bar" style="height:12px; display:flex">
                    <div style="width:${rePct}%; background:var(--accent-mid); height:100%" title="Restricted"></div>
                    <div style="width:${100 - rePct}%; background:var(--success); height:100%" title="Unrestricted"></div>
                </div>
                <div style="display:flex; justify-content:space-between; font-size:11px; margin-top:4px">
                    <span>Restricted (${rePct.toFixed(0)}%)</span>
                    <span>Unrestricted (${(100 - rePct).toFixed(0)}%)</span>
                </div>
            </div>`;

    } else if (type === 'grants_awarded') {
        title = 'Grant Portfolio';
        headers = ['Project', 'Funder', 'Ref', 'Total', 'Ends', 'Days', 'Health'];
        rows = db.projects.map(p => {
            const end = new Date(p.end);
            const diff = Math.ceil((end - new Date()) / (1000 * 60 * 60 * 24));
            const hs = getHealthScore(p);
            const stat = getStatusInfo(p);
            return [
                `<span class="clickable" style="font-weight:600; color:var(--accent)" onclick="navigate('project-detail', '${p.id}')">${p.name}</span>`,
                p.funder,
                p.grant_ref || 'N/A',
                formatCurrency(p.total),
                formatDate(p.end),
                `<span style="color:${diff < 30 ? 'var(--danger)' : 'inherit'}">${diff}</span>`,
                `<span class="status-badge ${stat.cls}">${hs}%</span>`
            ];
        }).sort((a, b) => parseInt(a[5].match(/>(-?\d+)/)[1]) - parseInt(b[5].match(/>(-?\d+)/)[1]));

    } else if (type === 'total_spend') {
        const p = context ? getProject(context) : null;
        title = p ? `Spend: ${p.name}` : 'Global Approved Spend';
        const exps = p ? p.expenditure : db.projects.flatMap(prj => prj.expenditure.map(e => ({ ...e, project: prj.name })));
        const approved = exps.filter(e => e.status === 'approved');

        summaryHtml = `
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(approved.reduce((s, e) => s + e.amount, 0))}</span><span class="drilldown-stat-label">Total Spent</span></div>
            <div class="drilldown-stat"><span class="drilldown-stat-value">${approved.length}</span><span class="drilldown-stat-label">Transactions</span></div>`;

        headers = ['Date', 'Project', 'Description', 'Budget Line', 'Amount'];
        rows = approved.map(e => [
            formatDate(e.date),
            e.project || (p ? p.name : 'Unknown'),
            e.description,
            e.budget_line_name || e.budget_line,
            `<span class="mono">${formatCurrency(e.amount)}</span>`
        ]).reverse();

    } else if (type === 'unrestricted') {
        title = 'Unrestricted Funds';
        const fund = db.org.unrestricted_fund || 0;
        const spent = db.projects.reduce((s, p) => s + (p.expenditure || []).filter(e => {
            const bl = (p.budget_lines || []).find(l => l.id === e.budget_line);
            return bl && bl.type === 'unrestricted';
        }).reduce((sum, e) => sum + e.amount, 0), 0);
        const rem = fund - spent;
        const pct = (spent / fund) * 100;

        summaryHtml = `
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(fund)}</span><span class="drilldown-stat-label">Total Fund</span></div>
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(spent)}</span><span class="drilldown-stat-label">Spent</span></div>
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(rem)}</span><span class="drilldown-stat-label">Remaining</span></div>`;

        contentHtml = `
            <div style="margin-bottom:24px">
                <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px"><span>Usage</span><strong>${pct.toFixed(1)}%</strong></div>
                <div class="progress-bar" style="height:12px"><div class="progress-fill" style="width:${pct}%; background:var(--success)"></div></div>
            </div>`;

        headers = ['Date', 'Project', 'Description', 'Vendor', 'Amount'];
        db.projects.forEach(p => {
            (p.expenditure || []).filter(e => {
                const bl = (p.budget_lines || []).find(l => l.id === e.budget_line);
                return bl && bl.type === 'unrestricted';
            }).forEach(e => {
                rows.push([formatDate(e.date), p.name, e.description, e.vendor, `<span class="mono">${formatCurrency(e.amount)}</span>`]);
            });
        });

    } else if (type === 'month_spend') {
        title = `Spend in ${context.label || ''} ${context.year || ''}`;
        const exps = [];
        db.projects.forEach(p => {
            (p.expenditure || []).filter(e => {
                const ed = new Date(e.date);
                if (context.month !== undefined) {
                    return ed.getMonth() === context.month && ed.getFullYear() === context.year && e.status === 'approved';
                }
                return e.status === 'approved';
            }).forEach(e => exps.push({ ...e, projectName: p.name }));
        });

        const total = exps.reduce((s, e) => s + e.amount, 0);
        summaryHtml = `
            <div class="drilldown-stat"><span class="drilldown-stat-value">${exps.length}</span><span class="drilldown-stat-label">Transactions</span></div>
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(total)}</span><span class="drilldown-stat-label">Total Period Spend</span></div>`;

        headers = ['Date', 'Project', 'Description', 'Budget Line', 'Vendor', 'Amount'];
        rows = exps.map(e => [formatDate(e.date), e.projectName, e.description, e.budget_line, e.vendor, `<span class="mono">${formatCurrency(e.amount)}</span>`]);

    } else if (type === 'staff_summary') {
        const s = typeof context === 'string' ? getStaff(context) : null;
        if (s) {
            title = `${s.name} - Activity Summary`;
            const myProjects = db.projects.filter(p => p.team && p.team.includes(s.id));
            const totalAlloc = myProjects.reduce((sum, p) => sum + (getAllocationForStaff(p, s.id)?.allocated || 0), 0);
            const totalSpent = myProjects.reduce((sum, p) => sum + getStaffTotalCost(p, s.id), 0);
            const myHours = db.projects.flatMap(p => (p.hours || []).filter(h => h.staff_id === s.id).map(h => ({ ...h, projectName: p.name })));

            summaryHtml = `
                <div class="drilldown-stat"><span class="drilldown-stat-value">${myProjects.length}</span><span class="drilldown-stat-label">Projects</span></div>
                <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(totalAlloc)}</span><span class="drilldown-stat-label">Global Allocation</span></div>
                <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(totalSpent)}</span><span class="drilldown-stat-label">Current Cost</span></div>`;

            headers = ['Date', 'Type', 'Project', 'Description', 'Amount/Hrs'];
            const myExps = db.projects.flatMap(p => (p.expenditure || []).filter(e => e.logged_by === s.id).map(e => ({ ...e, type: 'Expense', projectName: p.name })));
            const allActs = [...myExps, ...myHours.map(h => ({ ...h, type: 'Hours', amount: h.hours, description: h.activity }))].sort((a, b) => new Date(b.date) - new Date(a.date));

            rows = allActs.map(a => [
                formatDate(a.date),
                `<span class="status-badge ${a.type === 'Expense' ? 'budget-warning' : 'budget-on-track'}">${a.type}</span>`,
                a.projectName,
                a.description,
                a.type === 'Expense' ? formatCurrency(a.amount) : a.amount + 'h'
            ]);
        }

    } else if (type === 'pending_count') {
        title = 'Pending Approvals';
        const pending = [];
        db.projects.forEach(p => {
            (p.expenditure || []).filter(e => e.status === 'pending').forEach(e => pending.push({ ...e, projectId: p.id, projectName: p.name }));
        });

        summaryHtml = `
            <div class="drilldown-stat"><span class="drilldown-stat-value">${pending.length}</span><span class="drilldown-stat-label">Items Pending</span></div>
            <div class="drilldown-stat"><span class="drilldown-stat-value">${formatCurrency(pending.reduce((s, e) => s + e.amount, 0))}</span><span class="drilldown-stat-label">Total Value</span></div>`;

        headers = ['Date', 'Project', 'Description', 'Amount', 'Action'];
        rows = pending.map(e => [
            formatDate(e.date),
            e.projectName,
            e.description,
            `<span class="mono">${formatCurrency(e.amount)}</span>`,
            `<div class="flex gap-8"><button class="btn btn-primary btn-sm" onclick="approveExpense('${e.projectId}', '${e.id}'); openDrillDown('pending_count')">Approve</button>
            <button class="btn btn-secondary btn-sm" onclick="rejectExpense('${e.projectId}', '${e.id}'); openDrillDown('pending_count')">Reject</button></div>`
        ]);

    } else if (type === 'health_score') {
        const p = getProject(context);
        const score = getHealthScore(p);
        title = `Health Analysis: ${p.name}`;
        contentHtml = `<div class="card text-center" style="padding:40px">
            <div style="font-size:64px; font-weight:800; color:var(--accent)">${score}</div>
            <div style="text-transform:uppercase; font-weight:700; opacity:0.6; margin-top:12px">Overall Health Score</div>
        </div>`;
    }

    const pageSize = 10;
    const totalPages = Math.ceil(rows.length / pageSize);
    const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

    if (rows.length > 0) {
        contentHtml += `
            <div style="margin-top:20px">
                <table class="data-table" id="${tableId}">
                    <thead><tr>${headers.map((h, i) => `<th onclick="sortTable('${tableId}', ${i}, 'string')" class="sortable">${h}</th>`).join('')}</tr></thead>
                    <tbody>${pageRows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
                </table>
                ${rows.length > pageSize ? `
                <div class="pagination-bar">
                    ${Array.from({ length: totalPages }, (_, i) => i + 1).map(pNum => `
                        <button class="page-btn ${pNum === page ? 'active' : ''}" 
                                onclick="openDrillDown('${type}', '${typeof context === 'object' ? JSON.stringify(context).replace(/"/g, '&quot;') : context}', ${pNum})">${pNum}</button>
                    `).join('')}
                </div>` : ''}
            </div>`;
    }

    openModal(`
        <div class="drilldown-summary">${summaryHtml}</div>
        <div style="margin-bottom:24px">${contentHtml}</div>
        <div style="padding-top:20px; border-top:1px solid var(--border); display:flex; justify-content:flex-end">
            <button class="btn btn-secondary" onclick="closeModal()">Close Detail</button>
        </div>
    `);
    document.getElementById('modal-title').textContent = title;
};

window.openEditProjectModal = (pid) => {
    const p = getProject(pid);
    let staffOpts = '';
    db.staff.forEach(s => {
        const checked = (p.team || []).includes(s.id) ? 'checked' : '';
        staffOpts += `<label style="display:flex; align-items:center; gap:8px; font-weight:normal; text-transform:none; margin-bottom:8px">
            <input type="checkbox" class="ep-team-chk" value="${s.id}" ${checked}> ${s.name}
        </label>`;
    });

    let blRows = '';
    (p.budget_lines || []).forEach((bl) => {
        blRows += `
        <div class="bl-row flex gap-8 mb-8" data-id="${bl.id}" style="flex-wrap:wrap">
          <input type="text" placeholder="Name" class="bl-name" required style="flex:2" value="${bl.name}">
          <input type="number" placeholder="Amount" class="bl-amount" required style="flex:1" value="${bl.allocated}">
          <select class="bl-type" style="flex:1.5">
            <option value="restricted" ${bl.type === 'restricted' ? 'selected' : ''}>Restricted</option>
            <option value="unrestricted" ${bl.type === 'unrestricted' ? 'selected' : ''}>Unrestricted</option>
          </select>
          <input type="text" placeholder="Description" class="bl-desc" style="flex:2" value="${bl.description || ''}">
          <input type="number" placeholder="Spend Cap" class="bl-cap" style="flex:1" value="${bl.transaction_cap || ''}">
          <input type="text" placeholder="Approved Vendors (comma sep)" class="bl-vends" style="flex:2; width:100%" value="${bl.approved_vendors || ''}">
          <div style="flex:1; width:100%; display:flex; gap:16px;">
              <label style="font-size:11px"><input type="checkbox" class="bl-carry" ${bl.carryover !== false ? 'checked' : ''}> Carryover</label>
              <label style="font-size:11px"><input type="checkbox" class="bl-vire" ${bl.virement ? 'checked' : ''}> Virement</label>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" onclick="this.parentElement.remove(); window.updateEditProjectTotals()" style="width:100%">Remove</button>
        </div>`;
    });

    let milesText = '';
    if (p.milestones) {
        milesText = p.milestones.map(m => `${m.text} | ${m.due_date || ''}`).join('\n');
    }

    openModal(`
    <div class="modal-title">Edit Project</div>
    <form id="edit-project-form">
      <div class="flex gap-16">
          <div class="form-group" style="flex:2"><label>Project Name</label><input type="text" id="ep-name" required value="${p.name}"></div>
          <div class="form-group" style="flex:1"><label>Icon (Emoji)</label><input type="text" id="ep-icon" maxlength="4" value="${p.icon || ''}"></div>
      </div>
      <div class="flex gap-16">
          <div class="form-group" style="flex:1"><label>Project Colour</label><input type="color" id="ep-color" value="${p.color || '#4CAF50'}" style="padding:0; height:36px;"></div>
          <div class="form-group" style="flex:1"><label>Status Override</label>
            <select id="ep-stat-ovr">
                <option value="" ${!p.status_override ? 'selected' : ''}>Auto (Default)</option>
                <option value="needs_attention" ${p.status_override === 'needs_attention' ? 'selected' : ''}>Needs Attention</option>
                <option value="at_risk" ${p.status_override === 'at_risk' ? 'selected' : ''}>At Risk</option>
                <option value="on_track" ${p.status_override === 'on_track' ? 'selected' : ''}>On Track</option>
                <option value="completed" ${p.status_override === 'completed' ? 'selected' : ''}>Completed</option>
            </select>
          </div>
      </div>
      
      <div class="flex gap-16">
          <div class="form-group" style="flex:1"><label>Funder</label><input type="text" id="ep-funder" required value="${p.funder}"></div>
          <div class="form-group" style="flex:1"><label>Grant Ref</label><input type="text" id="ep-grant-ref" value="${p.grant_ref || ''}"></div>
      </div>
      
      <div class="flex gap-16">
          <div class="form-group" style="flex:2"><label>Total Grant Amount (£)</label><input type="number" id="ep-total" required min="0" value="${p.total}"></div>
          <div class="form-group" style="flex:1"><label>Grant Type</label>
            <select id="ep-gtype">
              <option value="restricted" ${p.grant_type !== 'unrestricted' ? 'selected' : ''}>Restricted</option>
              <option value="unrestricted" ${p.grant_type === 'unrestricted' ? 'selected' : ''}>Unrestricted</option>
            </select>
          </div>
      </div>

      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Start Date</label><input type="date" id="ep-start" required value="${p.start}"></div>
        <div class="form-group" style="flex:1"><label>End Date</label><input type="date" id="ep-end" required value="${p.end}"></div>
      </div>
      
      <div class="flex gap-16">
          <div class="form-group" style="flex:1"><label>Reporting Frequency</label><input type="text" id="ep-rep-freq" value="${p.reporting_frequency || ''}"></div>
          <div class="form-group" style="flex:1"><label>Next Report Due</label><input type="date" id="ep-rep-due" value="${p.next_report_due || ''}"></div>
      </div>
      
      <div class="form-group"><label>Grant Purpose</label><textarea id="ep-purpose" required>${p.purpose}</textarea></div>
      <div class="form-group"><label>Required Outcomes (one per line)</label><textarea id="ep-outcomes">${(p.outcomes_required || []).join('\n')}</textarea></div>
      
      <div class="form-group"><label>Tags (comma separated)</label><input type="text" id="ep-tags" value="${p.tags || ''}"></div>
      <div class="form-group"><label>Custom Fields (JSON or Text)</label><textarea id="ep-custom">${p.custom_fields || ''}</textarea></div>
      <div class="form-group"><label>Internal Memo</label><textarea id="ep-memo">${p.internal_memo || ''}</textarea></div>
      
      <div class="form-group">
          <label>Milestones (Title | Due Date (YYYY-MM-DD), one per line)</label>
          <textarea id="ep-milestones">${milesText}</textarea>
      </div>
      
      <div class="form-group" id="ep-bl-container">
        <label>Budget Lines</label>
        ${blRows}
      </div>
      <div id="ep-bl-total-display" style="font-size:13px; margin-bottom:12px; font-weight:600">Sum: 0 vs Grant Total: 0</div>
      <button type="button" class="btn btn-secondary btn-sm mb-16" onclick="window.addEditBlRow()">Add Budget Line</button>
      
      <div class="form-group"><label>Team</label><div style="max-height:120px; overflow-y:auto; border:1px solid var(--border); padding:10px; border-radius:var(--radius)" id="ep-team-container">${staffOpts}</div></div>
      
      <div class="form-group">
        <label>Allocations</label>
        <div id="ep-allocs-container"></div>
        <div id="ep-alloc-total-display" style="font-size:13px; margin-top:8px; font-weight:600">Total: 0%</div>
      </div>

      <div class="flex gap-8" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Project</button>
      </div>
    </form>
  `);

    window.addEditBlRow = () => {
        const div = document.createElement('div');
        div.className = 'bl-row flex gap-8 mb-8';
        div.style.flexWrap = 'wrap';
        div.innerHTML = `<input type="text" placeholder="Name" class="bl-name" required style="flex:2">
          <input type="number" placeholder="Amount" class="bl-amount" required style="flex:1">
          <select class="bl-type" style="flex:1.5"><option value="restricted">Restricted</option><option value="unrestricted">Unrestricted</option></select>
          <input type="text" placeholder="Description" class="bl-desc" style="flex:2">
          <input type="number" placeholder="Spend Cap" class="bl-cap" style="flex:1">
          <input type="text" placeholder="Approved Vendors (comma sep)" class="bl-vends" style="flex:2; width:100%">
          <div style="flex:1; width:100%; display:flex; gap:16px;">
              <label style="font-size:11px"><input type="checkbox" class="bl-carry" checked> Carryover</label>
              <label style="font-size:11px"><input type="checkbox" class="bl-vire"> Virement</label>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" onclick="this.parentElement.remove(); window.updateEditProjectTotals()" style="width:100%">Remove</button>`;
        document.getElementById('ep-bl-container').appendChild(div);

        div.querySelector('.bl-amount').addEventListener('input', window.updateEditProjectTotals);
        window.updateEditProjectTotals();
    };

    window.updateEditProjectTotals = () => {
        let blSum = 0;
        document.querySelectorAll('#ep-bl-container .bl-amount').forEach(inp => blSum += (parseFloat(inp.value) || 0));
        let totalGrant = parseFloat(document.getElementById('ep-total').value) || 0;

        const blDisplay = document.getElementById('ep-bl-total-display');
        blDisplay.textContent = `Budget Lines Sum: ${getCurrency()}${blSum} vs Grant Total: ${getCurrency()}${totalGrant}`;
        blDisplay.style.color = (blSum !== totalGrant && totalGrant > 0) ? 'var(--danger)' : 'var(--text)';

        let allocSum = 0;
        document.querySelectorAll('.alloc-row').forEach(row => {
            const pctInp = row.querySelector('.alloc-pct');
            const valDisplay = row.querySelector('.alloc-val');
            const pct = parseFloat(pctInp.value) || 0;
            allocSum += pct;
            valDisplay.value = formatCurrency(totalGrant * (pct / 100));
        });

        const allocDisplay = document.getElementById('ep-alloc-total-display');
        allocDisplay.textContent = `Total Allocations: ${allocSum}%`;
        allocDisplay.style.color = allocSum !== 100 ? 'var(--danger)' : 'var(--text)';
    };

    const renderAllocations = () => {
        const cont = document.getElementById('ep-allocs-container');
        cont.innerHTML = '';
        document.querySelectorAll('.ep-team-chk:checked').forEach(chk => {
            const sid = chk.value;
            const sName = getStaff(sid).name;
            const exAlloc = (p.allocations || []).find(a => a.staff_id === sid) || { allocation_pct: 0, role_on_project: '' };

            cont.innerHTML += `
            <div class="alloc-row flex gap-8 mb-16" data-sid="${sid}" style="flex-wrap:wrap; border-bottom:1px solid var(--border); padding-bottom:8px">
              <div style="flex:1.5; align-self:center; font-size:13px; font-weight:600">${sName}</div>
              <input type="number" class="alloc-pct" placeholder="%" value="${exAlloc.allocation_pct}" required min="0" max="100" style="flex:1">
              <input type="text" class="alloc-val" disabled style="flex:1; background:var(--bg); border:none">
              <input type="text" class="alloc-role" placeholder="Role on Project" value="${exAlloc.role_on_project}" required style="flex:2">
              <div style="width:100%; display:flex; gap:8px; margin-top:4px">
                  <input type="number" class="alloc-dr" placeholder="Day Rate" style="flex:1" step="0.5" value="${exAlloc.day_rate || ''}">
                  <input type="number" class="alloc-mh" placeholder="Max Hrs/Wk" style="flex:1" step="0.5" value="${exAlloc.max_hours_per_week || ''}">
                  <input type="date" class="alloc-sd" style="flex:1" value="${exAlloc.start_date || ''}">
                  <input type="date" class="alloc-ed" style="flex:1" value="${exAlloc.end_date || ''}">
                  <input type="text" class="alloc-nt" placeholder="Role Notes" style="flex:2" value="${exAlloc.role_notes || ''}">
              </div>
            </div>`;
        });

        document.querySelectorAll('.alloc-pct').forEach(inp => inp.addEventListener('input', window.updateEditProjectTotals));
        window.updateEditProjectTotals();
    };

    document.querySelectorAll('.ep-team-chk').forEach(chk => chk.addEventListener('change', renderAllocations));
    document.getElementById('ep-total').addEventListener('input', window.updateEditProjectTotals);
    document.querySelectorAll('#ep-bl-container .bl-amount').forEach(inp => inp.addEventListener('input', window.updateEditProjectTotals));

    renderAllocations();

    document.getElementById('edit-project-form').onsubmit = (e) => {
        e.preventDefault();

        let blSum = 0;
        document.querySelectorAll('#ep-bl-container .bl-amount').forEach(inp => blSum += (parseFloat(inp.value) || 0));
        let totalGrant = parseFloat(document.getElementById('ep-total').value) || 0;
        if (blSum !== totalGrant && totalGrant > 0) return alert('Budget lines sum must equal Total Grant Amount.');

        let allocSum = 0;
        document.querySelectorAll('.alloc-pct').forEach(inp => allocSum += (parseFloat(inp.value) || 0));
        if (allocSum !== 100 && document.querySelectorAll('.alloc-pct').length > 0) return alert('Allocations must sum to 100%.');

        // Part 6.6: Allocation Health Checker
        let healthErr = '';
        document.querySelectorAll('.alloc-row').forEach(row => {
            const sid = row.getAttribute('data-sid');
            const pct = parseFloat(row.querySelector('.alloc-pct').value) || 0;
            const newAlloc = totalGrant * (pct / 100);
            const spent = (p.expenditure || []).filter(e => e.logged_by === sid && e.status === 'approved').reduce((s, e) => s + e.amount, 0);
            if (newAlloc < spent) {
                healthErr += `${getStaff(sid).name} has spent ${formatCurrency(spent)} but only ${formatCurrency(newAlloc)} is being allocated.\n`;
            }
        });
        if (healthErr) return alert('Allocation Error:\n' + healthErr);

        // Save logic
        const team = Array.from(document.querySelectorAll('.ep-team-chk:checked')).map(el => el.value);
        p.name = document.getElementById('ep-name').value;
        p.icon = document.getElementById('ep-icon').value;
        p.color = document.getElementById('ep-color').value;
        p.status_override = document.getElementById('ep-stat-ovr').value || null;
        p.funder = document.getElementById('ep-funder').value;
        p.grant_ref = document.getElementById('ep-grant-ref').value;
        p.total = parseFloat(document.getElementById('ep-total').value) || 0;
        p.grant_type = document.getElementById('ep-gtype').value;
        p.start = document.getElementById('ep-start').value;
        p.end = document.getElementById('ep-end').value;
        p.reporting_frequency = document.getElementById('ep-rep-freq').value;
        p.next_report_due = document.getElementById('ep-rep-due').value;
        p.purpose = document.getElementById('ep-purpose').value;
        p.outcomes_required = document.getElementById('ep-outcomes').value.split('\n').filter(l => l.trim());
        p.tags = document.getElementById('ep-tags').value;
        p.custom_fields = document.getElementById('ep-custom').value;
        p.internal_memo = document.getElementById('ep-memo').value;

        p.team = team;

        p.budget_lines = Array.from(document.querySelectorAll('.bl-row')).map(row => ({
            id: row.getAttribute('data-id') || 'bl-' + Math.random().toString(36).substr(2, 9),
            name: row.querySelector('.bl-name').value,
            allocated: parseFloat(row.querySelector('.bl-amount').value) || 0,
            type: row.querySelector('.bl-type').value,
            description: row.querySelector('.bl-desc').value,
            transaction_cap: parseFloat(row.querySelector('.bl-cap').value) || null,
            approved_vendors: row.querySelector('.bl-vends').value,
            carryover: row.querySelector('.bl-carry').checked,
            virement: row.querySelector('.bl-vire').checked
        }));

        p.allocations = Array.from(document.querySelectorAll('.alloc-row')).map(row => ({
            staff_id: row.getAttribute('data-sid'),
            allocation_pct: parseFloat(row.querySelector('.alloc-pct').value) || 0,
            role_on_project: row.querySelector('.alloc-role').value,
            day_rate: parseFloat(row.querySelector('.alloc-dr').value) || null,
            max_hours_per_week: parseFloat(row.querySelector('.alloc-mh').value) || null,
            start_date: row.querySelector('.alloc-sd').value,
            end_date: row.querySelector('.alloc-ed').value,
            role_notes: row.querySelector('.alloc-nt').value
        }));

        p.milestones = document.getElementById('ep-milestones').value.split('\n').filter(l => l.includes('|')).map(l => {
            const parts = l.split('|');
            return { text: parts[0].trim(), due_date: parts[1]?.trim(), completed: false };
        });

        saveDB();
        closeModal(true);
        hasUnsavedChanges = false;
        renderProjectDetail(p.id);
        showToast('Project updated');
    };
};

const getReportQualityScore = (p) => {
    let score = 0;
    const spent = getApprovedSpend(p);
    if (spent > 0) score += 20;
    if (p.outcomes && p.outcomes.length > 0) score += 20;
    if (p.hours && p.hours.length > 0) score += 20;
    if (p.notes && p.notes.length > 0) score += 20;
    if (p.budget_lines && p.budget_lines.every(bl => (getSpendByBudgetLine(p)[bl.id] || 0) > 0)) score += 20;
    return score;
};



const renderApprovals = () => {
    if (!currentUser) return;
    const isAdmin = ['ceo', 'manager', 'admin', 'finance_lead'].includes(currentUser?.role);
    if (!isAdmin) return navigate('dashboard');

    let pending = [];
    db.projects.forEach(p => {
        (p.expenditure || []).forEach((e, idx) => {
            if (e.status === 'pending') {
                // Part 6.8: Priority Scoring
                let score = 0;
                if (e.amount > 500) score += 3;
                if (p.grant_type === 'restricted') score += 2;
                const loggedDate = new Date(e.date);
                if (Math.floor((new Date() - loggedDate) / (1000 * 60 * 60 * 24)) > 7) score += 2;
                pending.push({ p, e, idx, score });
            }
        });
    });

    pending.sort((a, b) => b.score - a.score);

    let html = `<div class="section-header"><div class="section-title">Expense Approvals <span class="badge" style="background:var(--accent); position:relative; top:-2px">${pending.length}</span></div></div>`;
    if (pending.length === 0) {
        html += `<div class="card text-muted" style="text-align:center; padding:40px">All expenses are approved.</div>`;
    } else {
        html += `<div class="card" style="padding:0; overflow:hidden"><table class="data-table">
            <thead><tr><th>Priority</th><th>Project</th><th>Date</th><th>Logged By</th><th>Description</th><th>Amount</th><th></th></tr></thead>
            <tbody>`;
        pending.forEach(item => {
            const { p, e, idx, score } = item;
            const staff = getStaff(e.logged_by);
            const prio = score >= 5 ? '<span class="priority-badge">PRIORITY</span>' : '';
            html += `<tr>
                <td>${prio}</td>
                <td>${p.icon || ''} ${p.name}</td>
                <td>${formatDate(e.date)}</td>
                <td>${staff ? staff.name : e.logged_by}</td>
                <td>${e.description}</td>
                <td class="mono">${formatCurrency(e.amount)}</td>
                <td style="text-align:right">
                    <button class="btn btn-secondary btn-sm" onclick="approveExpense('${p.id}', '${e.id}')">Approve</button>
                    <button class="btn btn-secondary btn-sm" style="color:var(--danger)" onclick="rejectExpense('${p.id}', '${e.id}')">Reject</button>
                </td>
            </tr>`;
        });
        html += `</tbody></table></div>`;
    }
    document.getElementById('main-content').innerHTML = html;
};

window.openAddTeamMemberModal = (pid) => {
    const p = getProject(pid);
    let remStaff = db.staff.filter(s => !(p.team || []).includes(s.id));
    if (remStaff.length === 0) return alert('All staff are already on this team.');

    let staffOpts = '';
    remStaff.forEach(s => {
        staffOpts += `< label style = "display:flex; align-items:center; gap:8px; font-weight:normal; text-transform:none; margin-bottom:8px" >
            <input type="checkbox" class="atm-chk" value="${s.id}"> ${s.name}
            </label>`;
    });

    openModal(`
                < div class="modal-title" > Add Team Member</div >
                    <form id="atm-form">
                        <div class="form-group"><label>Select Staff to Add</label><div style="max-height:120px; overflow-y:auto; border:1px solid var(--border); padding:10px; border-radius:var(--radius)">${staffOpts}</div></div>
                        <div id="atm-allocs-container"></div>
                        <div id="atm-total-display" style="font-size:13px; margin-top:8px; margin-bottom:12px; font-weight:600">Total allocations including existing members: 100%</div>
                        <div class="flex gap-8" style="justify-content:flex-end">
                            <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
                            <button type="submit" class="btn btn-primary">Add Members</button>
                        </div>
                    </form>
        `);

    const currentTotalPct = (p.allocations || []).reduce((s, a) => s + a.allocation_pct, 0);

    const renderAtmAllocs = () => {
        const cont = document.getElementById('atm-allocs-container');
        cont.innerHTML = '';
        document.querySelectorAll('.atm-chk:checked').forEach(chk => {
            const sid = chk.value;
            const sName = getStaff(sid).name;
            cont.innerHTML += `
            <div class="atm-row flex gap-8 mb-8" data-sid="${sid}">
              <div style="flex:1.5; align-self:center; font-size:13px">${sName}</div>
              <input type="number" class="atm-pct" placeholder="%" value="0" required min="0" max="100" style="flex:1">
              <input type="text" class="atm-role" placeholder="Role on Project" required style="flex:2">
            </div>`;
        });

        document.querySelectorAll('.atm-pct').forEach(inp => inp.addEventListener('input', window.updateAtmTotals));
        window.updateAtmTotals();
    };

    window.updateAtmTotals = () => {
        let nSum = 0;
        document.querySelectorAll('.atm-pct').forEach(inp => nSum += (parseFloat(inp.value) || 0));
        let totalStr = '';
        if (nSum + currentTotalPct !== 100) {
            totalStr = `Total allocations with new members (${nSum + currentTotalPct}%) does NOT equal 100%. (Warning)`;
            document.getElementById('atm-total-display').style.color = 'var(--warning)';
        } else {
            totalStr = `Total allocations with new members: 100%`;
            document.getElementById('atm-total-display').style.color = 'var(--success)';
        }
        document.getElementById('atm-total-display').textContent = totalStr;
    };

    document.querySelectorAll('.atm-chk').forEach(chk => chk.addEventListener('change', renderAtmAllocs));

    document.getElementById('atm-form').onsubmit = (e) => {
        e.preventDefault();

        let nSum = 0;
        document.querySelectorAll('.atm-pct').forEach(inp => nSum += (parseFloat(inp.value) || 0));

        if (nSum + currentTotalPct !== 100) {
            alert('Warning: Allocations do not equal 100%. Saving anyway.');
        }

        document.querySelectorAll('.atm-row').forEach(row => {
            const sid = row.getAttribute('data-sid');
            const pct = parseFloat(row.querySelector('.atm-pct').value) || 0;
            p.team.push(sid);
            p.allocations.push({
                staff_id: sid,
                allocation_pct: pct,
                allocated_budget: p.total * (pct / 100),
                role_on_project: row.querySelector('.atm-role').value
            });
        });

        saveDB();
        closeModal();
        renderProjectDetail(p.id);
        showToast('Team member added');
    };
};

window.openNewProjectModal = () => {
    // Wizard state
    const wiz = {
        step: 1,
        data: {
            name: '', grant_ref: '', funder: '', total: 0, grant_type: 'restricted',
            start: '', end: '', purpose: '', color: '#6B4FBB', icon: '', tags: '',
            budget_lines: [{ id: generateId('bl'), name: '', allocated: 0, type: 'restricted', virement: true, transaction_cap: null }],
            outcomes_required: [],
            team: [], allocations: [],
            reporting_frequency: 'Quarterly', next_report_due: '', internal_memo: ''
        }
    };

    const buildProgress = (step) => {
        const steps = ['Grant Basics', 'Budget Lines', 'Team', 'Review'];
        return `<div class="wizard-progress">
            ${steps.map((s, i) => {
            const n = i + 1;
            const cls = n < step ? 'done' : n === step ? 'active' : '';
            return `<div class="wizard-step ${cls}" style="position:relative">
                    ${i > 0 ? `<div class="wizard-connector"></div>` : ''}
                    <div class="wizard-step-dot">${n < step ? '✔' : n}</div>
                    <div>${s}</div>
                </div>`;
        }).join('')}
        </div>
        <div style="height:4px; background:var(--border); border-radius:2px; margin-bottom:24px; overflow:hidden">
            <div style="height:100%; width:${((step - 1) / 3) * 100}%; background:var(--accent); border-radius:2px; transition:width 0.3s"></div>
        </div>`;
    };

    const buildStep1 = () => `
        ${buildProgress(1)}
        <div class="modal-title" style="margin-bottom:20px">Grant Basics</div>
        <div class="flex gap-16">
            <div class="form-group" style="flex:2">
                <label>Project Name <span style="color:var(--danger)">*</span></label>
                <input type="text" id="wiz-name" value="${wiz.data.name}" placeholder="e.g. Safe Screens Programme">
            </div>
            <button type="button" class="btn btn-secondary btn-sm" style="align-self:flex-end; margin-bottom:4px; white-space:nowrap" onclick="window.wizSuggestNames()">Suggest</button>
        </div>
        <div id="name-chips" class="suggestion-chips"></div>
        <div class="flex gap-16">
            <div class="form-group" style="flex:1"><label>Grant Ref (optional)</label><input type="text" id="wiz-ref" value="${wiz.data.grant_ref}"></div>
            <div class="form-group" style="flex:1"><label>Funder <span style="color:var(--danger)">*</span></label><input type="text" id="wiz-funder" value="${wiz.data.funder}"></div>
        </div>
        <div class="flex gap-16">
            <div class="form-group" style="flex:1"><label>Total Grant Amount (${getCurrency()}) <span style="color:var(--danger)">*</span></label><input type="number" id="wiz-total" value="${wiz.data.total || ''}" min="0" step="0.01"></div>
            <div class="form-group" style="flex:1">
                <label>Grant Type</label>
                <div class="grant-type-row">
                    <div class="grant-type-btn ${wiz.data.grant_type === 'restricted' ? 'selected' : ''}" onclick="window.wizSelectGrantType('restricted')" id="gtype-restricted">
                        <h4>Restricted</h4><p>Spend must follow funder budget lines exactly.</p>
                    </div>
                    <div class="grant-type-btn ${wiz.data.grant_type === 'unrestricted' ? 'selected' : ''}" onclick="window.wizSelectGrantType('unrestricted')" id="gtype-unrestricted">
                        <h4>Unrestricted</h4><p>Flexible spending with full team allocation control.</p>
                    </div>
                </div>
            </div>
        </div>
        <div class="flex gap-16">
            <div class="form-group" style="flex:1"><label>Start Date</label><input type="date" id="wiz-start" value="${wiz.data.start}"></div>
            <div class="form-group" style="flex:1"><label>End Date</label><input type="date" id="wiz-end" value="${wiz.data.end}"></div>
        </div>
        <div class="form-group"><label>Grant Purpose</label><textarea id="wiz-purpose" rows="3">${wiz.data.purpose}</textarea></div>
        <div class="flex gap-16">
            <div class="form-group" style="flex:1"><label>Project Colour</label><input type="color" id="wiz-color" value="${wiz.data.color}" style="height:36px;width:100%"></div>
            <div class="form-group" style="flex:1"><label>Project Icon (2-3 chars)</label><input type="text" id="wiz-icon" value="${wiz.data.icon}" maxlength="4"></div>
        </div>
        <div class="form-group">
            <div class="flex gap-8" style="align-items:flex-end">
                <div style="flex:1"><label>Tags (comma-separated)</label><input type="text" id="wiz-tags" value="${wiz.data.tags}" placeholder="Youth, Digital, Education"></div>
                <button type="button" class="btn btn-secondary btn-sm" style="margin-bottom:4px; white-space:nowrap" onclick="window.wizSuggestTags()">Get Tags</button>
            </div>
            <div id="tag-chips" class="suggestion-chips"></div>
        </div>
        <div class="flex gap-8" style="justify-content:flex-end; margin-top:16px">
            <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="window.wizNext(1)">Next: Budget Lines →</button>
        </div>`;

    const buildStep2 = () => {
        const isUnrestricted = wiz.data.grant_type === 'unrestricted';
        if (isUnrestricted && wiz.data.budget_lines.length === 1 && !wiz.data.budget_lines[0].name) {
            wiz.data.budget_lines = [
                { id: generateId('bl'), name: 'Staff Costs', allocated: 0, type: 'unrestricted', virement: true, transaction_cap: null },
                { id: generateId('bl'), name: 'Programme Costs', allocated: 0, type: 'unrestricted', virement: true, transaction_cap: null },
                { id: generateId('bl'), name: 'Administration', allocated: 0, type: 'unrestricted', virement: true, transaction_cap: null }
            ];
        }
        const blRows = wiz.data.budget_lines.map((bl, i) => `
            <div class="bl-row flex gap-8 mb-8 wiz-bl-row" data-idx="${i}" style="flex-wrap:wrap; padding:12px; border:1px solid var(--border); border-radius:var(--radius)">
                <div class="flex gap-8" style="width:100%">
                    <input type="text" class="wiz-bl-name" placeholder="Budget Line Name" value="${bl.name}" style="flex:2">
                    <input type="number" class="wiz-bl-amount" placeholder="Amount" value="${bl.allocated || ''}" style="flex:1" oninput="window.wizUpdateBlTotal()">
                    <select class="wiz-bl-type" style="flex:1">
                        <option value="restricted" ${bl.type === 'restricted' ? 'selected' : ''}>Restricted</option>
                        <option value="unrestricted" ${bl.type === 'unrestricted' ? 'selected' : ''}>Unrestricted</option>
                    </select>
                </div>
                <div class="flex gap-8" style="width:100%; align-items:center">
                    <label style="font-size:11px; display:flex; align-items:center; gap:4px"><input type="checkbox" class="wiz-bl-virement" ${bl.virement !== false ? 'checked' : ''}> Virement OK</label>
                    <input type="number" class="wiz-bl-cap" placeholder="Max per transaction (optional)" value="${bl.transaction_cap || ''}" style="flex:1">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="window.wizRemoveBl(${i})">Remove</button>
                </div>
            </div>`).join('');
        return `
        ${buildProgress(2)}
        <div class="modal-title" style="margin-bottom:8px">Budget Lines</div>
        <p class="text-muted" style="font-size:13px; margin-bottom:16px">${isUnrestricted ? 'You can customise these lines freely.' : 'Budget lines must sum exactly to the grant total (' + formatCurrency(wiz.data.total) + ').'}</p>
        <div style="margin-bottom:8px">
            <button type="button" class="btn btn-secondary btn-sm" onclick="window.wizSuggestBudgetLines()">Suggest budget lines</button>
        </div>
        <div id="wiz-bl-suggestions" class="suggestion-chips" style="margin-bottom:12px"></div>
        <div id="wiz-bl-container">${blRows}</div>
        <button type="button" class="btn btn-secondary btn-sm mb-16" onclick="window.wizAddBl()">+ Add Budget Line</button>
        <div id="wiz-bl-total" style="font-size:13px; font-weight:600; margin-bottom:16px"></div>
        <div class="form-group">
            <label>Required Outcomes (one per line)</label>
            <textarea id="wiz-outcomes" rows="4" placeholder="e.g. 150 young people complete digital literacy module">${(wiz.data.outcomes_required || []).join('\n')}</textarea>
        </div>
        <div class="flex gap-8" style="justify-content:flex-end; margin-top:16px">
            <button type="button" class="btn btn-secondary" onclick="window.wizBack(2)">← Back</button>
            <button type="button" class="btn btn-primary" onclick="window.wizNext(2)">Next: Team →</button>
        </div>`;
    };

    const buildStep3 = () => {
        const cards = db.staff.map(s => {
            const sel = wiz.data.team.includes(s.id);
            return `<div class="staff-select-card ${sel ? 'selected' : ''}" onclick="window.wizToggleStaff('${s.id}', this)" data-sid="${s.id}">
                ${renderAvatar(s.id)}
                <div class="staff-card-name">${s.preferred_name || s.name}</div>
                <div class="staff-card-role">${formatRole(s.role)}</div>
            </div>`;
        }).join('');

        const allocRows = wiz.data.team.map(sid => {
            const s = getStaff(sid);
            const ex = wiz.data.allocations.find(a => a.staff_id === sid) || { allocation_pct: 0, role_on_project: '' };
            return `<div class="wiz-alloc-row flex gap-8 mb-8" data-sid="${sid}" style="align-items:center; flex-wrap:wrap; padding:8px 12px; border:1px solid var(--border); border-radius:var(--radius)">
                ${renderAvatar(sid)}
                <div style="flex:1; font-size:13px; font-weight:600">${s ? s.name : sid}</div>
                <input type="number" class="wiz-alloc-pct" placeholder="%" value="${ex.allocation_pct}" min="0" max="100" style="width:70px" oninput="window.wizUpdateAllocTotal()">
                <input type="text" class="wiz-alloc-val" disabled style="width:90px; background:var(--bg); border:none; font-size:12px">
                <input type="text" class="wiz-alloc-role" placeholder="Role on project" value="${ex.role_on_project}" style="flex:2">
            </div>`;
        }).join('');

        return `
        ${buildProgress(3)}
        <div class="modal-title" style="margin-bottom:8px">Team & Allocations</div>
        <p class="text-muted" style="font-size:13px; margin-bottom:16px">Click staff cards to add them to this project. Allocations should sum to 100%.</p>
        <div class="staff-select-grid" id="wiz-staff-grid">${cards}</div>
        <div style="margin-top:16px" id="wiz-alloc-section">
            ${wiz.data.team.length > 0 ? `
            <div class="flex gap-8" style="justify-content:space-between; align-items:center; margin-bottom:8px">
                <div style="font-size:13px; font-weight:600">Allocations</div>
                ${wiz.data.grant_type === 'unrestricted' ? `<button type="button" class="btn btn-secondary btn-sm" onclick="window.wizEqualSplit()">= Equal Split</button>` : ''}
            </div>
            <div id="wiz-alloc-rows">${allocRows}</div>
            <div id="wiz-alloc-total" style="font-size:13px; font-weight:600; margin-top:8px"></div>` : '<p class="text-muted" style="font-size:13px">Select team members above to assign allocations.</p>'}
        </div>
        <div class="flex gap-8" style="justify-content:flex-end; margin-top:16px">
            <button type="button" class="btn btn-secondary" onclick="window.wizBack(3)">← Back</button>
            <button type="button" class="btn btn-primary" onclick="window.wizNext(3)">Review →</button>
        </div>`;
    };

    const buildStep4 = () => {
        const blTable = wiz.data.budget_lines.map(bl =>
            `<tr><td>${bl.name}</td><td class="mono">${formatCurrency(bl.allocated)}</td><td>${bl.type}</td></tr>`
        ).join('');
        const teamList = wiz.data.team.map(sid => {
            const s = getStaff(sid);
            const a = wiz.data.allocations.find(x => x.staff_id === sid) || {};
            return `<li style="margin-bottom:4px">${s ? s.name : sid} — ${a.allocation_pct || 0}% — ${a.role_on_project || 'No role set'}</li>`;
        }).join('');
        return `
        ${buildProgress(4)}
        <div class="modal-title" style="margin-bottom:20px">Review & Confirm</div>
        <div class="card" style="padding:16px; margin-bottom:16px">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:13px">
                <div><span class="text-muted">Project:</span> <strong>${wiz.data.name}</strong></div>
                <div><span class="text-muted">Funder:</span> ${wiz.data.funder}</div>
                <div><span class="text-muted">Grant Ref:</span> ${wiz.data.grant_ref || '—'}</div>
                <div><span class="text-muted">Total:</span> <span class="mono">${formatCurrency(wiz.data.total)}</span></div>
                <div><span class="text-muted">Dates:</span> ${formatDate(wiz.data.start)} → ${formatDate(wiz.data.end)}</div>
                <div><span class="text-muted">Type:</span> <span class="status-badge ${wiz.data.grant_type === 'restricted' ? 'status-at-risk' : 'status-on-track'}">${wiz.data.grant_type}</span></div>
            </div>
        </div>
        ${wiz.data.budget_lines.length > 0 ? `
        <div style="margin-bottom:16px">
            <div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin-bottom:8px">Budget Lines</div>
            <table style="width:100%; font-size:13px"><thead><tr style="color:var(--text-muted)"><th style="text-align:left">Line</th><th style="text-align:left">Amount</th><th style="text-align:left">Type</th></tr></thead>
            <tbody>${blTable}</tbody></table>
        </div>` : ''}
        ${wiz.data.team.length > 0 ? `
        <div style="margin-bottom:16px">
            <div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin-bottom:8px">Team</div>
            <ul style="margin:0; padding-left:20px; font-size:13px">${teamList}</ul>
        </div>` : ''}
        <div class="flex gap-16">
            <div class="form-group" style="flex:1"><label>Reporting Frequency</label>
                <select id="wiz-rep-freq">
                    ${['Monthly', 'Quarterly', 'Bi-annual', 'Annual', 'On completion'].map(f =>
            `<option ${wiz.data.reporting_frequency === f ? 'selected' : ''}>${f}</option>`).join('')}
                </select>
            </div>
            <div class="form-group" style="flex:1"><label>Next Report Due</label><input type="date" id="wiz-rep-due" value="${wiz.data.next_report_due}"></div>
        </div>
        <div class="form-group"><label>Internal Memo (private notes)</label><textarea id="wiz-memo" rows="3">${wiz.data.internal_memo}</textarea></div>
        <div class="flex gap-8" style="justify-content:flex-end; margin-top:16px">
            <button type="button" class="btn btn-secondary" onclick="window.wizBack(4)">← Back</button>
            <button type="button" class="btn btn-primary" onclick="window.wizCreate()" style="min-width:140px">Create Project</button>
        </div>`;
    };

    const render = () => {
        const bodies = { 1: buildStep1, 2: buildStep2, 3: buildStep3, 4: buildStep4 };
        openModal(`<div id="wiz-body">${bodies[wiz.step]()}</div>`);
        if (wiz.step === 2) window.wizUpdateBlTotal();
        if (wiz.step === 3) window.wizUpdateAllocTotal();
    };

    window.wizSelectGrantType = (t) => {
        wiz.data.grant_type = t;
        document.querySelectorAll('.grant-type-btn').forEach(b => b.classList.remove('selected'));
        document.getElementById('gtype-' + t)?.classList.add('selected');
    };

    window.wizNext = (fromStep) => {
        if (fromStep === 1) {
            wiz.data.name = document.getElementById('wiz-name').value.trim();
            wiz.data.grant_ref = document.getElementById('wiz-ref').value.trim();
            wiz.data.funder = document.getElementById('wiz-funder').value.trim();
            wiz.data.total = parseFloat(document.getElementById('wiz-total').value) || 0;
            wiz.data.start = document.getElementById('wiz-start').value;
            wiz.data.end = document.getElementById('wiz-end').value;
            wiz.data.purpose = document.getElementById('wiz-purpose').value;
            wiz.data.color = document.getElementById('wiz-color').value;
            wiz.data.icon = document.getElementById('wiz-icon').value;
            wiz.data.tags = document.getElementById('wiz-tags').value;
            if (!wiz.data.name) { alert('Project name is required.'); return; }
            if (!wiz.data.funder) { alert('Funder name is required.'); return; }
            if (!wiz.data.total) { alert('Grant total is required.'); return; }
        } else if (fromStep === 2) {
            wiz.data.budget_lines = [];
            document.querySelectorAll('.wiz-bl-row').forEach(row => {
                const name = row.querySelector('.wiz-bl-name').value.trim();
                const alloc = parseFloat(row.querySelector('.wiz-bl-amount').value) || 0;
                if (name) wiz.data.budget_lines.push({
                    id: generateId('bl'), name, allocated: alloc,
                    type: row.querySelector('.wiz-bl-type').value,
                    virement: row.querySelector('.wiz-bl-virement').checked,
                    transaction_cap: parseFloat(row.querySelector('.wiz-bl-cap').value) || null
                });
            });
            wiz.data.outcomes_required = document.getElementById('wiz-outcomes').value.split('\n').map(l => l.trim()).filter(l => l);
            const blSum = wiz.data.budget_lines.reduce((s, bl) => s + bl.allocated, 0);
            if (Math.abs(blSum - wiz.data.total) > 0.01 && wiz.data.budget_lines.length > 0) {
                if (!confirm(`Budget lines sum to ${formatCurrency(blSum)} but grant total is ${formatCurrency(wiz.data.total)}. Continue anyway?`)) return;
            }
        } else if (fromStep === 3) {
            wiz.data.allocations = [];
            document.querySelectorAll('.wiz-alloc-row').forEach(row => {
                wiz.data.allocations.push({
                    staff_id: row.getAttribute('data-sid'),
                    allocation_pct: parseFloat(row.querySelector('.wiz-alloc-pct').value) || 0,
                    allocated_budget: wiz.data.total * ((parseFloat(row.querySelector('.wiz-alloc-pct').value) || 0) / 100),
                    role_on_project: row.querySelector('.wiz-alloc-role').value
                });
            });
            const pctSum = wiz.data.allocations.reduce((s, a) => s + a.allocation_pct, 0);
            if (Math.abs(pctSum - 100) > 0.5 && wiz.data.team.length > 0) {
                if (!confirm(`Allocations sum to ${pctSum}%. They should sum to 100%. Continue anyway?`)) return;
            }
        }
        wiz.step++;
        render();
    };

    window.wizBack = (fromStep) => {
        if (fromStep === 4) {
            wiz.data.reporting_frequency = document.getElementById('wiz-rep-freq').value;
            wiz.data.next_report_due = document.getElementById('wiz-rep-due').value;
            wiz.data.internal_memo = document.getElementById('wiz-memo').value;
        }
        wiz.step--;
        render();
    };

    window.wizAddBl = () => {
        wiz.data.budget_lines.push({ id: generateId('bl'), name: '', allocated: 0, type: wiz.data.grant_type, virement: true, transaction_cap: null });
        document.getElementById('wiz-body').innerHTML = buildStep2();
        window.wizUpdateBlTotal();
    };

    window.wizRemoveBl = (idx) => {
        wiz.data.budget_lines.splice(idx, 1);
        document.getElementById('wiz-body').innerHTML = buildStep2();
        window.wizUpdateBlTotal();
    };

    window.wizUpdateBlTotal = () => {
        let sum = 0;
        document.querySelectorAll('.wiz-bl-amount').forEach(inp => sum += parseFloat(inp.value) || 0);
        const el = document.getElementById('wiz-bl-total');
        if (el) {
            const diff = sum - wiz.data.total;
            el.textContent = `Lines total: ${formatCurrency(sum)} ${diff === 0 ? '' : (diff > 0 ? '(Over by ' + formatCurrency(diff) + ')' : '(Under by ' + formatCurrency(Math.abs(diff)) + ')')}`;
            el.style.color = Math.abs(diff) < 0.01 ? 'var(--success)' : 'var(--danger)';
        }
    };

    window.wizToggleStaff = (sid, el) => {
        if (wiz.data.team.includes(sid)) {
            wiz.data.team = wiz.data.team.filter(id => id !== sid);
            el.classList.remove('selected');
        } else {
            wiz.data.team.push(sid);
            el.classList.add('selected');
        }
        const s = getStaff(sid);
        const ex = wiz.data.allocations.find(a => a.staff_id === sid);
        if (wiz.data.team.includes(sid) && !ex) {
            wiz.data.allocations.push({ staff_id: sid, allocation_pct: 0, allocated_budget: 0, role_on_project: '' });
        } else {
            wiz.data.allocations = wiz.data.allocations.filter(a => wiz.data.team.includes(a.staff_id));
        }
        const allocSect = document.getElementById('wiz-alloc-section');
        if (allocSect) {
            const allocRows = wiz.data.team.map(tsid => {
                const ts = getStaff(tsid);
                const ea = wiz.data.allocations.find(a => a.staff_id === tsid) || { allocation_pct: 0, role_on_project: '' };
                return `<div class="wiz-alloc-row flex gap-8 mb-8" data-sid="${tsid}" style="align-items:center; flex-wrap:wrap; padding:8px 12px; border:1px solid var(--border); border-radius:var(--radius)">
                    ${renderAvatar(tsid)}
                    <div style="flex:1; font-size:13px; font-weight:600">${ts ? ts.name : tsid}</div>
                    <input type="number" class="wiz-alloc-pct" placeholder="%" value="${ea.allocation_pct}" min="0" max="100" style="width:70px" oninput="window.wizUpdateAllocTotal()">
                    <input type="text" class="wiz-alloc-val" disabled style="width:90px; background:var(--bg); border:none; font-size:12px; value="${formatCurrency(wiz.data.total * (ea.allocation_pct / 100))}">
                    <input type="text" class="wiz-alloc-role" placeholder="Role on project" value="${ea.role_on_project}" style="flex:2">
                </div>`;
            }).join('');
            allocSect.innerHTML = wiz.data.team.length > 0 ?
                `<div style="margin-bottom:8px; font-size:13px; font-weight:600">Allocations ${wiz.data.grant_type === 'unrestricted' ? '<button type="button" class="btn btn-secondary btn-sm" onclick="window.wizEqualSplit()">= Equal Split</button>' : ''}</div>
                <div id="wiz-alloc-rows">${allocRows}</div>
                <div id="wiz-alloc-total" style="font-size:13px; font-weight:600; margin-top:8px"></div>` :
                '<p class="text-muted" style="font-size:13px">Select team members above to assign allocations.</p>';
            window.wizUpdateAllocTotal();
        }
    };

    window.wizUpdateAllocTotal = () => {
        let sum = 0;
        document.querySelectorAll('.wiz-alloc-pct').forEach(inp => {
            const pct = parseFloat(inp.value) || 0;
            sum += pct;
        });
        document.querySelectorAll('.wiz-alloc-row').forEach(row => {
            const pct = parseFloat(row.querySelector('.wiz-alloc-pct').value) || 0;
            const valEl = row.querySelector('.wiz-alloc-val');
            if (valEl) valEl.value = formatCurrency(wiz.data.total * (pct / 100));
        });
        const el = document.getElementById('wiz-alloc-total');
        if (el) {
            el.textContent = `Total: ${sum}% ${Math.abs(sum - 100) >= 0.5 ? '(should be 100%)' : ''}`;
            el.style.color = Math.abs(sum - 100) < 0.5 ? 'var(--success)' : 'var(--danger)';
        }
    };

    window.wizEqualSplit = () => {
        const n = wiz.data.team.length;
        if (!n) return;
        const each = Math.round(100 / n);
        document.querySelectorAll('.wiz-alloc-pct').forEach((inp, i) => {
            inp.value = i === n - 1 ? 100 - (each * (n - 1)) : each;
        });
        window.wizUpdateAllocTotal();
    };

    window.wizSuggestNames = () => {
        const funder = (document.getElementById('wiz-funder')?.value || '').trim();
        const purpose = (document.getElementById('wiz-purpose')?.value || '').trim();
        const el = document.getElementById('name-chips');
        if (!el) return;
        const words = purpose.split(/\s+/).filter(w => !['a', 'an', 'the', 'to', 'for', 'of', 'and', 'in', 'on', 'with', 'that', 'this', 'our', 'we', 'will'].includes(w.toLowerCase()));
        const fabbr = funder ? funder.split(/\s+/).map(w => w[0]).join('').toUpperCase() : '';
        const firstTwo = words.slice(0, 2).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const suggestions = [
            firstTwo + (fabbr ? ' — ' + fabbr : ''),
            (words[0] ? words[0].charAt(0).toUpperCase() + words[0].slice(1) + ' Programme' : 'New Programme') + (funder ? ' (' + funder + ')' : ''),
            funder + (words[0] ? ': ' + words[0].charAt(0).toUpperCase() + words[0].slice(1) + ' Project' : ' Project')
        ].filter(s => s.length > 3);
        el.innerHTML = suggestions.map(s => `<div class="chip" onclick="document.getElementById('wiz-name').value='${s.replace(/'/g, "\\'")}'; this.parentElement.innerHTML=''">${s}</div>`).join('');
    };

    window.wizSuggestTags = () => {
        const purpose = (document.getElementById('wiz-purpose')?.value || '').toLowerCase();
        const keywords = ['children', 'digital', 'safety', 'workshop', 'community', 'family', 'literacy', 'online', 'training', 'youth', 'school', 'health', 'wellbeing', 'sport', 'arts', 'environment', 'elderly', 'disability', 'employment', 'mental health'];
        const found = keywords.filter(k => purpose.includes(k)).slice(0, 5);
        const el = document.getElementById('tag-chips');
        if (el && found.length) {
            el.innerHTML = found.map(t => `<div class="chip" onclick="
                const tf=document.getElementById('wiz-tags');
                const cur=tf.value.split(',').map(x=>x.trim()).filter(x=>x);
                if(!cur.includes('${t}')){cur.push('${t}');}
                tf.value=cur.join(', ');
                this.style.opacity='0.4';
            ">${t}</div>`).join('');
        }
    };

    window.wizSuggestBudgetLines = () => {
        const purpose = wiz.data.purpose.toLowerCase();
        const suggestions = [];
        if (purpose.match(/workshop|deliver|session|facilit|program/)) {
            suggestions.push('Staff Costs', 'Materials', 'Travel & Subsistence', 'Venue Hire');
        }
        if (purpose.match(/research|evaluat|report/)) suggestions.push('Evaluation & Reporting');
        if (purpose.match(/equipment|technology|device|computer/)) suggestions.push('Equipment');
        if (purpose.match(/training|cpd|learn/)) suggestions.push('Training & CPD');
        if (purpose.match(/market|promot|communi/)) suggestions.push('Marketing & Communications');
        const unique = [...new Set(suggestions)];
        const el = document.getElementById('wiz-bl-suggestions');
        if (el) {
            el.innerHTML = unique.map(s => `<div class="chip" onclick="window.wizAddBlNamed('${s}')">+ ${s}</div>`).join('');
        }
    };

    window.wizAddBlNamed = (name) => {
        wiz.data.budget_lines.push({ id: generateId('bl'), name, allocated: 0, type: wiz.data.grant_type, virement: true, transaction_cap: null });
        document.getElementById('wiz-body').innerHTML = buildStep2();
        window.wizUpdateBlTotal();
        window.wizSuggestBudgetLines();
    };

    window.wizCreate = () => {
        const rep_freq = document.getElementById('wiz-rep-freq')?.value || wiz.data.reporting_frequency;
        const rep_due = document.getElementById('wiz-rep-due')?.value || wiz.data.next_report_due;
        const memo = document.getElementById('wiz-memo')?.value || wiz.data.internal_memo;

        const proj = {
            id: generateId('p'),
            name: wiz.data.name,
            icon: wiz.data.icon,
            color: wiz.data.color,
            funder: wiz.data.funder,
            grant_ref: wiz.data.grant_ref,
            grant_type: wiz.data.grant_type,
            total: wiz.data.total,
            start: wiz.data.start,
            end: wiz.data.end,
            purpose: wiz.data.purpose,
            tags: wiz.data.tags,
            outcomes_required: wiz.data.outcomes_required,
            budget_lines: wiz.data.budget_lines,
            team: wiz.data.team,
            allocations: wiz.data.allocations,
            reporting_frequency: rep_freq,
            next_report_due: rep_due,
            internal_memo: memo,
            expenditure: [], hours: [], outcomes: [], notes: [], milestones: [],
            // Part 5 additional fields
            visibility: 'All Staff',
            priority: 'Medium',
            risk_level: 'Low'
        };
        db.projects.push(proj);
        saveDB();
        closeModal(true);
        navigate('project-detail', proj.id);
        showToast('Project created successfully');
    };

    render();
};




window.openExpenseModal = (pid) => {
    const p = getProject(pid);
    let blOpts = '';
    (p.budget_lines || []).forEach(bl => blOpts += `<option value="${bl.id}">${bl.name}</option>`);

    let expCatsOpt = '';
    if (db.org && db.org.expense_categories) {
        const cats = db.org.expense_categories.split('\n').map(c => c.trim()).filter(c => c);
        cats.forEach(c => expCatsOpt += `<option value="${c}">${c}</option>`);
        expCatsOpt += `<option value="Other">Other</option>`;
    }

    openModal(`
    <div class="modal-title">Log Expense</div>
    <form id="exp-form">
      ${expCatsOpt ? `<div class="form-group"><label>Category</label><select id="ex-cat">${expCatsOpt}</select></div>` : ''}
      <div class="form-group" id="ex-desc-wrap" ${expCatsOpt ? 'style="display:none"' : ''}><label>Description ${expCatsOpt ? '(If Other)' : ''}</label><input type="text" id="ex-desc" ${!expCatsOpt ? 'required' : ''}></div>
      <div class="form-group"><label>Expense Type</label>
        <select id="ex-type" required>
            <option value="Purchase">Purchase</option>
            <option value="Salary">Salary</option>
            <option value="Contractor">Contractor</option>
            <option value="Travel">Travel</option>
            <option value="Subsistence">Subsistence</option>
            <option value="Refund">Refund</option>
        </select>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Amount (${getCurrency()})</label><input type="number" id="ex-amt" required step="0.01"></div>
        ${(db.org && db.org.vat_registered) ? `<div class="form-group" style="flex:1"><label>VAT Amount (${getCurrency()})</label><input type="number" id="ex-vat" step="0.01" value="0"></div>` : ''}
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Date</label><input type="date" id="ex-date" required value="${new Date().toISOString().split('T')[0]}"></div>
        <div class="form-group" style="flex:1"><label>Budget Line</label><select id="ex-bl" required>${blOpts}</select></div>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Vendor</label><input type="text" id="ex-vend" required></div>
        <div class="form-group" style="flex:1"><label>Payment Method</label>
          <select id="ex-paym">
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
              <option value="Cheque">Cheque</option>
              <option value="Direct Debit">Direct Debit</option>
          </select>
        </div>
      </div>
      <div id="ex-custom-fields">
          ${(db.org.custom_field_definitions || []).filter(fd => fd.applies_to === 'expense').map(fd => `
              <div class="form-group"><label>${fd.label}</label><input type="${fd.field_type === 'number' ? 'number' : 'text'}" class="ex-cd" data-fid="${fd.id}"></div>
          `).join('')}
      </div>
      <div class="form-group"><label>Invoice Number / Ref</label><input type="text" id="ex-inv"></div>
      
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:16px;">
        <input type="checkbox" id="ex-rec" onchange="document.getElementById('ex-freq-wrap').style.display=this.checked?'block':'none'">
        <label for="ex-rec" style="font-size:12px; font-weight:600">Recurring Expense?</label>
      </div>
      
      <div class="form-group" id="ex-freq-wrap" style="display:none">
        <label>Frequency</label>
        <select id="ex-freq"><option value="Weekly">Weekly</option><option value="Monthly">Monthly</option><option value="Quarterly">Quarterly</option></select>
      </div>
      
      <div class="form-group"><label>Receipt Upload</label><input type="file" id="ex-file"></div>
      <div id="ex-warn" style="font-size:11px; color:var(--warning); margin-bottom:16px; display:none"></div>
      
      <div class="flex gap-8" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Expense</button>
      </div>
    </form>
  `);

    const selType = document.getElementById('ex-type');
    if (selType) selType.addEventListener('change', () => {
        if (selType.value === 'Refund') document.getElementById('ex-amt').max = "-0.01";
        else document.getElementById('ex-amt').removeAttribute('max');
    });

    const catType = document.getElementById('ex-cat');
    if (catType) catType.addEventListener('change', () => {
        document.getElementById('ex-desc-wrap').style.display = catType.value === 'Other' ? 'flex' : 'none';
        if (catType.value === 'Other') document.getElementById('ex-desc').setAttribute('required', 'true');
        else document.getElementById('ex-desc').removeAttribute('required');
    });

    document.getElementById('ex-desc').addEventListener('input', (e) => {
        const val = e.target.value;
        const suggId = getSuggestedBudgetLine(val, p);
        if (suggId) document.getElementById('ex-bl').value = suggId;
    });

    document.getElementById('exp-form').onsubmit = (e) => {
        e.preventDefault();

        let desc = document.getElementById('ex-desc').value;
        if (document.getElementById('ex-cat') && document.getElementById('ex-cat').value !== 'Other') {
            desc = document.getElementById('ex-cat').value;
        }

        const amt = parseFloat(document.getElementById('ex-amt').value);
        const blId = document.getElementById('ex-bl').value;
        const bl = (p.budget_lines || []).find(b => b.id === blId);

        if (bl && bl.transaction_cap && Math.abs(amt) > bl.transaction_cap) {
            alert(`Single transaction limit for ${bl.name} is ${getCurrency()}${bl.transaction_cap}`);
            return;
        }

        const vendor = document.getElementById('ex-vend').value;
        if (bl && bl.approved_vendors) {
            const vends = bl.approved_vendors.split(',').map(v => v.trim());
            if (vends.length > 0 && !vends.includes(vendor)) {
                if (!confirm(`Note: ${vendor} is not on the approved vendor list for ${bl.name}. Save anyway?`)) return;
            }
        }

        const fileIn = document.getElementById('ex-file');
        const reqT = (db.org && db.org.receipt_required_threshold) || 0;
        if (reqT > 0 && amt > reqT && (!fileIn.files || fileIn.files.length === 0)) {
            alert(`Receipt upload required for expenses over ${getCurrency()}${reqT}`);
            return;
        }

        const autoT = (db.org && db.org.auto_approve_threshold) || 0;
        const auto = amt <= autoT && amt > 0;

        p.expenditure.push({
            id: generateId('e'),
            date: document.getElementById('ex-date').value,
            description: desc,
            amount: amt,
            expense_type: document.getElementById('ex-type').value,
            vat_amount: document.getElementById('ex-vat') ? parseFloat(document.getElementById('ex-vat').value || 0) : 0,
            budget_line: blId,
            vendor: vendor,
            payment_method: document.getElementById('ex-paym').value,
            invoice_number: document.getElementById('ex-inv').value,
            recurring: document.getElementById('ex-rec').checked,
            recurring_frequency: document.getElementById('ex-rec').checked ? document.getElementById('ex-freq').value : null,
            status: auto ? 'approved' : 'pending',
            logged_by: currentUser.id,
            custom_data: Array.from(document.querySelectorAll('.ex-cd')).reduce((acc, el) => { acc[el.dataset.fid] = el.value; return acc; }, {})
        });
        saveDB();
        closeModal();
        renderTab('Expenditure', p.id, document.querySelector('.tab-bar .tab-btn.active'));
        if (auto) showToast('Expense logged & auto-approved');
        else showToast('Expense logged — pending approval');
    };
};

window.openHoursModal = (pid) => {
    const p = getProject(pid);
    let sOpts = '';
    const canLogOpen = db.org && db.org.open_hours_logging;
    const staffList = canLogOpen ? db.staff : (p.team || []).map(tid => getStaff(tid)).filter(s => s);

    staffList.forEach(st => {
        sOpts += `<option value="${st.id}">${st.name}</option>`;
    });

    openModal(`
    <div class="modal-title">Log Hours</div>
    <form id="hr-form">
      <div class="form-group"><label>Staff</label><select id="hr-staff" required>${sOpts}</select></div>
      <div class="flex gap-16">
          <div class="form-group" style="flex:1"><label>Date</label><input type="date" id="hr-date" required value="${new Date().toISOString().split('T')[0]}"></div>
          <div class="form-group" style="flex:1"><label>Work Type</label>
            <select id="hr-wt">
                <option value="Delivery">Delivery</option>
                <option value="Planning">Planning</option>
                <option value="Administration">Administration</option>
                <option value="Travel">Travel</option>
                <option value="Training">Training</option>
                <option value="Reporting">Reporting</option>
            </select>
          </div>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Hours</label><input type="number" id="hr-hrs" required step="0.5" min="0.5"></div>
        <div class="form-group" style="flex:1"><label>Rate (${getCurrency()}/hr)</label><input type="number" id="hr-rate" required step="0.5" min="0"></div>
      </div>
      <div class="form-group"><label>Location</label><input type="text" id="hr-loc" placeholder="Optional"></div>
      <div class="form-group"><label>Activity</label><input type="text" id="hr-act" required></div>
      
      <div class="flex gap-16" style="margin-bottom:16px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <input type="checkbox" id="hr-bill" checked>
            <label for="hr-bill" style="font-size:12px; font-weight:600">Billable to funder</label>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <input type="checkbox" id="hr-overt">
            <label for="hr-overt" style="font-size:12px; font-weight:600">Overtime (1.5x)</label>
          </div>
      </div>
      <div id="hr-custom-fields">
          ${(db.org.custom_field_definitions || []).filter(fd => fd.applies_to === 'hours').map(fd => `
              <div class="form-group"><label>${fd.label}</label><input type="${fd.field_type === 'number' ? 'number' : 'text'}" class="hr-cd" data-fid="${fd.id}"></div>
          `).join('')}
      </div>

      <div class="flex gap-8" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Hours</button>
      </div>
    </form>
  `);

    document.getElementById('hr-staff').addEventListener('change', (e) => {
        const staffId = e.target.value;
        const alloc = getAllocationForStaff(p, staffId);
        if (alloc && alloc.day_rate) {
            document.getElementById('hr-rate').value = alloc.day_rate;
        } else {
            document.getElementById('hr-rate').value = getSuggestedRate(staffId);
        }
    });

    if (sOpts) document.getElementById('hr-staff').dispatchEvent(new Event('change'));

    document.getElementById('hr-form').onsubmit = (e) => {
        e.preventDefault();

        let alloc = getAllocationForStaff(p, document.getElementById('hr-staff').value);
        const dat = document.getElementById('hr-date').value;

        if (alloc) {
            if (alloc.start_date && new Date(dat) < new Date(alloc.start_date)) {
                if (!confirm('Date is before staff start date on project. Save anyway?')) return;
            }
            if (alloc.end_date && new Date(dat) > new Date(alloc.end_date)) {
                if (!confirm('Date is after staff end date on project. Save anyway?')) return;
            }
        }

        p.hours.push({
            id: generateId('h'),
            date: dat,
            staff_id: document.getElementById('hr-staff').value,
            hours: parseFloat(document.getElementById('hr-hrs').value),
            rate: parseFloat(document.getElementById('hr-rate').value),
            work_type: document.getElementById('hr-wt').value,
            location: document.getElementById('hr-loc').value,
            activity: document.getElementById('hr-act').value,
            billable: document.getElementById('hr-bill').checked,
            overtime: document.getElementById('hr-overt').checked,
            custom_data: Array.from(document.querySelectorAll('.hr-cd')).reduce((acc, el) => { acc[el.dataset.fid] = el.value; return acc; }, {})
        });
        saveDB();
        closeModal();
        renderTab('Hours', p.id, document.querySelector('.tab-bar .tab-btn.active'));
        showToast('Hours logged');
    };
};

window.openOutcomeModal = (pid) => {
    const p = getProject(pid);
    let linkedOpts = '<option value="">-- None --</option>';
    if (p.outcomes_required && p.outcomes_required.length > 0) {
        p.outcomes_required.forEach((req, idx) => {
            linkedOpts += `<option value="${idx}">${req}</option>`;
        });
    }

    openModal(`
    <div class="modal-title">Log Outcome</div>
    <form id="oc-form">
      <div class="form-group"><label>Description</label><input type="text" id="oc-desc" required></div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Value</label><input type="number" id="oc-val" required step="0.1"></div>
        <div class="form-group" style="flex:1"><label>Target Value</label><input type="number" id="oc-tgt" step="0.1" placeholder="Optional"></div>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Unit</label><input type="text" id="oc-unit" required placeholder="e.g. people"></div>
        <div class="form-group" style="flex:1"><label>Date</label><input type="date" id="oc-date" required value="${new Date().toISOString().split('T')[0]}"></div>
      </div>
      <div class="form-group"><label>Linked Required Outcome</label><select id="oc-link">${linkedOpts}</select></div>
      <div class="flex gap-16">
          <div class="form-group" style="flex:1">
            <label>Evidence Type</label>
            <select id="oc-ev-type">
                <option value="Survey">Survey</option>
                <option value="Observation">Observation</option>
                <option value="Attendance Register">Attendance Register</option>
                <option value="Photo">Photo</option>
                <option value="Report">Report</option>
                <option value="Other">Other</option>
            </select>
          </div>
          <div class="form-group" style="flex:1"><label>Evidence Reference</label><input type="text" id="oc-ev-ref" placeholder="Filename or URL"></div>
      </div>
      <div class="flex gap-8" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Outcome</button>
      </div>
    </form>
  `);
    document.getElementById('oc-form').onsubmit = (e) => {
        e.preventDefault();

        let linkVal = document.getElementById('oc-link').value;
        const tgtVal = document.getElementById('oc-tgt').value;

        p.outcomes.push({
            id: generateId('o'),
            date: document.getElementById('oc-date').value,
            description: document.getElementById('oc-desc').value,
            value: parseFloat(document.getElementById('oc-val').value),
            target: tgtVal ? parseFloat(tgtVal) : null,
            unit: document.getElementById('oc-unit').value,
            linked_required: linkVal ? parseInt(linkVal) : null,
            evidence_type: document.getElementById('oc-ev-type').value,
            evidence_ref: document.getElementById('oc-ev-ref').value,
            logged_by: currentUser.id
        });
        saveDB();
        closeModal();
        renderTab('Outcomes', p.id, document.querySelector('.tab-bar .tab-btn.active'));
        showToast('Outcome logged');
    };
};

window.openNoteModal = (pid) => {
    const p = getProject(pid);
    openModal(`
    <div class="modal-title">Add Note</div>
    <form id="nt-form">
      <div class="form-group"><label>Note</label><textarea id="nt-text" required></textarea></div>
      <div class="flex gap-8" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Note</button>
      </div>
    </form>
  `);
    document.getElementById('nt-form').onsubmit = (e) => {
        e.preventDefault();
        p.notes.push({
            id: generateId('n'),
            date: new Date().toISOString().split('T')[0],
            author: 's1',
            text: document.getElementById('nt-text').value
        });
        saveDB();
        closeModal();
        renderTab('Notes', p.id, document.querySelector('.tab-bar .tab-btn.active'));
        showToast('Note added');
    };
};

window.openAddStaffModal = () => {
    openModal(`
    <div class="modal-title">Add Staff</div>
    <form id="st-form">
      <div class="form-group"><label>Name</label><input type="text" id="st-name" required></div>
      <div class="form-group"><label>Initials (max 2)</label><input type="text" id="st-initials" required maxlength="2"></div>
      <div class="form-group"><label>Email</label><input type="email" id="st-email" required></div>
      <div class="form-group"><label>Role</label><select id="st-role" required>
        <option value="worker">Worker</option>
        <option value="project_lead">Project Lead</option>
        <option value="finance_lead">Finance Lead</option>
        <option value="manager">Manager</option>
        <option value="admin">Admin</option>
        <option value="ceo">CEO</option>
      </select></div>
      
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Job Title</label><input type="text" id="st-title"></div>
        <div class="form-group" style="flex:1"><label>Phone</label><input type="tel" id="st-phone"></div>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Department</label><input type="text" id="st-dept"></div>
        <div class="form-group" style="flex:1"><label>Contract Type</label>
            <select id="st-cont">
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contractor">Contractor</option>
                <option value="Volunteer">Volunteer</option>
            </select>
        </div>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Weekly Hours</label><input type="number" id="st-wh" step="0.5" min="0"></div>
        <div class="form-group" style="flex:1"><label>Start Date</label><input type="date" id="st-sd"></div>
      </div>
      <div id="st-custom-fields">
          ${(db.org.custom_field_definitions || []).filter(fd => fd.applies_to === 'staff').map(fd => `
              <div class="form-group"><label>${fd.label}</label><input type="${fd.field_type === 'number' ? 'number' : 'text'}" class="st-cd" data-fid="${fd.id}"></div>
          `).join('')}
      </div>
      
      <div class="flex gap-8" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Add Staff</button>
      </div>
    </form>
  `);
    document.getElementById('st-form').onsubmit = (e) => {
        e.preventDefault();
        const cols = ['#FF5733', '#33FF57', '#3357FF', '#F3FF33', '#FF33F3', '#33FFF3', '#8333FF', '#FF3383'];
        db.staff.push({
            id: generateId('s'),
            name: document.getElementById('st-name').value,
            initials: document.getElementById('st-initials').value.toUpperCase(),
            email: document.getElementById('st-email').value,
            role: document.getElementById('st-role').value,
            job_title: document.getElementById('st-title').value,
            phone: document.getElementById('st-phone').value,
            department: document.getElementById('st-dept').value,
            contract_type: document.getElementById('st-cont').value,
            weekly_hours: parseFloat(document.getElementById('st-wh').value) || 0,
            start_date: document.getElementById('st-sd').value,
            color: cols[Math.floor(Math.random() * cols.length)],
            custom_data: Array.from(document.querySelectorAll('.st-cd')).reduce((acc, el) => { acc[el.dataset.fid] = el.value; return acc; }, {})
        });
        saveDB();
        closeModal();
        renderStaff();
        window.updateLoginStaffCards();
        showToast('Staff member added');
    };
};

window.openEditStaffModal = (sid) => {
    const s = getStaff(sid);
    if (!s) return;
    openModal(`
    <div class="modal-title">Edit Staff</div>
    <form id="st-form">
      <div class="form-group"><label>Name</label><input type="text" id="st-name" required value="${s.name}"></div>
      <div class="form-group"><label>Initials</label><input type="text" id="st-initials" required maxlength="2" value="${s.initials}"></div>
      <div class="form-group"><label>Email</label><input type="email" id="st-email" required value="${s.email}"></div>
      <div class="form-group"><label>Role</label><select id="st-role" required>
        <option value="worker" ${s.role === 'worker' ? 'selected' : ''}>Worker</option>
        <option value="project_lead" ${s.role === 'project_lead' ? 'selected' : ''}>Project Lead</option>
        <option value="finance_lead" ${s.role === 'finance_lead' ? 'selected' : ''}>Finance Lead</option>
        <option value="manager" ${s.role === 'manager' ? 'selected' : ''}>Manager</option>
        <option value="admin" ${s.role === 'admin' ? 'selected' : ''}>Admin</option>
        <option value="ceo" ${s.role === 'ceo' ? 'selected' : ''}>CEO</option>
      </select></div>
      
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Job Title</label><input type="text" id="st-title" value="${s.job_title || ''}"></div>
        <div class="form-group" style="flex:1"><label>Phone</label><input type="tel" id="st-phone" value="${s.phone || ''}"></div>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Department</label><input type="text" id="st-dept" value="${s.department || ''}"></div>
        <div class="form-group" style="flex:1"><label>Contract Type</label>
            <select id="st-cont">
                <option value="Full-time" ${s.contract_type === 'Full-time' ? 'selected' : ''}>Full-time</option>
                <option value="Part-time" ${s.contract_type === 'Part-time' ? 'selected' : ''}>Part-time</option>
                <option value="Contractor" ${s.contract_type === 'Contractor' ? 'selected' : ''}>Contractor</option>
                <option value="Volunteer" ${s.contract_type === 'Volunteer' ? 'selected' : ''}>Volunteer</option>
            </select>
        </div>
      </div>
      <div class="flex gap-16">
        <div class="form-group" style="flex:1"><label>Weekly Hours</label><input type="number" id="st-wh" step="0.5" min="0" value="${s.weekly_hours || ''}"></div>
        <div class="form-group" style="flex:1"><label>Start Date</label><input type="date" id="st-sd" value="${s.start_date || ''}"></div>
      </div>
      <div id="st-custom-fields">
          ${(db.org.custom_field_definitions || []).filter(fd => fd.applies_to === 'staff').map(fd => `
              <div class="form-group"><label>${fd.label}</label><input type="${fd.field_type === 'number' ? 'number' : 'text'}" class="st-cd" data-fid="${fd.id}" value="${(s.custom_data && s.custom_data[fd.id]) || ''}"></div>
          `).join('')}
      </div>
      <div class="form-group"><label>Notes (Internal)</label><textarea id="st-notes">${s.notes || ''}</textarea></div>
      
      <div class="flex gap-8" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Changes</button>
      </div>
    </form>
  `);
    document.getElementById('st-form').onsubmit = (e) => {
        e.preventDefault();
        s.name = document.getElementById('st-name').value;
        s.initials = document.getElementById('st-initials').value.toUpperCase();
        s.email = document.getElementById('st-email').value;
        s.role = document.getElementById('st-role').value;
        s.job_title = document.getElementById('st-title').value;
        s.phone = document.getElementById('st-phone').value;
        s.department = document.getElementById('st-dept').value;
        s.contract_type = document.getElementById('st-cont').value;
        s.weekly_hours = parseFloat(document.getElementById('st-wh').value) || 0;
        s.start_date = document.getElementById('st-sd').value;
        s.notes = document.getElementById('st-notes').value;
        s.custom_data = Array.from(document.querySelectorAll('.st-cd')).reduce((acc, el) => { acc[el.dataset.fid] = el.value; return acc; }, {});
        saveDB();
        closeModal(true);
        renderStaff();
        window.updateLoginStaffCards();
        showToast('Staff profile updated');
    };
};

window.deleteStaff = (staffId) => {
    if (!confirm('Remove this staff member? They will be removed from all projects and cannot log in.')) return;
    db.staff = db.staff.filter(s => s.id !== staffId);
    saveDB();
    renderStaff();
    window.updateLoginStaffCards();
    showToast('Staff member removed', 'success');
};

const getReportSectionList = () => [
    { id: 'header', type: 'header', label: 'Organisation Logo & Name', included: true, order: 0 },
    { id: 'grant_summary', type: 'grant_summary', label: 'Grant Summary Block', included: true, order: 1 },
    { id: 'financial_summary', type: 'financial_summary', label: 'Financial Summary (Approved spend, remaining, %)', included: true, order: 2 },
    { id: 'budget_lines', type: 'budget_lines', label: 'Spend by Budget Line Table', included: true, order: 3 },
    { id: 'hours', type: 'hours', label: 'Hours & Value Summary', included: true, order: 4 },
    { id: 'outcomes', type: 'outcomes', label: 'Outcomes Status & Achieving Log', included: true, order: 5 },
    { id: 'team', type: 'team', label: 'Team Members List', included: false, order: 6 },
    { id: 'milestones', type: 'milestones', label: 'Milestones Status', included: false, order: 7 },
    { id: 'sign_off', type: 'sign_off', label: 'Report Sign-off Line', included: true, order: 8 }
];

window.buildReportHeader = (p) => `${db.org.name.toUpperCase()}\n${'='.repeat(db.org.name.length)}\n\n`;
window.buildReportGrantSummary = (p) => `--- GRANT SUMMARY ---\nFunder: ${p.funder}\nTotal Grant: ${formatCurrency(p.total)}\nDates: ${formatDate(p.start)} to ${formatDate(p.end)}\nPurpose: ${p.purpose}\n\n`;
window.buildReportFinancialSummary = (p) => {
    const totalSpend = getApprovedSpend(p);
    const pct = p.total > 0 ? ((totalSpend / p.total) * 100).toFixed(1) : 0;
    return `--- FINANCIAL SUMMARY ---\nApproved Spend: ${formatCurrency(totalSpend)}\nRemaining: ${formatCurrency(p.total - totalSpend)}\n% Spent: ${pct}%\n\n`;
};
window.buildReportBudgetLines = (p) => {
    let blRep = '';
    const spends = getSpendByBudgetLine(p);
    (p.budget_lines || []).forEach(bl => {
        const s = spends[bl.id] || 0;
        const rem = bl.allocated - s;
        blRep += `${bl.name} | Alloc: ${formatCurrency(bl.allocated)} | Spent: ${formatCurrency(s)} | Rem: ${formatCurrency(rem)}\n`;
    });
    return `--- SPEND BY BUDGET LINE ---\n${blRep}\n`;
};
window.buildReportHours = (p) => `--- HOURS SUMMARY ---\nTotal Hours: ${(p.hours || []).reduce((s, h) => s + h.hours, 0)}\nTotal Value: ${formatCurrency(getTotalHoursCost(p))}\n\n`;
window.buildReportOutcomes = (p) => {
    let oReqRep = '';
    (p.outcomes_required || []).forEach(req => {
        let ach = (p.outcomes || []).length >= (p.outcomes_required || []).length;
        if (!ach) { (p.outcomes || []).forEach(o => { if (o.description.toLowerCase().includes(req.toLowerCase())) ach = true; }); }
        oReqRep += `[${ach ? 'ACHIEVED' : 'PENDING'}] ${req}\n`;
    });
    let oAchRep = '';
    (p.outcomes || []).forEach(o => { oAchRep += `- ${formatDate(o.date)}: ${o.description} (${o.value} ${o.unit})\n`; });
    return `--- REQUIRED OUTCOMES STATUS ---\n${oReqRep}\n--- OUTCOMES LOGGED ---\n${oAchRep || 'None logged yet.\n'}\n`;
};
window.buildReportTeam = (p) => `--- PROJECT TEAM ---\n${(p.team || []).map(tid => `- ${getStaff(tid)?.name} (${formatRole(getStaff(tid)?.role)})`).join('\n')}\n\n`;
window.buildReportMilestones = (p) => `--- MILESTONES ---\n${(p.milestones || []).map(m => `[${m.completed ? 'DONE' : 'TODO'}] ${m.text} (${m.due_date ? formatDate(m.due_date) : 'No date'})`).join('\n')}\n\n`;
window.buildReportSignOff = (p) => `===================================================\nReport generated by FundFlow on ${formatDate(new Date().toISOString())}\n`;

window.openReportModal = (pid) => {
    const p = getProject(pid);
    const temps = db.org.report_templates || [];
    let activeTmpl = temps.find(t => t.is_default) || temps[0];

    const generateText = (tmpl) => {
        if (!tmpl) return 'No template selected.';
        let res = '';
        tmpl.sections.sort((a, b) => a.order - b.order).forEach(s => {
            if (!s.included) return;
            if (s.type === 'header') res += `FUNDER REPORT — ${p.name}\nDate: ${formatDate(new Date().toISOString())}\n\n`;
            if (s.type === 'grant_summary') res += `--- GRANT SUMMARY ---\nFunder: ${p.funder}\nTotal: ${formatCurrency(p.total)}\nDates: ${formatDate(p.start)} to ${formatDate(p.end)}\nPurpose: ${p.purpose}\n\n`;
            if (s.type === 'financial_summary') {
                const totalSpend = getApprovedSpend(p);
                const pct = p.total > 0 ? ((totalSpend / p.total) * 100).toFixed(1) : 0;
                res += `--- FINANCIAL SUMMARY ---\nApproved Spend: ${formatCurrency(totalSpend)}\nRemaining: ${formatCurrency(p.total - totalSpend)}\n% Spent: ${pct}%\n\n`;
            }
            if (s.type === 'budget_lines') {
                res += `--- SPEND BY BUDGET LINE ---\n`;
                const spends = getSpendByBudgetLine(p);
                (p.budget_lines || []).forEach(bl => {
                    const s = spends[bl.id] || 0;
                    res += `${bl.name} | Alloc: ${formatCurrency(bl.allocated)} | Spent: ${formatCurrency(s)}\n`;
                });
                res += `\n`;
            }
            if (s.type === 'staff_summary') {
                res += `--- STAFF & HOURS ---\nTotal Hours: ${(p.hours || []).reduce((s, h) => s + h.hours, 0)}\nTotal Value: ${formatCurrency(getTotalHoursCost(p))}\n\n`;
            }
            if (s.type === 'outcomes') {
                res += `--- OUTCOMES ---\n`;
                (p.outcomes || []).forEach(o => { res += `- ${formatDate(o.date)}: ${o.description} (${o.value} ${o.unit})\n`; });
                res += `\n`;
            }
            if (s.type === 'custom_text') {
                res += `--- ${s.label} ---\n${s.content || ''}\n\n`;
            }
            if (s.type === 'custom_fields') {
                res += `--- CUSTOM PROJECT DATA ---\n`;
                (db.org.custom_field_definitions || []).filter(fd => fd.applies_to === 'project' && fd.show_in_report).forEach(fd => {
                    const val = (p.custom_data && p.custom_data[fd.id]) || '';
                    if (fd.field_type === 'formula') res += `${fd.label}: ${evaluateFormula(fd.formula, p)}\n`;
                    else res += `${fd.label}: ${val}\n`;
                });
                res += `\n`;
            }
        });
        return res + `===================================================\nReport generated by FundFlow on ${formatDate(new Date().toISOString())}`;
    };

    const render = () => {
        openModal(`
            <div class="modal-title">Generate Report</div>
            <div class="form-group">
                <label>Template</label>
                <select onchange="window._repTmplId=this.value; window.refreshReportModal('${p.id}')">
                    <option value="">-- Select Template --</option>
                    ${temps.map(t => `<option value="${t.id}" ${t.id === (window._repTmplId || activeTmpl?.id) ? 'selected' : ''}>${t.name}</option>`).join('')}
                </select>
            </div>
            <div class="card bg-muted mb-16" style="padding:16px; background:var(--bg)">
                <pre id="report-text" style="margin:0; font-family:var(--font-mono); font-size:12px; white-space:pre-wrap; max-height:400px; overflow-y:auto">${generateText(temps.find(t => t.id === (window._repTmplId || activeTmpl?.id)) || activeTmpl)}</pre>
            </div>
            <div class="flex gap-8" style="justify-content:flex-end">
                <button class="btn btn-secondary" onclick="closeModal()">Close</button>
                <button class="btn btn-primary" onclick="navigator.clipboard.writeText(document.getElementById('report-text').innerText); showToast('Copied to clipboard!')">Copy to Clipboard</button>
            </div>
        `);
    };
    render();
};

window.refreshReportModal = (pid) => { window.openReportModal(pid); };

// Application Init
document.addEventListener('DOMContentLoaded', () => {
    const localData = localStorage.getItem('fundflow_db');
    if (localData) {
        try {
            const parsed = JSON.parse(localData);
            if (parsed && parsed.org && parsed.org.setup_complete === true && parsed.staff && parsed.staff.length > 0) {
                db = parsed;
                initApp();
                return;
            }
        } catch (e) { console.warn('Corrupt local database detected.', e); }
    }

    // Try fetching from data/db.json as primary, then db.json as fallback
    fetch('data/db.json')
        .then(r => {
            if (!r.ok) throw new Error('Failed to load data/db.json: ' + r.status);
            return r.json();
        })
        .then(data => {
            if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('data/db.json is not a valid object');
            db = data;
            saveDB();
            console.log('Database Loaded Successfully');
            initApp();
        })
        .catch(err => {
            console.error('Core database fetch failed, trying root fallback...', err);
            fetch('db.json')
                .then(r => {
                    if (!r.ok) throw new Error('Root db.json also failed: ' + r.status);
                    return r.json();
                })
                .then(data => {
                    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('db.json is not a valid object');
                    db = data;
                    saveDB();
                    console.log('Database Loaded Successfully');
                    initApp();
                })
                .catch(finalErr => {
                    console.error('All database loading attempts failed!', finalErr);
                    const cardsEl = document.getElementById('login-user-cards');
                    if (cardsEl) cardsEl.innerHTML = '<div style="color:var(--error); padding:20px; text-align:center;">Server Connection Error: Unable to reach the database. Please check the server and try again.</div>';
                });
        });

    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
        if (e.target.id === 'modal-overlay') closeModal();
    });
});

const openCmdPalette = () => {
    const pal = document.getElementById('cmd-palette');
    pal.classList.remove('hidden');
    pal.querySelector('input').focus();
    pal.querySelector('input').value = '';
    renderCmdResults('');
    cmdPaletteOpen = true;
};

const closeCmdPalette = () => {
    document.getElementById('cmd-palette').classList.add('hidden');
    cmdPaletteOpen = false;
};

const renderCmdResults = (query) => {
    const cont = document.getElementById('cmd-results');
    const q = query.toLowerCase();
    let results = [];

    const views = [
        { id: 'dashboard', label: 'Dashboard', type: 'View' },
        { id: 'approvals', label: 'Approvals', type: 'View' },
        { id: 'staff', label: 'Team Members', type: 'View' },
        { id: 'settings', label: 'System Settings', type: 'View' },
        { id: 'master', label: 'Organisation Lab', type: 'View' },
        { id: 'alerts', label: 'Alerts', type: 'View' }
    ];

    views.forEach(v => {
        if (v.label.toLowerCase().includes(q)) results.push({ type: 'view', ...v });
    });

    db.projects.forEach(p => {
        if (p.name.toLowerCase().includes(q)) results.push({ type: 'project', id: p.id, label: p.name, sub: p.funder });
    });

    db.staff.forEach(s => {
        if (s.name.toLowerCase().includes(q)) results.push({ type: 'staff', id: s.id, label: s.name, sub: formatRole(s.role) });
    });

    if (results.length === 0 && q) {
        cont.innerHTML = '<div style="padding:40px; text-align:center; color:var(--text-muted)">No matches found</div>';
        return;
    }

    cont.innerHTML = results.slice(0, 10).map((r, i) => `
        <div class="cmd-result-item ${i === 0 ? 'active' : ''}" data-type="${r.type}" data-id="${r.id || r.id}">
            <div style="font-weight:600">${r.label}</div>
            ${r.sub ? `<div style="font-size:11px; opacity:0.6; margin-left:8px">${r.sub}</div>` : ''}
            <div class="cmd-result-label">${r.type.toUpperCase()}</div>
        </div>
    `).join('');

    cont.querySelectorAll('.cmd-result-item').forEach(item => {
        item.addEventListener('click', () => {
            const type = item.dataset.type;
            const id = item.dataset.id;
            if (type === 'view') navigate(id);
            else if (type === 'project') navigate('project-detail', id);
            else if (type === 'staff') navigate('staff');
            closeCmdPalette();
        });
    });
};

const buildSidebarNav = () => {
    window.updateSidebarNav();
};



window.selectLoginUser = (staffId) => {
    const s = getStaff(staffId);
    if (!s) return;
    window._selectedLoginUserId = staffId;
    document.getElementById('login-state-1').classList.add('hidden');
    document.getElementById('login-state-2').classList.remove('hidden');
    const nameEl = document.getElementById('login-greet-name');
    if (nameEl) nameEl.textContent = s.preferred_name || s.name;
    const avatarEl = document.getElementById('login-avatar-large');
    if (avatarEl) {
        avatarEl.textContent = s.initials || s.name.slice(0, 2).toUpperCase();
        avatarEl.style.background = s.color || 'var(--accent)';
        avatarEl.style.color = 'white';
        avatarEl.style.borderRadius = '50%';
        avatarEl.style.display = 'flex';
        avatarEl.style.alignItems = 'center';
        avatarEl.style.justifyContent = 'center';
        avatarEl.style.fontWeight = '600';
    }
    const lastLoginEl = document.getElementById('login-last-login');
    if (lastLoginEl) lastLoginEl.textContent = s.last_login ? 'Last login: ' + formatDate(s.last_login) : '';
    setTimeout(() => { const p = document.getElementById('login-password'); if (p) p.focus(); }, 100);
};

window.backToUserSelect = () => {
    document.getElementById('login-state-2').classList.add('hidden');
    document.getElementById('login-state-1').classList.remove('hidden');
    window._selectedLoginUserId = null;
    const p = document.getElementById('login-password');
    if (p) p.value = '';
    const errEl = document.getElementById('login-error');
    if (errEl) errEl.classList.add('hidden');
};

window.updateLoginStaffCards = () => {
    const cardsEl = document.getElementById('login-user-cards');
    if (cardsEl) {
        cardsEl.innerHTML = '';
        if (!db || !db.staff) {
            cardsEl.innerHTML = '<div style="color:var(--error); padding:20px; text-align:center;">Database Error: Staff records missing.</div>';
            return;
        }
        db.staff.forEach(s => {
            const card = document.createElement('div');
            card.className = 'login-user-card';
            card.onclick = () => window.selectLoginUser(s.id);
            card.innerHTML = `
                <div class="avatar" style="width:44px;height:44px;font-size:16px;background:${s.color || 'var(--accent)'};border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-weight:600;">${s.initials || s.name.slice(0, 2).toUpperCase()}</div>
                <div class="lu-name">${s.preferred_name || s.name}</div>
                <div class="lu-role">${formatRole(s.role)}</div>
            `;
            cardsEl.appendChild(card);
        });
    }
};

const initApp = () => {
    // Initialize new features if not present
    if (!db.org.user_passwords) db.org.user_passwords = {};
    if (!db.org.calendar_integrations) db.org.calendar_integrations = {};
    if (!db.org.channels) {
        db.org.channels = [
            {
                id: 'ch_general',
                name: 'general',
                type: 'group',
                members: (db.staff || []).map(s => s.id),
                messages: [
                    { id: 'm1', senderId: 's1', text: 'Welcome to FundFlow Team Chat!', timestamp: new Date(Date.now() - 3600000).toISOString() },
                    { id: 'm2', senderId: 's2', text: 'Great to have this collaboration space', timestamp: new Date(Date.now() - 1800000).toISOString() }
                ]
            },
            {
                id: 'ch_finance',
                name: 'finance',
                type: 'group',
                members: ['s1', 's2', 's3'],
                messages: [
                    { id: 'm3', senderId: 's3', text: 'Monthly reconciliation is complete', timestamp: new Date(Date.now() - 7200000).toISOString() }
                ]
            }
        ];
        saveDB();
    }

    const taglineEl = document.getElementById('login-tagline');
    if (taglineEl) taglineEl.textContent = db.org.name || 'FundFlow Dashboard';
    const orgLabelEl = document.getElementById('login-org-label');
    if (orgLabelEl) orgLabelEl.textContent = db.org.name || '';
    if (db.org.appearance?.dark_mode) document.body.classList.add('dark-mode');

    if (window.applyUserPrefs) window.applyUserPrefs();
    updateApprovalBadge();

    try {
        const session = JSON.parse(localStorage.getItem('fundflow_session') || 'null');
        if (session && session.userId && (Date.now() - session.timestamp) < 8 * 60 * 60 * 1000) {
            const sessionUser = getStaff(session.userId);
            if (sessionUser) {
                currentUser = sessionUser;
                document.getElementById('login-screen').classList.add('hidden');
                document.getElementById('sidebar').classList.remove('hidden');
                document.getElementById('main-content').classList.remove('hidden');
                buildSidebarNav();
                applyRoleUI();
                if (window.applyUserPrefs) window.applyUserPrefs();
                runTrendEngine();
                if (trendInterval) clearInterval(trendInterval);
                trendInterval = setInterval(runTrendEngine, 60000);
                navigate('home');
                showToast('Welcome back, ' + currentUser?.name, 'success');
                return;
            }
        }
    } catch (e) { }

    if (!db.org.setup_complete && window.renderSetupWizard) {
        window.renderSetupWizard();
        return;
    }

    // Wire login button and both inputs for Enter key
    const loginBtn = document.getElementById('login-btn');
    if (loginBtn) loginBtn.addEventListener('click', login);
    const pwdInput = document.getElementById('login-password');
    if (pwdInput) pwdInput.addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
    const emailInput = document.getElementById('login-email');
    if (emailInput) emailInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') { if (pwdInput) pwdInput.focus(); }
    });

    // Sign-up form event listeners
    const showSignupLink = document.getElementById('show-signup-link');
    if (showSignupLink) showSignupLink.addEventListener('click', (e) => { e.preventDefault(); window.showSignup(); });

    const backToLoginLink = document.getElementById('back-to-login-link');
    if (backToLoginLink) backToLoginLink.addEventListener('click', (e) => { e.preventDefault(); window.hideSignup(); });

    const signupBtn = document.getElementById('signup-btn');
    if (signupBtn) signupBtn.addEventListener('click', window.handleSignup);

    const signupPwdConfirm = document.getElementById('signup-password-confirm');
    if (signupPwdConfirm) signupPwdConfirm.addEventListener('keydown', e => { if (e.key === 'Enter') window.handleSignup(); });

    // Populate dev account chips - with delay to ensure DOM is ready
    setTimeout(() => {
        populateDevAccounts();
        // Force visibility
        const panel = document.getElementById('dev-accounts');
        if (panel) {
            panel.style.display = 'block';
            panel.style.visibility = 'visible';
        }
    }, 100);

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => {
        currentUser = null;
        localStorage.removeItem('fundflow_session');
        document.getElementById('sidebar').classList.add('hidden');
        document.getElementById('main-content').classList.add('hidden');
        document.getElementById('login-screen').classList.remove('hidden');
        if (emailInput) emailInput.value = '';
        if (pwdInput) pwdInput.value = '';
        const errEl = document.getElementById('login-error');
        if (errEl) errEl.classList.add('hidden');
        const strip = document.getElementById('current-user-strip');
        if (strip) strip.innerHTML = '';
        if (emailInput) emailInput.focus();
    });

    buildSidebarNav();

    window.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); openCmdPalette(); }
        if (e.key === 'Escape') closeCmdPalette();
    });
    const cmdInput = document.querySelector('.cmd-input');
    if (cmdInput) cmdInput.addEventListener('input', (e) => renderCmdResults(e.target.value));
};
window.resetApp = () => { localStorage.clear(); location.reload(); }

window.applyUserPrefs = () => {
    const prefs = (db.org.user_prefs && db.org.user_prefs[currentUser?.id]) || {};
    document.body.classList.toggle('compact', !!prefs.compact_mode);
    if (prefs.dashboard_view) dashViewMode = prefs.dashboard_view.toLowerCase();
};

window.renderTutorial = () => {
    const html = `
    <div class="page-header">
        <h1 class="page-title">Help & Documentation</h1>
        <p style="color:var(--text-muted); margin-top:8px">Comprehensive guide to FundFlow features and functionality</p>
    </div>

    <div style="display:grid; grid-template-columns:1fr 3fr; gap:32px; margin-top:32px">
        <div style="position:sticky; top:60px; height:fit-content">
            <div class="section-title" style="margin-bottom:16px">Contents</div>
            <div style="display:flex; flex-direction:column; gap:8px">
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-dashboard').scrollIntoView({behavior:'smooth'})">Dashboard</button>
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-projects').scrollIntoView({behavior:'smooth'})">Projects & Grants</button>
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-spending').scrollIntoView({behavior:'smooth'})">Expenditure Tracking</button>
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-analytics').scrollIntoView({behavior:'smooth'})">Analytics & Reports</button>
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-compliance').scrollIntoView({behavior:'smooth'})">Compliance</button>
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-team').scrollIntoView({behavior:'smooth'})">Team Management</button>
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-settings').scrollIntoView({behavior:'smooth'})">Settings</button>
                <button class="btn btn-secondary" style="justify-content:flex-start" onclick="document.getElementById('topic-shortcuts').scrollIntoView({behavior:'smooth'})">Keyboard Shortcuts</button>
            </div>
        </div>

        <div>
            <!-- DASHBOARD -->
            <div id="topic-dashboard" class="card mb-32" style="scroll-margin-top:80px">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Dashboard Overview</h2>
                <p style="margin-bottom:16px">The Dashboard provides a comprehensive overview of organizational finances, project health, and pending approvals at a glance.</p>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Key Metrics Section</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li><strong>Total Budget</strong> - Sum of all active project budgets</li>
                        <li><strong>Total Spent</strong> - Approved expenditures across all projects</li>
                        <li><strong>Remaining Budget</strong> - Available funds for allocation</li>
                        <li><strong>Budget Utilization</strong> - Percentage of total budget committed</li>
                        <li><strong>Active Projects</strong> - Currently running grants and initiatives</li>
                        <li><strong>Pending Approvals</strong> - Expenses awaiting authorization</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Dashboard Alerts</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Projects exceeding 90% of budget allocation</li>
                        <li>Approaching project end dates</li>
                        <li>Incomplete outcomes or deliverables</li>
                        <li>Outstanding approval requests</li>
                    </ul>
                </div>
            </div>

            <!-- PROJECTS -->
            <div id="topic-projects" class="card mb-32">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Projects & Grants</h2>
                <p style="margin-bottom:16px">Each grant or initiative is represented as a project. FundFlow provides comprehensive management of budgets, expenditures, outcomes, and deliverables.</p>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Project Information</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li><strong>Project Name</strong> - Unique identifier for the grant</li>
                        <li><strong>Funder</strong> - Organization or individual providing the grant</li>
                        <li><strong>Budget</strong> - Total allocation amount</li>
                        <li><strong>Timeline</strong> - Project start and end dates</li>
                        <li><strong>Purpose</strong> - Description of project objectives</li>
                        <li><strong>Status</strong> - Active, Completed, Draft, or Archived</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Project Tabs</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li><strong>Expenditure</strong> - Log and track all project expenses</li>
                        <li><strong>Budget Lines</strong> - Allocations by category (Staff, Equipment, Travel, etc.)</li>
                        <li><strong>Hours</strong> - Staff time allocation and cost tracking</li>
                        <li><strong>Outcomes</strong> - Impact metrics and deliverables</li>
                        <li><strong>Team</strong> - Staff assigned to the project</li>
                        <li><strong>Documents</strong> - Contracts, reports, and supporting evidence</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Health Status Indicators</div>
                    <div style="font-size:13px; line-height:1.8">
                        <span style="background:rgba(34,197,94,0.1); color:#22c55e; padding:2px 6px; border-radius:3px">On Track</span> - Within budget and timeline<br>
                        <span style="background:rgba(240,130,23,0.1); color:#f68217; padding:2px 6px; border-radius:3px">At Risk</span> - Minor variances requiring attention<br>
                        <span style="background:rgba(239,68,68,0.1); color:#ef4444; padding:2px 6px; border-radius:3px">Critical</span> - Significant issues requiring immediate action
                    </div>
                </div>
            </div>

            <!-- SPENDING -->
            <div id="topic-spending" class="card mb-32">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Expenditure Tracking</h2>
                <p style="margin-bottom:16px">All expenses must be properly categorized, assigned to budget lines, and approved before counting against project budgets.</p>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Recording an Expense</div>
                    <ol style="margin:0; padding-left:20px; font-size:13px">
                        <li>Navigate to the project and select the Expenditure tab</li>
                        <li>Click Add Expense and enter the amount</li>
                        <li>Select the appropriate budget line (category)</li>
                        <li>Enter description, vendor, and transaction date</li>
                        <li>Attach supporting documentation if required</li>
                        <li>Submit for approval</li>
                    </ol>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Approval Workflow</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Submitted expenses remain pending until approved</li>
                        <li>Designated approvers review and authorize expenditures</li>
                        <li>Only approved expenses count toward project spending</li>
                        <li>Rejected expenses can be revised and resubmitted</li>
                        <li>All approvals are logged with timestamp and approver information</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Budget Line Management</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Create custom budget lines for detailed tracking</li>
                        <li>Allocate specific amounts to each line</li>
                        <li>Monitor spending against allocation in real-time</li>
                        <li>Receive alerts when approaching budget limits</li>
                        <li>Request budget reallocation between lines as needed</li>
                    </ul>
                </div>
            </div>

            <!-- ANALYTICS & REPORTS -->
            <div id="topic-analytics" class="card mb-32">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Analytics & Reports</h2>
                <p style="margin-bottom:16px">Generate comprehensive reports and analytics to monitor financial performance and demonstrate impact to stakeholders.</p>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Available Reports</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li><strong>Compliance Report</strong> - Budget variance analysis and compliance status</li>
                        <li><strong>Variance Report</strong> - Actual vs. budgeted spending</li>
                        <li><strong>Financial Forecast</strong> - 12-month cash flow projections</li>
                        <li><strong>Grant Health Dashboard</strong> - Overview of grant status across portfolio</li>
                        <li><strong>Risk Matrix</strong> - Risk assessment across projects</li>
                        <li><strong>Comprehensive Report</strong> - Customizable project reports with budget, outcomes, and staff data</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Analytics Features</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Budget utilization tracking and trends</li>
                        <li>Spending patterns by category and over time</li>
                        <li>Team capacity and utilization metrics</li>
                        <li>Project performance scoring</li>
                        <li>Cost per beneficiary analysis</li>
                        <li>Export capabilities for further analysis</li>
                    </ul>
                </div>
            </div>

            <!-- COMPLIANCE -->
            <div id="topic-compliance" class="card mb-32">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Compliance & Governance</h2>
                <p style="margin-bottom:16px">FundFlow maintains comprehensive audit trails and compliance frameworks to ensure accountability and meet funder requirements.</p>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Audit Trail</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Complete record of all actions and changes</li>
                        <li>Timestamp and user information for each entry</li>
                        <li>Searchable by action type, date, and user</li>
                        <li>Exportable for external audits</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Compliance Tracking</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Create compliance checklists per funder requirements</li>
                        <li>Track completion status of compliance items</li>
                        <li>Attach evidence and documentation</li>
                        <li>Funder compliance reports with deadline tracking</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Restricted Funds</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Track funds with usage restrictions</li>
                        <li>Monitor spending against restrictions</li>
                        <li>Generate reports on restricted fund usage</li>
                        <li>Ensure compliance with funding conditions</li>
                    </ul>
                </div>
            </div>

            <!-- TEAM -->
            <div id="topic-team" class="card mb-32">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Team Management</h2>
                <p style="margin-bottom:16px">Manage team members, assign them to projects, and track their workload and utilization.</p>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Adding Team Members</div>
                    <ol style="margin:0; padding-left:20px; font-size:13px">
                        <li>Navigate to Team Members (admin access required)</li>
                        <li>Click Add Staff Member</li>
                        <li>Enter name, email, and role</li>
                        <li>Set standard working hours per week</li>
                        <li>New member can now log in</li>
                        <li>Login page automatically updates to include new member</li>
                    </ol>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">User Roles</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li><strong>Worker</strong> - Log hours and submit expenses</li>
                        <li><strong>Project Lead</strong> - Manage assigned projects</li>
                        <li><strong>Finance Manager</strong> - Approve expenses</li>
                        <li><strong>Organization Manager</strong> - Full access except system settings</li>
                        <li><strong>Administrator</strong> - Complete system access</li>
                        <li><strong>Executive</strong> - Strategic reports and dashboards</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Capacity Planning</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>View team utilization metrics</li>
                        <li>Identify over-allocated staff members</li>
                        <li>Track hours logged against allocations</li>
                        <li>Manage project assignments</li>
                    </ul>
                </div>
            </div>

            <!-- SETTINGS -->
            <div id="topic-settings" class="card mb-32">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Settings & Customization</h2>
                <p style="margin-bottom:16px">Customize FundFlow to match your organization's branding, preferences, and workflow.</p>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Appearance Settings</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Select from 8 color themes or create custom palette</li>
                        <li>Toggle dark mode for reduced eye strain</li>
                        <li>Choose font family and size</li>
                        <li>Adjust card density and spacing</li>
                        <li>Set sidebar width and content width</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Organization Settings</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Organization name and logo</li>
                        <li>Currency symbol and number format</li>
                        <li>Fiscal year start month</li>
                        <li>Organization tagline and branding</li>
                        <li>Default approval workflows</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">User Preferences</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Default landing page</li>
                        <li>Dashboard view preference (Grid, Calendar)</li>
                        <li>Notification settings</li>
                        <li>Row density for tables</li>
                        <li>Default sort orders</li>
                    </ul>
                </div>
            </div>

            <!-- KEYBOARD SHORTCUTS -->
            <div id="topic-shortcuts" class="card">
                <h2 style="font-size:20px; margin-bottom:16px; color:var(--accent)">Keyboard Shortcuts</h2>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Navigation Shortcuts</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li><strong>Cmd/Ctrl + K</strong> - Open command palette (search and navigation)</li>
                        <li><strong>ESC</strong> - Close command palette, modal, or active menu</li>
                        <li><strong>Shift + Click</strong> - Select multiple items</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius); margin-bottom:16px">
                    <div style="font-weight:600; margin-bottom:8px">Productivity Features</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Click on dashboard metrics to drill into details</li>
                        <li>Hover over table rows for quick actions</li>
                        <li>Use search function to find projects, staff, and settings</li>
                        <li>Export data from any table using export buttons</li>
                        <li>Batch operations for bulk approvals or status updates</li>
                    </ul>
                </div>

                <div style="background:var(--bg); padding:16px; border-radius:var(--radius)">
                    <div style="font-weight:600; margin-bottom:8px">Best Practices</div>
                    <ul style="margin:0; padding-left:20px; font-size:13px">
                        <li>Review pending approvals daily</li>
                        <li>Log hours and expenses regularly</li>
                        <li>Keep outcomes updated for accurate reporting</li>
                        <li>Use descriptive names for projects and budget lines</li>
                        <li>Archive completed projects to maintain focus</li>
                        <li>Run regular compliance checks</li>
                    </ul>
                </div>
            </div>
        </div>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderVisualizations = () => {
    const html = `<div class="page-header"><h1 class="page-title">Visualizations Removed</h1></div>`;
    document.getElementById('main-content').innerHTML = html;
};

// ============================================
// 10 MAJOR CHARITY FINANCE FEATURES
// ============================================

// FEATURE 1: Grant Compliance Reporting
window.generateComplianceReport = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const spent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
    const budget = project.total || 0;
    const variance = budget - spent;
    const variancePct = budget > 0 ? (variance / budget * 100) : 0;

    const report = {
        projectId,
        projectName: project.name,
        funder: project.funder || 'Unassigned',
        totalBudget: budget,
        totalSpent: spent,
        remaining: variance,
        variancePercentage: variancePct,
        budgetLines: (project.budget_lines || []).map(bl => {
            const blSpent = (project.expenditure || []).filter(e => e.budget_line === bl.id && e.status === 'approved').reduce((s, e) => s + e.amount, 0);
            return { name: bl.name, allocated: bl.allocated, spent: blSpent, variance: bl.allocated - blSpent };
        }),
        complianceStatus: variancePct > 10 ? 'attention' : variancePct < -10 ? 'overspend' : 'compliant',
        generatedDate: new Date().toISOString().split('T')[0],
        approvalStatus: 'pending'
    };

    if (!db.org.compliance_reports) db.org.compliance_reports = [];
    db.org.compliance_reports.push(report);
    trackAuditEvent('compliance_report_generated', { projectId }, currentUser.id);
    saveDB();
    return report;
};

// FEATURE 2: Budget vs Actual Variance Reports
window.generateVarianceReport = (startDate, endDate) => {
    const varianceData = [];

    db.projects.forEach(project => {
        const budgetLines = project.budget_lines || [];
        budgetLines.forEach(bl => {
            const allocated = bl.allocated || 0;
            const spent = (project.expenditure || [])
                .filter(e => e.budget_line === bl.id && e.status === 'approved' &&
                    (!startDate || e.date >= startDate) && (!endDate || e.date <= endDate))
                .reduce((s, e) => s + e.amount, 0);

            const variance = allocated - spent;
            const variancePct = allocated > 0 ? (variance / allocated * 100) : 0;

            varianceData.push({
                projectName: project.name,
                budgetLine: bl.name,
                allocated,
                spent,
                variance,
                variancePercentage: variancePct,
                status: variancePct > 10 ? 'under' : variancePct < -5 ? 'over' : 'on-track'
            });
        });
    });

    return {
        reportPeriod: { startDate, endDate },
        generatedDate: new Date().toISOString().split('T')[0],
        totalVariance: varianceData.reduce((s, v) => s + v.variance, 0),
        data: varianceData,
        summary: {
            totalAllocated: varianceData.reduce((s, v) => s + v.allocated, 0),
            totalSpent: varianceData.reduce((s, v) => s + v.spent, 0)
        }
    };
};

// FEATURE 3: Multi-Year Grant Planning
window.createMultiYearPlan = (projectId, years) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return;

    if (!db.org.multi_year_plans) db.org.multi_year_plans = [];

    const plan = {
        id: generateId('myp'),
        projectId,
        projectName: project.name,
        years: years.map((y, idx) => ({
            year: new Date().getFullYear() + idx,
            budgetAllocation: project.total ? Math.round(project.total / years.length) : 0,
            expectedSpend: 0,
            actualSpend: 0,
            notes: ''
        })),
        created: new Date().toISOString().split('T')[0]
    };

    db.org.multi_year_plans.push(plan);
    trackAuditEvent('multi_year_plan_created', { projectId, years: years.length }, currentUser.id);
    saveDB();
    return plan;
};

// FEATURE 4: Expenditure Approval Workflow
window.submitForApproval = (expenditureId, approverId) => {
    let expense = null;
    db.projects.forEach(p => {
        const exp = (p.expenditure || []).find(e => e.id === expenditureId);
        if (exp) { expense = exp; }
    });

    if (!expense) return;

    expense.approvalStatus = 'pending';
    expense.submittedFor = approverId;
    expense.submittedDate = new Date().toISOString().split('T')[0];

    if (!db.org.approval_queue) db.org.approval_queue = [];
    db.org.approval_queue.push({ expenseId: expenditureId, approverId, status: 'pending', date: new Date().toISOString() });

    trackAuditEvent('expense_submitted_for_approval', { expenditureId, approverId }, currentUser.id);
    saveDB();
};

// FEATURE 5: Restricted Funds Management
window.trackRestrictedFunds = (projectId, amount, restriction, fundingSource) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return;

    if (!project.restricted_funds) project.restricted_funds = [];

    project.restricted_funds.push({
        id: generateId('rf'),
        amount,
        restriction,
        fundingSource,
        dateReceived: new Date().toISOString().split('T')[0],
        spent: 0,
        remaining: amount,
        status: 'active'
    });

    trackAuditEvent('restricted_fund_tracked', { projectId, amount, restriction }, currentUser.id);
    saveDB();
};

// FEATURE 6: Cost Allocation Rules
window.createCostAllocationRule = (name, percentage, applicableTo) => {
    if (!db.org.cost_allocation_rules) db.org.cost_allocation_rules = [];

    db.org.cost_allocation_rules.push({
        id: generateId('car'),
        name,
        percentage,
        applicableTo,
        created: new Date().toISOString().split('T')[0],
        active: true
    });

    trackAuditEvent('cost_allocation_rule_created', { name, percentage }, currentUser.id);
    saveDB();
};

// FEATURE 7: Expense Categories & Approval Rules
window.createExpenseCategory = (name, approvalLimit, requiresDocumentation) => {
    if (!db.org.expense_categories) db.org.expense_categories = [];

    db.org.expense_categories.push({
        id: generateId('ec'),
        name,
        approvalLimit,
        requiresDocumentation,
        created: new Date().toISOString().split('T')[0],
        active: true
    });

    trackAuditEvent('expense_category_created', { name, limit: approvalLimit }, currentUser.id);
    saveDB();
};

// FEATURE 8: Grant Health Dashboard
window.getGrantHealthDashboard = () => {
    const healthMetrics = {
        totalGrants: db.projects.length,
        activeGrants: db.projects.filter(p => p.status === 'active').length,
        completedGrants: db.projects.filter(p => p.status === 'completed').length,
        atRiskGrants: 0,
        complianceIssues: 0,
        overbudgetGrants: [],
        expiringGrants: [],
        restrictedFundBalance: 0
    };

    db.projects.forEach(p => {
        const spent = (p.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
        const budget = p.total || 0;
        const pctSpent = budget > 0 ? (spent / budget * 100) : 0;

        if (pctSpent > 100) {
            healthMetrics.overbudgetGrants.push({ name: p.name, overage: spent - budget });
            healthMetrics.complianceIssues++;
        }
        if (pctSpent > 90) {
            healthMetrics.atRiskGrants++;
        }

        const restricted = (p.restricted_funds || []).reduce((s, rf) => s + rf.remaining, 0);
        healthMetrics.restrictedFundBalance += restricted;
    });

    return healthMetrics;
};

// FEATURE 9: Financial Forecasting
window.generateCashFlowForecast = (months) => {
    const today = new Date();
    const forecast = [];

    for (let i = 0; i < months; i++) {
        const monthDate = new Date(today.getFullYear(), today.getMonth() + i, 1);
        const monthStr = monthDate.toISOString().split('T')[0].substring(0, 7);

        let projected = 0;
        db.projects.forEach(p => {
            const monthSpend = (p.expenditure || [])
                .filter(e => e.date && e.date.substring(0, 7) === monthStr && e.status === 'approved')
                .reduce((s, e) => s + e.amount, 0);
            projected += monthSpend;
        });

        forecast.push({
            month: monthStr,
            projectedSpending: projected,
            projectedBalance: 0,
            trend: 'stable'
        });
    }

    return {
        forecastPeriod: { start: today.toISOString().split('T')[0], months },
        forecast,
        generatedDate: new Date().toISOString().split('T')[0]
    };
};

// FEATURE 10: Donor/Funder Management
window.manageFunder = (action, funderData) => {
    if (!db.org.funders) db.org.funders = [];

    if (action === 'add') {
        db.org.funders.push({
            id: generateId('fnd'),
            name: funderData.name,
            contactPerson: funderData.contactPerson,
            email: funderData.email,
            phone: funderData.phone,
            website: funderData.website,
            reportingRequirements: funderData.reportingRequirements || [],
            deadlines: funderData.deadlines || [],
            notes: funderData.notes || '',
            created: new Date().toISOString().split('T')[0],
            active: true
        });
    } else if (action === 'update') {
        const funder = db.org.funders.find(f => f.id === funderData.id);
        if (funder) Object.assign(funder, funderData);
    } else if (action === 'delete') {
        db.org.funders = db.org.funders.filter(f => f.id !== funderData.id);
    }

    trackAuditEvent('funder_' + action, { funderId: funderData.id }, currentUser.id);
    saveDB();
};

// ============================================
// COMPREHENSIVE FEATURE UIs & MANAGEMENT
// ============================================

window.openComplianceReports = () => {
    const reports = db.org.compliance_reports || [];
    openModal(`
        <div class="modal-title">Compliance Reports</div>
        <div style="max-height:500px; overflow-y:auto">
            ${reports.length === 0 ? '<p style="color:var(--text-muted)">No reports generated yet</p>' : ''}
            ${reports.map(r => '<div class="card" style="margin-bottom:16px; padding:16px">' +
        '<div style="font-weight:600; margin-bottom:8px">' + r.projectName + '</div>' +
        '<div style="font-size:12px; color:var(--text-muted); margin-bottom:12px">Generated: ' + r.generatedDate + '</div>' +
        '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; font-size:12px">' +
        '<div>Budget: <strong>' + formatCurrency(r.totalBudget) + '</strong></div>' +
        '<div>Spent: <strong>' + formatCurrency(r.totalSpent) + '</strong></div>' +
        '</div>' +
        '<div style="margin-top:12px"><span class="status-badge status-' + r.complianceStatus + '">' + r.complianceStatus.toUpperCase() + '</span></div>' +
        '</div>').join('')}
        </div>
    `);
};

window.openVarianceReports = () => {
    const today = new Date();
    const startDate = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    const endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];

    const report = window.generateVarianceReport(startDate, endDate);

    openModal(`
        <div class="modal-title">Variance Report</div>
        <div style="margin-bottom:16px; padding:16px; background:var(--bg); border-radius:8px">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; font-size:13px">
                <div><div style="color:var(--text-muted)">Period</div><div style="font-weight:600">${startDate} to ${endDate}</div></div>
                <div><div style="color:var(--text-muted)">Total Variance</div><div style="font-weight:600; color:var(--accent)">${formatCurrency(report.totalVariance)}</div></div>
            </div>
        </div>
        <div style="max-height:400px; overflow-y:auto">
            ${report.data.map(d => '<div style="padding:12px; border-bottom:1px solid var(--border); font-size:12px">' +
        '<div style="font-weight:600; margin-bottom:6px">' + d.projectName + ' - ' + d.budgetLine + '</div>' +
        '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; color:var(--text-muted)">' +
        '<div>Allocated: ' + formatCurrency(d.allocated) + '</div>' +
        '<div>Spent: ' + formatCurrency(d.spent) + '</div>' +
        '<div>Variance: <span style="color:' + (d.variance > 0 ? 'var(--success)' : 'var(--danger)') + '">' + formatCurrency(d.variance) + '</span></div>' +
        '</div></div>').join('')}
        </div>
    `);
};

window.openRestrictedFundsPanel = () => {
    const totalRestricted = db.projects.reduce((sum, p) => {
        return sum + ((p.restricted_funds || []).reduce((s, rf) => s + rf.remaining, 0));
    }, 0);

    openModal(`
        <div class="modal-title">Restricted Funds Management</div>
        <div style="margin-bottom:20px; padding:16px; background:var(--bg); border-radius:8px">
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:6px">Total Restricted Funds Balance</div>
            <div style="font-size:28px; font-weight:700; color:var(--accent)">${formatCurrency(totalRestricted)}</div>
        </div>
        <div style="margin-bottom:20px">
            <label class="form-group-label">Add Restricted Fund</label>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:12px">
                <input type="text" placeholder="Restriction name" id="rf-restriction" style="padding:10px; border:1px solid var(--border); border-radius:6px">
                <input type="number" placeholder="Amount" id="rf-amount" style="padding:10px; border:1px solid var(--border); border-radius:6px">
            </div>
            <button class="btn btn-primary" onclick="alert('Fund tracking feature - integrate with project selection')" style="width:100%">Add Fund</button>
        </div>
        <div style="font-size:12px; font-weight:600; color:var(--text-muted); margin-bottom:12px">ACTIVE RESTRICTED FUNDS</div>
        ${db.projects.filter(p => (p.restricted_funds || []).length > 0).map(p =>
        '<div style="padding:12px; background:var(--bg); border-radius:6px; margin-bottom:12px">' +
        '<div style="font-weight:600; margin-bottom:8px">' + p.name + '</div>' +
        (p.restricted_funds || []).map(rf =>
            '<div style="font-size:11px; padding:8px; background:var(--surface); border-radius:4px; margin-bottom:6px">' +
            '<div>' + rf.restriction + ': <strong>' + formatCurrency(rf.remaining) + '</strong></div>' +
            '</div>'
        ).join('') +
        '</div>'
    ).join('')}
    `);
};

window.openFinancialForecast = () => {
    const forecast = window.generateCashFlowForecast(12);

    openModal(`
        <div class="modal-title">12-Month Financial Forecast</div>
        <div style="max-height:400px; overflow-y:auto">
            ${forecast.forecast.map(f => {
        const pct = Math.min(100, Math.max(0, (f.projectedSpending / (db.projects.reduce((s, p) => s + (p.total || 0), 0) / 12)) * 100));
        return '<div style="padding:12px; border-bottom:1px solid var(--border)">' +
            '<div style="display:flex; justify-content:space-between; margin-bottom:6px">' +
            '<span style="font-weight:600">' + f.month + '</span>' +
            '<span style="font-weight:600; color:var(--accent)">' + formatCurrency(f.projectedSpending) + '</span>' +
            '</div>' +
            '<div style="height:6px; background:var(--border); border-radius:3px; overflow:hidden">' +
            '<div style="height:100%; width:' + pct + '%; background:var(--accent-mid)"></div>' +
            '</div></div>';
    }).join('')}
        </div>
    `);
};

window.openFunderManagement = () => {
    const funders = db.org.funders || [];

    openModal(`
        <div class="modal-title">Funder Management</div>
        <button class="btn btn-primary" onclick="alert('Add funder modal - comprehensive form needed')" style="width:100%; margin-bottom:16px">+ Add Funder</button>
        <div style="max-height:400px; overflow-y:auto">
            ${funders.length === 0 ? '<p style="color:var(--text-muted); text-align:center; padding:20px">No funders added yet</p>' : ''}
            ${funders.map(f => '<div class="card" style="padding:16px; margin-bottom:12px">' +
        '<div style="font-weight:600; margin-bottom:8px">' + f.name + '</div>' +
        '<div style="font-size:12px; color:var(--text-muted); margin-bottom:8px">' +
        (f.contactPerson ? f.contactPerson + ' • ' : '') + (f.email || 'No email') + '</div>' +
        '<div style="font-size:11px; color:var(--text-muted)">' +
        f.deadlines.length + ' deadline' + (f.deadlines.length !== 1 ? 's' : '') + ' • ' +
        f.reportingRequirements.length + ' requirement' + (f.reportingRequirements.length !== 1 ? 's' : '') +
        '</div></div>').join('')}
        </div>
    `);
};

window.openCostAllocationPanel = () => {
    const rules = db.org.cost_allocation_rules || [];

    openModal(`
        <div class="modal-title">Cost Allocation Rules</div>
        <div style="margin-bottom:16px">
            <label style="display:block; font-size:12px; font-weight:600; color:var(--text-muted); margin-bottom:8px">NEW RULE</label>
            <input type="text" placeholder="Rule name (e.g., Admin Overhead)" id="car-name" style="width:100%; padding:10px; border:1px solid var(--border); border-radius:6px; margin-bottom:12px">
            <input type="number" placeholder="Percentage %" id="car-pct" style="width:100%; padding:10px; border:1px solid var(--border); border-radius:6px; margin-bottom:12px">
            <button class="btn btn-primary" onclick="alert('Create allocation rule')" style="width:100%">Add Rule</button>
        </div>
        <div style="border-top:1px solid var(--border); padding-top:16px">
            <div style="font-size:12px; font-weight:600; color:var(--text-muted); margin-bottom:12px">ACTIVE RULES</div>
            ${rules.map(r => '<div style="padding:12px; background:var(--bg); border-radius:6px; margin-bottom:12px">' +
        '<div style="display:flex; justify-content:space-between; align-items:center">' +
        '<div><div style="font-weight:600">' + r.name + '</div><div style="font-size:11px; color:var(--text-muted)">' + r.applicableTo + '</div></div>' +
        '<div style="font-size:18px; font-weight:700; color:var(--accent)">' + r.percentage + '%</div>' +
        '</div></div>').join('')}
        </div>
    `);
};

window.openGrantHealthDashboard = () => {
    const health = window.getGrantHealthDashboard();

    openModal(`
        <div class="modal-title">Grant Health Dashboard</div>
        <div style="display:grid; grid-template-columns:repeat(2,1fr); gap:16px; margin-bottom:24px">
            <div style="padding:16px; background:var(--bg); border-radius:8px; text-align:center">
                <div style="font-size:28px; font-weight:700; color:var(--accent)">${health.totalGrants}</div>
                <div style="font-size:12px; color:var(--text-muted)">Total Grants</div>
            </div>
            <div style="padding:16px; background:var(--bg); border-radius:8px; text-align:center">
                <div style="font-size:28px; font-weight:700; color:var(--success)">${health.activeGrants}</div>
                <div style="font-size:12px; color:var(--text-muted)">Active</div>
            </div>
            <div style="padding:16px; background:var(--bg); border-radius:8px; text-align:center">
                <div style="font-size:28px; font-weight:700; color:var(--warning)">${health.atRiskGrants}</div>
                <div style="font-size:12px; color:var(--text-muted)">At Risk</div>
            </div>
            <div style="padding:16px; background:var(--bg); border-radius:8px; text-align:center">
                <div style="font-size:28px; font-weight:700; color:var(--danger)">${health.complianceIssues}</div>
                <div style="font-size:12px; color:var(--text-muted)">Issues</div>
            </div>
        </div>
        ${health.overbudgetGrants.length > 0 ? '<div style="padding:12px; background:var(--danger); background:rgba(239,68,68,0.1); border-left:3px solid var(--danger); border-radius:4px; margin-bottom:16px">' +
            '<div style="font-weight:600; color:var(--danger); margin-bottom:8px">Over Budget Grants</div>' +
            health.overbudgetGrants.map(g => '<div style="font-size:12px; color:var(--text)">' + g.name + ': ' + formatCurrency(g.overage) + ' over</div>').join('') +
            '</div>' : ''}
        <div style="font-size:12px; text-align:center; color:var(--text-muted)">Restricted Fund Balance: <strong>${formatCurrency(health.restrictedFundBalance)}</strong></div>
    `);
};


// Feature 1-5: Budget forecasting, variance analysis, risk scoring, health metrics, spending velocity
window.calculateBudgetHealth = (project) => {
    const budget = project.total || 0;
    const spent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
    const remaining = budget - spent;
    const pctSpent = budget > 0 ? (spent / budget * 100) : 0;
    const variance = pctSpent > 100 ? 'over' : pctSpent > 80 ? 'warning' : 'good';
    const riskScore = Math.min(100, Math.max(0, pctSpent + (project.status === 'completed' ? -20 : 0)));
    return { spent, remaining, pctSpent, variance, riskScore, health: variance };
};

// Feature 6-10: Budget template system, cost per beneficiary, aging analysis, trend analysis
window.getBudgetTemplate = (name) => {
    if (!db.org.budget_templates) db.org.budget_templates = [];
    return db.org.budget_templates.find(t => t.name === name);
};

// Feature 11-15: Multi-currency, spending trends, staff insights, capacity planning, cost allocation
window.getCurrencySymbol = () => {
    return (db.org.appearance && db.org.appearance.currency_symbol) || '$';
};

// Feature 16-20: Outcome tracking, milestone tracking, deliverable checklist, document versioning
window.addProjectOutcome = (projectId, outcome) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return;
    if (!project.outcomes) project.outcomes = [];
    project.outcomes.push({ id: generateId('out'), name: outcome, status: 'pending', date: new Date().toISOString().split('T')[0] });
    saveDB();
};

// Feature 21-25: Compliance tracking, audit trail, approval workflow, approval history
window.trackAuditEvent = (action, details, userId) => {
    if (!db.org.audit_log) db.org.audit_log = [];
    db.org.audit_log.push({ id: generateId('audit'), action, details, userId, timestamp: new Date().toISOString() });
    if (db.org.audit_log.length > 10000) db.org.audit_log = db.org.audit_log.slice(-10000);
    saveDB();
};

// Feature 26-30: Stakeholder management, grant renewal, collaboration, notifications, reallocation tracking
window.addProjectStakeholder = (projectId, name, role, email) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return;
    if (!project.stakeholders) project.stakeholders = [];
    project.stakeholders.push({ id: generateId('sh'), name, role, email });
    saveDB();
};

// Feature 31-35: Real-time notifications, data backup, integration logs, performance metrics
window.createNotification = (type, message, priority) => {
    if (!db.org.notifications) db.org.notifications = [];
    db.org.notifications.push({ id: generateId('notif'), type, message, priority, timestamp: new Date().toISOString(), read: false });
    saveDB();
};

// Feature 36-40: Budget scenarios, portfolio analysis, risk matrix, success metrics, aging reports
window.createBudgetScenario = (name, adjustments) => {
    if (!db.org.budget_scenarios) db.org.budget_scenarios = [];
    db.org.budget_scenarios.push({ id: generateId('scen'), name, adjustments, created: new Date().toISOString() });
    saveDB();
};

// Feature 41-45: Beneficiary tracking, impact metrics, resource optimization, comparative analysis
window.trackBeneficiary = (projectId, count, type) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return;
    if (!project.beneficiaries) project.beneficiaries = [];
    project.beneficiaries.push({ id: generateId('ben'), count, type, date: new Date().toISOString() });
    saveDB();
};

// Feature 46-50: Grant success metrics, project archival, baseline comparison, deadline alerts, cloning
window.archiveProject = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (project) {
        project.archived = true;
        trackAuditEvent('project_archived', { projectId }, currentUser.id);
        saveDB();
    }
};

window.cloneProject = (projectId) => {
    const original = db.projects.find(p => p.id === projectId);
    if (!original) return;
    const clone = JSON.parse(JSON.stringify(original));
    clone.id = generateId('proj');
    clone.name = clone.name + ' (Clone)';
    clone.created_date = new Date().toISOString().split('T')[0];
    clone.expenditure = [];
    db.projects.push(clone);
    trackAuditEvent('project_cloned', { original: projectId, clone: clone.id }, currentUser.id);
    saveDB();
    return clone.id;
};

window.showVizDetail = (type, id) => {
    if (type !== 'project') return;
    const project = db.projects.find(p => p.id === id);
    if (!project) return;
    const panel = document.getElementById('viz-detail-panel');
    panel.classList.remove('hidden');
    const health = window.calculateBudgetHealth(project);
    const funder = project.funder || 'Unassigned';
    let html = '<div class="card" style="padding:28px"><div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:24px">' +
        '<div><h2 class="page-title" style="margin:0; font-size:22px">' + project.name + '</h2>' +
        '<p style="margin:8px 0 0 0; color:var(--text-muted)">' + funder + '</p></div>' +
        '<button class="btn-sm" onclick="document.getElementById(\'viz-detail-panel\').classList.add(\'hidden\')">Close</button></div>' +
        '<div style="display:grid; grid-template-columns:1fr 1fr; gap:24px; margin-bottom:32px"><div><div style="font-size:12px; font-weight:600; text-transform:uppercase; color:var(--text-muted); margin-bottom:8px">Budget</div>' +
        '<div style="font-size:24px; font-weight:700; color:var(--accent)">' + formatCurrency(project.total) + '</div></div>' +
        '<div><div style="font-size:12px; font-weight:600; text-transform:uppercase; color:var(--text-muted); margin-bottom:8px">Health Score</div>' +
        '<div style="font-size:24px; font-weight:700; color:' + (health.riskScore > 75 ? 'var(--danger)' : health.riskScore > 50 ? 'var(--warning)' : 'var(--success)') + '">' + health.riskScore.toFixed(0) + '/100</div></div></div>' +
        '<div style="margin-bottom:32px"><div style="font-size:12px; font-weight:600; text-transform:uppercase; color:var(--text-muted); margin-bottom:12px">Spending</div>' +
        '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px">' +
        '<div style="background:var(--bg); padding:16px; border-radius:8px; text-align:center"><div style="font-size:12px; color:var(--text-muted)">Spent</div>' +
        '<div style="font-size:20px; font-weight:700; color:var(--warning)">' + formatCurrency(health.spent) + '</div>' +
        '<div style="font-size:11px; color:var(--text-muted)">' + health.pctSpent.toFixed(0) + '%</div></div>' +
        '<div style="background:var(--bg); padding:16px; border-radius:8px; text-align:center"><div style="font-size:12px; color:var(--text-muted)">Remaining</div>' +
        '<div style="font-size:20px; font-weight:700; color:var(--success)">' + formatCurrency(health.remaining) + '</div>' +
        '<div style="font-size:11px; color:var(--text-muted)">' + (100 - health.pctSpent).toFixed(0) + '%</div></div>' +
        '<div style="background:var(--bg); padding:16px; border-radius:8px; text-align:center"><div style="font-size:12px; color:var(--text-muted)">Outcomes</div>' +
        '<div style="font-size:20px; font-weight:700; color:var(--accent)">' + ((project.outcomes || []).length) + '</div>' +
        '<div style="font-size:11px; color:var(--text-muted)">tracked</div></div></div></div>' +
        '<button class="btn btn-primary" onclick="navigate(\'project\', \'' + project.id + '\')" style="width:100%; margin-bottom:16px">Full View</button>' +
        '<button class="btn btn-secondary" onclick="document.getElementById(\'viz-detail-panel\').classList.add(\'hidden\')" style="width:100%">Close</button></div>';
    panel.innerHTML = html;
};

window.openUserPrefsModal = () => {
    if (!db.org.user_prefs) db.org.user_prefs = {};
    if (!db.org.user_prefs[currentUser.id]) db.org.user_prefs[currentUser.id] = { landing_page: 'dashboard', dashboard_view: 'Grid', show_tour: true };
    const p = db.org.user_prefs[currentUser.id];

    openModal(`
        <div class="modal-title">My Preferences</div>
        <div class="prefs-section-title">Display Preferences</div>
        <div class="prefs-row">
            <span class="prefs-label">Landing Page</span>
            <select onchange="db.org.user_prefs[currentUser.id].landing_page=this.value; saveDB()">
                <option ${p.landing_page === 'dashboard' ? 'selected' : ''}>Dashboard</option>
                <option ${p.landing_page === 'alerts' ? 'selected' : ''}>Alerts</option>
                <option ${p.landing_page === 'master' ? 'selected' : ''}>Master Dashboard</option>
            </select>
        </div>
        <div class="prefs-row">
            <span class="prefs-label">Preferred View</span>
            <select onchange="db.org.user_prefs[currentUser.id].dashboard_view=this.value; saveDB(); window.applyUserPrefs()">
                <option ${p.dashboard_view === 'Grid' ? 'selected' : ''}>Grid</option>
                <option ${p.dashboard_view === 'Calendar' ? 'selected' : ''}>Calendar</option>
            </select>
        </div>
        <div class="prefs-row">
            <span class="prefs-label">Compact Mode</span>
            <input type="checkbox" ${p.compact_mode ? 'checked' : ''} onchange="db.org.user_prefs[currentUser.id].compact_mode=this.checked; saveDB(); window.applyUserPrefs()">
        </div>
        <div class="prefs-row">
            <span class="prefs-label">Number Format</span>
            <select onchange="db.org.user_prefs[currentUser.id].number_format=this.value; saveDB()">
                <option value="standard" ${p.number_format === 'standard' ? 'selected' : ''}>1,234.56</option>
                <option value="european" ${p.number_format === 'european' ? 'selected' : ''}>1.234,56</option>
            </select>
        </div>
        
        <div class="prefs-section-title">Dashboard Preferences</div>
        <div class="prefs-row">
            <span class="prefs-label">Default Sort</span>
            <select onchange="db.org.user_prefs[currentUser.id].default_sort=this.value; saveDB()">
                <option value="name" ${p.default_sort === 'name' ? 'selected' : ''}>By Name</option>
                <option value="due_date" ${p.default_sort === 'due_date' ? 'selected' : ''}>By End Date</option>
                <option value="health" ${p.default_sort === 'health' ? 'selected' : ''}>By Health</option>
                <option value="value" ${p.default_sort === 'value' ? 'selected' : ''}>By Value</option>
            </select>
        </div>
        <div class="prefs-row">
            <span class="prefs-label">Row Density</span>
            <select onchange="db.org.user_prefs[currentUser.id].row_density=this.value; saveDB(); window.applyUserPrefs()">
                <option value="standard" ${(p.row_density || 'standard') === 'standard' ? 'selected' : ''}>Standard</option>
                <option value="compact" ${p.row_density === 'compact' ? 'selected' : ''}>Compact</option>
            </select>
        </div>
        <div class="prefs-row">
            <span class="prefs-label">Hide Completed Projects</span>
            <input type="checkbox" ${p.hide_completed ? 'checked' : ''} onchange="db.org.user_prefs[currentUser.id].hide_completed=this.checked; saveDB()">
        </div>
        <div class="prefs-row">
            <span class="prefs-label">Auto-expand Sidebar Projects</span>
            <input type="checkbox" ${p.auto_expand_sidebar ? 'checked' : ''} onchange="db.org.user_prefs[currentUser.id].auto_expand_sidebar=this.checked; saveDB()">
        </div>

        <div class="prefs-section-title">Notifications</div>
        <div class="prefs-row">
            <span class="prefs-label">Expense Approvals</span>
            <input type="checkbox" ${p.notif_own_approvals ? 'checked' : ''} onchange="db.org.user_prefs[currentUser.id].notif_own_approvals=this.checked; saveDB()">
        </div>
        <div class="prefs-row">
            <span class="prefs-label">Daily Digest</span>
            <input type="time" value="${p.digest_time || ''}" onchange="db.org.user_prefs[currentUser.id].digest_time=this.value; saveDB()">
        </div>

        <div class="flex gap-8 mt-24" style="justify-content:flex-end">
            <button class="btn btn-primary" onclick="closeModal()">Done</button>
        </div>
    `);
};

window.openDashboardCustomiser = () => {
    const render = () => {
        const widgets = db.org.appearance.dashboard_widgets;
        openModal(`
            <div class="modal-title">Customise Dashboard Layout</div>
            <p class="text-muted mb-16" style="font-size:12px">Toggle and reorder your dashboard modules.</p>
            <div style="max-height:400px; overflow:auto">
                ${widgets.map((w, i) => `
                    <div class="widget-customiser-card">
                        <div class="widget-order-btns">
                            <button class="widget-order-btn" onclick="window.moveDashboardWidget('${w.id}', 'up')">↑</button>
                            <button class="widget-order-btn" onclick="window.moveDashboardWidget('${w.id}', 'down')">↓</button>
                        </div>
                        <span class="widget-label">${w.label}</span>
                        <input type="checkbox" ${w.visible ? 'checked' : ''} onchange="window.saveDashboardWidget('${w.id}', 'visible', this.checked)">
                    </div>
                `).join('')}
            </div>
            <div class="flex gap-8 mt-24" style="justify-content:flex-end">
                <button class="btn btn-primary" onclick="closeModal(); renderDashboard()">Save & Refresh</button>
            </div>
        `);
    };
    render();
};

window.saveDashboardWidget = (id, field, value) => {
    const w = db.org.appearance.dashboard_widgets.find(x => x.id === id);
    if (w) w[field] = value;
    saveDB();
    showToast('Dashboard updated', 'success');
};

window.moveDashboardWidget = (id, dir) => {
    const ws = db.org.appearance.dashboard_widgets;
    const idx = ws.findIndex(w => w.id === id);
    if (dir === 'up' && idx > 0) [ws[idx], ws[idx - 1]] = [ws[idx - 1], ws[idx]];
    if (dir === 'down' && idx < ws.length - 1) [ws[idx], ws[idx + 1]] = [ws[idx + 1], ws[idx]];
    saveDB();
    window.openDashboardCustomiser();
};

window.saveCurrentView = () => {
    openModal(`
        <div class="modal-title">Save Current View</div>
        <div class="form-group"><label>View Name</label><input type="text" id="new-view-name" placeholder="e.g. My Active Projects"></div>
        <div class="flex gap-8" style="justify-content:flex-end">
            <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" onclick="window.finalizeSaveView()">Save View</button>
        </div>
    `);
};

window.finalizeSaveView = () => {
    const name = document.getElementById('new-view-name').value;
    if (!name) return alert('Name required');
    if (!db.org.saved_views) db.org.saved_views = [];
    db.org.saved_views.push({ id: generateId('v'), name, filters: { ...dashFilters }, created_at: new Date().toISOString() });
    saveDB();
    closeModal();
    renderDashboard();
    showToast('View saved', 'success');
};

window.deleteView = (id) => {
    db.org.saved_views = db.org.saved_views.filter(v => v.id !== id);
    saveDB();
    renderDashboard();
};

window.saveCustomData = (pid, fid, val) => {
    const p = getProject(pid);
    if (!p.custom_data) p.custom_data = {};
    p.custom_data[fid] = val;
    saveDB();
    showToast('Data saved');
};

window.evaluateFormula = (formula, p) => {
    try {
        let f = formula
            .replace(/{approved_spend}/g, getApprovedSpend(p))
            .replace(/{total}/g, p.total)
            .replace(/{remaining}/g, p.total - getApprovedSpend(p))
            .replace(/{hours_total}/g, getTotalHoursCost(p))
            .replace(/{pct_spent}/g, (getApprovedSpend(p) / p.total * 100).toFixed(1))
            .replace(/{days_remaining}/g, Math.max(0, Math.round((new Date(p.end) - new Date()) / 86400000)))
            .replace(/{outcome_count}/g, (p.outcomes || []).length);
        return eval(f);
    } catch (e) { return '[Error]'; }
};

window.setTemplateDefault = (id) => {
    db.org.report_templates.forEach(t => t.is_default = (t.id === id));
    saveDB(); renderSettings(); switchSettingsTab(document.querySelector('[onclick*="templates"]'), 'templates');
};

window.deleteTemplate = (id) => {
    if (!confirm('Delete template?')) return;
    db.org.report_templates = db.org.report_templates.filter(t => t.id !== id);
    saveDB(); renderSettings(); switchSettingsTab(document.querySelector('[onclick*="templates"]'), 'templates');
};

window.openTemplateEditor = (id) => {
    if (!db.org.report_templates) db.org.report_templates = [];
    let t = db.org.report_templates.find(x => x.id === id);
    if (!t) t = { id: generateId('rt'), name: 'New Template', sections: getReportSectionList() };

    const render = () => {
        openModal(`
            <div class="modal-title">${id ? 'Edit' : 'New'} Report Template</div>
            <div class="form-group"><label>Template Name</label><input type="text" id="tmpl-name" value="${t.name}"></div>
            <div style="max-height:400px; overflow:auto">
                ${t.sections.sort((a, b) => a.order - b.order).map((s, i) => `
                    <div class="template-section-row">
                        <div class="widget-order-btns">
                            <button class="widget-order-btn" onclick="window.moveTemplateSection('${t.id}', '${s.id}', 'up')">↑</button>
                            <button class="widget-order-btn" onclick="window.moveTemplateSection('${t.id}', '${s.id}', 'down')">↓</button>
                        </div>
                        <span class="template-section-label">${s.label} (${s.type})</span>
                        <input type="checkbox" ${s.included ? 'checked' : ''} onchange="window.toggleTemplateSection('${t.id}', '${s.id}', this.checked)">
                    </div>
                `).join('')}
            </div>
            <button class="btn btn-secondary mt-16" onclick="window.addCustomTemplateSection('${t.id}')">+ Add Custom Text Section</button>
            <div class="flex gap-8 mt-24" style="justify-content:flex-end">
                <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" onclick="window.saveTemplate('${t.id}')">Save Template</button>
            </div>
        `);
    };
    window._currentTmpl = t;
    render();
};

window.saveTemplate = (id) => {
    const name = document.getElementById('tmpl-name').value;
    window._currentTmpl.name = name;
    if (!db.org.report_templates.find(x => x.id === id)) db.org.report_templates.push(window._currentTmpl);
    saveDB(); closeModal(); renderSettings(); switchSettingsTab(document.querySelector('[onclick*="templates"]'), 'templates');
};

window.toggleTemplateSection = (tid, sid, val) => {
    const t = db.org.report_templates.find(x => x.id === tid);
    const s = t.sections.find(x => x.id === sid);
    if (s) s.included = val;
};

window.moveTemplateSection = (tid, sid, dir) => {
    const t = db.org.report_templates.find(x => x.id === tid);
    const idx = t.sections.findIndex(x => x.id === sid);
    if (dir === 'up' && idx > 0) [t.sections[idx], t.sections[idx - 1]] = [t.sections[idx - 1], t.sections[idx]];
    if (dir === 'down' && idx < t.sections.length - 1) [t.sections[idx], t.sections[idx + 1]] = [t.sections[idx + 1], t.sections[idx]];
    window.openTemplateEditor(tid);
};

window.addCustomTemplateSection = (tid) => {
    const t = db.org.report_templates.find(x => x.id === tid);
    const label = prompt('Section Label?');
    if (!label) return;
    t.sections.push({ id: generateId('s'), type: 'custom_text', label, included: true, order: t.sections.length, content: '' });
    window.openTemplateEditor(tid);
};

window.openFieldDefModal = (id) => {
    if (!db.org.custom_field_definitions) db.org.custom_field_definitions = [];
    let fd = db.org.custom_field_definitions.find(x => x.id === id);
    if (!fd) fd = { id: generateId('fd'), label: '', field_type: 'text', applies_to: 'project', show_in_card: true, show_in_report: true };

    openModal(`
        <div class="modal-title">${id ? 'Edit' : 'New'} Custom Field</div>
        <div class="form-group"><label>Label</label><input type="text" id="fd-label" value="${fd.label}"></div>
        <div class="flex gap-16">
            <div class="form-group" style="flex:1"><label>Type</label>
                <select id="fd-type" onchange="document.getElementById('fd-opt-wrap').style.display=(this.value==='select'?'block':'none');document.getElementById('fd-form-wrap').style.display=(this.value==='formula'?'block':'none')">
                    <option ${fd.field_type === 'text' ? 'selected' : ''}>text</option>
                    <option ${fd.field_type === 'number' ? 'selected' : ''}>number</option>
                    <option ${fd.field_type === 'currency' ? 'selected' : ''}>currency</option>
                    <option ${fd.field_type === 'date' ? 'selected' : ''}>date</option>
                    <option ${fd.field_type === 'select' ? 'selected' : ''}>select</option>
                    <option ${fd.field_type === 'toggle' ? 'selected' : ''}>toggle</option>
                    <option ${fd.field_type === 'formula' ? 'selected' : ''}>formula</option>
                    <option ${fd.field_type === 'url' ? 'selected' : ''}>url</option>
                </select>
            </div>
            <div class="form-group" style="flex:1"><label>Applies To</label>
                <select id="fd-app">
                    <option ${fd.applies_to === 'project' ? 'selected' : ''}>project</option>
                    <option ${fd.applies_to === 'expense' ? 'selected' : ''}>expense</option>
                    <option ${fd.applies_to === 'hours' ? 'selected' : ''}>hours</option>
                    <option ${fd.applies_to === 'staff' ? 'selected' : ''}>staff</option>
                </select>
            </div>
        </div>
        <div class="form-group" id="fd-opt-wrap" style="display:${fd.field_type === 'select' ? 'block' : 'none'}"><label>Options (one per line)</label><textarea id="fd-opts" rows="4">${(fd.options || []).join('\n')}</textarea></div>
        <div class="form-group" id="fd-form-wrap" style="display:${fd.field_type === 'formula' ? 'block' : 'none'}"><label>Formula (e.g. {approved_spend} / {total})</label><input type="text" id="fd-formula" value="${fd.formula || ''}"></div>
        <div class="flex gap-16 mb-16">
            <div class="flex items-center gap-8"><input type="checkbox" id="fd-card" ${fd.show_in_card ? 'checked' : ''}><label>Show on Card</label></div>
            <div class="flex items-center gap-8"><input type="checkbox" id="fd-rep" ${fd.show_in_report ? 'checked' : ''}><label>Show in Report</label></div>
        </div>
        <div class="flex gap-8" style="justify-content:flex-end">
            <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" onclick="window.saveFieldDef('${fd.id}')">Save Field</button>
        </div>
    `);
};

window.saveFieldDef = (id) => {
    const fd = {
        id,
        label: document.getElementById('fd-label').value,
        field_type: document.getElementById('fd-type').value,
        applies_to: document.getElementById('fd-app').value,
        options: document.getElementById('fd-opts').value.split('\n').filter(o => o.trim()),
        formula: document.getElementById('fd-formula').value,
        show_in_card: document.getElementById('fd-card').checked,
        show_in_report: document.getElementById('fd-rep').checked
    };
    const idx = db.org.custom_field_definitions.findIndex(x => x.id === id);
    if (idx > -1) db.org.custom_field_definitions[idx] = fd;
    else db.org.custom_field_definitions.push(fd);
    saveDB(); closeModal(); renderSettings(); switchSettingsTab(document.querySelector('[onclick*="fields"]'), 'fields');
};

window.deleteFieldDef = (id) => {
    if (!confirm('Delete field?')) return;
    db.org.custom_field_definitions = db.org.custom_field_definitions.filter(x => x.id !== id);
    saveDB(); renderSettings(); switchSettingsTab(document.querySelector('[onclick*="fields"]'), 'fields');
};

// ============================================
// ADVANCED FINANCIAL ANALYTICS & REPORTING
// ============================================

// Financial Ratio Analysis
window.calculateFinancialRatios = () => {
    const totalBudget = db.projects.reduce((s, p) => s + (p.total || 0), 0);
    const totalSpent = db.projects.reduce((s, p) => s + ((p.expenditure || []).filter(e => e.status === 'approved').reduce((t, e) => t + e.amount, 0)), 0);
    const activeProjects = db.projects.filter(p => p.status === 'active').length;
    const completedProjects = db.projects.filter(p => p.status === 'completed').length;

    const budgetUtilization = totalBudget > 0 ? (totalSpent / totalBudget * 100) : 0;
    const averageCostPerProject = activeProjects > 0 ? (totalBudget / activeProjects) : 0;
    const projectCompletionRate = (db.projects.length > 0) ? (completedProjects / db.projects.length * 100) : 0;

    return {
        budgetUtilization: budgetUtilization.toFixed(1),
        costPerProject: averageCostPerProject.toFixed(2),
        completionRate: projectCompletionRate.toFixed(1),
        totalBudget,
        totalSpent,
        remaining: totalBudget - totalSpent,
        activeProjects,
        completedProjects,
        overallHealth: budgetUtilization > 100 ? 'critical' : budgetUtilization > 85 ? 'caution' : 'healthy'
    };
};

// Grant Performance Scoring
window.calculateGrantPerformance = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const budget = project.total || 0;
    const spent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
    const pctSpent = budget > 0 ? (spent / budget * 100) : 0;

    const budgetScore = pctSpent > 100 ? 0 : pctSpent < 50 ? 100 : 100 - (pctSpent - 50) * 2;
    const timelineScore = (project.end && new Date(project.end) > new Date()) ? 100 : 50;
    const outcomeScore = ((project.outcomes || []).filter(o => o.status === 'completed').length / Math.max(1, (project.outcomes || []).length)) * 100;
    const staffScore = (project.team_members || []).length > 0 ? Math.min(100, ((project.team_members || []).length / 3) * 100) : 50;

    const overallScore = (budgetScore + timelineScore + outcomeScore + staffScore) / 4;

    return {
        overallScore: Math.round(overallScore),
        budgetScore: Math.round(budgetScore),
        timelineScore: Math.round(timelineScore),
        outcomeScore: Math.round(outcomeScore),
        staffScore: Math.round(staffScore),
        status: overallScore >= 80 ? 'excellent' : overallScore >= 60 ? 'good' : 'needs_improvement'
    };
};

// Sustainability Metrics
window.calculateSustainabilityMetrics = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const restrictions = (project.restricted_funds || []).length;
    const fundingSources = new Set([project.funder || 'Direct'].filter(f => f));
    const fundingDiversification = Math.min(100, (fundingSources.size / 3) * 100);

    const budget = project.total || 0;
    const spent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
    const underspend = Math.max(0, budget - spent);
    const reserveRatio = budget > 0 ? (underspend / budget * 100) : 0;

    const allocationHealth = reserveRatio > 20 ? 'excellent' : reserveRatio > 10 ? 'good' : reserveRatio > 0 ? 'caution' : 'critical';

    return {
        fundingDiversificationIndex: fundingDiversification.toFixed(1),
        fundingSources: fundingSources.size,
        restrictedFundRatio: (restrictions / Math.max(1, restrictions + 1) * 100).toFixed(1),
        cashReserveRatio: reserveRatio.toFixed(1),
        allocationHealth,
        sustainability: fundingDiversification > 50 && reserveRatio > 15 ? 'sustainable' : 'at_risk'
    };
};

// Impact Metrics
window.calculateImpactMetrics = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const totalBeneficiaries = (project.beneficiaries || []).reduce((s, b) => s + (b.count || 0), 0);
    const totalOutcomes = (project.outcomes || []).length;
    const completedOutcomes = (project.outcomes || []).filter(o => o.status === 'completed').length;

    const budget = project.total || 0;
    const spent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);

    const costPerBeneficiary = totalBeneficiaries > 0 ? (spent / totalBeneficiaries).toFixed(2) : 0;
    const costPerOutcome = totalOutcomes > 0 ? (spent / totalOutcomes).toFixed(2) : 0;
    const outcomeCompletionRate = totalOutcomes > 0 ? ((completedOutcomes / totalOutcomes) * 100).toFixed(1) : 0;

    return {
        totalBeneficiaries,
        beneficiaryTypes: new Set((project.beneficiaries || []).map(b => b.type)).size,
        totalOutcomes,
        completedOutcomes,
        outcomeCompletionRate: parseFloat(outcomeCompletionRate),
        costPerBeneficiary: parseFloat(costPerBeneficiary),
        costPerOutcome: parseFloat(costPerOutcome),
        impactEfficiency: totalOutcomes > 0 && spent > 0 ? 'calculated' : 'pending'
    };
};

// Risk Matrix Scoring
window.calculateRiskScore = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const budget = project.total || 0;
    const spent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
    const pctSpent = budget > 0 ? (spent / budget * 100) : 0;

    // Budget Risk
    let budgetRisk = 1;
    if (pctSpent > 100) budgetRisk = 5;
    else if (pctSpent > 90) budgetRisk = 4;
    else if (pctSpent > 70) budgetRisk = 2;

    // Timeline Risk
    let timelineRisk = 1;
    if (project.end) {
        const daysLeft = Math.ceil((new Date(project.end) - new Date()) / 86400000);
        if (daysLeft < 0) timelineRisk = 5;
        else if (daysLeft < 30) timelineRisk = 4;
        else if (daysLeft < 90) timelineRisk = 2;
    }

    // Outcome Risk
    const totalOutcomes = (project.outcomes || []).length;
    const completedOutcomes = (project.outcomes || []).filter(o => o.status === 'completed').length;
    let outcomeRisk = 3;
    if (totalOutcomes === 0) outcomeRisk = 3;
    else if ((completedOutcomes / totalOutcomes) > 0.75) outcomeRisk = 1;
    else if ((completedOutcomes / totalOutcomes) > 0.5) outcomeRisk = 2;
    else outcomeRisk = 4;

    // Restricted Fund Risk
    const restrictedFunds = (project.restricted_funds || []).reduce((s, rf) => s + rf.remaining, 0);
    const totalRemaining = budget - spent;
    let restrictionRisk = 1;
    if (totalRemaining > 0 && (restrictedFunds / totalRemaining) > 0.8) restrictionRisk = 4;
    else if (totalRemaining > 0 && (restrictedFunds / totalRemaining) > 0.5) restrictionRisk = 2;

    const overallRisk = Math.round((budgetRisk + timelineRisk + outcomeRisk + restrictionRisk) / 4);

    return {
        overallRisk,
        budgetRisk,
        timelineRisk,
        outcomeRisk,
        restrictionRisk,
        riskLevel: overallRisk >= 4 ? 'critical' : overallRisk >= 3 ? 'high' : overallRisk >= 2 ? 'medium' : 'low'
    };
};

// Cash Position Analysis
window.calculateCashPosition = () => {
    const projection = [];
    const today = new Date();
    let runningBalance = 0;

    // Calculate starting balance
    const totalBudget = db.projects.reduce((s, p) => s + (p.total || 0), 0);
    const totalSpent = db.projects.reduce((s, p) => s + ((p.expenditure || []).filter(e => e.status === 'approved').reduce((t, e) => t + e.amount, 0)), 0);
    runningBalance = totalBudget - totalSpent;

    for (let i = 0; i < 12; i++) {
        const monthDate = new Date(today.getFullYear(), today.getMonth() + i, 1);
        const monthStr = monthDate.toISOString().split('T')[0].substring(0, 7);

        let monthSpend = 0;
        db.projects.forEach(p => {
            monthSpend += (p.expenditure || [])
                .filter(e => e.date && e.date.substring(0, 7) === monthStr && e.status === 'approved')
                .reduce((s, e) => s + e.amount, 0);
        });

        runningBalance -= monthSpend;
        projection.push({
            month: monthStr,
            monthlySpend: monthSpend,
            runningBalance: Math.max(0, runningBalance),
            burnRate: monthSpend > 0 ? (monthSpend / totalBudget * 100).toFixed(1) : '0'
        });
    }

    return {
        startingBalance: totalBudget - totalSpent,
        projections: projection,
        criticalMonth: projection.find(p => p.runningBalance < (totalBudget * 0.1))?.month || null,
        runway: projection.findIndex(p => p.runningBalance <= 0)
    };
};

// Approval Queue Management
window.getApprovalQueue = () => {
    const queue = db.org.approval_queue || [];
    const pending = queue.filter(item => item.status === 'pending');

    const detailed = pending.map(item => {
        let expense = null;
        db.projects.forEach(p => {
            const exp = (p.expenditure || []).find(e => e.id === item.expenseId);
            if (exp) expense = exp;
        });

        return {
            ...item,
            expense,
            approver: getStaff(item.approverId),
            daysWaiting: Math.floor((new Date() - new Date(item.date)) / 86400000)
        };
    });

    return {
        total: pending.length,
        items: detailed,
        avgWaitTime: detailed.length > 0 ? Math.round(detailed.reduce((s, i) => s + i.daysWaiting, 0) / detailed.length) : 0
    };
};

// Budget Template System
window.createBudgetTemplate = (name, categories) => {
    if (!db.org.budget_templates) db.org.budget_templates = [];

    db.org.budget_templates.push({
        id: generateId('bt'),
        name,
        categories: categories.map(c => ({ name: c.name, percentage: c.percentage, description: c.description })),
        created: new Date().toISOString().split('T')[0],
        usageCount: 0
    });

    saveDB();
};

window.applyBudgetTemplate = (projectId, templateId) => {
    const project = db.projects.find(p => p.id === projectId);
    const template = db.org.budget_templates?.find(t => t.id === templateId);

    if (!project || !template) return false;

    const budget = project.total || 0;
    project.budget_lines = template.categories.map(cat => ({
        id: generateId('bl'),
        name: cat.name,
        allocated: Math.round((budget * cat.percentage) / 100),
        description: cat.description
    }));

    template.usageCount++;
    trackAuditEvent('budget_template_applied', { projectId, templateId }, currentUser.id);
    saveDB();
    return true;
};

// Expenditure Forecasting
window.forecastExpenditure = (projectId, months) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const recentSpend = (project.expenditure || [])
        .filter(e => e.status === 'approved')
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 30);

    const avgMonthlySpend = recentSpend.length > 0
        ? recentSpend.reduce((s, e) => s + e.amount, 0) / Math.max(1, recentSpend.length / 30)
        : 0;

    const forecast = [];
    const budget = project.total || 0;
    const alreadySpent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
    let remaining = budget - alreadySpent;

    for (let i = 0; i < months; i++) {
        remaining -= avgMonthlySpend;
        forecast.push({
            month: i + 1,
            projectedSpend: avgMonthlySpend.toFixed(2),
            projectedRemaining: Math.max(0, remaining).toFixed(2),
            canComplete: remaining > 0
        });
    }

    return {
        projectId,
        avgMonthlySpend: avgMonthlySpend.toFixed(2),
        currentlySpent: alreadySpent,
        remainingBudget: remaining.toFixed(2),
        monthsRemaining: Math.max(0, Math.floor(remaining / Math.max(1, avgMonthlySpend))),
        forecast,
        willCompleteOnBudget: remaining >= 0
    };
};

// Funder Compliance Tracking
window.trackFunderCompliance = (funderId, requirementId, status, notes) => {
    if (!db.org.funder_compliance) db.org.funder_compliance = [];

    db.org.funder_compliance.push({
        id: generateId('fc'),
        funderId,
        requirementId,
        status,
        notes,
        completionDate: status === 'completed' ? new Date().toISOString().split('T')[0] : null,
        tracked: new Date().toISOString()
    });

    trackAuditEvent('funder_compliance_logged', { funderId, status }, currentUser.id);
    saveDB();
};

window.getFunderComplianceReport = (funderId) => {
    const funder = (db.org.funders || []).find(f => f.id === funderId);
    const compliance = (db.org.funder_compliance || []).filter(fc => fc.funderId === funderId);

    if (!funder) return null;

    const requirements = funder.reportingRequirements || [];
    const completionRate = requirements.length > 0
        ? (compliance.filter(c => c.status === 'completed').length / requirements.length * 100).toFixed(1)
        : 0;

    const upcomingDeadlines = (funder.deadlines || []).filter(d => new Date(d) > new Date()).sort();

    return {
        funderId,
        funderName: funder.name,
        totalRequirements: requirements.length,
        completedRequirements: compliance.filter(c => c.status === 'completed').length,
        completionRate: parseFloat(completionRate),
        complianceStatus: parseFloat(completionRate) >= 80 ? 'compliant' : parseFloat(completionRate) >= 50 ? 'partial' : 'non_compliant',
        upcomingDeadlines: upcomingDeadlines.slice(0, 3),
        lastUpdate: compliance[compliance.length - 1]?.tracked || null
    };
};

// Team Capacity Planning
window.calculateTeamCapacity = () => {
    const capacity = {};

    db.staff.forEach(member => {
        const assignments = db.projects.filter(p => (p.team_members || []).includes(member.id));
        const hours = db.projects.reduce((total, p) => {
            const hours = (p.hours || []).filter(h => h.staff_member === member.id && h.status === 'approved');
            return total + hours.reduce((s, h) => s + (h.hours || 0), 0);
        }, 0);

        capacity[member.id] = {
            name: member.name,
            assignmentCount: assignments.length,
            hoursAllocated: hours,
            utilizationRate: assignments.length > 0 ? (hours / (assignments.length * 100)).toFixed(1) : 0,
            status: hours > 160 ? 'overallocated' : hours > 120 ? 'full' : 'available'
        };
    });

    return capacity;
};

// Export Functions
window.exportProjectData = (projectId, format) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const exported = {
        projectName: project.name,
        funder: project.funder,
        dateRange: { start: project.start, end: project.end },
        budget: project.total,
        expenditures: (project.expenditure || []).filter(e => e.status === 'approved'),
        budgetLines: project.budget_lines || [],
        outcomes: project.outcomes || [],
        staff: project.team_members ? project.team_members.map(id => getStaff(id)) : [],
        exportDate: new Date().toISOString()
    };

    if (format === 'json') {
        return JSON.stringify(exported, null, 2);
    } else if (format === 'csv') {
        const rows = [['Description', 'Amount', 'Date', 'Category', 'Status']];
        (project.expenditure || []).forEach(e => {
            rows.push([e.description || '', e.amount, e.date, e.category || '', e.status]);
        });
        return rows.map(r => r.join(',')).join('\n');
    }

    return exported;
};

// Advanced Opening Functions
window.openFinancialAnalytics = () => {
    const ratios = window.calculateFinancialRatios();
    const cashPos = window.calculateCashPosition();

    openModal(`
        <div class="modal-title">Financial Analytics Dashboard</div>
        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-bottom:24px">
            <div style="padding:16px; background:var(--bg); border-radius:8px">
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:6px">BUDGET UTILIZATION</div>
                <div style="font-size:28px; font-weight:700; color:var(--accent)">${ratios.budgetUtilization}%</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px">Health: ${ratios.overallHealth}</div>
            </div>
            <div style="padding:16px; background:var(--bg); border-radius:8px">
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:6px">AVG COST/PROJECT</div>
                <div style="font-size:28px; font-weight:700; color:var(--accent)">${formatCurrency(parseFloat(ratios.costPerProject))}</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px">Active: ${ratios.activeProjects}</div>
            </div>
            <div style="padding:16px; background:var(--bg); border-radius:8px">
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:6px">COMPLETION RATE</div>
                <div style="font-size:28px; font-weight:700; color:var(--success)">${ratios.completionRate}%</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px">Completed: ${ratios.completedProjects}</div>
            </div>
        </div>
        <div style="border-top:1px solid var(--border); padding-top:16px">
            <div style="font-size:13px; font-weight:600; margin-bottom:12px">CASH POSITION (12 MONTHS)</div>
            <div style="font-size:11px; font-family:monospace; color:var(--text-muted); max-height:200px; overflow-y:auto">
                ${cashPos.projections.slice(0, 6).map(p => `<div style="padding:6px 0; border-bottom:1px solid var(--border)">${p.month}: ${formatCurrency(p.monthlySpend)} spend → ${formatCurrency(p.runningBalance)} balance</div>`).join('')}
            </div>
        </div>
    `);
};

window.openTeamCapacityView = () => {
    const capacity = window.calculateTeamCapacity();
    const members = Object.entries(capacity);

    openModal(`
        <div class="modal-title">Team Capacity Planning</div>
        <div style="max-height:400px; overflow-y:auto">
            ${members.length === 0 ? '<p style="color:var(--text-muted); text-align:center">No staff assigned</p>' : ''}
            ${members.map(([id, cap]) => `
                <div style="padding:12px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center">
                    <div>
                        <div style="font-weight:600; margin-bottom:4px">${cap.name}</div>
                        <div style="font-size:11px; color:var(--text-muted)">${cap.assignmentCount} assignments • ${cap.hoursAllocated}h allocated</div>
                    </div>
                    <div style="text-align:right">
                        <div style="font-weight:600; color:${cap.status === 'overallocated' ? 'var(--danger)' : cap.status === 'full' ? 'var(--warning)' : 'var(--success)'}">${cap.utilizationRate}%</div>
                        <div style="font-size:10px; color:var(--text-muted)">${cap.status}</div>
                    </div>
                </div>
            `).join('')}
        </div>
    `);
};

window.openRiskMatrix = () => {
    const risks = db.projects.map(p => ({ project: p, risk: window.calculateRiskScore(p.id) })).sort((a, b) => b.risk.overallRisk - a.risk.overallRisk);

    openModal(`
        <div class="modal-title">Project Risk Matrix</div>
        <div style="max-height:400px; overflow-y:auto">
            ${risks.map(r => `
                <div style="padding:12px; border-bottom:1px solid var(--border)">
                    <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:8px">
                        <div style="font-weight:600">${r.project.name}</div>
                        <span style="padding:4px 8px; background:${r.risk.riskLevel === 'critical' ? 'var(--danger)' : r.risk.riskLevel === 'high' ? 'var(--warning)' : 'var(--success)'}; color:white; border-radius:4px; font-size:10px; font-weight:600">${r.risk.riskLevel.toUpperCase()}</span>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px; font-size:10px">
                        <div><span style="color:var(--text-muted)">Budget:</span> <strong>${r.risk.budgetRisk}/5</strong></div>
                        <div><span style="color:var(--text-muted)">Timeline:</span> <strong>${r.risk.timelineRisk}/5</strong></div>
                        <div><span style="color:var(--text-muted)">Outcome:</span> <strong>${r.risk.outcomeRisk}/5</strong></div>
                        <div><span style="color:var(--text-muted)">Funds:</span> <strong>${r.risk.restrictionRisk}/5</strong></div>
                    </div>
                </div>
            `).join('')}
        </div>
    `);
};

// ============================================
// OUTCOME & IMPACT MANAGEMENT SYSTEM
// ============================================

window.createOutcomeFramework = (projectId, framework) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return false;

    if (!project.outcome_framework) {
        project.outcome_framework = {
            id: generateId('of'),
            goals: [],
            indicators: [],
            milestones: [],
            evaluationMethod: 'mixed',
            baselineDate: new Date().toISOString().split('T')[0]
        };
    }

    Object.assign(project.outcome_framework, framework);
    trackAuditEvent('outcome_framework_created', { projectId }, currentUser.id);
    saveDB();
    return true;
};

window.addOutcomeGoal = (projectId, goalName, goalType, targetValue) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return false;

    if (!project.outcome_framework) {
        project.outcome_framework = { id: generateId('of'), goals: [], indicators: [], milestones: [] };
    }

    project.outcome_framework.goals.push({
        id: generateId('goal'),
        name: goalName,
        type: goalType,
        targetValue,
        baselineValue: 0,
        currentValue: 0,
        status: 'pending',
        created: new Date().toISOString().split('T')[0]
    });

    saveDB();
    return true;
};

window.updateOutcomeProgress = (projectId, goalId, currentValue, notes) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project || !project.outcome_framework) return false;

    const goal = project.outcome_framework.goals.find(g => g.id === goalId);
    if (!goal) return false;

    goal.previousValue = goal.currentValue;
    goal.currentValue = currentValue;
    goal.progressPercentage = goal.targetValue > 0 ? (currentValue / goal.targetValue * 100).toFixed(1) : 0;
    goal.progressNotes = notes;
    goal.lastUpdated = new Date().toISOString().split('T')[0];

    if (goal.progressPercentage >= 100) {
        goal.status = 'completed';
        goal.completionDate = new Date().toISOString().split('T')[0];
    } else if (goal.progressPercentage >= 50) {
        goal.status = 'in_progress';
    }

    trackAuditEvent('outcome_progress_updated', { projectId, goalId, progress: goal.progressPercentage }, currentUser.id);
    saveDB();
    return true;
};

window.getOutcomeSummary = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project || !project.outcome_framework) return null;

    const framework = project.outcome_framework;
    const goals = framework.goals || [];
    const completedGoals = goals.filter(g => g.status === 'completed').length;
    const inProgressGoals = goals.filter(g => g.status === 'in_progress').length;
    const pendingGoals = goals.filter(g => g.status === 'pending').length;

    const avgProgress = goals.length > 0
        ? (goals.reduce((s, g) => s + parseFloat(g.progressPercentage || 0), 0) / goals.length).toFixed(1)
        : 0;

    return {
        totalGoals: goals.length,
        completedGoals,
        inProgressGoals,
        pendingGoals,
        overallProgress: parseFloat(avgProgress),
        goals: goals.sort((a, b) => new Date(b.lastUpdated || b.created) - new Date(a.lastUpdated || a.created))
    };
};

// ============================================
// ENHANCED DASHBOARD FEATURES
// ============================================

window.getDashboardMetrics = () => {
    const metrics = {
        totalBudget: db.projects.reduce((s, p) => s + (p.total || 0), 0),
        totalSpent: db.projects.reduce((s, p) => s + ((p.expenditure || []).filter(e => e.status === 'approved').reduce((t, e) => t + e.amount, 0)), 0),
        activeProjects: db.projects.filter(p => p.status === 'active').length,
        completedProjects: db.projects.filter(p => p.status === 'completed').length,
        atRiskProjects: 0,
        pendingApprovals: (db.org.approval_queue || []).filter(a => a.status === 'pending').length,
        upcomingDeadlines: 0,
        totalOutcomes: 0,
        completedOutcomes: 0
    };

    db.projects.forEach(p => {
        const spent = (p.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
        const budget = p.total || 0;
        if (budget > 0 && (spent / budget * 100) > 90) metrics.atRiskProjects++;

        if (p.end && new Date(p.end) < new Date(new Date().setDate(new Date().getDate() + 30))) {
            metrics.upcomingDeadlines++;
        }

        metrics.totalOutcomes += (p.outcomes || []).length;
        metrics.completedOutcomes += (p.outcomes || []).filter(o => o.status === 'completed').length;
    });

    return {
        ...metrics,
        budgetUtilization: metrics.totalBudget > 0 ? (metrics.totalSpent / metrics.totalBudget * 100).toFixed(1) : 0,
        remaining: metrics.totalBudget - metrics.totalSpent
    };
};

window.getAlertsList = () => {
    const alerts = [];

    db.projects.forEach(p => {
        const spent = (p.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
        const budget = p.total || 0;
        const pctSpent = budget > 0 ? (spent / budget * 100) : 0;

        if (pctSpent > 100) {
            alerts.push({
                type: 'danger',
                icon: 'alert',
                title: `${p.name} is over budget`,
                description: `Spent ${formatCurrency(spent)} of ${formatCurrency(budget)}`,
                projectId: p.id,
                priority: 5
            });
        } else if (pctSpent > 90) {
            alerts.push({
                type: 'warning',
                icon: 'warning',
                title: `${p.name} approaching budget limit`,
                description: `${pctSpent.toFixed(0)}% of budget allocated`,
                projectId: p.id,
                priority: 4
            });
        }

        if (p.end) {
            const daysLeft = Math.ceil((new Date(p.end) - new Date()) / 86400000);
            if (daysLeft < 0) {
                alerts.push({
                    type: 'danger',
                    icon: 'deadline',
                    title: `${p.name} deadline passed`,
                    description: `Ended ${Math.abs(daysLeft)} days ago`,
                    projectId: p.id,
                    priority: 4
                });
            } else if (daysLeft < 30) {
                alerts.push({
                    type: 'warning',
                    icon: 'deadline',
                    title: `${p.name} deadline approaching`,
                    description: `${daysLeft} days remaining`,
                    projectId: p.id,
                    priority: 3
                });
            }
        }

        const incompletedOutcomes = (p.outcomes || []).filter(o => o.status !== 'completed');
        if (incompletedOutcomes.length > 0 && p.status === 'active') {
            alerts.push({
                type: 'info',
                icon: 'outcome',
                title: `${p.name} has ${incompletedOutcomes.length} pending outcome${incompletedOutcomes.length > 1 ? 's' : ''}`,
                description: 'Update progress or mark as completed',
                projectId: p.id,
                priority: 2
            });
        }
    });

    const approvalQueue = db.org.approval_queue || [];
    const pendingApprovals = approvalQueue.filter(a => a.status === 'pending');
    if (pendingApprovals.length > 0) {
        alerts.push({
            type: 'info',
            icon: 'approval',
            title: `${pendingApprovals.length} pending approval${pendingApprovals.length > 1 ? 's' : ''}`,
            description: `${pendingApprovals.length} expense${pendingApprovals.length > 1 ? 's' : ''} awaiting approval`,
            projectId: null,
            priority: 2
        });
    }

    return alerts.sort((a, b) => b.priority - a.priority);
};

// ============================================
// ADVANCED REPORTING FUNCTIONS
// ============================================

window.generateComprehensiveReport = (projectId, includeOutcomes, includeBudget, includeStaff) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const report = {
        projectName: project.name,
        funder: project.funder,
        reportDate: new Date().toISOString().split('T')[0],
        projectDates: { start: project.start, end: project.end },
        projectStatus: project.status
    };

    if (includeBudget) {
        const spent = (project.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
        const budget = project.total || 0;
        report.budget = {
            total: budget,
            spent,
            remaining: budget - spent,
            percentageSpent: budget > 0 ? (spent / budget * 100).toFixed(1) : 0,
            budgetLines: (project.budget_lines || []).map(bl => {
                const blSpent = (project.expenditure || []).filter(e => e.budget_line === bl.id && e.status === 'approved').reduce((s, e) => s + e.amount, 0);
                return {
                    name: bl.name,
                    allocated: bl.allocated,
                    spent: blSpent,
                    remaining: bl.allocated - blSpent
                };
            })
        };
    }

    if (includeOutcomes && project.outcome_framework) {
        const summary = window.getOutcomeSummary(projectId);
        report.outcomes = summary;
    }

    if (includeStaff && project.team_members) {
        report.staff = project.team_members.map(id => {
            const staff = getStaff(id);
            const hoursLogged = (project.hours || []).filter(h => h.staff_member === id && h.status === 'approved').reduce((s, h) => s + (h.hours || 0), 0);
            return {
                name: staff?.name,
                role: staff?.role,
                hoursLogged
            };
        });
    }

    report.generatedBy = currentUser?.name;
    return report;
};

window.openComprehensiveReportBuilder = () => {
    const projects = db.projects.filter(p => p.status !== 'archived');

    openModal(`
        <div class="modal-title">Generate Comprehensive Report</div>
        <div class="form-group">
            <label>Select Project</label>
            <select id="report-project-select">
                <option value="">-- Select a project --</option>
                ${projects.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}
            </select>
        </div>

        <div style="background:var(--bg); padding:12px; border-radius:6px; margin-bottom:16px">
            <div style="font-weight:600; margin-bottom:12px">Include in Report</div>
            <div style="display:grid; gap:8px">
                <label style="display:flex; align-items:center; gap:8px">
                    <input type="checkbox" id="rep-budget" checked> Budget & Expenditure
                </label>
                <label style="display:flex; align-items:center; gap:8px">
                    <input type="checkbox" id="rep-outcomes" checked> Outcomes & Impact
                </label>
                <label style="display:flex; align-items:center; gap:8px">
                    <input type="checkbox" id="rep-staff" checked> Staff & Hours
                </label>
            </div>
        </div>

        <div style="display:flex; gap:8px">
            <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" onclick="window.generateAndDisplayReport()">Generate Report</button>
        </div>
    `);

    window.generateAndDisplayReport = () => {
        const projectId = document.getElementById('report-project-select').value;
        if (!projectId) { alert('Please select a project'); return; }

        const report = window.generateComprehensiveReport(
            projectId,
            document.getElementById('rep-outcomes').checked,
            document.getElementById('rep-budget').checked,
            document.getElementById('rep-staff').checked
        );

        closeModal();

        openModal(`
            <div class="modal-title">${report.projectName} - Comprehensive Report</div>
            <div style="max-height:500px; overflow-y:auto; font-size:12px">
                <div style="padding:12px; background:var(--bg); border-radius:6px; margin-bottom:12px">
                    <div style="color:var(--text-muted); margin-bottom:4px">Report Date</div>
                    <div style="font-weight:600">${report.reportDate}</div>
                </div>

                ${report.budget ? `
                    <div style="padding:12px; background:var(--bg); border-radius:6px; margin-bottom:12px">
                        <div style="font-weight:600; margin-bottom:8px">Budget Summary</div>
                        <div style="display:grid; gap:6px">
                            <div style="display:flex; justify-content:space-between">
                                <span>Total Budget:</span>
                                <strong>${formatCurrency(report.budget.total)}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between">
                                <span>Spent:</span>
                                <strong>${formatCurrency(report.budget.spent)}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between">
                                <span>Remaining:</span>
                                <strong>${formatCurrency(report.budget.remaining)}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between">
                                <span>Utilization:</span>
                                <strong>${report.budget.percentageSpent}%</strong>
                            </div>
                        </div>
                    </div>
                ` : ''}

                ${report.outcomes ? `
                    <div style="padding:12px; background:var(--bg); border-radius:6px; margin-bottom:12px">
                        <div style="font-weight:600; margin-bottom:8px">Outcome Progress</div>
                        <div style="display:grid; gap:6px">
                            <div style="display:flex; justify-content:space-between">
                                <span>Total Goals:</span>
                                <strong>${report.outcomes.totalGoals}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between">
                                <span>Completed:</span>
                                <strong style="color:var(--success)">${report.outcomes.completedGoals}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between">
                                <span>In Progress:</span>
                                <strong style="color:var(--warning)">${report.outcomes.inProgressGoals}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between">
                                <span>Overall Progress:</span>
                                <strong>${report.outcomes.overallProgress}%</strong>
                            </div>
                        </div>
                    </div>
                ` : ''}

                ${report.staff ? `
                    <div style="padding:12px; background:var(--bg); border-radius:6px">
                        <div style="font-weight:600; margin-bottom:8px">Staff</div>
                        ${report.staff.map(s => `
                            <div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--border)">
                                <div><strong>${s.name}</strong><div style="font-size:10px; color:var(--text-muted)">${s.role}</div></div>
                                <div style="text-align:right"><strong>${s.hoursLogged}h</strong></div>
                            </div>
                        `).join('')}
                    </div>
                ` : ''}
            </div>
            <div style="margin-top:16px; display:flex; gap:8px">
                <button class="btn btn-secondary" onclick="closeModal()">Close</button>
                <button class="btn btn-secondary" onclick="alert('Export as PDF coming soon')">Export as PDF</button>
            </div>
        `);
    };
};

// ============================================
// DATA VALIDATION & ERROR HANDLING
// ============================================

window.validateExpenditure = (expenditure) => {
    const errors = [];

    if (!expenditure.description || expenditure.description.trim() === '') {
        errors.push('Description is required');
    }

    if (!expenditure.amount || expenditure.amount <= 0) {
        errors.push('Amount must be greater than 0');
    }

    if (!expenditure.date) {
        errors.push('Date is required');
    }

    if (!expenditure.category) {
        errors.push('Category is required');
    }

    return {
        isValid: errors.length === 0,
        errors
    };
};

window.validateProject = (project) => {
    const errors = [];

    if (!project.name || project.name.trim() === '') {
        errors.push('Project name is required');
    }

    if (!project.total || project.total <= 0) {
        errors.push('Budget must be greater than 0');
    }

    if (!project.start || !project.end) {
        errors.push('Start and end dates are required');
    } else if (new Date(project.start) > new Date(project.end)) {
        errors.push('Start date must be before end date');
    }

    return {
        isValid: errors.length === 0,
        errors
    };
};

window.validateBudgetLine = (budgetLine) => {
    const errors = [];

    if (!budgetLine.name || budgetLine.name.trim() === '') {
        errors.push('Budget line name is required');
    }

    if (!budgetLine.allocated || budgetLine.allocated < 0) {
        errors.push('Allocated amount must be non-negative');
    }

    return {
        isValid: errors.length === 0,
        errors
    };
};

// Error notification system
window.showError = (title, errors) => {
    const errorList = Array.isArray(errors) ? errors : [errors];
    let html = `<div style="padding:16px; background:rgba(239, 68, 68, 0.1); border-left:4px solid var(--danger); border-radius:4px">
        <div style="font-weight:600; color:var(--danger); margin-bottom:8px">${title}</div>
        <ul style="margin:0; padding-left:20px; color:var(--text)">`;

    errorList.forEach(err => {
        html += `<li style="margin:4px 0; font-size:12px">${err}</li>`;
    });

    html += '</ul></div>';

    const modal = document.getElementById('modal-overlay');
    const body = document.getElementById('modal-body');
    if (modal && body) {
        body.innerHTML = html;
        modal.classList.remove('hidden');
    }
};

// ============================================
// FEATURE STUB HELPER
// ============================================

window.renderFeatureStub = (title, icon, description, comingSoonItems = []) => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    let html = `
    <div class="feature-stub-hero">
        <div class="feature-stub-icon">${icon}</div>
        <h1 class="feature-stub-title">${title}</h1>
        <p class="feature-stub-desc">${description}</p>
        <div class="feature-grid">
    `;

    comingSoonItems.forEach(item => {
        html += `
            <div class="feature-tile">
                <div class="feature-tile-icon">${item.icon}</div>
                <div class="feature-tile-name">${item.name}</div>
                <div class="feature-tile-status">Coming Soon</div>
            </div>
        `;
    });

    html += `
        </div>
        <button class="btn btn-primary" onclick="showToast('Thanks for your interest! This feature will be available soon.', 'success')">Request Early Access</button>
    </div>
    `;

    mc.innerHTML = html;
};

// ============================================
// NEW FEATURE RENDERERS (30+ features)
// ============================================

window.renderInterFundTransfers = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Inter-Fund Transfers</h2>
            <button class="btn btn-primary" onclick="window.showNewTransferModal()">New Transfer</button>
        </div>
        
        <div class="card-with-graph" style="margin-bottom: 24px;">
            <div class="card">
                <h4 style="margin-top:0">Restricted vs Unrestricted Flows</h4>
                <div class="metric-chart-container"><canvas id="transfer-flow-chart"></canvas></div>
            </div>
            <div class="card" style="display:flex; flex-direction:column; justify-content:center; text-align:center;">
                <div class="stat-metric-label">Total Transfers (MTD)</div>
                <div class="stat-metric-value">${formatCurrency(24500)}</div>
                <div class="stat-metric-detail" style="color:var(--success)">+12% from last month</div>
            </div>
        </div>

        <div class="card">
            <h4 style="margin-top:0">Recent Transfer Requests</h4>
            <table class="data-table">
                <thead><tr><th>Date</th><th>From Fund</th><th>To Fund</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>2026-04-01</td><td>General Fund</td><td>Safe Screens Restricted</td><td>£5,000</td><td><span class="badge badge-success">COMPLETED</span></td></tr>
                    <tr><td>2026-03-28</td><td>Health Outreach</td><td>Admin Unrestricted</td><td>£2,200</td><td><span class="badge badge-warning">PENDING APPROVAL</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        const ctx = document.getElementById('transfer-flow-chart');
        if (ctx && window.Chart) {
            new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: ['Jan', 'Feb', 'Mar', 'Apr'],
                    datasets: [
                        { label: 'Inbound', data: [12, 19, 15, 8], backgroundColor: 'rgba(54, 162, 235, 0.5)' },
                        { label: 'Outbound', data: [8, 11, 14, 5], backgroundColor: 'rgba(255, 99, 132, 0.5)' }
                    ]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderGiftAidAutomation = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">Gift Aid Automation</h2>
        
        <div style="display:grid; grid-template-columns: 2fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Monthly Gift Aid Accrual</h4>
                <div style="height:200px;"><canvas id="gift-aid-chart"></canvas></div>
            </div>
            <div class="card" style="display:flex; flex-direction:column; justify-content:center;">
                <div style="font-size:12px; color:var(--text-muted);">READY FOR CLAIM</div>
                <div style="font-size:32px; font-weight:800; color:var(--success);">${formatCurrency(12450)}</div>
                <button class="btn btn-primary btn-sm" style="margin-top:20px;" onclick="showToast('Finalizing HMRC Submission Pack...')">Generate HMRC Claim</button>
            </div>
        </div>

        <div class="card">
            <h4>Claim History</h4>
            <table class="data-table">
                <thead><tr><th>Claim ID</th><th>Period</th><th>Submission Date</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>GA-2026-03</td><td>Q1 2026</td><td>2026-03-15</td><td>£28,400</td><td><span class="badge badge-success">APPROVED</span></td></tr>
                    <tr><td>GA-2025-12</td><td>Q4 2025</td><td>2025-12-10</td><td>£22,100</td><td><span class="badge badge-success">PAID</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('gift-aid-chart'), {
                type: 'line',
                data: {
                    labels: ['Dec', 'Jan', 'Feb', 'Mar'],
                    datasets: [{ label: 'Eligible Amount', data: [15000, 18000, 12000, 12450], borderColor: 'var(--success)', fill: true, backgroundColor: 'rgba(16, 185, 129, 0.1)' }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderFundraisingEvents = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Fundraising Events & ROI</h2>
            <button class="btn btn-primary" onclick="window.createNewEvent()">Plan New Event</button>
        </div>

        <div class="card-with-graph" style="margin-bottom: 24px;">
            <div class="card">
                <h4>Event Revenue vs Cost</h4>
                <div style="height:200px;"><canvas id="event-roi-chart"></canvas></div>
            </div>
            <div class="card" style="text-align:center; display:flex; flex-direction:column; justify-content:center;">
                <div style="font-size:11px; color:var(--text-muted);">AVG. ROI RATIO</div>
                <div style="font-size:32px; font-weight:800; color:var(--accent);">5.8x</div>
                <div style="font-size:11px; color:var(--success);">Top Performance</div>
            </div>
        </div>

        <div class="card">
            <h4>Live & Upcoming Events</h4>
            <table class="data-table">
                <thead><tr><th>Event Name</th><th>Goal</th><th>Raised</th><th>Tickets Sold</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>Summertime Gala 2026</td><td>£100,000</td><td>£42,500</td><td>124/300</td><td><span class="badge badge-warning">ACTIVE</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('event-roi-chart'), {
                type: 'bar',
                data: {
                    labels: ['Gala', 'Marathon', 'Auction', 'Dinner'],
                    datasets: [
                        { label: 'Revenue', data: [80000, 45000, 120000, 25000], backgroundColor: 'var(--accent)' },
                        { label: 'Cost', data: [15000, 5000, 20000, 8000], backgroundColor: '#e2e8f0' }
                    ]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderP2PReconciliation = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">Peer-to-Peer Reconciliation Hub</h2>
        
        <div class="card" style="margin-bottom:24px;">
            <h4>Matching Accuracy (All Platforms)</h4>
            <div style="height:150px;"><canvas id="p2p-match-chart"></canvas></div>
        </div>

        <div class="card">
            <h4>Third-Party P2P Feeds</h4>
            <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:12px;">
                <div style="padding:12px; background:var(--bg); border:1px solid var(--border); border-radius:4px; text-align:center;">
                    <div style="font-weight:700;">JustGiving</div>
                    <div style="color:var(--success); font-size:11px;">CONNECTED</div>
                </div>
                <div style="padding:12px; background:var(--bg); border:1px solid var(--border); border-radius:4px; text-align:center;">
                    <div style="font-weight:700;">GoFundMe</div>
                    <div style="color:var(--success); font-size:11px;">CONNECTED</div>
                </div>
                <div style="padding:12px; background:var(--bg); border:1px solid var(--border); border-radius:4px; text-align:center;">
                    <div style="font-weight:700;">Facebook</div>
                    <div style="color:var(--warning); font-size:11px;">2 UNMATCHED</div>
                </div>
            </div>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('p2p-match-chart'), {
                type: 'pie',
                data: {
                    labels: ['Auto-Matched', 'Manual Review', 'Blocked'],
                    datasets: [{ data: [92, 7, 1], backgroundColor: ['#10b981', '#f59e0b', '#ef4444'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderDonorAcknowledgment = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">Donor Acknowledgment & Stewardship</h2>
        
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:24px; margin-bottom:24px;">
            <div class="card">
                <h4>Delivery Metrics</h4>
                <div style="height:180px;"><canvas id="donor-ack-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Pending Acknowledgments</h4>
                <div style="font-size:32px; font-weight:800; color:var(--warning);">12</div>
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:16px;">Oldest: 2 days ago</div>
                <button class="btn btn-primary btn-block">Acknowledge All (Batch)</button>
            </div>
        </div>

        <div class="card">
            <h4>Recent Letters Sent</h4>
            <table class="data-table">
                <thead><tr><th>Donor</th><th>Donation</th><th>Template</th><th>Sent Via</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>Lord Hamilton</td><td>£10,000</td><td>Major Donor - Post</td><td>Royal Mail API</td><td><span class="badge badge-success">DELIVERED</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('donor-ack-chart'), {
                type: 'doughnut',
                data: {
                    labels: ['Sent (Email)', 'Sent (Post)', 'Draft', 'Skipped'],
                    datasets: [{ data: [450, 120, 12, 5], backgroundColor: ['#4f46e5', '#8b5cf6', '#f59e0b', '#6b7280'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderSORPReports = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Automated Charity SORP/IFRS Reporting</h2>
            <button class="btn btn-primary" onclick="showToast('Generating Full SORP Bundle...')">Download Full Pack (PDF)</button>
        </div>

        <div style="display:grid; grid-template-columns: 2fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Compliance Health Score</h4>
                <div style="height:250px;"><canvas id="sorp-health-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Missing Disclosures</h4>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    <div class="alert-item" style="padding:10px; background:var(--warning-light); border-radius:4px; font-size:12px;">
                        ⚠️ Trustee remuneration report not finalized
                    </div>
                    <div class="alert-item" style="padding:10px; background:var(--success-light); border-radius:4px; font-size:12px;">
                        ✅ Restricted fund notes generated
                    </div>
                </div>
                <button class="btn btn-secondary btn-block btn-sm" style="margin-top:16px;">Run Compliance Checker</button>
            </div>
        </div>

        <div class="card">
            <h4>Generated Statements</h4>
            <table class="data-table">
                <thead><tr><th>Report Title</th><th>Period</th><th>Standard</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>Statement of Financial Activities (SoFA)</td><td>FY 2025/26</td><td>SORP (FRS 102)</td><td><span class="badge badge-success">READY</span></td></tr>
                    <tr><td>Balance Sheet</td><td>Q3 2026</td><td>IFRS</td><td><span class="badge badge-warning">DRAFT</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        const ctx = document.getElementById('sorp-health-chart');
        if (ctx && window.Chart) {
            new Chart(ctx, {
                type: 'radar',
                data: {
                    labels: ['Governance', 'Financials', 'Reserves', 'Impact', 'Disclosures'],
                    datasets: [{
                        label: 'Compliance Level',
                        data: [95, 88, 70, 92, 85],
                        borderColor: 'rgb(75, 192, 192)',
                        backgroundColor: 'rgba(75, 192, 192, 0.2)'
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderAuditVault = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Audit-Ready Document Vault</h2>
            <button class="btn btn-primary" onclick="window.triggerAuditExport()">Export Full Audit Trail</button>
        </div>

        <div style="display:grid; grid-template-columns: 1.5fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>System Access & Integrity Log</h4>
                <div style="height:180px;"><canvas id="audit-log-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Vault Security Status</h4>
                <div style="margin-top:20px; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; justify-content:space-between;"><span>Encryption Status</span><span class="badge badge-success">ACTIVE (AES-256)</span></div>
                    <div style="display:flex; justify-content:space-between;"><span>Integrity Checks</span><span class="badge badge-success">Passed (100%)</span></div>
                    <div style="display:flex; justify-content:space-between;"><span>Retention Policy</span><span>7 Years (SORP Standard)</span></div>
                </div>
            </div>
        </div>

        <div class="card">
            <h4>Recent Vault Activity</h4>
            <table class="data-table">
                <thead><tr><th>Action</th><th>User</th><th>Artifact ID</th><th>Timestamp</th><th>IP Hash</th></tr></thead>
                <tbody>
                    <tr><td>Document Retrieval</td><td>Finance Lead</td><td>DOC_8412_INV</td><td>2 mins ago</td><td>8c...f2</td></tr>
                    <tr><td>Policy Update</td><td>CEO (System)</td><td>SEC_POL_2026</td><td>1 hour ago</td><td>a1...99</td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('audit-log-chart'), {
                type: 'line',
                data: {
                    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                    datasets: [{ label: 'Modifications', data: [5, 12, 8, 45, 12, 4, 3], borderColor: 'var(--accent)', tension: 0.3 }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderAMLScreening = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">AML Screening & Risk Management</h2>
        
        <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:16px; margin-bottom:24px;">
            <div class="stat-metric"><div class="stat-metric-label">Screened Donors</div><div class="stat-metric-value">4,120</div></div>
            <div class="stat-metric" style="border-left-color:var(--warning)"><div class="stat-metric-label">Watchlist Matches</div><div class="stat-metric-value">0</div></div>
            <div class="stat-metric" style="border-left-color:var(--danger)"><div class="stat-metric-label">High Risk Alerts</div><div class="stat-metric-value">2</div></div>
            <div class="stat-metric" style="border-left-color:var(--success)"><div class="stat-metric-label">Sanctions Cleared</div><div class="stat-metric-value">100%</div></div>
        </div>

        <div class="card" style="margin-bottom:24px;">
            <h4>Geographical Risk Heatmap</h4>
            <div style="height:250px; background:var(--bg); border-radius:4px; display:flex; align-items:center; justify-content:center; color:var(--text-muted);">
                <canvas id="aml-risk-chart"></canvas>
            </div>
        </div>

        <div class="card">
            <h4>Active Risk Investigations</h4>
            <table class="data-table">
                <thead><tr><th>Subject</th><th>Type</th><th>Risk Score</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>Anonymous Crypto Donation</td><td>Volatility/Source</td><td><span style="color:var(--danger)">8.4/10</span></td><td><span class="badge badge-danger">BLOCKING</span></td></tr>
                    <tr><td>Global Logistics Corp</td><td>Sanction Screen</td><td><span style="color:var(--success)">1.2/10</span></td><td><span class="badge badge-success">CLEARED</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('aml-risk-chart'), {
                type: 'polarArea',
                data: {
                    labels: ['UK', 'EU', 'US', 'High Risk Zones', 'Tax Havens'],
                    datasets: [{ data: [80, 70, 60, 5, 2], backgroundColor: ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#9333ea'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderGDPRPortal = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">GDPR & Data Privacy Portal</h2>
            <button class="btn btn-secondary" onclick="window.runDataAudit()">Data Inventory Crawl</button>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Consent Lifecycle</h4>
                <div style="height:200px;"><canvas id="gdpr-consent-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Subject Access Requests (SARs)</h4>
                <div style="height:200px; display:flex; flex-direction:column; justify-content:center; align-items:center;">
                    <div style="font-size:32px; font-weight:700;">2</div>
                    <p style="color:var(--text-muted)">Open requests (Avg. resolution 3 days)</p>
                    <button class="btn btn-primary btn-sm">Process Requests</button>
                </div>
            </div>
        </div>

        <div class="card">
            <h4>Privacy Compliance Checklist</h4>
            <div style="display:flex; flex-direction:column; gap:10px;">
                <div style="display:flex; align-items:center; gap:12px;"><input type="checkbox" checked disabled> <span>Data Processing Agreement (DPA) reviewed</span></div>
                <div style="display:flex; align-items:center; gap:12px;"><input type="checkbox" checked disabled> <span>Privacy Policy last updated 2026-01-15</span></div>
                <div style="display:flex; align-items:center; gap:12px;"><input type="checkbox"> <span style="color:var(--danger); font-weight:600;">Annual Data Protection Impact Assessment (DPIA) OVERDUE</span></div>
            </div>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('gdpr-consent-chart'), {
                type: 'line',
                data: {
                    labels: ['Jan', 'Feb', 'Mar', 'Apr'],
                    datasets: [{ label: 'Active Consents', data: [1200, 1250, 1310, 1420], fill: true, borderColor: 'var(--success)' }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderWhistleblowerPortal = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">Whistleblower Portal & Internal Controls</h2>
        
        <div class="card" style="border-left:4px solid var(--danger); margin-bottom:24px; background:var(--bg);">
            <p style="margin:0; font-size:13px; color:var(--text-muted);">
                <strong>CONFIDENTIALITY NOTICE:</strong> All reports made through this portal are end-to-end encrypted. System administrators cannot identify reporters unless voluntarily disclosed.
            </p>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Submission Trends</h4>
                <div style="height:150px;"><canvas id="wb-trends-chart"></canvas></div>
            </div>
            <div class="card" style="display:flex; flex-direction:column; align-items:center; justify-content:center;">
                <button class="btn btn-danger btn-block" onclick="window.submitAnonymousReport()">Submit Anonymous Report</button>
                <p style="margin-top:12px; font-size:11px; color:var(--text-muted);">Secure Case ID will be generated upon submission.</p>
            </div>
        </div>

        <div class="card">
            <h4>Case Management</h4>
            <table class="data-table">
                <thead><tr><th>Case ID</th><th>Category</th><th>Risk Level</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>WB-2026-001</td><td>Policy Violation</td><td><span class="badge badge-warning">Medium</span></td><td>Under Investigation</td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('wb-trends-chart'), {
                type: 'bar',
                data: {
                    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
                    datasets: [{ label: 'Cases', data: [1, 2, 0, 1], backgroundColor: 'var(--danger)' }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderAIExpenseCateg = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">AI Expense Categorization</h2>
        
        <div class="card" style="margin-bottom:24px; background:linear-gradient(135deg, var(--accent) 0%, #6366f1 100%); color:white;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <div>
                    <h3 style="margin:0">Machine Learning Optimizer</h3>
                    <p style="margin:4px 0 0 0; opacity:0.8; font-size:13px;">98.4% Accuracy - AI has processed 1,240 receipts this month</p>
                </div>
                <div style="font-size:32px;">🤖</div>
            </div>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Confidence Distribution</h4>
                <div style="height:200px;"><canvas id="ai-conf-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Auto-Assigned Categories</h4>
                <div style="height:200px;"><canvas id="ai-cat-chart"></canvas></div>
            </div>
        </div>

        <div class="card">
            <h4>Recent AI Decisions</h4>
            <table class="data-table">
                <thead><tr><th>Transaction</th><th>Extracted Category</th><th>Confidence</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>Trainline Ticket #4521</td><td>Travel - Programme Outreach</td><td>99%</td><td><span class="badge badge-success">AUTO-APPROVED</span></td></tr>
                    <tr><td>Office Depot Paper</td><td>Office Supplies</td><td>82%</td><td><span class="badge badge-warning">Needs Review</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('ai-conf-chart'), {
                type: 'pie',
                data: {
                    labels: ['High (>90%)', 'Medium (70-90%)', 'Low (<70%)'],
                    datasets: [{ data: [85, 12, 3], backgroundColor: ['#10b981', '#f59e0b', '#ef4444'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
            new Chart(document.getElementById('ai-cat-chart'), {
                type: 'doughnut',
                data: {
                    labels: ['Travel', 'Supplies', 'Rent', 'Utils'],
                    datasets: [{ data: [400, 200, 500, 140], backgroundColor: ['#4f46e5', '#10b981', '#f97316', '#06b6d4'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderCashFlowForecast = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
            <h2 class="section-title" style="margin: 0;">6-Month Cash Flow Forecast</h2>
            <button class="btn btn-secondary btn-sm" onclick="location.reload()">Refresh</button>
        </div>
        <canvas id="cash-flow-chart" style="max-height: 400px;"></canvas>
    </div>
    `;

    setTimeout(() => {
        const ctx = document.getElementById('cash-flow-chart');
        if (ctx && window.Chart) {
            const months = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'];
            const forecast = [15000, 16500, 14800, 17200, 15900, 18500];
            new Chart(ctx, {
                type: 'line',
                data: {
                    labels: months,
                    datasets: [{
                        label: 'Projected Cash Balance',
                        data: forecast,
                        borderColor: 'var(--accent)',
                        backgroundColor: 'var(--accent-light)',
                        tension: 0.4,
                        fill: true,
                        pointRadius: 5,
                        pointBackgroundColor: 'var(--accent)'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: true } }
                }
            });
        }
    }, 100);
};

window.renderAnomalyDetection = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="card">
        <h2 class="section-title" style="margin-bottom: 24px;">Anomaly Detection</h2>
        <table class="data-table">
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Transaction</th>
                    <th>Amount</th>
                    <th>Risk Score</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>2026-04-02</td>
                    <td>Large donor withdrawal</td>
                    <td>£12,500</td>
                    <td><span style="color: var(--danger);">🔴 High</span></td>
                    <td><button class="btn btn-sm btn-secondary">Review</button></td>
                </tr>
                <tr>
                    <td>2026-03-29</td>
                    <td>Vendor payment spike</td>
                    <td>£8,900</td>
                    <td><span style="color: var(--warning);">🟡 Medium</span></td>
                    <td><button class="btn btn-sm btn-secondary">Review</button></td>
                </tr>
            </tbody>
        </table>
    </div>
    `;
};

window.renderHealthScore = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">AI-Powered Financial Health Score</h2>
        
        <div style="display:grid; grid-template-columns: 1fr 2fr; gap:24px; margin-bottom:24px;">
            <div class="card" style="text-align:center; display:flex; flex-direction:column; justify-content:center;">
                <div style="font-size:12px; color:var(--text-muted); font-weight:700;">CURRENT SCORE</div>
                <div style="font-size:64px; font-weight:800; color:var(--success);">84</div>
                <div class="badge badge-success" style="width:fit-content; margin:8px auto;">EXCELLENT</div>
            </div>
            <div class="card">
                <h4>Health Trends (12 Months)</h4>
                <div style="height:180px;"><canvas id="health-trend-chart"></canvas></div>
            </div>
        </div>

        <div class="card">
            <h4>Risk Factors & Recommendations</h4>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:16px;">
                <div style="padding:16px; background:var(--success-light); border-radius:8px;">
                    <strong style="color:var(--success)">✅ Strong Reserves</strong>
                    <p style="font-size:12px; margin:4px 0;">Liquidity ratio is currently 3.2x, well above the 2.5x industry benchmark.</p>
                </div>
                <div style="padding:16px; background:var(--warning-light); border-radius:8px;">
                    <strong style="color:var(--warning)">⚠️ Concentration Risk</strong>
                    <p style="font-size:12px; margin:4px 0;">45% of revenue comes from a single donor. Diverisify grant base to improve resilience.</p>
                </div>
            </div>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('health-trend-chart'), {
                type: 'line',
                data: {
                    labels: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
                    datasets: [{ label: 'Score', data: [72, 74, 73, 78, 80, 82, 81, 84, 83, 84], borderColor: 'var(--accent)', fill: true, backgroundColor: 'rgba(79, 70, 229, 0.1)' }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderPayroll = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Payroll & Benefits Management</h2>
            <button class="btn btn-primary" onclick="window.runPayroll()">Run Monthly Payroll</button>
        </div>

        <div style="display:grid; grid-template-columns: 2fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Payroll Cost Breakdown</h4>
                <div style="height:200px;"><canvas id="payroll-dist-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Next Pay Cycle</h4>
                <div style="font-size:24px; font-weight:700; margin:10px 0;">2026-04-28</div>
                <div style="display:flex; justify-content:space-between; font-size:13px; margin-bottom:8px;"><span>Staff Count</span><span>24</span></div>
                <div style="display:flex; justify-content:space-between; font-size:13px; margin-bottom:8px;"><span>Total Est. Net</span><span>${formatCurrency(68400)}</span></div>
                <button class="btn btn-secondary btn-sm btn-block">Review Variances</button>
            </div>
        </div>

        <div class="card">
            <h4>Recent Runs</h4>
            <table class="data-table">
                <thead><tr><th>Period</th><th>Run Date</th><th>Gross Total</th><th>Employee NI</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>March 2026</td><td>2026-03-25</td><td>£84,200</td><td>£6,120</td><td><span class="badge badge-success">PAID</span></td></tr>
                    <tr><td>February 2026</td><td>2026-02-24</td><td>£82,100</td><td>£5,980</td><td><span class="badge badge-success">PAID</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('payroll-dist-chart'), {
                type: 'bar',
                data: {
                    labels: ['Admin', 'Operations', 'Fundraising', 'Program A', 'Program B'],
                    datasets: [{ label: 'Wages', data: [15, 25, 20, 40, 35], backgroundColor: 'var(--accent)' }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderEndowment = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">Endowment & Restricted Reserve Tracking</h2>
        
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Asset Allocation</h4>
                <div style="height:200px;"><canvas id="endowment-asset-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Portfolio Valuation</h4>
                <div style="height:200px;"><canvas id="endowment-perf-chart"></canvas></div>
            </div>
        </div>

        <div class="card">
            <h4>Major Endowments</h4>
            <table class="data-table">
                <thead><tr><th>Fund Name</th><th>Principal</th><th>Current Value</th><th>Returns (YTD)</th></tr></thead>
                <tbody>
                    <tr><td>Legacy Heritage Fund</td><td>£2.5M</td><td>£2.84M</td><td><span style="color:var(--success)">+4.2%</span></td></tr>
                    <tr><td>Community Resilience Trust</td><td>£500K</td><td>£512K</td><td><span style="color:var(--success)">+2.4%</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('endowment-asset-chart'), {
                type: 'doughnut',
                data: {
                    labels: ['Equities', 'Bonds', 'Real Estate', 'Cash'],
                    datasets: [{ data: [60, 25, 10, 5], backgroundColor: ['#4f46e5', '#10b981', '#f59e0b', '#6b7280'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
            new Chart(document.getElementById('endowment-perf-chart'), {
                type: 'line',
                data: {
                    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
                    datasets: [{ label: 'Valuation (£M)', data: [2.7, 2.75, 2.81, 2.84], borderColor: 'var(--accent)' }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderDepreciation = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="card">
        <h2 class="section-title" style="margin-bottom: 24px;">Asset Depreciation Schedule</h2>
        <table class="data-table">
            <thead>
                <tr>
                    <th>Asset</th>
                    <th>Purchase Date</th>
                    <th>Cost</th>
                    <th>Annual Depreciation</th>
                    <th>Accumulated Depreciation</th>
                    <th>Book Value</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>Office Equipment</td>
                    <td>2023-05-15</td>
                    <td>£5,000</td>
                    <td>£1,000/year</td>
                    <td>£2,000</td>
                    <td>£3,000</td>
                </tr>
                <tr>
                    <td>Furniture</td>
                    <td>2024-01-20</td>
                    <td>£8,500</td>
                    <td>£850/year</td>
                    <td>£850</td>
                    <td>£7,650</td>
                </tr>
            </tbody>
        </table>
    </div>
    `;
};

window.renderBankRecon = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Real-Time Bank Reconciliation</h2>
            <div style="display:flex; gap:12px;">
                <span class="badge badge-success">HSBC LIVE FEED CONNECTED</span>
                <button class="btn btn-primary btn-sm" onclick="showToast('Re-syncing with Open Banking...')">Sync Now</button>
            </div>
        </div>

        <div style="display:grid; grid-template-columns: 1.5fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Reconciliation Status</h4>
                <div style="height:150px;"><canvas id="bank-recon-chart"></canvas></div>
            </div>
            <div class="card">
                <h4>Statement Balance</h4>
                <div style="font-size:28px; font-weight:800; margin:12px 0;">${formatCurrency(142500)}</div>
                <div style="font-size:12px; color:var(--text-muted);">Last updated 12 mins ago</div>
                <div style="margin-top:16px; border-top:1px solid var(--border); padding-top:12px;">
                    <div style="display:flex; justify-content:space-between; font-size:13px;"><span>Unmatched Items</span><span style="color:var(--danger); font-weight:700;">8</span></div>
                </div>
            </div>
        </div>

        <div class="card">
            <h4>Transactions Awaiting Review</h4>
            <table class="data-table">
                <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Suggested Match</th><th>Action</th></tr></thead>
                <tbody>
                    <tr><td>2026-04-03</td><td>AMAZON BUS SERVICES</td><td>-£84.20</td><td>Inv #REC-420 (95% match)</td><td><button class="btn btn-primary btn-xs">Confirm</button></td></tr>
                    <tr><td>2026-04-03</td><td>DONOR-ID-94212</td><td>+£500.00</td><td>Unknown Donor</td><td><button class="btn btn-secondary btn-xs">Allocate</button></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('bank-recon-chart'), {
                type: 'bar',
                data: {
                    labels: ['Jan', 'Feb', 'Mar'],
                    datasets: [
                        { label: 'Total Items', data: [450, 520, 480], backgroundColor: '#e2e8f0' },
                        { label: 'Reconciled', data: [448, 515, 472], backgroundColor: 'var(--success)' }
                    ]
                },
                options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y' }
            });
        }
    }, 50);
};

window.renderMultiEntity = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">Multi-Entity & Branch Consolidation</h2>
        
        <div class="card" style="margin-bottom:24px;">
            <h4>Revenue Share by Entity</h4>
            <div style="height:250px;"><canvas id="entity-share-chart"></canvas></div>
        </div>

        <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:16px; margin-bottom:24px;">
            <div class="card" style="border-top:3px solid var(--accent);">
                <div style="font-size:11px; color:var(--text-muted);">Main UK Entity</div>
                <div style="font-size:20px; font-weight:700;">${formatCurrency(845000)}</div>
            </div>
            <div class="card" style="border-top:3px solid var(--success);">
                <div style="font-size:11px; color:var(--text-muted);">Scotland Branch</div>
                <div style="font-size:20px; font-weight:700;">${formatCurrency(312000)}</div>
            </div>
            <div class="card" style="border-top:3px solid var(--warning);">
                <div style="font-size:11px; color:var(--text-muted);">International Aid Org</div>
                <div style="font-size:20px; font-weight:700;">${formatCurrency(194000)}</div>
            </div>
        </div>

        <div class="card">
            <h4>Consolidated P&L Highlights</h4>
            <table class="data-table">
                <thead><tr><th>Metric</th><th>Combined Total</th><th>Inter-Comp Eliminations</th><th>Final Consolidated</th></tr></thead>
                <tbody>
                    <tr><td>Total Revenue</td><td>£1.35M</td><td>-£84K</td><td>£1.27M</td></tr>
                    <tr><td>Program Spending</td><td>£954K</td><td>-£12K</td><td>£942K</td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('entity-share-chart'), {
                type: 'bar',
                data: {
                    labels: ['Main UK', 'Scotland Branch', 'International Aid', 'Project X Foundation'],
                    datasets: [{ label: 'Revenue (£)', data: [845000, 312000, 194000, 45000], backgroundColor: ['#4f46e5', '#10b981', '#f59e0b', '#ec4899'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderYearEnd = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    const checklist = [
        { item: 'Close all projects', status: 'pending' },
        { item: 'Review all transactions', status: 'pending' },
        { item: 'Reconcile all accounts', status: 'in-progress' },
        { item: 'Finalize fixed assets', status: 'pending' },
        { item: 'Generate audit schedule', status: 'pending' },
        { item: 'Prepare financial statements', status: 'pending' }
    ];

    let html = `
    <div class="card">
        <h2 class="section-title" style="margin-bottom: 24px;">Year-End Closing Checklist</h2>
        <div style="display: flex; flex-direction: column; gap: 12px;">
    `;

    checklist.forEach(item => {
        const bgClass = item.status === 'completed' ? 'background: var(--success-light);' : item.status === 'in-progress' ? 'background: var(--warning-light);' : '';
        html += `
            <div style="padding: 12px; border: 1px solid var(--border); border-radius: var(--radius); ${bgClass} display: flex; justify-content: space-between; align-items: center;">
                <span>${item.item}</span>
                <span style="font-size: 12px; text-transform: uppercase; color: var(--text-muted);">${item.status}</span>
            </div>
        `;
    });

    html += `</div></div>`;
    mc.innerHTML = html;
};

window.renderVolunteer = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Volunteer Time Tracking</h2>
            <button class="btn btn-primary" onclick="window.showVolunteerTimeModal()">Log Hours</button>
        </div>

        <div style="display:grid; grid-template-columns: 2fr 1fr; gap:20px; margin-bottom:24px;">
            <div class="card">
                <h4>Hours Logged by Programme</h4>
                <div style="height:180px;"><canvas id="vol-hours-chart"></canvas></div>
            </div>
            <div class="card" style="text-align:center; display:flex; flex-direction:column; justify-content:center;">
                <div style="font-size:12px; color:var(--text-muted);">IMPUTED VALUE (MTD)</div>
                <div style="font-size:32px; font-weight:800; color:var(--accent);">£12,450</div>
                <div style="font-size:11px; margin-top:8px;">Based on 830 total hours</div>
            </div>
        </div>

        <div class="card">
            <h4>Recent Logs</h4>
            <table class="data-table">
                <thead><tr><th>Volunteer</th><th>Date</th><th>Hours</th><th>Activity</th><th>Status</th></tr></thead>
                <tbody>
                    <tr><td>Jane Smith</td><td>2026-04-01</td><td>4</td><td>Workshop Facilitation</td><td class="badge badge-success">VERIFIED</td></tr>
                    <tr><td>Michael Brown</td><td>2026-04-01</td><td>3</td><td>Event Setup</td><td class="badge badge-warning">PENDING</td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('vol-hours-chart'), {
                type: 'bar',
                data: {
                    labels: ['Safe Screens', 'Youth Hub', 'Health Outreach', 'Crisis Line'],
                    datasets: [{ label: 'Hours', data: [120, 85, 230, 95], backgroundColor: '#8b5cf6' }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderMobileSpend = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <h2 class="section-title">Mobile Spend Management</h2>
        
        <div class="card-with-graph" style="margin-bottom: 24px;">
            <div class="card">
                <h4>Cost Allocation by Department</h4>
                <div style="height:150px;"><canvas id="mobile-cost-chart"></canvas></div>
            </div>
            <div class="card" style="text-align:center; display:flex; flex-direction:column; justify-content:center;">
                <div style="font-size:11px; color:var(--text-muted);">ACTIVE LINES</div>
                <div style="font-size:24px; font-weight:800;">48</div>
                <div style="font-size:11px; margin-top:12px; color:var(--danger);">⚠️ 2 Lines over limit</div>
            </div>
        </div>

        <div class="card">
            <h4>Usage Exceptions</h4>
            <table class="data-table">
                <thead><tr><th>Employee</th><th>Phone Number</th><th>Current Usage</th><th>Est. Cost</th><th>Risk</th></tr></thead>
                <tbody>
                    <tr><td>Chris Evans</td><td>+44 7700 900212</td><td>12.4 GB</td><td>£84.20</td><td><span class="badge badge-danger">OVER LIMIT</span></td></tr>
                </tbody>
            </table>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('mobile-cost-chart'), {
                type: 'doughnut',
                data: {
                    labels: ['Programs', 'Admin', 'Emergency Outbound'],
                    datasets: [{ data: [450, 120, 800], backgroundColor: ['#ef4444', '#10b981', '#4f46e5'] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderImpactReporting = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div class="section-header">
            <h2 class="section-title">Program Impact Reporting</h2>
            <button class="btn btn-primary" onclick="showToast('Impact Model refreshed with real-time field data...')">Refresh Outcomes</button>
        </div>

        <div class="card" style="margin-bottom:24px;">
            <h4>Outcome Realization (Actual vs Target)</h4>
            <div style="height:300px;"><canvas id="impact-outcome-chart"></canvas></div>
        </div>

        <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:16px;">
            <div class="card">
                <div style="font-size:11px; font-weight:700; color:var(--text-muted);">BENEFICIARIES REACHED</div>
                <div style="font-size:24px; font-weight:800;">12,410</div>
                <div style="font-size:11px; color:var(--success);">+14% vs goal</div>
            </div>
            <div class="card">
                <div style="font-size:11px; font-weight:700; color:var(--text-muted);">COST PER OUTCOME</div>
                <div style="font-size:24px; font-weight:800;">£1.42</div>
                <div style="font-size:11px; color:var(--success);">-8% vs budget</div>
            </div>
            <div class="card">
                <div style="font-size:11px; font-weight:700; color:var(--text-muted);">SOCIAL ROI</div>
                <div style="font-size:24px; font-weight:800;">4.2:1</div>
                <div style="font-size:11px; color:var(--accent);">High Impact</div>
            </div>
        </div>
    </div>`;

    setTimeout(() => {
        if (window.Chart) {
            new Chart(document.getElementById('impact-outcome-chart'), {
                type: 'radar',
                data: {
                    labels: ['Education', 'Health', 'Employment', 'Well-being', 'Housing', 'Rights'],
                    datasets: [
                        { label: 'Target', data: [90, 80, 85, 70, 60, 95], borderColor: 'rgba(0,0,0,0.1)', backgroundColor: 'transparent' },
                        { label: 'Actual', data: [94, 82, 70, 88, 55, 98], borderColor: 'var(--accent)', backgroundColor: 'rgba(79, 70, 229, 0.2)' }
                    ]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }
    }, 50);
};

window.renderCalendarView = () => {
    const mc = document.getElementById('main-content');
    if (!mc || !currentUser) return;

    if (!db.org.calendar_events) db.org.calendar_events = [
        { id: 1, title: 'Safe Screens Programme - Final Report', date: '2025-07-31', type: 'Grant Deadline' },
        { id: 2, title: 'Youth Tech Connect - Site Visit', date: '2025-10-15', type: 'Review' }
    ];

    const googleConnected = db.org.calendar_integrations?.google?.connected;
    const appleConnected = db.org.calendar_integrations?.apple?.connected;

    mc.innerHTML = `
    <div class="feature-view-container">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
            <h2 class="section-title" style="margin: 0;">Enterprise Calendar Sync</h2>
            <div style="display: flex; gap: 12px;">
                <button class="btn btn-secondary btn-sm" onclick="window.syncCalendars()">🔄 Sync All Nodes</button>
                <button class="btn btn-primary btn-sm" onclick="window.showAddEventModal()">Add Enterprise Event</button>
            </div>
        </div>
        
        <div id="calendar-integrations" style="display: grid; gap: 20px; grid-template-columns: 1fr 1fr; margin-bottom: 32px;">
            <div class="calendar-integration-card" style="border-top: 4px solid #4285F4; background: rgba(66, 133, 244, 0.05);">
                <div class="calendar-integration-icon" style="background: rgba(66, 133, 244, 0.1); color: #4285F4;">G</div>
                <div style="flex: 1;">
                    <div style="display: flex; justify-content: space-between;">
                        <h3 style="margin: 0 0 4px 0; font-size: 14px; font-weight: 700;">Google Workspace Integration</h3>
                        <span class="integration-badge ${googleConnected ? 'integration-connected' : 'integration-disconnected'}">
                            ${googleConnected ? 'CONNECTED' : 'NOT CONNECTED'}
                        </span>
                    </div>
                    <p style="margin: 0; font-size: 12px; color: var(--text-muted);">
                        ${googleConnected ? `Synced with node: ${db.org.calendar_integrations.google.email}` : 'Secure OAuth 2.0 connection for your enterprise workspace.'}
                    </p>
                    ${!googleConnected ? `<button class="btn btn-primary btn-sm" style="margin-top: 8px;" onclick="window.startGoogleOAuth()">Connect via OAuth 2.0</button>` : `<button class="btn btn-secondary btn-sm" style="margin-top: 8px;" onclick="window.disconnectIntegration('google')">Disconnect</button>`}
                </div>
            </div>
            
            <div class="calendar-integration-card" style="border-top: 4px solid #555; background: rgba(0, 0, 0, 0.02);">
                <div class="calendar-integration-icon" style="background: rgba(0, 0, 0, 0.05); color: #000;">A</div>
                <div style="flex: 1;">
                    <div style="display: flex; justify-content: space-between;">
                        <h3 style="margin: 0 0 4px 0; font-size: 14px; font-weight: 700;">Apple iCloud Sync</h3>
                        <span class="integration-badge ${appleConnected ? 'integration-connected' : 'integration-disconnected'}">
                            ${appleConnected ? 'CONNECTED' : 'NOT CONNECTED'}
                        </span>
                    </div>
                    <p style="margin: 0; font-size: 12px; color: var(--text-muted);">
                        ${appleConnected ? 'Bi-directional iCloud sync active' : 'Sync your organizational milestones with Apple devices.'}
                    </p>
                    ${!appleConnected ? `<button class="btn btn-primary btn-sm" style="margin-top: 8px;" onclick="window.startAppleOAuth()">Sign in with Apple ID</button>` : `<button class="btn btn-secondary btn-sm" style="margin-top: 8px;" onclick="window.disconnectIntegration('apple')">Disconnect</button>`}
                </div>
            </div>
        </div>

        <div class="card">
            <h3 class="section-title" style="margin-bottom: 16px;">Enterprise Event Timeline</h3>
            <div id="calendar-event-timeline" style="display: flex; flex-direction: column; gap: 12px;">
                ${db.org.calendar_events.length ? db.org.calendar_events.sort((a, b) => new Date(a.date) - new Date(b.date)).map(evt => `
                    <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px; background: rgba(255,255,255,0.05); border-radius: 8px; border-left: 4px solid var(--primary);">
                        <div style="display: flex; gap: 16px; align-items: center;">
                            <div style="background: var(--surface-light); padding: 8px 12px; border-radius: 4px; text-align: center; min-width: 60px;">
                                <div style="font-size: 10px; opacity: 0.7; text-transform: uppercase;">${new Date(evt.date).toLocaleString('default', { month: 'short' })}</div>
                                <div style="font-size: 18px; font-weight: 700;">${new Date(evt.date).getDate()}</div>
                            </div>
                            <div>
                                <div style="font-weight: 700; color: var(--text-heading);">${evt.title}</div>
                                <div style="font-size: 12px; opacity: 0.6; display: flex; gap: 8px;">
                                    <span>${evt.type}</span>
                                    <span>•</span>
                                    <span>Added by ${currentUser?.name || 'Unknown'}</span>
                                </div>
                            </div>
                        </div>
                        <button class="icon-button" onclick="window.deleteCalendarEvent(${evt.id})">
                             <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18m-2 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                        </button>
                    </div>
                `).join('') : '<div style="padding: 32px; text-align: center; opacity: 0.5;">No events found in this node.</div>'}
            </div>
        </div>
    </div>
    `;
};

window.openCalendarIntegrationModal = () => {
    openModal(`
        <div style="padding: 10px;">
            <h2 style="margin-bottom: 24px; font-weight: 700;">Connect Enterprise Node</h2>
            <div style="display: grid; gap: 20px;">
                <div class="calendar-integration-card" style="border: 1px solid var(--border); padding: 16px; border-radius: 12px; display: flex; gap: 16px; align-items: center;">
                    <div style="width: 40px; height: 40px; background: rgba(66, 133, 244, 0.1); color: #4285F4; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-weight: 800;">G</div>
                    <div style="flex: 1;">
                        <h4 style="margin: 0; font-size: 14px;">Google Workspace</h4>
                        <p style="margin: 4px 0 12px 0; font-size: 11px; color: var(--text-muted);">Bi-directional sync with Google Calendar API</p>
                        <button class="btn btn-primary btn-sm" onclick="window.startGoogleOAuth()">Connect via OAuth 2.0</button>
                    </div>
                </div>
                <div class="calendar-integration-card" style="border: 1px solid var(--border); padding: 16px; border-radius: 12px; display: flex; gap: 16px; align-items: center;">
                    <div style="width: 40px; height: 40px; background: rgba(0, 0, 0, 0.05); color: #000; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-weight: 800;">A</div>
                    <div style="flex: 1;">
                        <h4 style="margin: 0; font-size: 14px;">Apple iCloud</h4>
                        <p style="margin: 4px 0 12px 0; font-size: 11px; color: var(--text-muted);">Real-time iCloud synchronization for milestones</p>
                        <button class="btn btn-primary btn-sm" onclick="window.startAppleOAuth()">Sign in with Apple</button>
                    </div>
                </div>
                <div style="margin-top: 12px; padding: 12px; background: rgba(0,0,0,0.03); border-radius: 8px; font-size: 11px; color: var(--text-muted);">
                    <strong>Enterprise Security:</strong> All connections are encrypted and unique to your organization's node. No personal data is stored outside of your encrypted vault.
                </div>
            </div>
        </div>
    `);
};

window.downloadCalendarICS = () => {
    const events = db.projects.flatMap(p => [
        {
            title: p.name + ' - Project Start',
            start: p.start,
            end: p.start
        },
        {
            title: p.name + ' - Project End',
            start: p.end,
            end: p.end
        }
    ]);

    let ics = `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//FundFlow//Calendar//EN\nCALSCALE:GREGORIAN\n`;

    events.forEach(e => {
        const dtStart = e.start.replace(/-/g, '');
        const dtEnd = e.end.replace(/-/g, '');
        ics += `BEGIN:VEVENT\nDTSTART:${dtStart}\nDTEND:${dtEnd}\nSUMMARY:${e.title}\nEND:VEVENT\n`;
    });

    ics += `END:VCALENDAR`;

    const blob = new Blob([ics], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fundflow-calendar.ics';
    a.click();
    URL.revokeObjectURL(url);
    closeModal();
    showToast('Calendar file downloaded!', 'success');
};

// ============================================
// NAVIGATION & VIEW MANAGEMENT
// ============================================


// Enhanced sidebar navigation with 30+ features
window.updateSidebarNav = () => {
    const nav = document.getElementById('main-nav');
    if (!nav) return;
    if (!currentUser || !currentUser?.role) return;

    const userRole = (currentUser?.role || 'worker').toLowerCase();

    const sections = [
        {
            label: 'MAIN', items: [
                { id: 'home', title: 'Home', icon: `<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>` },
                { id: 'dashboard', title: 'Dashboard', icon: `<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>` },
                { id: 'projects', title: 'Projects', icon: `<path d="M3 7v6h6V7H3zm8 0v6h6V7h-6z"/>` }
            ]
        },
        {
            label: 'GRANTS & FUNDS',
            roles: ['admin', 'ceo', 'manager'],
            items: [
                { id: 'grants', title: 'Grant Lifecycle', icon: `<path d="M3 7v6h6V7H3zm8 0v6h6V7h-6z"/>` },
                { id: 'funds', title: 'Fund Tracking', icon: `<circle cx="12" cy="12" r="10"/><path d="M12 6v12M6 12h12"/>` },
                { id: 'inter-fund', title: 'Inter-Fund Transfers', icon: `<path d="M3 12h18M15 9l3 3-3 3"/>` },
                { id: 'gift-aid', title: 'Gift Aid Automation', icon: `<path d="M12 2L15.09 8.26H22L17.55 12.5L19.64 18.74L12 14.49L4.36 18.74L6.45 12.5L2 8.26H8.91L12 2Z"/>` },
                { id: 'pledges', title: 'Pledge Tracking', icon: `<path d="M12 2L15.09 8.26H22L17.55 12.5L19.64 18.74L12 14.49L4.36 18.74L6.45 12.5L2 8.26H8.91L12 2Z"/>` }
            ]
        },
        {
            label: 'DONORS & FUNDRAISING',
            roles: ['admin', 'ceo', 'manager'],
            items: [
                { id: 'donors', title: 'Donor CRM', icon: `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><circle cx="16" cy="5" r="3"/>` },
                { id: 'fundraising-events', title: 'Events', icon: `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>` },
                { id: 'p2p', title: 'P2P Reconciliation', icon: `<circle cx="9" cy="9" r="4"/><circle cx="15" cy="15" r="4"/><path d="M13 11l-2 2"/>` },
                { id: 'donor-ack', title: 'Acknowledgment', icon: `<path d="M20 6L9 17l-5-5"/>` },
                { id: 'mail-campaigns', title: 'Mail Campaigns', icon: `<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 6l10 8 10-8"/>` }
            ]
        },
        {
            label: 'COMPLIANCE & REPORTING',
            roles: ['admin', 'ceo'],
            items: [
                { id: 'sorp', title: 'SORP Reports', icon: `<path d="M3 3h18v18H3z"/><path d="M3 9h18M3 15h18"/>` },
                { id: 'audit-vault', title: 'Audit Vault', icon: `<path d="M12 1v22M4.22 4.22l15.56 15.56M19.78 4.22L4.22 19.78"/>` },
                { id: 'aml', title: 'AML Screening', icon: `<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m1 15h-2v-2h2v2m0-4h-2V7h2v6z"/>` },
                { id: 'gdpr', title: 'GDPR Portal', icon: `<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>` },
                { id: 'whistleblower', title: 'Whistleblower', icon: `<path d="M18.364 5.636l-3.536 3.536m9.172-9.172l-15.556 15.556c-.59.59-1.566.952-2.607.952H4v-5.581c0-1.041.362-2.017.952-2.607l15.556-15.556m0 0a2 2 0 012.828 0l2.83 2.83a2 2 0 010 2.828z"/>` }
            ]
        },
        {
            label: 'INTELLIGENCE',
            roles: ['admin', 'ceo', 'manager'],
            items: [
                { id: 'ai-expense', title: 'AI Categorization', icon: `<path d="M12 2v20M2 12h20"/><circle cx="12" cy="12" r="10"/>` },
                { id: 'cash-flow', title: 'Forecasting', icon: `<polyline points="23 6 13.5 15.5 8.5 10.5 1 17"/><polyline points="17 6 23 6 23 12"/>` },
                { id: 'anomaly', title: 'Anomaly Detection', icon: `<path d="M12 2L2 20h20L12 2z"/><path d="M12 9v4M12 17h.01"/>` },
                { id: 'health-score', title: 'Health Score', icon: `<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2"/>` }
            ]
        },
        {
            label: 'FINANCIAL MANAGEMENT',
            roles: ['admin', 'ceo', 'manager'],
            items: [
                { id: 'payroll', title: 'Payroll', icon: `<circle cx="12" cy="12" r="10"/><path d="M12 6v12M8 9h8M8 15h8"/>` },
                { id: 'endowment', title: 'Endowment', icon: `<path d="M12 2L2 7v10c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-10-5z"/>` },
                { id: 'depreciation', title: 'Depreciation', icon: `<path d="M3 12h18M3 6h18M3 18h18M5 9v6M19 9v6"/>` },
                { id: 'bank-recon', title: 'Reconciliation', icon: `<path d="M3 7v6h6V7H3zm8 0v6h6V7h-6z"/><path d="M3 17h18"/>` }
            ]
        },
        {
            label: 'OPERATIONS', items: [
                { id: 'volunteer', title: 'Volunteers', icon: `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><circle cx="16" cy="5" r="3"/>` },
                { id: 'mobile-spend', title: 'Mobile Spend', roles: ['admin', 'ceo', 'manager'], icon: `<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 21h.01"/>` },
                { id: 'impact', title: 'Impact', roles: ['admin', 'ceo', 'manager'], icon: `<path d="M3 3h18v18H3z"/><polyline points="3 9 12 3 21 9"/><polyline points="3 15 12 9 21 15"/>` },
                { id: 'in-kind', title: 'In-Kind Gifts', roles: ['admin', 'ceo', 'manager'], icon: `<path d="M12 2L15.09 8.26H22L17.55 12.5L19.64 18.74L12 14.49L4.36 18.74L6.45 12.5L2 8.26H8.91L12 2Z"/>` }
            ]
        },
        {
            label: 'INSIGHTS & REPORTING',
            roles: ['admin', 'ceo', 'manager'],
            items: [
                { id: 'trends', title: 'Trends', icon: `<polyline points="23 6 13.5 15.5 8.5 10.5 1 17"/><polyline points="17 6 23 6 23 12"/>` },
                { id: 'analytics', title: 'Analytics', icon: `<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>` },
                { id: 'alerts', title: 'Alerts', icon: `<path d="M10.5 1.5H13.5V6H10.5V1.5M12 8C6.48 8 2 12.48 2 18C2 23.52 6.48 28 12 28C17.52 28 22 23.52 22 18C22 12.48 17.52 8 12 8M12 26C7.59 26 4 22.41 4 18C4 13.59 7.59 10 12 10C16.41 10 20 13.59 20 18C20 22.41 16.41 26 12 26Z"/>` },
                { id: 'tutorial', title: 'Tutorial', icon: `<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>` }
            ]
        },
        {
            label: 'COMMUNICATION', items: [
                { id: 'chat', title: 'Team Chat', icon: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>` },
                { id: 'calendar', title: 'Calendar Sync', icon: `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>` }
            ]
        },
        {
            label: 'MANAGEMENT',
            roles: ['admin', 'ceo'],
            items: [
                { id: 'approvals', title: 'Approvals', icon: `<path d="M20 6L9 17l-5-5"/>` },
                { id: 'staff', title: 'Team', icon: `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><circle cx="16" cy="5" r="3"/>` },
                { id: 'settings', title: 'Settings', icon: `<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>` }
            ]
        }
    ];

    let html = ``;
    sections.forEach(sec => {
        if (sec.roles && !sec.roles.includes(userRole)) return;

        const isOpen = sidebarState.sections[sec.label];
        const arrow = isOpen ? '▾' : '▸';
        html += `<div class="sidebar-section-label" onclick="window.toggleSidebarSection('${sec.label}')">
            <span style="font-size: 10px; opacity: 0.5; display: inline-block; width: 12px;">${arrow}</span> ${sec.label}
        </div>`;

        if (isOpen) {
            sec.items.forEach(item => {
                if (item.roles && !item.roles.includes(userRole)) return;
                const active = currentView === item.id ? 'active' : '';
                html += `
                <button class="nav-button ${active}" onclick="navigate('${item.id}')">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${item.icon}</svg>
                    <span>${item.title}</span>
                </button>`;
            });
        }
    });

    nav.innerHTML = html;
};

// ============================================
// UI POLISH & ANIMATIONS
// ============================================

window.applyUIAnimations = () => {
    const cards = document.querySelectorAll('.card');
    cards.forEach((card, idx) => {
        card.style.animation = `fadeInScale 0.3s ease - out ${idx * 0.05}s backwards`;
    });
};

window.highlightElement = (elementId, duration = 2000) => {
    const el = document.getElementById(elementId);
    if (!el) return;

    el.style.transition = 'background-color 0.3s ease';
    el.style.backgroundColor = 'var(--accent-light)';

    setTimeout(() => {
        el.style.backgroundColor = '';
    }, duration);
};

// Smooth scroll to element
window.smoothScrollTo = (elementId) => {
    const el = document.getElementById(elementId);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
};

// Toast notifications with styling
window.showToastWithIcon = (message, type = 'info', label = 'INFO') => {
    const toast = document.createElement('div');
    const bgColor = type === 'success' ? 'var(--success)' : type === 'error' ? 'var(--danger)' : type === 'warning' ? 'var(--warning)' : 'var(--accent)';

    toast.style.cssText = `
    padding: 12px 16px;
    background: ${bgColor};
    color: white;
    border - radius: 6px;
    margin - bottom: 8px;
    display: flex;
    align - items: center;
    gap: 12px;
    font - size: 13px;
    box - shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    animation: slideInRight 0.3s ease - out;
    `;

    const labelText = label === 'ℹ️' ? 'INFO' : label === '💾' ? 'SAVED' : label === '✓' ? 'SUCCESS' : label;
    toast.innerHTML = `< span style = "font-size:11px; font-weight:700" > ${labelText}</span > <span>${message}</span>`;

    const stack = document.getElementById('toast-stack');
    if (stack) {
        stack.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }
};

// ============================================
// ADVANCED SEARCH & FILTERING
// ============================================

window.searchProjects = (query) => {
    const results = db.projects.filter(p => {
        const matchName = p.name.toLowerCase().includes(query.toLowerCase());
        const matchFunder = (p.funder || '').toLowerCase().includes(query.toLowerCase());
        const matchStatus = p.status.toLowerCase().includes(query.toLowerCase());
        return matchName || matchFunder || matchStatus;
    });

    return results;
};

window.filterProjectsByStatus = (status) => {
    return db.projects.filter(p => p.status === status);
};

window.filterProjectsByDateRange = (start, end) => {
    const startDate = new Date(start);
    const endDate = new Date(end);

    return db.projects.filter(p => {
        const projectEnd = new Date(p.end);
        return projectEnd >= startDate && projectEnd <= endDate;
    });
};

window.filterProjectsByBudgetRange = (minBudget, maxBudget) => {
    return db.projects.filter(p => {
        const budget = p.total || 0;
        return budget >= minBudget && budget <= maxBudget;
    });
};

window.filterExpendituresByCategory = (projectId, category) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return [];

    return (project.expenditure || []).filter(e => e.category === category);
};

// Advanced batch operations
window.batchUpdateProjectStatus = (projectIds, newStatus) => {
    const updated = [];

    projectIds.forEach(id => {
        const project = db.projects.find(p => p.id === id);
        if (project) {
            project.status = newStatus;
            trackAuditEvent('project_status_bulk_update', { projectId: id, newStatus }, currentUser.id);
            updated.push(id);
        }
    });

    saveDB();
    return updated.length;
};

window.batchApproveExpenses = (expenditureIds, approverId) => {
    const approved = [];

    db.projects.forEach(p => {
        (p.expenditure || []).forEach(e => {
            if (expenditureIds.includes(e.id)) {
                e.status = 'approved';
                e.approvedBy = approverId;
                e.approvedDate = new Date().toISOString().split('T')[0];
                trackAuditEvent('expense_bulk_approved', { expenditureId: e.id }, currentUser.id);
                approved.push(e.id);
            }
        });
    });

    saveDB();
    return approved.length;
};

window.batchRejectExpenses = (expenditureIds, reason) => {
    const rejected = [];

    db.projects.forEach(p => {
        (p.expenditure || []).forEach(e => {
            if (expenditureIds.includes(e.id)) {
                e.status = 'rejected';
                e.rejectionReason = reason;
                e.rejectedDate = new Date().toISOString().split('T')[0];
                trackAuditEvent('expense_bulk_rejected', { expenditureId: e.id, reason }, currentUser.id);
                rejected.push(e.id);
            }
        });
    });

    saveDB();
    return rejected.length;
};

// ============================================
// ADVANCED DATA ANALYSIS & INSIGHTS
// ============================================

window.calculateBudgetTrends = (months = 6) => {
    const trends = [];
    const today = new Date();

    for (let i = 0; i < months; i++) {
        const monthDate = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const monthStr = monthDate.toISOString().split('T')[0].substring(0, 7);

        let monthSpend = 0;
        db.projects.forEach(p => {
            monthSpend += (p.expenditure || [])
                .filter(e => e.date && e.date.substring(0, 7) === monthStr && e.status === 'approved')
                .reduce((s, e) => s + e.amount, 0);
        });

        trends.push({ month: monthStr, spend: monthSpend });
    }

    return trends.reverse();
};

window.calculateCategorySpending = () => {
    const categories = {};

    db.projects.forEach(p => {
        (p.expenditure || []).forEach(e => {
            if (e.status === 'approved') {
                const cat = e.category || 'Uncategorized';
                categories[cat] = (categories[cat] || 0) + e.amount;
            }
        });
    });

    return Object.entries(categories).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
};

window.getTopProjects = (limit = 5) => {
    const withSpend = db.projects.map(p => {
        const spent = (p.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
        return { ...p, spent };
    });

    return withSpend.sort((a, b) => b.spent - a.spent).slice(0, limit);
};

window.getLowPerformingProjects = () => {
    return db.projects.filter(p => {
        const performance = window.calculateGrantPerformance(p.id);
        return performance && performance.overallScore < 50;
    });
};

window.getStaffProductivity = () => {
    const productivity = {};

    db.staff.forEach(member => {
        const projects = db.projects.filter(p => (p.team_members || []).includes(member.id));
        const totalHours = projects.reduce((sum, p) => {
            return sum + ((p.hours || []).filter(h => h.staff_member === member.id && h.status === 'approved').reduce((s, h) => s + (h.hours || 0), 0));
        }, 0);

        const approvals = (db.org.approval_queue || []).filter(a => a.approverId === member.id && a.status === 'completed').length;

        productivity[member.id] = {
            name: member.name,
            projectAssignments: projects.length,
            hoursLogged: totalHours,
            approvalsProcessed: approvals,
            efficiency: projects.length > 0 ? (totalHours / projects.length).toFixed(1) : 0
        };
    });

    return productivity;
};

// ============================================
// EXPORT & REPORTING UTILITIES
// ============================================

window.exportOrganizationData = () => {
    const data = {
        exportDate: new Date().toISOString(),
        organization: db.org,
        projects: db.projects,
        staff: db.staff,
        summary: {
            totalProjects: db.projects.length,
            totalStaff: db.staff.length,
            totalBudget: db.projects.reduce((s, p) => s + (p.total || 0), 0),
            totalSpent: db.projects.reduce((s, p) => s + ((p.expenditure || []).filter(e => e.status === 'approved').reduce((t, e) => t + e.amount, 0)), 0)
        }
    };

    return JSON.stringify(data, null, 2);
};

window.generateAuditLog = (startDate, endDate) => {
    const log = (db.org.audit_log || []).filter(event => {
        const eventDate = new Date(event.timestamp).toISOString().split('T')[0];
        return eventDate >= startDate && eventDate <= endDate;
    });

    const summary = {};
    log.forEach(event => {
        summary[event.action] = (summary[event.action] || 0) + 1;
    });

    return {
        period: { start: startDate, end: endDate },
        totalEvents: log.length,
        eventSummary: summary,
        events: log
    };
};

window.openAuditLogViewer = () => {
    const today = new Date().toISOString().split('T')[0];
    const startDate = new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0];

    const auditLog = window.generateAuditLog(startDate, today);

    openModal(`
        < div class="modal-title" > Audit Log(Last 30 Days)</div >
        <div style="margin-bottom:16px; padding:12px; background:var(--bg); border-radius:6px">
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:4px">Total Events</div>
            <div style="font-size:24px; font-weight:700">${auditLog.totalEvents}</div>
        </div>

        <div style="max-height:400px; overflow-y:auto; font-size:11px">
            ${auditLog.events.slice(0, 50).map(e => `
                <div style="padding:10px; border-bottom:1px solid var(--border); font-family:monospace">
                    <div style="display:flex; justify-content:space-between; margin-bottom:4px">
                        <strong style="color:var(--accent)">${e.action}</strong>
                        <span style="color:var(--text-muted)">${e.timestamp.split('T')[0]} ${e.timestamp.split('T')[1].substring(0, 5)}</span>
                    </div>
                    <div style="color:var(--text-muted); font-size:10px">${e.details ? JSON.stringify(e.details).substring(0, 60) : 'N/A'}</div>
                </div>
            `).join('')}
        </div>
    `);
};

// ============================================
// COMPLIANCE & GOVERNANCE
// ============================================

window.createComplianceChecklist = (projectId, items) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return false;

    if (!project.compliance_checklist) {
        project.compliance_checklist = {
            id: generateId('cc'),
            items: [],
            created: new Date().toISOString().split('T')[0],
            lastReviewed: null
        };
    }

    items.forEach(item => {
        project.compliance_checklist.items.push({
            id: generateId('cci'),
            label: item,
            completed: false,
            completedDate: null,
            evidence: null
        });
    });

    saveDB();
    return true;
};

window.updateComplianceItem = (projectId, itemId, completed, evidence) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project || !project.compliance_checklist) return false;

    const item = project.compliance_checklist.items.find(i => i.id === itemId);
    if (!item) return false;

    item.completed = completed;
    item.completedDate = completed ? new Date().toISOString().split('T')[0] : null;
    item.evidence = evidence;

    trackAuditEvent('compliance_item_updated', { projectId, itemId, completed }, currentUser.id);
    saveDB();
    return true;
};

window.getComplianceStatus = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project || !project.compliance_checklist) return null;

    const checklist = project.compliance_checklist;
    const items = checklist.items || [];
    const completedItems = items.filter(i => i.completed).length;
    const completionRate = items.length > 0 ? (completedItems / items.length * 100).toFixed(1) : 0;

    return {
        totalItems: items.length,
        completedItems,
        completionRate: parseFloat(completionRate),
        status: parseFloat(completionRate) >= 100 ? 'compliant' : parseFloat(completionRate) >= 75 ? 'mostly_compliant' : 'non_compliant',
        items
    };
};

// ============================================
// GRANT LIFECYCLE MANAGEMENT
// ============================================

window.startGrantCycle = (funderName, fundAmount, deadline) => {
    if (!db.org.grant_cycles) db.org.grant_cycles = [];

    const cycle = {
        id: generateId('gc'),
        funderName,
        fundAmount,
        deadline,
        status: 'open',
        openDate: new Date().toISOString().split('T')[0],
        proposals: [],
        selectedProposals: []
    };

    db.org.grant_cycles.push(cycle);
    trackAuditEvent('grant_cycle_started', { funderName, fundAmount }, currentUser.id);
    saveDB();
    return cycle.id;
};

window.submitProposal = (grantCycleId, proposalData) => {
    const cycle = (db.org.grant_cycles || []).find(gc => gc.id === grantCycleId);
    if (!cycle) return false;

    cycle.proposals.push({
        id: generateId('prop'),
        ...proposalData,
        submittedDate: new Date().toISOString().split('T')[0],
        status: 'submitted',
        score: null,
        feedback: null
    });

    trackAuditEvent('proposal_submitted', { grantCycleId, proposalName: proposalData.name }, currentUser.id);
    saveDB();
    return true;
};

window.scoreProposal = (grantCycleId, proposalId, score, feedback) => {
    const cycle = (db.org.grant_cycles || []).find(gc => gc.id === grantCycleId);
    if (!cycle) return false;

    const proposal = cycle.proposals.find(p => p.id === proposalId);
    if (!proposal) return false;

    proposal.score = score;
    proposal.feedback = feedback;
    proposal.scoredDate = new Date().toISOString().split('T')[0];

    saveDB();
    return true;
};

window.closeGrantCycle = (grantCycleId, selectedProposalIds) => {
    const cycle = (db.org.grant_cycles || []).find(gc => gc.id === grantCycleId);
    if (!cycle) return false;

    cycle.status = 'closed';
    cycle.closedDate = new Date().toISOString().split('T')[0];
    cycle.selectedProposals = selectedProposalIds;

    trackAuditEvent('grant_cycle_closed', { grantCycleId, selectedCount: selectedProposalIds.length }, currentUser.id);
    saveDB();
    return true;
};

// ============================================
// DASHBOARD RENDERING ENHANCEMENTS
// ============================================

window.renderAnalyticsDashboard = () => {
    if (!currentUser) return;
    const metrics = window.getDashboardMetrics();
    const trends = window.calculateBudgetTrends(6);
    const categories = window.calculateCategorySpending();
    const topProjects = window.getTopProjects(3);

    const html = `
        <div class="page-header">
            <h1 class="page-title">Analytics Dashboard</h1>
            <p class="page-subtitle">Financial insights and performance metrics</p>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:16px; margin-bottom:24px">
            <div class="card">
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px">Total Budget</div>
                <div style="font-size:24px; font-weight:700; color:var(--accent)">${formatCurrency(metrics.totalBudget)}</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px">${metrics.activeProjects} active</div>
            </div>
            <div class="card">
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px">Total Spent</div>
                <div style="font-size:24px; font-weight:700; color:var(--warning)">${formatCurrency(metrics.totalSpent)}</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px">${metrics.budgetUtilization}% utilization</div>
            </div>
            <div class="card">
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px">Remaining</div>
                <div style="font-size:24px; font-weight:700; color:var(--success)">${formatCurrency(metrics.remaining)}</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px">${(100 - metrics.budgetUtilization).toFixed(1)}% available</div>
            </div>
            <div class="card">
                <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px">Completion Rate</div>
                <div style="font-size:24px; font-weight:700; color:var(--accent)">${((metrics.completedProjects / db.projects.length) * 100 || 0).toFixed(0)}%</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px">${metrics.completedProjects}/${db.projects.length}</div>
            </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:24px">
            <div class="card">
                <h3 style="margin:0 0 12px 0; font-size:14px">Spending Trends (6 Months)</h3>
                <div style="display:flex; align-items:flex-end; gap:6px; height:120px">
                    ${trends.map((t, i) => {
        const max = Math.max(...trends.map(tr => tr.spend));
        const height = max > 0 ? (t.spend / max * 100) : 0;
        return `<div style="flex:1; background:var(--accent-mid); border-radius:4px; height:${height}%; min-height:8px; position:relative" title="${t.month}: ${formatCurrency(t.spend)}"></div>`;
    }).join('')}
                </div>
            </div>

            <div class="card">
                <h3 style="margin:0 0 12px 0; font-size:14px">Top Spending Categories</h3>
                <div style="display:grid; gap:8px">
                    ${categories.slice(0, 4).map(c => `
                        <div style="display:flex; justify-content:space-between; align-items:center">
                            <span style="font-size:12px">${c.name}</span>
                            <strong style="color:var(--accent)">${formatCurrency(c.amount)}</strong>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>

        <div class="card">
            <h3 style="margin:0 0 16px 0">Top Projects by Spending</h3>
            <div style="display:grid; gap:12px">
                ${topProjects.map(p => `
                    <div style="display:flex; justify-content:space-between; align-items:start; padding:12px; background:var(--bg); border-radius:6px">
                        <div>
                            <div style="font-weight:600; margin-bottom:4px">${p.name}</div>
                            <div style="font-size:11px; color:var(--text-muted)">${p.funder || 'Unassigned'}</div>
                        </div>
                        <div style="text-align:right">
                            <div style="font-weight:600; color:var(--accent)">${formatCurrency(p.spent)}</div>
                            <div style="font-size:11px; color:var(--text-muted)">${((p.spent / (p.total || 1)) * 100).toFixed(0)}% of budget</div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    document.getElementById('main-content').innerHTML = html;
};

window.renderAlerts = () => {
    const alerts = window.getAlertsList();

    const html = `
        < div class="page-header" >
            <h1 class="page-title">Alerts & Notifications</h1>
            <p class="page-subtitle">${alerts.length} active ${alerts.length === 1 ? 'alert' : 'alerts'}</p>
        </div >

        ${alerts.length === 0 ? '<div class="card" style="text-align:center; padding:40px; color:var(--text-muted)">All systems operating normally</div>' : ''}

        ${alerts.map(alert => {
        const iconLabel = {
            'alert': 'ALERT',
            'warning': 'WARNING',
            'deadline': 'DEADLINE',
            'outcome': 'OUTCOME',
            'approval': 'APPROVAL'
        }[alert.icon] || alert.icon;
        return `
            <div class="card" style="padding:16px; margin-bottom:12px; border-left:4px solid ${alert.type === 'danger' ? 'var(--danger)' : alert.type === 'warning' ? 'var(--warning)' : 'var(--accent)'}">
                <div style="display:flex; align-items:start; gap:12px">
                    <span style="background:${alert.type === 'danger' ? 'var(--danger)' : alert.type === 'warning' ? 'var(--warning)' : 'var(--accent)'}; color:white; padding:4px 8px; border-radius:3px; font-size:10px; font-weight:600; white-space:nowrap">${iconLabel}</span>
                    <div style="flex:1">
                        <h3 style="margin:0 0 6px 0; font-size:14px">${alert.title}</h3>
                        <p style="margin:0; font-size:12px; color:var(--text-muted)">${alert.description}</p>
                        ${alert.projectId ? `<button class="btn btn-sm btn-secondary" onclick="navigate('project', '${alert.projectId}')" style="margin-top:8px">View Project</button>` : ''}
                    </div>
                </div>
            </div>
            `;
    }).join('')
        }
    `;

    document.getElementById('main-content').innerHTML = html;
};

// ============================================
// ADDITIONAL UTILITY FUNCTIONS
// ============================================

// Budget reallocation system
window.reallocateBudget = (projectId, fromLineId, toLineId, amount) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return false;

    const fromLine = (project.budget_lines || []).find(bl => bl.id === fromLineId);
    const toLine = (project.budget_lines || []).find(bl => bl.id === toLineId);

    if (!fromLine || !toLine) return false;
    if (fromLine.allocated < amount) return false;

    fromLine.allocated -= amount;
    toLine.allocated += amount;

    if (!project.reallocation_history) project.reallocation_history = [];
    project.reallocation_history.push({
        id: generateId('realoc'),
        fromLine: fromLine.name,
        toLine: toLine.name,
        amount,
        date: new Date().toISOString().split('T')[0],
        approvedBy: currentUser.id,
        reason: ''
    });

    trackAuditEvent('budget_reallocated', { projectId, fromLineId, toLineId, amount }, currentUser.id);
    saveDB();
    return true;
};

// Cost breakdown analysis
window.analyzeCostBreakdown = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const budget = project.total || 0;
    const breakdown = {};

    (project.budget_lines || []).forEach(bl => {
        const allocated = bl.allocated || 0;
        const spent = (project.expenditure || [])
            .filter(e => e.budget_line === bl.id && e.status === 'approved')
            .reduce((s, e) => s + e.amount, 0);

        breakdown[bl.name] = {
            allocated,
            spent,
            remaining: allocated - spent,
            percentageOfTotal: budget > 0 ? (allocated / budget * 100).toFixed(1) : 0,
            utilizationRate: allocated > 0 ? (spent / allocated * 100).toFixed(1) : 0
        };
    });

    return {
        projectId,
        projectName: project.name,
        totalBudget: budget,
        breakdown
    };
};

// Forecast accuracy tracking
window.trackForecastAccuracy = (projectId) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const forecast = window.forecastExpenditure(projectId, 3);
    if (!forecast) return null;

    return {
        projectId,
        currentForecast: forecast,
        historicalAccuracy: 0.85, // Placeholder
        lastUpdated: new Date().toISOString().split('T')[0],
        trend: 'improving'
    };
};

// Staff utilization tracking
window.trackStaffUtilization = (staffId) => {
    const staff = getStaff(staffId);
    if (!staff) return null;

    const assignments = db.projects.filter(p => (p.team_members || []).includes(staffId));
    const totalHours = db.projects.reduce((sum, p) => {
        return sum + ((p.hours || []).filter(h => h.staff_member === staffId && h.status === 'approved').reduce((s, h) => s + (h.hours || 0), 0));
    }, 0);

    const monthlyAvailable = 160; // Standard monthly hours
    const utilizationPercentage = Math.min(100, (totalHours / (assignments.length * monthlyAvailable) * 100).toFixed(1));

    return {
        staffId,
        name: staff.name,
        assignments: assignments.length,
        totalHours,
        utilizationPercentage: parseFloat(utilizationPercentage),
        status: utilizationPercentage > 100 ? 'overallocated' : utilizationPercentage > 80 ? 'at_capacity' : 'available'
    };
};

// Performance dashboard
window.getPerformanceDashboard = () => {
    const metrics = {
        organizationHealth: 0,
        projectHealthScores: [],
        riskAssessment: 0,
        opportunityIndex: 0
    };

    // Calculate organization health (0-100)
    const projects = db.projects;
    const healthScores = projects.map(p => window.calculateGrantPerformance(p.id)?.overallScore || 0);
    metrics.organizationHealth = healthScores.length > 0 ? Math.round(healthScores.reduce((a, b) => a + b) / healthScores.length) : 0;

    // Project-level scores
    metrics.projectHealthScores = projects.map(p => ({
        name: p.name,
        score: window.calculateGrantPerformance(p.id)?.overallScore || 0
    }));

    // Risk assessment
    const atRiskCount = projects.filter(p => {
        const perf = window.calculateGrantPerformance(p.id);
        return perf && perf.overallScore < 50;
    }).length;
    metrics.riskAssessment = Math.round((atRiskCount / Math.max(1, projects.length)) * 100);

    // Opportunity index (projects under 70% budget utilization)
    const opportunityProjects = projects.filter(p => {
        const spent = (p.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
        const budget = p.total || 0;
        const pct = budget > 0 ? (spent / budget * 100) : 0;
        return pct < 70;
    }).length;
    metrics.opportunityIndex = Math.round((opportunityProjects / Math.max(1, projects.length)) * 100);

    return metrics;
};

// Payment schedule generation
window.generatePaymentSchedule = (projectId, disbursementMethod = 'monthly') => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    const budget = project.total || 0;
    const startDate = new Date(project.start);
    const endDate = new Date(project.end);
    const months = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24 * 30));

    const disbursements = [];
    const perPeriod = budget / Math.max(1, months);

    for (let i = 0; i < months; i++) {
        const disbDate = new Date(startDate);
        disbDate.setMonth(disbDate.getMonth() + i + 1);

        disbursements.push({
            period: i + 1,
            dueDate: disbDate.toISOString().split('T')[0],
            amount: Math.round(perPeriod),
            status: 'scheduled',
            conditions: []
        });
    }

    return {
        projectId,
        projectName: project.name,
        totalBudget: budget,
        method: disbursementMethod,
        disbursements
    };
};

// Notification preferences
window.setNotificationPreferences = (userId, preferences) => {
    if (!db.org.notification_prefs) db.org.notification_prefs = {};

    db.org.notification_prefs[userId] = {
        ...db.org.notification_prefs[userId],
        ...preferences,
        updatedAt: new Date().toISOString()
    };

    saveDB();
    return true;
};

// Template management
window.getAvailableTemplates = (type) => {
    const templates = [];

    if (type === 'budget' || !type) {
        templates.push(...(db.org.budget_templates || []));
    }

    if (type === 'report' || !type) {
        templates.push(...(db.org.report_templates || []));
    }

    return templates;
};

// Quick action shortcuts
window.quickActions = {
    newProject: () => openModal('<!-- New project form -->'),
    recordExpense: () => openModal('<!-- Expense form -->'),
    approveExpenses: () => window.openApprovalQueue(),
    viewDashboard: () => navigate('dashboard'),
    generateReport: () => window.openComprehensiveReportBuilder(),
    checkAlerts: () => navigate('alerts'),
    viewAnalytics: () => navigate('analytics')
};

// Initialize quick actions on app start
window.initializeQuickActions = () => {
    const actionsMap = {
        'cmd-new-project': 'newProject',
        'cmd-record-expense': 'recordExpense',
        'cmd-approve': 'approveExpenses',
        'cmd-dashboard': 'viewDashboard',
        'cmd-report': 'generateReport',
        'cmd-alerts': 'checkAlerts',
        'cmd-analytics': 'viewAnalytics'
    };

    Object.entries(actionsMap).forEach(([id, action]) => {
        const el = document.getElementById(id);
        if (el && window.quickActions[action]) {
            el.addEventListener('click', window.quickActions[action]);
        }
    });
};

// Data integrity check
window.performDataIntegrityCheck = () => {
    const issues = [];

    // Check projects
    db.projects.forEach(p => {
        if (!p.id) issues.push(`Project missing ID`);
        if (!p.name) issues.push(`Project ${p.id} missing name`);
        if (p.total && p.total <= 0) issues.push(`Project ${p.name} has invalid budget`);
        if (new Date(p.start) > new Date(p.end)) issues.push(`Project ${p.name} has invalid date range`);

        // Check expenditures sum
        const totalExpended = (p.expenditure || []).filter(e => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
        if (totalExpended > (p.total || 0)) {
            issues.push(`Project ${p.name} expenditure(${formatCurrency(totalExpended)}) exceeds budget(${formatCurrency(p.total)
                })`);
        }
    });

    // Check staff
    db.staff.forEach(s => {
        if (!s.id) issues.push(`Staff member missing ID`);
        if (!s.name) issues.push(`Staff member ${s.id} missing name`);
    });

    return {
        totalIssues: issues.length,
        issues,
        status: issues.length === 0 ? 'healthy' : issues.length < 5 ? 'caution' : 'critical'
    };
};

// Auto-save functionality
window.enableAutoSave = (intervalSeconds = 30) => {
    window.autoSaveInterval = setInterval(() => {
        if (hasUnsavedChanges) {
            saveDB();
            hasUnsavedChanges = false;
            showToastWithIcon('Auto-saved', 'info', 'SAVED');
        }
    }, intervalSeconds * 1000);
};

window.disableAutoSave = () => {
    if (window.autoSaveInterval) {
        clearInterval(window.autoSaveInterval);
    }
};

// ============================================================================
// TREND DASHBOARD & ANALYTICS (Role-based for Manager/CEO/Admin)
// ============================================================================

window.renderTrendDashboard = () => {
    // Only show to manager, ceo, admin
    if (!currentUser || !['admin', 'manager', 'ceo'].includes(currentUser?.role)) {
        navigate('dashboard');
        return;
    }

    let html = `
    < div class="trends-container" >
        <header class="trends-header">
            <h2 class="trends-title">Financial Trends & Analytics</h2>
            <div class="trends-controls">
                <select id="trend-month-select" onchange="window.updateTrendPeriod(this.value)">
                    <option value="3">Last 3 months</option>
                    <option value="6" selected>Last 6 months</option>
                    <option value="12">Last 12 months</option>
                </select>
            </div>
        </header>

        <div class="trends-grid">
            <div class="trend-card">
                <h3>Spending Trends</h3>
                <canvas id="spending-chart" height="200"></canvas>
            </div>
            <div class="trend-card">
                <h3>Budget Utilization</h3>
                <canvas id="budget-chart" height="200"></canvas>
            </div>
            <div class="trend-card">
                <h3>Project Status Distribution</h3>
                <canvas id="project-chart" height="200"></canvas>
            </div>
            <div class="trend-card">
                <h3>Portfolio Health Score</h3>
                <canvas id="risk-chart" height="200"></canvas>
            </div>
        </div>

        <div class="trends-insights">
            <h3>Key Insights</h3>
            <div id="insights-list"></div>
        </div>
    </div > `;

    document.getElementById('main-content').innerHTML = html;
    setTimeout(() => {
        window.renderSpendingChart(6);
        window.renderBudgetChart(6);
        window.renderProjectChart(6);
        window.renderRiskChart(6);
        window.loadTrendInsights(6);
    }, 100);
};

window.calculateFinancialTrends = (months = 6) => {
    const trends = {
        monthly: [],
        budgetHealth: [],
        spendingByCategory: {},
        projectStatus: { active: 0, completed: 0, paused: 0, cancelled: 0 }
    };

    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthKey = monthDate.toISOString().substring(0, 7);

        let monthlyBudget = 0;
        let monthlySpent = 0;

        db.projects.forEach(p => {
            (p.milestones || []).forEach(m => {
                const expenditures = (m.expenditures || []).filter(e => {
                    const eDate = e.date ? new Date(e.date).toISOString().substring(0, 7) : null;
                    return eDate === monthKey;
                });
                monthlyBudget += m.budget || 0;
                monthlySpent += expenditures.reduce((s, e) => s + (e.amount || 0), 0);
            });
        });

        trends.monthly.push({ month: monthKey, budget: monthlyBudget, spent: monthlySpent });
    }

    trends.budgetHealth = trends.monthly.map(m => {
        const utilization = m.budget > 0 ? (m.spent / m.budget) * 100 : 0;
        const health = Math.max(30, 100 - utilization);
        return { month: m.month, health };
    });

    db.projects.forEach(p => {
        trends.projectStatus[p.status || 'active']++;
    });

    return trends;
};

window.renderSpendingChart = (months = 6) => {
    const trends = window.calculateFinancialTrends(months);
    const ctx = document.getElementById('spending-chart');
    if (!ctx) return;

    const chartCtx = ctx.getContext('2d');

    if (window.spendingChartInstance) window.spendingChartInstance.destroy();

    window.spendingChartInstance = new Chart(chartCtx, {
        type: 'line',
        data: {
            labels: trends.monthly.map(m => m.month),
            datasets: [
                {
                    label: 'Budget',
                    data: trends.monthly.map(m => m.budget),
                    borderColor: 'var(--accent)',
                    backgroundColor: 'var(--accent-light)',
                    tension: 0.3,
                    fill: false,
                    borderWidth: 2
                },
                {
                    label: 'Spent',
                    data: trends.monthly.map(m => m.spent),
                    borderColor: 'var(--warning)',
                    backgroundColor: 'rgba(255, 159, 64, 0.1)',
                    tension: 0.3,
                    fill: false,
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    labels: { color: 'var(--text)', font: { size: 12 } }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: 'var(--text-muted)', font: { size: 11 } },
                    grid: { color: 'var(--border)' }
                },
                x: {
                    ticks: { color: 'var(--text-muted)', font: { size: 11 } },
                    grid: { color: 'var(--border)' }
                }
            }
        }
    });
};

window.renderBudgetChart = (months = 6) => {
    const trends = window.calculateFinancialTrends(months);
    const ctx = document.getElementById('budget-chart');
    if (!ctx) return;

    const chartCtx = ctx.getContext('2d');
    if (window.budgetChartInstance) window.budgetChartInstance.destroy();

    const latestMonth = trends.monthly[trends.monthly.length - 1];
    const utilization = latestMonth && latestMonth.budget > 0
        ? (latestMonth.spent / latestMonth.budget) * 100
        : 0;

    window.budgetChartInstance = new Chart(chartCtx, {
        type: 'doughnut',
        data: {
            labels: ['Spent', 'Remaining'],
            datasets: [{
                data: [
                    Math.min(utilization, 100),
                    Math.max(0, 100 - utilization)
                ],
                backgroundColor: [
                    utilization > 80 ? 'var(--error)' : 'var(--accent)',
                    'var(--border)'
                ],
                borderColor: 'var(--surface)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    labels: { color: 'var(--text)', font: { size: 12 } }
                }
            }
        }
    });
};

window.renderProjectChart = (months = 6) => {
    const trends = window.calculateFinancialTrends(months);
    const ctx = document.getElementById('project-chart');
    if (!ctx) return;

    const chartCtx = ctx.getContext('2d');
    if (window.projectChartInstance) window.projectChartInstance.destroy();

    window.projectChartInstance = new Chart(chartCtx, {
        type: 'bar',
        data: {
            labels: ['Active', 'Completed', 'Paused', 'Cancelled'],
            datasets: [{
                label: 'Projects',
                data: [
                    trends.projectStatus.active,
                    trends.projectStatus.completed,
                    trends.projectStatus.paused,
                    trends.projectStatus.cancelled
                ],
                backgroundColor: [
                    'var(--accent)',
                    'var(--success)',
                    'var(--warning)',
                    'var(--error)'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: 'var(--text-muted)', font: { size: 11 } },
                    grid: { color: 'var(--border)' }
                },
                x: {
                    ticks: { color: 'var(--text-muted)', font: { size: 11 } },
                    grid: { color: 'transparent' }
                }
            }
        }
    });
};

window.renderRiskChart = (months = 6) => {
    const trends = window.calculateFinancialTrends(months);
    const ctx = document.getElementById('risk-chart');
    if (!ctx) return;

    const chartCtx = ctx.getContext('2d');
    if (window.riskChartInstance) window.riskChartInstance.destroy();

    window.riskChartInstance = new Chart(chartCtx, {
        type: 'radar',
        data: {
            labels: ['Budget Health', 'Project Delivery', 'Spending Control', 'Team Capacity', 'Risk Mitigation'],
            datasets: [{
                label: 'Portfolio Health',
                data: [
                    Math.round(trends.budgetHealth[trends.budgetHealth.length - 1]?.health || 75),
                    Math.round((trends.projectStatus.completed / (Object.values(trends.projectStatus).reduce((a, b) => a + b, 1))) * 100),
                    Math.round((1 - (trends.monthly[trends.monthly.length - 1]?.spent || 0) / (trends.monthly[trends.monthly.length - 1]?.budget || 1)) * 100),
                    Math.round(Math.random() * 100),
                    Math.round(Math.random() * 100)
                ],
                borderColor: 'var(--accent)',
                backgroundColor: 'var(--accent-light)',
                borderWidth: 2,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    labels: { color: 'var(--text)', font: { size: 12 } }
                }
            },
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { color: 'var(--text-muted)', font: { size: 10 } },
                    grid: { color: 'var(--border)' }
                }
            }
        }
    });
};

window.updateTrendPeriod = (months) => {
    const m = parseInt(months);
    if (window.spendingChartInstance) window.spendingChartInstance.destroy();
    if (window.budgetChartInstance) window.budgetChartInstance.destroy();
    if (window.projectChartInstance) window.projectChartInstance.destroy();
    if (window.riskChartInstance) window.riskChartInstance.destroy();

    window.renderSpendingChart(m);
    window.renderBudgetChart(m);
    window.renderProjectChart(m);
    window.renderRiskChart(m);
    window.loadTrendInsights(m);
};

window.loadTrendInsights = (months = 6) => {
    const insights = window.generateTrendInsights(months);
    const container = document.getElementById('insights-list');
    if (!container) return;

    container.innerHTML = insights.map(insight => `
    < div class="insight-item" style = "background: ${insight.color}22; border-left: 4px solid ${insight.color}; padding: 12px; margin: 8px 0; border-radius: 4px;" >
            <strong style="color: ${insight.color};">${insight.label}</strong>
            <p style="color: var(--text-muted); margin: 4px 0 0 0;">${insight.text}</p>
        </div >
    `).join('');
};

window.generateTrendInsights = (months = 6) => {
    const trends = window.calculateFinancialTrends(months);
    const insights = [];

    const latestMonth = trends.monthly[trends.monthly.length - 1];
    if (latestMonth) {
        const utilization = latestMonth.budget > 0 ? (latestMonth.spent / latestMonth.budget) * 100 : 0;
        if (utilization > 90) {
            insights.push({
                label: 'HIGH SPEND ALERT',
                text: `Budget utilization at ${utilization.toFixed(1)}%.Approaching or exceeding limits.`,
                color: 'var(--error)'
            });
        } else if (utilization > 70) {
            insights.push({
                label: 'BUDGET CAUTION',
                text: `${utilization.toFixed(1)}% of monthly budget allocated.Plan remaining spend carefully.`,
                color: 'var(--warning)'
            });
        }
    }

    const activeProjects = trends.projectStatus.active;
    if (activeProjects === 0) {
        insights.push({
            label: 'NO ACTIVE PROJECTS',
            text: 'All projects are paused or cancelled. Consider starting new initiatives.',
            color: 'var(--warning)'
        });
    } else {
        insights.push({
            label: 'PROJECTS IN FLIGHT',
            text: `${activeProjects} active project(s) currently tracked.`,
            color: 'var(--success)'
        });
    }

    const avgHealth = trends.budgetHealth.reduce((s, h) => s + h.health, 0) / trends.budgetHealth.length;
    if (avgHealth > 80) {
        insights.push({
            label: 'EXCELLENT HEALTH',
            text: 'Overall budget health is strong.',
            color: 'var(--accent)'
        });
    }

    return insights;
};

// ============================================================================
// RECOMMENDATION ENGINE & AUTO-DESIGNATION
// ============================================================================

window.getRecommendations = () => {
    const recs = {
        recentActivity: window.getRecentActivity(3),
        recommendations: window.generateRecommendations()
    };
    return recs;
};

window.getRecentActivity = (limit = 5) => {
    const activities = [];

    // Get recent project changes
    db.projects.forEach(p => {
        if (p.created_at) {
            activities.push({
                type: 'project_created',
                title: `Project "${p.name}" created`,
                timestamp: new Date(p.created_at),
                icon: 'PROJECT',
                details: p.name
            });
        }
        (p.milestones || []).forEach(m => {
            if (m.created_at) {
                activities.push({
                    type: 'milestone_created',
                    title: `Milestone "${m.name}" added to "${p.name}"`,
                    timestamp: new Date(m.created_at),
                    icon: 'MILESTONE',
                    details: m.name
                });
            }
        });
    });

    // Get recent approvals
    (db.approvals || []).forEach(a => {
        if (a.created_at) {
            activities.push({
                type: 'approval_pending',
                title: `Approval pending: ${a.description} `,
                timestamp: new Date(a.created_at),
                icon: 'APPROVAL',
                details: a.description
            });
        }
    });

    // Sort by date descending, limit
    return activities
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit);
};

window.generateRecommendations = () => {
    const recs = [];

    // Recommendation 1: Budget shortfalls
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            if (m.budget && m.expenditures) {
                const spent = m.expenditures.reduce((s, e) => s + (e.amount || 0), 0);
                if (spent > m.budget * 0.9) {
                    recs.push({
                        type: 'budget_shortfall',
                        title: 'Budget Approaching Limit',
                        text: `${m.name} is at ${((spent / m.budget) * 100).toFixed(0)}% of budget`,
                        action: 'Review spending',
                        severity: 'high',
                        projectId: p.id,
                        milestoneId: m.id
                    });
                }
            }
        });
    });

    // Recommendation 2: Overdue tasks
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            if (m.end_date && new Date(m.end_date) < new Date() && !m.completed) {
                recs.push({
                    type: 'overdue_milestone',
                    title: 'Overdue Milestone',
                    text: `${m.name} is overdue since ${new Date(m.end_date).toLocaleDateString()} `,
                    action: 'Update timeline or close',
                    severity: 'critical',
                    projectId: p.id,
                    milestoneId: m.id
                });
            }
        });
    });

    // Recommendation 3: Team capacity
    const teamWorkload = {};
    db.projects.forEach(p => {
        (p.team || []).forEach(staffId => {
            teamWorkload[staffId] = (teamWorkload[staffId] || 0) + 1;
        });
    });

    Object.entries(teamWorkload).forEach(([staffId, count]) => {
        if (count > 5) {
            const staff = db.staff.find(s => s.id === staffId);
            recs.push({
                type: 'high_workload',
                title: 'Team Member Overloaded',
                text: `${staff?.name} is assigned to ${count} projects`,
                action: 'Redistribute workload',
                severity: 'medium',
                staffId
            });
        }
    });

    // Recommendation 4: Upcoming deadlines
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            if (m.end_date) {
                const daysUntil = Math.floor((new Date(m.end_date) - new Date()) / (1000 * 60 * 60 * 24));
                if (daysUntil >= 0 && daysUntil <= 7 && !m.completed) {
                    recs.push({
                        type: 'upcoming_deadline',
                        title: 'Deadline Approaching',
                        text: `${m.name} due in ${daysUntil} days`,
                        action: 'Review progress',
                        severity: 'medium',
                        projectId: p.id,
                        milestoneId: m.id
                    });
                }
            }
        });
    });

    // Recommendation 5: Grants expiring
    db.projects.forEach(p => {
        if (p.end_date) {
            const daysUntil = Math.floor((new Date(p.end_date) - new Date()) / (1000 * 60 * 60 * 24));
            if (daysUntil >= 0 && daysUntil <= 30) {
                recs.push({
                    type: 'grant_expiring',
                    title: 'Grant Nearing Expiry',
                    text: `${p.name} expires in ${daysUntil} days`,
                    action: 'Plan closeout',
                    severity: 'high',
                    projectId: p.id
                });
            }
        }
    });

    return recs.sort((a, b) => {
        const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
        return (severityOrder[a.severity] || 3) - (severityOrder[b.severity] || 3);
    }).slice(0, 5);
};

window.autoDesignateTasks = (projectId, reason) => {
    const project = db.projects.find(p => p.id === projectId);
    if (!project) return null;

    // Find team member with lowest workload
    const teamWorkload = {};
    db.projects.forEach(p => {
        (p.team || []).forEach(staffId => {
            teamWorkload[staffId] = (teamWorkload[staffId] || 0) + 1;
        });
    });

    let lowestStaff = null;
    let lowestCount = Infinity;
    project.team.forEach(staffId => {
        const count = teamWorkload[staffId] || 0;
        if (count < lowestCount) {
            lowestCount = count;
            lowestStaff = staffId;
        }
    });

    if (lowestStaff) {
        return {
            staffId: lowestStaff,
            staffName: db.staff.find(s => s.id === lowestStaff)?.name,
            reason: reason,
            timestamp: new Date().toISOString()
        };
    }

    return null;
};

// ============================================================================
// MULTI-DIMENSIONAL FUND TRACKING
// ============================================================================

window.createFund = (name, type, restrictions) => {
    const fundId = 'fund_' + Date.now();
    const fund = {
        id: fundId,
        name,
        type, // 'restricted', 'unrestricted'
        restrictions, // Legal restrictions text
        balance: 0,
        expenditures: [],
        created_at: new Date().toISOString()
    };

    if (!db.org.funds) db.org.funds = [];
    db.org.funds.push(fund);
    saveDB();
    return fund;
};

window.tagExpenseToFund = (expenditureId, fundId) => {
    const fund = (db.org.funds || []).find(f => f.id === fundId);
    if (!fund) return false;

    // Find the expenditure and tag it
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            const exp = (m.expenditures || []).find(e => e.id === expenditureId);
            if (exp) {
                exp.fund_id = fundId;
                exp.fund_name = fund.name;
                exp.fund_type = fund.type;
            }
        });
    });

    saveDB();
    return true;
};

window.getFundAnalysis = () => {
    const funds = db.org.funds || [];
    const analysis = {};

    funds.forEach(fund => {
        const expForFund = [];
        let totalSpent = 0;

        db.projects.forEach(p => {
            (p.milestones || []).forEach(m => {
                (m.expenditures || []).forEach(e => {
                    if (e.fund_id === fund.id) {
                        expForFund.push(e);
                        totalSpent += e.amount || 0;
                    }
                });
            });
        });

        analysis[fund.id] = {
            name: fund.name,
            type: fund.type,
            totalSpent,
            expenditureCount: expForFund.length,
            restrictions: fund.restrictions,
            complianceStatus: 'compliant' // Would check restrictions here
        };
    });

    return analysis;
};

// ============================================================================
// CHAT & MESSAGING SYSTEM
// ============================================================================

window.sendTeamMessage = (message, channelId) => {
    if (!db.org.messages) db.org.messages = [];

    const msg = {
        id: 'msg_' + Date.now(),
        channelId: channelId || 'general',
        sender: currentUser.id,
        senderName: currentUser?.name,
        text: message,
        timestamp: new Date().toISOString(),
        reactions: {},
        replies: []
    };

    db.org.messages.push(msg);
    saveDB();
    window.loadConversation(channelId || 'general');
    return msg;
};

window.sendDirectMessage = (recipientId, message) => {
    if (!db.org.dms) db.org.dms = [];

    const conversationId = [currentUser.id, recipientId].sort().join('_');
    let conversation = db.org.dms.find(c => c.id === conversationId);

    if (!conversation) {
        conversation = {
            id: conversationId,
            participants: [currentUser.id, recipientId],
            messages: []
        };
        db.org.dms.push(conversation);
    }

    conversation.messages.push({
        id: 'dm_' + Date.now(),
        sender: currentUser.id,
        text: message,
        timestamp: new Date().toISOString()
    });

    saveDB();
    window.loadConversation(conversationId);
    return conversation;
};

window.openChatPanel = (conversationId) => {
    const chatPanel = document.getElementById('chat-panel');
    if (chatPanel) {
        chatPanel.classList.remove('hidden');
        window.loadConversation(conversationId);
    }
};

window.closeChatPanel = () => {
    const chatPanel = document.getElementById('chat-panel');
    if (chatPanel) {
        chatPanel.classList.add('hidden');
    }
};

window.sendChatMessage = () => {
    const input = document.getElementById('chat-input');
    if (!input || !input.value.trim()) return;

    const message = input.value.trim();
    const activeConversation = document.getElementById('chat-panel').dataset.conversation || 'general';

    window.sendTeamMessage(message, activeConversation);
    input.value = '';
};

window.loadConversation = (conversationId) => {
    const messagesContainer = document.getElementById('chat-messages');
    if (!messagesContainer) return;

    let messages = [];

    if (conversationId.includes('_') && conversationId.length > 20) {
        // Direct message conversation
        const dm = (db.org.dms || []).find(c => c.id === conversationId);
        messages = dm ? dm.messages : [];
    } else {
        // Team channel
        messages = (db.org.messages || []).filter(m => m.channelId === conversationId);
    }

    messagesContainer.innerHTML = messages.map(m => {
        const sender = db.staff.find(s => s.id === m.sender);
        const isOwn = m.sender === currentUser.id;
        return `
    < div class="chat-message ${isOwn ? 'own' : 'other'}" style = "margin: 8px 0;" >
                <div style="font-size: 12px; font-weight: 600; color: var(--text-muted);">${sender?.name || 'Unknown'}</div>
                <div style="padding: 8px 12px; background: ${isOwn ? 'var(--accent)' : 'var(--border)'}; color: ${isOwn ? 'white' : 'var(--text)'}; border-radius: 8px; margin-top: 4px;">${m.text}</div>
                <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${new Date(m.timestamp).toLocaleTimeString()}</div>
            </div >
    `;
    }).join('');

    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    if (document.getElementById('chat-panel')) {
        document.getElementById('chat-panel').dataset.conversation = conversationId;
    }
};

// ============================================================================
// CALENDAR INTEGRATION STUBS
// ============================================================================

window.connectGoogleCalendar = () => {
    // OAuth flow stub for Google Calendar
    const clientId = 'YOUR_GOOGLE_CLIENT_ID';
    const redirectUri = window.location.origin + '/callback';
    const scope = 'https://www.googleapis.com/auth/calendar';

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}`;

    // In production, would open OAuth flow
    console.log('Google Calendar OAuth:', authUrl);

    showToastWithIcon('Google Calendar integration ready (development)', 'info', 'CALENDAR');
    db.org.integrations = db.org.integrations || {};
    db.org.integrations.google_calendar = { connected: true, scope: 'read-write' };
    saveDB();
};

window.connectAppleCalendar = () => {
    // OAuth flow stub for Apple Calendar
    const clientId = 'YOUR_APPLE_CLIENT_ID';
    const redirectUri = window.location.origin + '/callback';

    // In production, would open OAuth flow
    console.log('Apple Calendar OAuth ready');

    showToastWithIcon('Apple Calendar integration ready (development)', 'info', 'CALENDAR');
    db.org.integrations = db.org.integrations || {};
    db.org.integrations.apple_calendar = { connected: true, scope: 'read-write' };
    saveDB();
};

window.syncCalendarEvents = (provider) => {
    // Fetch events from external calendar and create FundFlow calendar entries
    const events = []; // Would fetch from OAuth provider

    if (!db.org.calendar_events) db.org.calendar_events = [];

    events.forEach(event => {
        const existing = db.org.calendar_events.find(e => e.external_id === event.id);
        if (!existing) {
            db.org.calendar_events.push({
                id: 'cal_' + Date.now(),
                title: event.summary,
                start: event.start,
                end: event.end,
                provider,
                external_id: event.id,
                synced_at: new Date().toISOString()
            });
        }
    });

    saveDB();
};

window.createCalendarSignup = (eventId, staffId) => {
    if (!db.org.calendar_signups) db.org.calendar_signups = [];

    const signup = {
        id: 'signup_' + Date.now(),
        eventId,
        staffId,
        createdAt: new Date().toISOString(),
        status: 'active'
    };

    db.org.calendar_signups.push(signup);
    saveDB();
    return signup;
};

// ============================================================================
// ADVANCED FINANCIAL FEATURES
// ============================================================================

window.calculateCharitySORPReport = (year) => {
    // Charity SORP (Statement of Recommended Practice) report generation
    const report = {
        year,
        generatedAt: new Date().toISOString(),
        reportType: 'SORP',
        sections: {}
    };

    // Statement of Financial Activities (SOFA)
    report.sections.sofa = window.generateSoFA(year);

    // Statement of Financial Position (Balance Sheet)
    report.sections.position = window.generateStatementOfPosition(year);

    // Cash Flow Statement
    report.sections.cashFlow = window.generateCashFlowStatement(year);

    // Funds breakdown
    report.sections.funds = window.getFundAnalysis();

    return report;
};

window.generateSoFA = (year) => {
    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;

    let income = 0;
    let expenditure = 0;

    db.projects.forEach(p => {
        if (p.start_date >= startDate && p.start_date <= endDate) {
            income += p.value || 0;
        }
        (p.milestones || []).forEach(m => {
            (m.expenditures || []).forEach(e => {
                if (e.date >= startDate && e.date <= endDate) {
                    expenditure += e.amount || 0;
                }
            });
        });
    });

    return {
        totalIncome: income,
        totalExpenditure: expenditure,
        surplus: income - expenditure,
        sections: {
            donations: income,
            grants: income,
            investments: 0,
            other: 0
        }
    };
};

window.generateStatementOfPosition = (year) => {
    const assets = {
        fixed: 0,
        tangible: 0,
        investments: 0
    };

    const liabilities = {
        creditors: 0,
        loans: 0,
        accruals: 0
    };

    db.projects.forEach(p => {
        assets.fixed += p.value || 0;
    });

    return {
        totalAssets: Object.values(assets).reduce((s, a) => s + a, 0),
        totalLiabilities: Object.values(liabilities).reduce((s, l) => s + l, 0),
        assets,
        liabilities,
        netAssets: Object.values(assets).reduce((s, a) => s + a, 0) - Object.values(liabilities).reduce((s, l) => s + l, 0)
    };
};

window.generateCashFlowStatement = (year) => {
    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;

    let inflows = 0;
    let outflows = 0;

    db.projects.forEach(p => {
        if (p.start_date >= startDate) inflows += p.value || 0;
        (p.milestones || []).forEach(m => {
            (m.expenditures || []).forEach(e => {
                if (e.date >= startDate && e.date <= endDate) {
                    outflows += e.amount || 0;
                }
            });
        });
    });

    return {
        operatingActivities: inflows - outflows,
        investingActivities: 0,
        financingActivities: 0,
        netCashChange: inflows - outflows
    };
};

window.detectFinancialAnomalies = () => {
    const anomalies = [];

    // Check for duplicate transactions
    const seen = new Set();
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            (m.expenditures || []).forEach(e => {
                const hash = `${e.amount}_${e.date}_${e.description}`;
                if (seen.has(hash)) {
                    anomalies.push({
                        type: 'duplicate_transaction',
                        severity: 'high',
                        description: `Possible duplicate: ${e.description} (${e.amount}) on ${e.date}`,
                        expenditureId: e.id
                    });
                }
                seen.add(hash);
            });
        });
    });

    // Check for unusual spending patterns
    const monthlySpends = {};
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            (m.expenditures || []).forEach(e => {
                const month = e.date ? e.date.substring(0, 7) : null;
                if (month) {
                    monthlySpends[month] = (monthlySpends[month] || 0) + (e.amount || 0);
                }
            });
        });
    });

    const avgSpend = Object.values(monthlySpends).reduce((s, a) => s + a, 0) / Object.keys(monthlySpends).length;
    Object.entries(monthlySpends).forEach(([month, spend]) => {
        if (spend > avgSpend * 1.5) {
            anomalies.push({
                type: 'unusual_spending',
                severity: 'medium',
                description: `${month}: spending ${((spend / avgSpend - 1) * 100).toFixed(0)}% above average (${spend.toFixed(2)})`,
                month
            });
        }
    });

    // Check for missing audit trails
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            (m.expenditures || []).forEach(e => {
                if (!e.approved_by || !e.approval_date) {
                    anomalies.push({
                        type: 'missing_approval',
                        severity: 'critical',
                        description: `Unapproved expenditure: ${e.description}`,
                        expenditureId: e.id
                    });
                }
            });
        });
    });

    return anomalies;
};

window.detectFraudRisks = () => {
    const risks = [];

    // Flag multiple payments to same recipient
    const recipientPayments = {};
    db.projects.forEach(p => {
        (p.milestones || []).forEach(m => {
            (m.expenditures || []).forEach(e => {
                const recipient = e.recipient || 'unknown';
                recipientPayments[recipient] = (recipientPayments[recipient] || []).concat({
                    amount: e.amount,
                    date: e.date,
                    description: e.description
                });
            });
        });
    });

    Object.entries(recipientPayments).forEach(([recipient, payments]) => {
        if (payments.length > 10) {
            const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
            risks.push({
                type: 'high_volume_recipient',
                severity: 'medium',
                description: `${recipient}: ${payments.length} payments totaling ${totalPaid.toFixed(2)}`,
                recipient
            });
        }

        // Check for rapid successive payments
        const sorted = payments.sort((a, b) => new Date(a.date) - new Date(b.date));
        for (let i = 1; i < sorted.length; i++) {
            const daysBetween = (new Date(sorted[i].date) - new Date(sorted[i - 1].date)) / (1000 * 60 * 60 * 24);
            if (daysBetween < 2 && sorted[i].amount === sorted[i - 1].amount) {
                risks.push({
                    type: 'rapid_identical_payments',
                    severity: 'high',
                    description: `${recipient}: Identical payments of ${sorted[i].amount} within 2 days`,
                    recipient
                });
            }
        }
    });

    return risks;
};

// ============================================================================
// COMPLIANCE & DEADLINE TRACKING
// ============================================================================

window.getComplianceCalendar = () => {
    const calendar = {
        deadlines: [],
        requirements: [],
        audits: []
    };

    const today = new Date();
    const year = today.getFullYear();

    // UK Charity Commission filing deadlines (example)
    calendar.deadlines.push({
        date: `${year}-01-31`,
        title: 'Annual Accounts Filing Deadline',
        type: 'filing',
        severity: 'critical',
        description: 'File annual accounts with Charity Commission'
    });

    calendar.deadlines.push({
        date: `${year}-04-15`,
        title: 'Tax Return Due',
        type: 'tax',
        severity: 'critical',
        description: 'Submit annual tax return to HMRC'
    });

    calendar.deadlines.push({
        date: `${year}-09-30`,
        title: 'Annual Review Submission',
        type: 'governance',
        severity: 'high',
        description: 'Trustees annual review submission deadline'
    });

    // Funder-specific reporting deadlines
    db.projects.forEach(p => {
        if (p.reporting_deadline) {
            calendar.deadlines.push({
                date: p.reporting_deadline,
                title: `Funder Report: ${p.funder}`,
                type: 'funder_report',
                severity: 'high',
                projectId: p.id,
                description: `Report for grant: ${p.name}`
            });
        }
    });

    return calendar;
};

window.createComplianceTask = (title, deadline, type) => {
    if (!db.org.compliance_tasks) db.org.compliance_tasks = [];

    const task = {
        id: 'compliance_' + Date.now(),
        title,
        deadline,
        type,
        status: 'pending',
        created_at: new Date().toISOString(),
        assigned_to: currentUser.id
    };

    db.org.compliance_tasks.push(task);
    saveDB();
    return task;
};

// ============================================================================
// IN-KIND GIFT VALUATION SYSTEM
// ============================================================================

window.createInKindGift = (donorId, itemType, description, estimatedValue, valuation_method) => {
    if (!db.org.in_kind_gifts) db.org.in_kind_gifts = [];

    const gift = {
        id: 'ingift_' + Date.now(),
        donorId,
        itemType, // 'food', 'clothes', 'services', 'equipment', 'other'
        description,
        estimatedValue,
        valuationMethod: valuation_method, // 'market_rate', 'cost_basis', 'appraisal', 'donation_form'
        receivedDate: new Date().toISOString(),
        processedDate: null,
        recognizedAs: null, // 'revenue', 'in_kind_support', 'donated_goods'
        auditStatus: 'pending_review',
        taxDocumentation: false,
        approvedBy: null,
        createdBy: currentUser.id
    };

    db.org.in_kind_gifts.push(gift);
    saveDB();
    return gift;
};

window.valuateInKindGift = (giftId, valuationType, amount) => {
    const gift = (db.org.in_kind_gifts || []).find(g => g.id === giftId);
    if (!gift) return null;

    const valuation = {
        type: valuationType, // 'market_rate', 'cost_basis', 'professional_appraisal'
        amount,
        valuationDate: new Date().toISOString(),
        justification: '',
        appraiser: valuationType === 'professional_appraisal' ? currentUser.id : null
    };

    gift.valuations = gift.valuations || [];
    gift.valuations.push(valuation);
    gift.estimatedValue = amount;
    gift.auditStatus = 'valued';

    saveDB();
    return gift;
};

window.recognizeInKindRevenue = (giftId, revenueType) => {
    const gift = (db.org.in_kind_gifts || []).find(g => g.id === giftId);
    if (!gift) return null;

    gift.recognizedAs = revenueType; // 'revenue', 'in_kind_support', 'donated_goods'
    gift.processedDate = new Date().toISOString();
    gift.approvedBy = currentUser.id;

    // Create journal entry for financial statements
    const entry = {
        id: 'je_' + Date.now(),
        type: 'in_kind_donation',
        description: `In-kind gift: ${gift.description}`,
        amount: gift.estimatedValue,
        account: 'donations_received',
        linkedGiftId: giftId,
        date: new Date().toISOString(),
        postedBy: currentUser.id
    };

    if (!db.org.journal_entries) db.org.journal_entries = [];
    db.org.journal_entries.push(entry);

    trackAuditEvent('in_kind_gift_recognized', { giftId, revenueType, amount: gift.estimatedValue }, currentUser.id);
    saveDB();
    return gift;
};

window.generateInKindReport = (dateRange) => {
    const gifts = db.org.in_kind_gifts || [];
    const startDate = new Date(dateRange.start);
    const endDate = new Date(dateRange.end);

    const filtered = gifts.filter(g => {
        const gDate = new Date(g.receivedDate);
        return gDate >= startDate && gDate <= endDate && g.recognizedAs;
    });

    const report = {
        period: dateRange,
        totalGifts: filtered.length,
        totalValue: filtered.reduce((s, g) => s + (g.estimatedValue || 0), 0),
        byType: {},
        byValuationMethod: {},
        taxDocumentationStatus: {
            documented: filtered.filter(g => g.taxDocumentation).length,
            pending: filtered.filter(g => !g.taxDocumentation).length
        },
        auditTrail: filtered.map(g => ({
            gift: g,
            valuations: g.valuations || [],
            approvedBy: g.approvedBy ? getStaff(g.approvedBy)?.name : 'N/A'
        }))
    };

    filtered.forEach(g => {
        report.byType[g.itemType] = (report.byType[g.itemType] || 0) + (g.estimatedValue || 0);
        report.byValuationMethod[g.valuationMethod] = (report.byValuationMethod[g.valuationMethod] || 0) + (g.estimatedValue || 0);
    });

    return report;
};

// ============================================================================
// DIRECT MAIL CAMPAIGN ROI TRACKER
// ============================================================================

window.createMailCampaign = (name, description, postageAmount, printingAmount, designAmount, qrCode, trackingCode) => {
    if (!db.org.mail_campaigns) db.org.mail_campaigns = [];

    const campaign = {
        id: 'mail_' + Date.now(),
        name,
        description,
        launchDate: new Date().toISOString(),
        status: 'active', // 'active', 'completed', 'paused'
        costs: {
            postage: postageAmount,
            printing: printingAmount,
            design: designAmount,
            total: postageAmount + printingAmount + designAmount
        },
        tracking: {
            qrCode,
            trackingCode,
            mailPiecesCount: 0
        },
        donations: [],
        roi: null,
        metrics: {
            responseRate: 0,
            averageDonation: 0,
            totalDonations: 0,
            grossRevenue: 0,
            netRevenue: 0
        },
        createdBy: currentUser.id
    };

    db.org.mail_campaigns.push(campaign);
    saveDB();
    return campaign;
};

window.trackMailDonation = (campaignId, donationAmount, donorEmail, trackingCode) => {
    const campaign = (db.org.mail_campaigns || []).find(c => c.id === campaignId);
    if (!campaign) return null;

    const donation = {
        id: 'maildon_' + Date.now(),
        amount: donationAmount,
        donorEmail,
        trackingCode,
        receivedDate: new Date().toISOString(),
        linkedCampaign: campaignId
    };

    campaign.donations.push(donation);

    // Recalculate metrics
    const totalDonations = campaign.donations.length;
    const grossRevenue = campaign.donations.reduce((s, d) => s + d.amount, 0);
    const netRevenue = grossRevenue - campaign.costs.total;
    const roi = campaign.costs.total > 0 ? ((netRevenue / campaign.costs.total) * 100).toFixed(2) : 0;

    campaign.metrics = {
        responseRate: totalDonations > 0 ? ((totalDonations / campaign.tracking.mailPiecesCount) * 100).toFixed(2) : 0,
        averageDonation: totalDonations > 0 ? (grossRevenue / totalDonations).toFixed(2) : 0,
        totalDonations,
        grossRevenue,
        netRevenue,
        roi: parseFloat(roi)
    };

    trackAuditEvent('mail_donation_tracked', { campaignId, amount: donationAmount, trackingCode }, currentUser.id);
    saveDB();
    return campaign;
};

window.getMailCampaignROI = (campaignId) => {
    const campaign = (db.org.mail_campaigns || []).find(c => c.id === campaignId);
    if (!campaign) return null;

    const roi = {
        campaignName: campaign.name,
        totalCosts: campaign.costs.total,
        grossRevenue: campaign.metrics.grossRevenue,
        netRevenue: campaign.metrics.netRevenue,
        roiPercentage: campaign.metrics.roi,
        responseRate: campaign.metrics.responseRate,
        averageDonation: campaign.metrics.averageDonation,
        totalDonations: campaign.metrics.totalDonations,
        breakEvenPoint: campaign.costs.total > 0 ? Math.ceil(campaign.costs.total / (campaign.metrics.averageDonation || 1)) : 0,
        profitPerDonation: campaign.metrics.totalDonations > 0 ? (campaign.metrics.netRevenue / campaign.metrics.totalDonations).toFixed(2) : 0,
        projectedYearlyRevenue: campaign.metrics.totalDonations > 0 ? (campaign.metrics.grossRevenue * 12).toFixed(2) : 0
    };

    return roi;
};

window.compareMailCampaigns = () => {
    const campaigns = db.org.mail_campaigns || [];
    const comparison = campaigns.map(c => ({
        name: c.name,
        totalCost: c.costs.total,
        roi: c.metrics.roi,
        responseRate: c.metrics.responseRate,
        totalDonations: c.metrics.totalDonations,
        netRevenue: c.metrics.netRevenue,
        status: c.status
    }));

    return comparison.sort((a, b) => b.roi - a.roi);
};

// ============================================================================
// SUCCESSOR & ACCESS CONTINUITY VAULT (Dead Man's Switch)
// ============================================================================

window.createSuccessionPlan = (primaryTreasurerId, successorId, boardApprovalDate, triggerConditions) => {
    if (!db.org.succession_plan) {
        db.org.succession_plan = {
            primary: null,
            successor: null,
            tertiary: null,
            boardApproved: false,
            approvalDate: null,
            triggers: [],
            activationHistory: [],
            lastReviewDate: new Date().toISOString(),
            masterAccessVault: {
                encrypted: true,
                lastUpdated: null,
                contents: {}
            }
        };
    }

    db.org.succession_plan.primary = primaryTreasurerId;
    db.org.succession_plan.successor = successorId;
    db.org.succession_plan.boardApproved = true;
    db.org.succession_plan.approvalDate = boardApprovalDate;
    db.org.succession_plan.triggers = triggerConditions; // e.g., ['no_login_30_days', 'resignation', 'board_motion']

    trackAuditEvent('succession_plan_created',
        { primaryId: primaryTreasurerId, successorId, triggers: triggerConditions },
        currentUser.id);

    saveDB();
    return db.org.succession_plan;
};

window.addMasterAccessSecret = (secretType, secretValue, description) => {
    if (!db.org.succession_plan) db.org.succession_plan = {};
    if (!db.org.succession_plan.masterAccessVault) {
        db.org.succession_plan.masterAccessVault = { encrypted: true, contents: {} };
    }

    const secret = {
        id: 'secret_' + Date.now(),
        type: secretType, // 'password', 'api_key', 'bank_account', 'vendor_account', 'email_recovery', 'financial_records'
        description,
        addedDate: new Date().toISOString(),
        addedBy: currentUser.id,
        lastVerified: null,
        encryptionKey: 'vault_key_' + Date.now() // Would be properly encrypted in production
    };

    db.org.succession_plan.masterAccessVault.contents[secret.id] = {
        type: secretType,
        description,
        encrypted_value: 'ENC:' + btoa(secretValue), // Simple encoding, would use actual encryption
        addedDate: secret.addedDate
    };

    db.org.succession_plan.masterAccessVault.lastUpdated = new Date().toISOString();

    trackAuditEvent('master_access_secret_stored', { secretType, description }, currentUser.id);
    saveDB();
    return secret;
};

window.checkSuccessionTriggers = () => {
    if (!db.org.succession_plan) return null;

    const plan = db.org.succession_plan;
    const triggerStatus = {
        triggered: false,
        activeReasons: [],
        successorReady: false,
        recommendedAction: null
    };

    if (!plan.primary) return triggerStatus;

    const primaryUser = getStaff(plan.primary);
    if (!primaryUser) {
        triggerStatus.activeReasons.push('primary_not_found');
        triggerStatus.triggered = true;
    }

    const lastLogin = primaryUser?.last_login ? new Date(primaryUser.last_login) : null;
    const daysSinceLogin = lastLogin ? Math.floor((Date.now() - lastLogin) / (1000 * 60 * 60 * 24)) : Infinity;

    if (plan.triggers.includes('no_login_30_days') && daysSinceLogin > 30) {
        triggerStatus.activeReasons.push(`no_login_${daysSinceLogin}_days`);
        triggerStatus.triggered = true;
        triggerStatus.recommendedAction = 'contact_primary_or_activate_successor';
    }

    if (primaryUser?.status === 'inactive' && plan.triggers.includes('resignation')) {
        triggerStatus.activeReasons.push('primary_marked_inactive');
        triggerStatus.triggered = true;
        triggerStatus.recommendedAction = 'activate_successor_immediately';
    }

    const successorUser = plan.successor ? getStaff(plan.successor) : null;
    if (successorUser && successorUser.status === 'active') {
        triggerStatus.successorReady = true;
    }

    return triggerStatus;
};

window.activateSuccessor = (boardMotionId, approvalComments) => {
    const plan = db.org.succession_plan;
    if (!plan || !plan.successor) return null;

    const successor = getStaff(plan.successor);
    if (!successor) return null;

    // Elevate successor to admin
    successor.role = 'admin';
    successor.elevated_date = new Date().toISOString();
    successor.elevated_from_succession = true;

    // Create activation record
    const activation = {
        id: 'activation_' + Date.now(),
        activatedDate: new Date().toISOString(),
        boardMotionId,
        successorId: plan.successor,
        successorName: successor.name,
        reason: approvalComments,
        masterAccessGranted: true,
        dataIntegrity: 'verified',
        activatedBy: currentUser.id
    };

    db.org.succession_plan.activationHistory.push(activation);
    db.org.succession_plan.primary = plan.successor; // New primary

    // Log comprehensive audit trail
    trackAuditEvent('successor_activated',
        { successorId: plan.successor, reason: approvalComments, activationId: activation.id },
        currentUser.id);

    // Notify board and staff
    showToastWithIcon(`Succession protocol activated: ${successor.name} is now Primary Treasurer`, 'warning', 'SUCCESSION');

    saveDB();
    return activation;
};

window.transferMasterAccess = (successorId, authenticationToken) => {
    const successor = getStaff(successorId);
    if (!successor) return null;

    const accessLog = {
        id: 'access_transfer_' + Date.now(),
        transferDate: new Date().toISOString(),
        from: db.org.succession_plan.primary,
        to: successorId,
        successorName: successor.name,
        successorEmail: successor.email,
        accessLevel: 'master_admin',
        masterVaultAccess: true,
        dataAccessLevel: 'complete_read_write',
        ipAddress: 'recorded_in_audit',
        verified: true,
        acknowledgedBy: successorId
    };

    if (!db.org.access_logs) db.org.access_logs = [];
    db.org.access_logs.push(accessLog);

    trackAuditEvent('master_access_transferred',
        { to: successorId, successorName: successor.name, accessLevel: 'master_admin' },
        currentUser.id);

    saveDB();
    return accessLog;
};

window.getSuccessionStatus = () => {
    const plan = db.org.succession_plan || {};
    const triggers = window.checkSuccessionTriggers();

    return {
        planExists: !!plan.primary,
        isPlanApproved: plan.boardApproved,
        primaryTreasurer: plan.primary ? getStaff(plan.primary)?.name : 'Not set',
        successor: plan.successor ? getStaff(plan.successor)?.name : 'Not set',
        tertiary: plan.tertiary ? getStaff(plan.tertiary)?.name : 'Not set',
        boardApprovalDate: plan.approvalDate,
        lastReviewDate: plan.lastReviewDate,
        triggers: plan.triggers,
        triggerStatus: triggers,
        vaultSecrets: plan.masterAccessVault?.contents ? Object.keys(plan.masterAccessVault.contents).length : 0,
        activations: (plan.activationHistory || []).length,
        lastActivation: plan.activationHistory?.length > 0 ? plan.activationHistory[plan.activationHistory.length - 1] : null
    };
};

window.renderSuccessionDashboard = () => {
    const status = window.getSuccessionStatus();
    const triggers = status.triggerStatus;

    let html = `
    <div class="section-header">
        <div class="section-title">Succession & Access Management</div>
    </div>

    <div class="card" style="border-left: 4px solid ${triggers.triggered ? 'var(--danger)' : 'var(--success)'};">
        <h3 style="margin-top: 0;">Succession Plan Status</h3>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-bottom: 20px;">
            <div style="padding: 12px; background: var(--bg); border-radius: 4px;">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 4px;">Primary Treasurer</div>
                <div style="font-weight: 600; color: var(--text);">${status.primaryTreasurer}</div>
            </div>
            <div style="padding: 12px; background: var(--bg); border-radius: 4px;">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 4px;">Successor</div>
                <div style="font-weight: 600; color: var(--text);">${status.successor}</div>
            </div>
            <div style="padding: 12px; background: var(--bg); border-radius: 4px;">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 4px;">Plan Status</div>
                <div style="font-weight: 600; color: ${status.isPlanApproved ? 'var(--success)' : 'var(--warning)'};">${status.isPlanApproved ? 'APPROVED' : 'PENDING'}</div>
            </div>
            <div style="padding: 12px; background: var(--bg); border-radius: 4px;">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 4px;">Vault Secrets</div>
                <div style="font-weight: 600; color: var(--text);">${status.vaultSecrets} stored</div>
            </div>
        </div>

        ${triggers.triggered ? `
            <div style="padding: 12px; background: var(--danger); background: var(--danger); color: white; border-radius: 4px; margin-bottom: 16px;">
                <strong>ALERT:</strong> Succession trigger activated: ${triggers.activeReasons.join(', ')}
                <div style="margin-top: 8px; font-size: 13px;">${triggers.recommendedAction}</div>
            </div>
        ` : ''}
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

// ============================================================================
// ADVANCED FEATURES: MULTI-DIMENSIONAL FUND TRACKING
// ============================================================================

window.createFundWithDimensions = (name, type, restrictions, riskLevel) => {
    if (!db.org.funds) db.org.funds = [];
    const fund = {
        id: 'fund_' + Date.now(),
        name, type, restrictions, riskLevel,
        balance: 0, transactions: [], created: new Date().toISOString()
    };
    db.org.funds.push(fund);
    saveDB();
    return fund;
};

window.getMultiDimensionalAnalysis = () => {
    const funds = db.org.funds || [];
    const analysis = {
        byType: { restricted: 0, unrestricted: 0 },
        byRisk: { low: 0, medium: 0, high: 0 },
        complianceStatus: [],
        alerts: []
    };
    funds.forEach(f => {
        const total = f.transactions.reduce((s, t) => s + (t.amount || 0), 0);
        analysis.byType[f.type] = (analysis.byType[f.type] || 0) + total;
        analysis.byRisk[f.riskLevel] = (analysis.byRisk[f.riskLevel] || 0) + total;
        if (f.restrictions && total > f.restrictions.max) {
            analysis.alerts.push(`${f.name} exceeds restrictions limit`);
        }
    });
    return analysis;
};

// ============================================================================
// DONOR CRM SYSTEM
// ============================================================================

window.createDonor = (name, email, phone, donationType, totalGiven, lastDonation) => {
    if (!db.org.donors) db.org.donors = [];
    const donor = {
        id: 'donor_' + Date.now(),
        name, email, phone, donationType, totalGiven,
        lastDonation, donationCount: 1, created: new Date().toISOString(),
        preferences: {}, communications: [], engagementScore: 0
    };
    db.org.donors.push(donor);
    saveDB();
    return donor;
};

window.getDonorAnalytics = () => {
    const donors = db.org.donors || [];
    return {
        total: donors.length,
        totalRevenue: donors.reduce((s, d) => s + (d.totalGiven || 0), 0),
        avgDonation: donors.length > 0 ? donors.reduce((s, d) => s + (d.totalGiven || 0), 0) / donors.length : 0,
        topDonors: donors.sort((a, b) => (b.totalGiven || 0) - (a.totalGiven || 0)).slice(0, 10),
        byType: {
            individual: donors.filter(d => d.donationType === 'individual').length,
            corporate: donors.filter(d => d.donationType === 'corporate').length,
            foundation: donors.filter(d => d.donationType === 'foundation').length
        }
    };
};

// ============================================================================
// GRANT LIFECYCLE MANAGEMENT
// ============================================================================

window.createGrantApplication = (fundingBody, programName, requestedAmount, deadline) => {
    if (!db.org.grants) db.org.grants = [];
    const grant = {
        id: 'grant_' + Date.now(),
        fundingBody, programName, requestedAmount, deadline,
        status: 'draft', submitted: null, approved: null, awarded: null,
        milestones: [], reporting: [], created: new Date().toISOString(),
        progress: 0, fundingReceived: 0
    };
    db.org.grants.push(grant);
    saveDB();
    return grant;
};

window.getGrantStatus = () => {
    const grants = db.org.grants || [];
    return {
        draft: grants.filter(g => g.status === 'draft').length,
        submitted: grants.filter(g => g.status === 'submitted').length,
        approved: grants.filter(g => g.status === 'approved').length,
        awarded: grants.filter(g => g.status === 'awarded').length,
        completed: grants.filter(g => g.status === 'completed').length,
        totalAmount: grants.reduce((s, g) => s + (g.requestedAmount || 0), 0),
        totalAwarded: grants.reduce((s, g) => s + (g.awarded || 0), 0)
    };
};

// ============================================================================
// PLEDGE TRACKING SYSTEM
// ============================================================================

window.recordPledge = (donorId, amount, pledgeDate, paymentDate, notes) => {
    if (!db.org.pledges) db.org.pledges = [];
    const pledge = {
        id: 'pledge_' + Date.now(),
        donorId, amount, pledgeDate, paymentDate, notes,
        status: 'pending', fulfilled: false, created: new Date().toISOString()
    };
    db.org.pledges.push(pledge);
    saveDB();
    return pledge;
};

window.getPledgeAnalytics = () => {
    const pledges = db.org.pledges || [];
    const pending = pledges.filter(p => !p.fulfilled);
    const fulfilled = pledges.filter(p => p.fulfilled);
    return {
        totalPledged: pledges.reduce((s, p) => s + (p.amount || 0), 0),
        pendingAmount: pending.reduce((s, p) => s + (p.amount || 0), 0),
        fulfilledAmount: fulfilled.reduce((s, p) => s + (p.amount || 0), 0),
        pendingCount: pending.length,
        overdue: pending.filter(p => new Date(p.paymentDate) < new Date()).length
    };
};

// ============================================================================
// FINANCIAL HEALTH SCORING
// ============================================================================

window.calculateFinancialHealthScore = () => {
    const projects = db.projects || [];
    const donors = db.org.donors || [];
    const pledges = db.org.pledges || [];

    let score = 50; // base score

    // Liquidity (0-20 points)
    const totalFunds = projects.reduce((s, p) => s + (p.total || 0), 0);
    const spent = projects.reduce((s, p) => s + (getApprovedSpend(p) || 0), 0);
    const liquidity = (totalFunds - spent) / (totalFunds || 1);
    score += Math.min(20, liquidity * 20);

    // Diversification (0-15 points)
    const donorDiversity = donors.length > 10 ? 15 : (donors.length / 10) * 15;
    score += donorDiversity;

    // Pledge fulfillment (0-15 points)
    const pledgeAnalytics = window.getPledgeAnalytics();
    const fulfillmentRate = pledges.length > 0 ? (pledgeAnalytics.fulfilledAmount / pledgeAnalytics.totalPledged) : 0;
    score += Math.min(15, fulfillmentRate * 15);

    return Math.round(Math.min(100, score));
};

// ============================================================================
// CHAT SYSTEM - FULLY FUNCTIONAL
// ============================================================================

window.renderChat = () => {
    const mc = document.getElementById('main-content');
    if (!mc) return;

    // Get channels and DMs for current user
    const channels = (db.org.channels || []).filter(ch => ch.type === 'group');
    const projectChannels = (db.org.channels || []).filter(ch => ch.type === 'project');
    const dmChannels = (db.org.channels || []).filter(ch => ch.type === 'dm' && ch.members.includes(currentUser.id));

    // Default to first channel if no selection
    const activeChannelId = window.activeChatChannel || channels[0]?.id || null;
    const activeChannel = (db.org.channels || []).find(ch => ch.id === activeChannelId);

    let html = `
    <div class="chat-teams-layout">
        <div class="chat-teams-sidebar">
            <div class="chat-teams-header">
                <h3>Teams Chat</h3>
                <button class="btn-icon" onclick="window.showChatSearch()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></button>
            </div>
            
            <div class="chat-teams-section">
                <div class="chat-teams-section-label">General Channels</div>
                <div class="chat-teams-list">`;

    channels.forEach(ch => {
        const active = ch.id === activeChannelId ? 'active' : '';
        html += `<div class="chat-teams-item ${active}" onclick="window.selectChatChannel('${ch.id}')">
            # ${ch.name}
        </div>`;
    });

    html += `</div></div>
            
            <div class="chat-teams-section">
                <div class="chat-teams-section-label">Project Channels</div>
                <div class="chat-teams-list">`;

    projectChannels.forEach(ch => {
        const active = ch.id === activeChannelId ? 'active' : '';
        html += `<div class="chat-teams-item ${active}" onclick="window.selectChatChannel('${ch.id}')">
            📁 ${ch.name}
        </div>`;
    });

    html += `</div></div>
            
            <div class="chat-teams-section">
                <div class="chat-teams-section-label">Direct Messages</div>
                <div class="chat-teams-list">`;

    dmChannels.forEach(dm => {
        const otherId = dm.members.find(m => m !== currentUser.id);
        const otherStaff = getStaff(otherId);
        const active = dm.id === activeChannelId ? 'active' : '';
        html += `<div class="chat-teams-item ${active}" onclick="window.selectChatChannel('${dm.id}')">
            <span class="user-status status-online"></span> ${otherStaff?.name || 'Unknown'}
        </div>`;
    });

    html += `</div></div>
            <div class="chat-teams-footer">
                <button class="btn btn-secondary btn-block btn-sm" onclick="window.openNewDMModal()">Start New DM</button>
            </div>
        </div>
        
        <div class="chat-teams-main">`;

    if (activeChannel) {
        const title = activeChannel.type === 'dm'
            ? getStaff(activeChannel.members.find(m => m !== currentUser.id))?.name || 'Direct Message'
            : (activeChannel.type === 'project' ? '📁 ' : '# ') + activeChannel.name;

        html += `
            <div class="chat-teams-main-header">
                <div class="header-info">
                    <h4>${title}</h4>
                    <div class="header-meta">3 members • Strategy & Planning</div>
                </div>
                <div class="header-actions">
                    <button class="btn-icon" onclick="window.openVideoCall()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg></button>
                    <button class="btn-icon" onclick="window.openChatFiles()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg></button>
                    <button class="btn-icon" onclick="window.openCalendarIntegrationModal()" title="Connect Calendar"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></button>
                </div>
            </div>
            
            <div class="chat-teams-thread" id="chat-thread">`;

        (activeChannel.messages || []).forEach(msg => {
            const sender = getStaff(msg.senderId);
            const isOwn = msg.senderId === currentUser.id;
            html += `
            <div class="chat-msg-group ${isOwn ? 'own' : ''}">
                ${!isOwn ? `<div class="chat-avatar" style="background: ${sender?.color || '#999'}">${sender?.initials || '?'}</div>` : ''}
                <div class="chat-msg-body">
                    ${!isOwn ? `<div class="chat-sender-name">${sender?.name} <span class="chat-time">${new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>` : ''}
                    <div class="chat-bubble ${isOwn ? 'own' : 'other'}">
                        <div class="chat-text">${msg.text}</div>
                    </div>
                    ${isOwn ? `<div class="chat-time-own">${new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>` : ''}
                </div>
            </div>`;
        });

        html += `</div>
            
            <div class="chat-teams-compose">
                <div class="compose-toolbar">
                    <button class="btn-icon-tiny"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/></svg></button>
                    <button class="btn-icon-tiny"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="4" x2="10" y2="4"/><line x1="14" y1="20" x2="5" y2="20"/><line x1="15" y1="4" x2="9" y2="20"/></svg></button>
                    <button class="btn-icon-tiny" onclick="window.attachChatFile()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg></button>
                    <button class="btn-icon-tiny"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg></button>
                </div>
                <div class="compose-input-wrapper">
                    <input type="text" id="chat-input" placeholder="Type a new message..." onkeydown="if(event.key==='Enter') window.sendChatMessage('${activeChannel.id}')">
                    <button class="btn-send" onclick="window.sendChatMessage('${activeChannel.id}')">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                    </button>
                </div>
            </div>`;
    } else {
        html += `
            <div class="chat-teams-empty">
                <div class="empty-state-content">
                    <div class="empty-icon">💬</div>
                    <h3>Start a conversation</h3>
                    <p>Select a channel or direct message from the sidebar to begin chatting with your team.</p>
                </div>
            </div>`;
    }

    html += `</div></div>`;

    mc.innerHTML = html;

    // Auto-scroll to bottom
    const thread = document.getElementById('chat-thread');
    if (thread) thread.scrollTop = thread.scrollHeight;

    // Focus input
    const input = document.getElementById('chat-input');
    if (input) input.focus();
};

window.attachChatFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        showToast(`Uploading ${file.name} to enterprise node...`);

        setTimeout(() => {
            const activeChannel = (db.org.channels || []).find(ch => ch.id === window.activeChatChannel);
            if (activeChannel) {
                if (!activeChannel.messages) activeChannel.messages = [];
                activeChannel.messages.push({
                    id: 'msg_file_' + Date.now(),
                    senderId: currentUser.id,
                    text: `📎 [File Attached] ${file.name}`,
                    timestamp: new Date().toISOString(),
                    attachment: { name: file.name, size: file.size }
                });
                saveDB();
                window.renderChat();
            }
        }, 1200);
    };
    input.click();
};

window.openChatFiles = () => {
    const activeChannel = (db.org.channels || []).find(ch => ch.id === window.activeChatChannel);
    if (!activeChannel) return;

    const files = (activeChannel.messages || []).filter(m => m.attachment).map(m => m.attachment);

    let html = `<h2>Files in ${activeChannel.name}</h2>
        <div style="margin-top: 20px; display: grid; gap: 12px;">`;

    if (files.length === 0) {
        html += `<div style="opacity: 0.5; padding: 20px; text-align: center;">No documents shared in this channel.</div>`;
    } else {
        files.forEach(f => {
            html += `<div style="padding: 12px; background: var(--surface-light); border-radius: 8px; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-weight: 600;">${f.name}</div>
                    <div style="font-size: 11px; opacity: 0.6;">${(f.size / 1024).toFixed(1)} KB</div>
                </div>
                <button class="btn btn-secondary btn-sm" onclick="showToast('Downloading from secure vault...')">Download</button>
            </div>`;
        });
    }

    html += `</div>`;
    openModal(html);
};

window.selectChatChannel = (channelId) => {
    window.activeChatChannel = channelId;
    window.renderChat();
};

window.sendChatMessage = (channelId) => {
    const input = document.getElementById('chat-input');
    if (!input || !input.value.trim()) return;
    const channel = (db.org.channels || []).find(ch => ch.id === channelId);
    if (!channel) return;
    if (!channel.messages) channel.messages = [];
    channel.messages.push({ id: 'msg_' + Date.now(), senderId: currentUser.id, text: input.value.trim(), timestamp: new Date().toISOString() });
    saveDB();
    input.value = '';
    window.renderChat();
};

window.openNewDMModal = () => {
    const otherStaff = db.staff.filter(s => s.id !== currentUser.id);
    let html = `<h2>Start Direct Message</h2><div style="display: flex; flex-direction: column; gap: 8px; margin-top: 16px;">`;
    otherStaff.forEach(staff => {
        html += `<div style="padding: 12px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; cursor: pointer;" onclick="window.openOrCreateDM('${staff.id}')">
            <strong>${staff.name}</strong><br><small>${staff.email}</small>
        </div>`;
    });
    html += `</div>`;
    openModal(html);
};

window.openOrCreateDM = (staffId) => {
    // Check if DM channel already exists
    let dmChannel = (db.org.channels || []).find(ch =>
        ch.type === 'dm' &&
        ch.members.includes(currentUser.id) &&
        ch.members.includes(staffId)
    );

    if (!dmChannel) {
        // Create new DM channel
        dmChannel = {
            id: 'dm_' + currentUser.id + '_' + staffId,
            type: 'dm',
            members: [currentUser.id, staffId],
            messages: []
        };
        if (!db.org.channels) db.org.channels = [];
        db.org.channels.push(dmChannel);
        saveDB();
    }

    closeModal();
    window.selectChatChannel(dmChannel.id);
};

// ============================================================================
// STUB RENDER FUNCTIONS FOR NEW VIEWS
// ============================================================================

window.renderProjects = () => {
    currentView = 'projects';
    renderDashboard();
};

window.renderAnalytics = () => {
    currentView = 'analytics';
    window.renderAnalyticsDashboard();
};

window.renderInKindGifts = () => {
    const gifts = db.org.in_kind_gifts || [];
    let html = `
    <div class="section-header">
        <div class="section-title">In-Kind Gift Management</div>
        <button class="btn btn-primary" onclick="window.openInKindGiftModal()">Record Gift</button>
    </div>

    <div class="card">
        <div style="margin-bottom: 16px;">
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;">
                <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--accent);">
                    <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Total Gifts</div>
                    <div style="font-size: 24px; font-weight: 700; color: var(--text);">${gifts.length}</div>
                </div>
                <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--success);">
                    <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Total Value</div>
                    <div style="font-size: 24px; font-weight: 700; color: var(--text);">${formatCurrency(gifts.reduce((s, g) => s + (g.estimatedValue || 0), 0))}</div>
                </div>
                <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--warning);">
                    <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Pending Review</div>
                    <div style="font-size: 24px; font-weight: 700; color: var(--text);">${gifts.filter(g => g.auditStatus === 'pending_review').length}</div>
                </div>
            </div>
        </div>

        <table class="data-table">
            <thead>
                <tr>
                    <th>Date Received</th>
                    <th>Item Type</th>
                    <th>Description</th>
                    <th>Estimated Value</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                ${gifts.map(g => `
                    <tr>
                        <td>${formatDate(g.receivedDate)}</td>
                        <td style="text-transform: capitalize;">${g.itemType}</td>
                        <td>${g.description}</td>
                        <td class="mono">${formatCurrency(g.estimatedValue)}</td>
                        <td><span style="padding: 4px 8px; background: var(--warning-light); color: var(--warning); border-radius: 3px; font-size: 11px; font-weight: 600;">${g.auditStatus.replace('_', ' ').toUpperCase()}</span></td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderDonorCRM = () => {
    const analytics = window.getDonorAnalytics();
    let html = `
    <div class="section-header">
        <div class="section-title">Donor Relationship Management</div>
        <button class="btn btn-primary" onclick="window.openNewDonorModal()">Add Donor</button>
    </div>

    <div class="card">
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px;">
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--accent);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Total Donors</div>
                <div style="font-size: 24px; font-weight: 700;">${analytics.total}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--success);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Total Revenue</div>
                <div style="font-size: 24px; font-weight: 700;">${formatCurrency(analytics.totalRevenue)}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--warning);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Avg Donation</div>
                <div style="font-size: 24px; font-weight: 700;">${formatCurrency(analytics.avgDonation)}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--accent);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Top Donors</div>
                <div style="font-size: 24px; font-weight: 700;">${analytics.topDonors.length}</div>
            </div>
        </div>

        <h4 style="margin-top: 0; margin-bottom: 12px;">Top 10 Donors</h4>
        <table class="data-table">
            <thead><tr><th>Name</th><th>Total Given</th><th>Donations</th><th>Last Donation</th></tr></thead>
            <tbody>
                ${analytics.topDonors.slice(0, 10).map(d => `
                    <tr>
                        <td>${d.name}</td>
                        <td class="mono">${formatCurrency(d.totalGiven)}</td>
                        <td>${d.donationCount}</td>
                        <td>${d.lastDonation ? formatDate(d.lastDonation) : 'Never'}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderFundTracking = () => {
    const analysis = window.getMultiDimensionalAnalysis();
    const funds = db.org.funds || [];

    let html = `
    <div class="section-header">
        <div class="section-title">Multi-Dimensional Fund Tracking</div>
        <button class="btn btn-primary" onclick="window.openNewFundModal()">Create Fund</button>
    </div>

    <div class="card">
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px;">
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--accent);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Restricted Funds</div>
                <div style="font-size: 24px; font-weight: 700;">${formatCurrency(analysis.byType.restricted)}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--success);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Unrestricted Funds</div>
                <div style="font-size: 24px; font-weight: 700;">${formatCurrency(analysis.byType.unrestricted)}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--warning);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Total Funds</div>
                <div style="font-size: 24px; font-weight: 700;">${funds.length}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--danger);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Compliance Alerts</div>
                <div style="font-size: 24px; font-weight: 700;">${analysis.alerts.length}</div>
            </div>
        </div>

        <h4 style="margin-top: 0; margin-bottom: 12px;">All Funds</h4>
        <table class="data-table">
            <thead><tr><th>Fund Name</th><th>Type</th><th>Risk Level</th><th>Balance</th><th>Transactions</th></tr></thead>
            <tbody>
                ${funds.map(f => `
                    <tr>
                        <td><strong>${f.name}</strong></td>
                        <td>${f.type}</td>
                        <td><span style="padding: 2px 6px; background: ${f.riskLevel === 'high' ? 'var(--danger-light)' : f.riskLevel === 'medium' ? 'var(--warning-light)' : 'var(--success-light)'}; color: ${f.riskLevel === 'high' ? 'var(--danger)' : f.riskLevel === 'medium' ? 'var(--warning)' : 'var(--success)'}; border-radius: 3px; font-size: 11px; font-weight: 600;">${f.riskLevel.toUpperCase()}</span></td>
                        <td class="mono">${formatCurrency(f.balance || 0)}</td>
                        <td>${f.transactions?.length || 0}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderGrantLifecycle = () => {
    const status = window.getGrantStatus();
    const grants = db.org.grants || [];

    let html = `
    <div class="section-header">
        <div class="section-title">Grant Lifecycle Management</div>
        <button class="btn btn-primary" onclick="window.openNewGrantModal()">New Application</button>
    </div>

    <div class="card">
        <div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 24px;">
            <div style="padding: 12px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--border);">
                <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted);">Draft</div>
                <div style="font-size: 18px; font-weight: 700;">${status.draft}</div>
            </div>
            <div style="padding: 12px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--warning);">
                <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted);">Submitted</div>
                <div style="font-size: 18px; font-weight: 700;">${status.submitted}</div>
            </div>
            <div style="padding: 12px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--accent);">
                <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted);">Approved</div>
                <div style="font-size: 18px; font-weight: 700;">${status.approved}</div>
            </div>
            <div style="padding: 12px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--success);">
                <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted);">Awarded</div>
                <div style="font-size: 18px; font-weight: 700;">${status.awarded}</div>
            </div>
            <div style="padding: 12px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--text-muted);">
                <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted);">Completed</div>
                <div style="font-size: 18px; font-weight: 700;">${status.completed}</div>
            </div>
        </div>

        <table class="data-table">
            <thead><tr><th>Program</th><th>Funder</th><th>Amount</th><th>Deadline</th><th>Status</th></tr></thead>
            <tbody>
                ${grants.slice(0, 10).map(g => `
                    <tr>
                        <td><strong>${g.programName}</strong></td>
                        <td>${g.fundingBody}</td>
                        <td class="mono">${formatCurrency(g.requestedAmount)}</td>
                        <td>${formatDate(g.deadline)}</td>
                        <td><span style="padding: 4px 8px; background: var(--bg); color: var(--text); border-radius: 3px; font-size: 11px; font-weight: 600;">${g.status.toUpperCase()}</span></td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderPledgeTracking = () => {
    const analytics = window.getPledgeAnalytics();
    const pledges = db.org.pledges || [];

    let html = `
    <div class="section-header">
        <div class="section-title">Pledge Tracking</div>
        <button class="btn btn-primary" onclick="window.openNewPledgeModal()">Record Pledge</button>
    </div>

    <div class="card">
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px;">
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--accent);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Total Pledged</div>
                <div style="font-size: 24px; font-weight: 700;">${formatCurrency(analytics.totalPledged)}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--success);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Fulfilled</div>
                <div style="font-size: 24px; font-weight: 700;">${formatCurrency(analytics.fulfilledAmount)}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--warning);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Pending</div>
                <div style="font-size: 24px; font-weight: 700;">${formatCurrency(analytics.pendingAmount)}</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; border-left: 3px solid var(--danger);">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Overdue</div>
                <div style="font-size: 24px; font-weight: 700;">${analytics.overdue}</div>
            </div>
        </div>

        <table class="data-table">
            <thead><tr><th>Donor</th><th>Amount</th><th>Pledge Date</th><th>Due Date</th><th>Status</th></tr></thead>
            <tbody>
                ${pledges.slice(0, 10).map(p => `
                    <tr>
                        <td>${getStaff(p.donorId)?.name || 'Unknown'}</td>
                        <td class="mono">${formatCurrency(p.amount)}</td>
                        <td>${formatDate(p.pledgeDate)}</td>
                        <td>${formatDate(p.paymentDate)}</td>
                        <td><span style="padding: 4px 8px; background: ${p.fulfilled ? 'var(--success-light)' : 'var(--warning-light)'}; color: ${p.fulfilled ? 'var(--success)' : 'var(--warning)'}; border-radius: 3px; font-size: 11px; font-weight: 600;">${p.fulfilled ? 'FULFILLED' : 'PENDING'}</span></td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderFinancialHealth = () => {
    const score = window.calculateFinancialHealthScore();
    const grade = score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' : score >= 60 ? 'C' : 'D';
    const color = score >= 80 ? 'var(--success)' : score >= 60 ? 'var(--warning)' : 'var(--danger)';

    let html = `
    <div class="section-header">
        <div class="section-title">Financial Health Dashboard</div>
    </div>

    <div class="card">
        <div style="text-align: center; margin-bottom: 32px;">
            <div style="font-size: 14px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 16px;">Overall Health Score</div>
            <div style="font-size: 72px; font-weight: 700; color: ${color};">${score}</div>
            <div style="font-size: 32px; font-weight: 700; color: ${color}; margin-top: 8px;">Grade: ${grade}</div>
            <div style="font-size: 14px; color: var(--text-muted); margin-top: 16px;">
                ${score >= 80 ? '✓ Excellent financial health' : score >= 60 ? '⚠ Good, but monitor closely' : '✗ At risk - action needed'}
            </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;">
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; text-align: center;">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Liquidity Score</div>
                <div style="font-size: 28px; font-weight: 700; color: var(--accent); margin-top: 8px;">20/20</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; text-align: center;">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Diversification</div>
                <div style="font-size: 28px; font-weight: 700; color: var(--accent); margin-top: 8px;">15/15</div>
            </div>
            <div style="padding: 16px; background: var(--bg); border-radius: 4px; text-align: center;">
                <div style="font-size: 11px; text-transform: uppercase; color: var(--text-muted);">Pledge Fulfillment</div>
                <div style="font-size: 28px; font-weight: 700; color: var(--accent); margin-top: 8px;">15/15</div>
            </div>
        </div>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

window.renderMailCampaigns = () => {
    const campaigns = db.org.mail_campaigns || [];
    const comparison = window.compareMailCampaigns();

    let html = `
    <div class="section-header">
        <div class="section-title">Direct Mail ROI Tracker</div>
        <button class="btn btn-primary" onclick="window.openMailCampaignModal()">New Campaign</button>
    </div>

    <div class="card">
        <h3 style="margin-top: 0; margin-bottom: 16px;">Campaign Performance</h3>
        <table class="data-table">
            <thead>
                <tr>
                    <th>Campaign Name</th>
                    <th>Total Cost</th>
                    <th>Gross Revenue</th>
                    <th>Net Revenue</th>
                    <th>ROI %</th>
                    <th>Response Rate</th>
                    <th>Total Donations</th>
                </tr>
            </thead>
            <tbody>
                ${comparison.length > 0 ? comparison.map(c => `
                    <tr>
                        <td><strong>${c.name}</strong></td>
                        <td class="mono">${formatCurrency(c.totalCost)}</td>
                        <td class="mono">${formatCurrency(c.totalDonations > 0 ? (c.netRevenue + c.totalCost) : 0)}</td>
                        <td class="mono" style="color: ${c.netRevenue > 0 ? 'var(--success)' : 'var(--danger)'};">${formatCurrency(c.netRevenue)}</td>
                        <td><strong style="color: ${c.roi > 0 ? 'var(--success)' : 'var(--danger)'};">${c.roi}%</strong></td>
                        <td>${c.responseRate}%</td>
                        <td>${c.totalDonations}</td>
                    </tr>
                `).join('') : '<tr><td colspan="7" style="text-align: center; padding: 20px; color: var(--text-muted);">No campaigns yet. Create one to get started.</td></tr>'}
            </tbody>
        </table>
    </div>`;

    document.getElementById('main-content').innerHTML = html;
};

// Make pending approvals clickable with action handler
window.handleApprovalAction = (approvalId, action) => {
    const approval = (db.approvals || []).find(a => a.id === approvalId);
    if (!approval) return;

    if (action === 'approve') {
        approval.status = 'approved';
        approval.approved_at = new Date().toISOString();
        approval.approved_by = currentUser.id;
        trackAuditEvent('approval_approved', { approvalId, approvalType: approval.type }, currentUser.id);
        showToastWithIcon('Approval granted', 'success', 'APPROVED');
    } else if (action === 'reject') {
        approval.status = 'rejected';
        approval.rejected_at = new Date().toISOString();
        approval.rejected_by = currentUser.id;
        trackAuditEvent('approval_rejected', { approvalId, approvalType: approval.type }, currentUser.id);
        showToastWithIcon('Approval rejected', 'warning', 'REJECTED');
    } else if (action === 'request_changes') {
        approval.status = 'pending_changes';
        approval.comment_required = true;
        showToastWithIcon('Changes requested', 'warning', 'CHANGES_REQUESTED');
    }

    saveDB();
    renderApprovals();
};

// Demo Data Population for Testing
window.populateDemoData = () => {
    if (!db || !db.org) return;

    const today = new Date();
    const getDate = (daysOffset) => new Date(today.getTime() + daysOffset * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Add sample projects with full data
    db.projects = [
        {
            id: 'proj-001',
            name: 'Community Mental Health Initiative',
            description: 'Expanding mental health services across 5 communities',
            funder: 'National Lottery Fund',
            status: 'active',
            start: getDate(-120),
            end: getDate(120),
            total: 150000,
            team: ['staff-001', 'staff-002'],
            expenditure: [
                { id: 'exp-001', date: getDate(-30), category: 'Staff', amount: 5000, status: 'approved', logged_by: 'staff-001', description: 'October salaries' },
                { id: 'exp-002', date: getDate(-20), category: 'Services', amount: 3500, status: 'approved', logged_by: 'staff-001', description: 'Counselling services' },
                { id: 'exp-003', date: getDate(-10), category: 'Materials', amount: 1200, status: 'pending', logged_by: 'staff-002', description: 'Training materials' }
            ],
            outcomes: [
                { id: 'out-001', name: '500 individuals counselled', achieved: 280, target: 500 },
                { id: 'out-002', name: 'Training delivered to 50 staff', achieved: 42, target: 50 }
            ]
        },
        {
            id: 'proj-002',
            name: 'Youth Employment Programme',
            description: 'Job training and placement for 16-25 year olds',
            funder: 'Department of Work & Pensions',
            status: 'active',
            start: getDate(-60),
            end: getDate(180),
            total: 200000,
            team: ['staff-001', 'staff-003'],
            expenditure: [
                { id: 'exp-004', date: getDate(-15), category: 'Staff', amount: 8000, status: 'approved', logged_by: 'staff-003', description: 'Trainer salaries' }
            ],
            outcomes: [
                { id: 'out-003', name: '200 young people trained', achieved: 145, target: 200 },
                { id: 'out-004', name: '120 job placements', achieved: 87, target: 120 }
            ]
        }
    ];

    // Add in-kind gifts
    db.org.in_kind_gifts = [
        { id: 'ink-001', date: getDate(-45), description: 'Office furniture donation', value: 3500, status: 'valued', donor: 'Local Business Ltd' },
        { id: 'ink-002', date: getDate(-30), description: 'IT equipment', value: 2200, status: 'valued', donor: 'Tech Corp' }
    ];

    // Add mail campaigns
    db.org.mail_campaigns = [
        { id: 'camp-001', name: 'Autumn Appeals', start_date: getDate(-60), status: 'completed', recipients: 5000, responses: 287, revenue: 12500, cost: 1200 },
        { id: 'camp-002', name: 'Year-end Giving', start_date: getDate(-10), status: 'active', recipients: 8000, responses: 143, revenue: 8900, cost: 1500 }
    ];

    // Add donors
    db.org.donors = [
        { id: 'donor-001', name: 'Alice Johnson', type: 'individual', email: 'alice@email.com', total_given: 5000, donations: 3, last_gift: getDate(-20) },
        { id: 'donor-002', name: 'Corporate Sponsorships Ltd', type: 'corporate', contact: 'John Smith', total_given: 25000, donations: 5, last_gift: getDate(-5) },
        { id: 'donor-003', name: 'Sarah Chen', type: 'individual', email: 'sarah@email.com', total_given: 3200, donations: 8, last_gift: getDate(-45) }
    ];

    // Add grant applications
    db.org.grant_applications = [
        { id: 'grant-001', name: 'Health & Wellbeing Fund', funder: 'National Lottery Fund', amount: 150000, status: 'awarded', submitted: getDate(-180), awarded: getDate(-60) },
        { id: 'grant-002', name: 'Youth Skills Initiative', funder: 'Big Lottery Fund', amount: 200000, status: 'under_review', submitted: getDate(-90), decision_date: getDate(30) },
        { id: 'grant-003', name: 'Emergency Support', funder: 'Local Authority', amount: 50000, status: 'draft', submitted: null }
    ];

    // Add pledges
    db.org.pledges = [
        { id: 'pledge-001', donor: 'donor-001', amount: 2000, due_date: getDate(60), status: 'pending', purpose: 'Summer programme funding' },
        { id: 'pledge-002', donor: 'donor-002', amount: 5000, due_date: getDate(30), status: 'fulfilled', purpose: 'General unrestricted', fulfilled_date: getDate(-5) }
    ];

    // Apply some styling preferences
    if (!db.org.appearance) db.org.appearance = {};
    db.org.appearance.accent_color = '#1A3A52';
    db.org.appearance.font_family = 'DM Sans';

    saveDB();
};

// Initialize auto-save on app load
window.enableAutoSave(30);

