/**
 * FundFlow Notifications Client v2.0
 * Manages real-time notification delivery via SSE + polling fallback.
 * Integrates with the existing notification bell and toast system.
 */

(function (window) {
    'use strict';

    const POLL_INTERVAL_MS = 60000; // 1 minute fallback poll
    const SSE_RECONNECT_DELAY = 5000;

    let _sseSource = null;
    let _pollTimer = null;
    let _reconnectTimer = null;
    let _unreadCount = 0;
    let _notifications = [];
    let _connected = false;

    // ─── NOTIFICATION BELL UI ─────────────────────────────────────────────────

    /**
     * Create or update the notification bell in the sidebar.
     */
    const renderBell = () => {
        let bell = document.getElementById('notif-bell');
        if (!bell) {
            // Inject bell into sidebar after logout button, before sign out
            const sidebar = document.getElementById('sidebar');
            if (!sidebar) return;

            const bellEl = document.createElement('div');
            bellEl.id = 'notif-bell-wrapper';
            bellEl.innerHTML = `
                <button id="notif-bell" class="notif-bell-btn" onclick="window.NotifClient.openPanel()" title="Notifications">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                    </svg>
                    <span id="notif-count" class="notif-count hidden">0</span>
                </button>`;

            const logoutBtn = document.getElementById('logout-btn');
            if (logoutBtn) {
                sidebar.insertBefore(bellEl, logoutBtn);
            }
            bell = document.getElementById('notif-bell');
        }

        const countEl = document.getElementById('notif-count');
        if (countEl) {
            if (_unreadCount > 0) {
                countEl.textContent = _unreadCount > 99 ? '99+' : _unreadCount;
                countEl.classList.remove('hidden');
            } else {
                countEl.classList.add('hidden');
            }
        }
    };

    /**
     * Open the notifications slide-over panel.
     */
    const openPanel = () => {
        if (!window.openSlideover) return;

        const renderItems = () => {
            if (_notifications.length === 0) {
                return `<div class="empty-state" style="padding:40px 20px">
                    <div class="empty-state-icon">🔔</div>
                    <p class="empty-state-title">All caught up!</p>
                    <p class="empty-state-desc">No notifications right now.</p>
                </div>`;
            }

            return _notifications.map(n => {
                const iconMap = {
                    budget_warning: '⚠️', budget_critical: '🚨',
                    deadline_upcoming: '📅', deadline_overdue: '⏰',
                    approval_pending: '⏳', approval_completed: '✅',
                    milestone_due: '🎯', milestone_overdue: '🔴',
                    report_due: '📋', new_member: '👤',
                    system: 'ℹ️', audit_alert: '🛡️', calendar_synced: '📆'
                };
                const severityColors = {
                    critical: 'var(--danger)', warning: 'var(--warning)',
                    info: 'var(--navy)', success: 'var(--success)'
                };
                const icon = iconMap[n.type] || '🔔';
                const color = severityColors[n.severity] || 'var(--navy)';
                const ts = n.createdAt ? new Date(n.createdAt).toLocaleString('en-IE') : '';
                const unreadStyle = !n.read ? 'background: var(--navy-ultra-light);' : '';

                return `<div class="notif-item" style="${unreadStyle}border-left: 3px solid ${color}"
                    onclick="window.NotifClient.handleClick('${n.id}', '${n.actionUrl || ''}')">
                    <div style="display:flex;align-items:flex-start;gap:10px">
                        <span style="font-size:18px;flex-shrink:0">${icon}</span>
                        <div style="flex:1;min-width:0">
                            <div style="font-weight:${n.read ? '400' : '600'};font-size:13px;color:var(--text)">${n.title || ''}</div>
                            <div style="font-size:12px;color:var(--text-muted);margin-top:2px;line-height:1.4">${n.message || ''}</div>
                            <div style="font-size:11px;color:var(--text-subtle);margin-top:4px">${ts}</div>
                        </div>
                    </div>
                </div>`;
            }).join('');
        };

        window.openSlideover('Notifications', `
            <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
                    <span style="font-size:13px;color:var(--text-muted)">${_unreadCount} unread</span>
                    <div style="display:flex;gap:8px">
                        <button class="btn btn-secondary btn-sm" onclick="window.NotifClient.markAllRead()">Mark all read</button>
                        <button class="btn btn-secondary btn-sm" onclick="window.NotifClient.refresh()">Refresh</button>
                    </div>
                </div>
                <div id="notif-list" style="display:flex;flex-direction:column;gap:2px">
                    ${renderItems()}
                </div>
            </div>
        `);

        // Mark visible notifications as read
        if (_unreadCount > 0) {
            NotifClient.markAllRead();
        }
    };

    /**
     * Handle notification item click.
     * @param {string} id
     * @param {string} actionUrl
     */
    const handleClick = (id, actionUrl) => {
        NotifClient.markRead([id]);
        if (actionUrl && actionUrl !== 'undefined') {
            if (actionUrl.startsWith('#')) {
                const route = actionUrl.slice(1);
                if (typeof window.navigate === 'function') {
                    window.closeSlideover?.();
                    window.navigate(route);
                }
            }
        }
    };

    // ─── DATA FETCHING ────────────────────────────────────────────────────────

    /**
     * Fetch notifications from server.
     */
    const fetchNotifications = async () => {
        try {
            if (!window.FundFlowAPI?.isAuthenticated()) return;
            const token = window.TokenStore?.get();
            if (!token) return;

            const response = await fetch('/api/notifications', {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (!response.ok) return;

            const data = await response.json();
            _notifications = data.notifications || [];
            _unreadCount = data.unreadCount || 0;
            renderBell();
        } catch {
            // Silent fail — polling will retry
        }
    };

    /**
     * Mark all notifications as read.
     */
    const markAllRead = async () => {
        try {
            const token = window.TokenStore?.get();
            if (!token) return;
            await fetch('/api/notifications/read', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({})
            });
            _notifications.forEach(n => n.read = true);
            _unreadCount = 0;
            renderBell();
        } catch { /* silent */ }
    };

    /**
     * Mark specific notifications as read.
     * @param {string[]} ids
     */
    const markRead = async (ids) => {
        try {
            const token = window.TokenStore?.get();
            if (!token) return;
            await fetch('/api/notifications/read', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ ids })
            });
            _notifications.filter(n => ids.includes(n.id)).forEach(n => n.read = true);
            _unreadCount = Math.max(0, _unreadCount - ids.length);
            renderBell();
        } catch { /* silent */ }
    };

    // ─── SSE CONNECTION ───────────────────────────────────────────────────────

    /**
     * Open an SSE connection for real-time notifications.
     */
    const connectSSE = () => {
        const token = window.TokenStore?.get();
        if (!token || !window.EventSource) {
            startPolling();
            return;
        }

        if (_sseSource) {
            _sseSource.close();
            _sseSource = null;
        }

        try {
            _sseSource = new EventSource(`/api/notifications/stream?token=${token}`);

            _sseSource.addEventListener('connected', () => {
                _connected = true;
                stopPolling();
            });

            _sseSource.addEventListener('notification', (e) => {
                try {
                    const notif = JSON.parse(e.data);
                    _notifications.unshift(notif);
                    _unreadCount++;
                    renderBell();

                    // Show toast for critical/warning notifications
                    if (notif.severity === 'critical' || notif.severity === 'warning') {
                        const type = notif.severity === 'critical' ? 'error' : 'warning';
                        if (typeof window.showToast === 'function') {
                            window.showToast(notif.title, type);
                        }
                    }
                } catch { /* malformed event */ }
            });

            _sseSource.addEventListener('backfill', (e) => {
                try {
                    const data = JSON.parse(e.data);
                    if (data.notifications) {
                        _notifications = [...data.notifications, ..._notifications.slice(0, 40)];
                        _unreadCount = _notifications.filter(n => !n.read).length;
                        renderBell();
                    }
                } catch { /* ignore */ }
            });

            _sseSource.onerror = () => {
                _connected = false;
                _sseSource?.close();
                _sseSource = null;
                // Reconnect after delay
                if (_reconnectTimer) clearTimeout(_reconnectTimer);
                _reconnectTimer = setTimeout(connectSSE, SSE_RECONNECT_DELAY);
                startPolling(); // Fallback while reconnecting
            };
        } catch {
            startPolling();
        }
    };

    const startPolling = () => {
        if (_pollTimer) return;
        _pollTimer = setInterval(fetchNotifications, POLL_INTERVAL_MS);
    };

    const stopPolling = () => {
        if (_pollTimer) {
            clearInterval(_pollTimer);
            _pollTimer = null;
        }
    };

    // ─── PUBLIC API ───────────────────────────────────────────────────────────

    const NotifClient = {
        openPanel,
        handleClick,
        markAllRead,
        markRead,
        refresh: fetchNotifications,

        /**
         * Initialise — call after user logs in.
         */
        init() {
            fetchNotifications().then(() => {
                connectSSE();
            });
        },

        /**
         * Teardown — call on logout.
         */
        destroy() {
            _sseSource?.close();
            _sseSource = null;
            stopPolling();
            if (_reconnectTimer) clearTimeout(_reconnectTimer);
            _notifications = [];
            _unreadCount = 0;
            _connected = false;
            const bell = document.getElementById('notif-bell-wrapper');
            if (bell) bell.remove();
        },

        getUnreadCount: () => _unreadCount,
        getNotifications: () => [..._notifications],
        isConnected: () => _connected
    };

    window.NotifClient = NotifClient;

    // Auto-init when user becomes available (app.js sets currentUser)
    let _initPoll = setInterval(() => {
        if (typeof window.currentUser !== 'undefined' && window.currentUser) {
            clearInterval(_initPoll);
            NotifClient.init();
        }
    }, 500);

    // Re-init on login state change
    document.addEventListener('fundflow:login', () => NotifClient.init());
    document.addEventListener('fundflow:logout', () => NotifClient.destroy());

})(window);
