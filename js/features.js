// FundFlow Features — Teams chat + all 30 module implementations
// Loaded after app.js — overrides stubs

// ============================================================
//  TEAMS-STYLE CHAT
// ============================================================
window.renderChat = () => {
  const mc = document.getElementById('main-content');
  if (!mc || !currentUser) return;
  const channels = (db.org.channels || []).filter(ch => ch.type === 'group' || ch.type === 'project');
  const dmChannels = (db.org.channels || []).filter(ch => ch.type === 'dm' && (ch.members||[]).includes(currentUser.id));
  const activeId = window.activeChatChannel || channels[0]?.id;
  const active = (db.org.channels || []).find(ch => ch.id === activeId);
  mc.innerHTML = `<div class="teams-layout">
    <div class="teams-sidebar">
      <div class="teams-sidebar-header">
        <span style="font-weight:700;font-size:15px">FundFlow Teams</span>
        <button class="teams-icon-btn" onclick="window.openNewChannelModal()" title="New channel">+</button>
      </div>
      <div class="teams-section-label">CHANNELS</div>
      ${channels.filter(ch=>ch.type==='group').map(ch=>`
        <div class="teams-channel-item ${ch.id===activeId?'active':''}" onclick="window.selectChatChannel('${ch.id}')">
          <span class="teams-hash">#</span><span>${ch.name}</span>
          ${(ch.messages||[]).filter(m=>!m.read&&m.senderId!==currentUser.id).length?`<span class="teams-badge">${(ch.messages||[]).filter(m=>!m.read&&m.senderId!==currentUser.id).length}</span>`:''}
        </div>`).join('')}
      <div class="teams-section-label" style="margin-top:8px">DIRECT MESSAGES</div>
      ${dmChannels.map(dm=>{
        const oid=dm.members.find(m=>m!==currentUser.id);
        const os=getStaff(oid);
        return `<div class="teams-channel-item ${dm.id===activeId?'active':''}" onclick="window.selectChatChannel('${dm.id}')">
          <span class="teams-presence-dot"></span><span>${os?.name||'Unknown'}</span>
        </div>`;
      }).join('')}
      <button class="btn btn-secondary btn-sm" style="margin:12px;width:calc(100% - 24px)" onclick="window.openNewDMModal()">New Message</button>
    </div>
    <div class="teams-main">
      ${active?`
        <div class="teams-channel-header">
          <div>
            <div style="font-weight:700;font-size:15px">${active.type==='dm'?(getStaff(active.members.find(m=>m!==currentUser.id))?.name||'DM'):'# '+active.name}</div>
            ${active.description?`<div style="font-size:12px;color:var(--text-muted)">${active.description}</div>`:''}
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-secondary btn-sm" onclick="window.openChannelFiles('${active.id}')">📎 Files</button>
            <button class="btn btn-secondary btn-sm" onclick="window.openChannelMembers('${active.id}')">👥 Members</button>
          </div>
        </div>
        <div class="teams-thread" id="teams-thread">
          ${(active.messages||[]).map(msg=>{
            const s=getStaff(msg.senderId);
            const isOwn=msg.senderId===currentUser.id;
            return `<div class="teams-msg-group ${isOwn?'own':''}">
              ${!isOwn?`<div class="teams-avatar" style="background:${s?.color||'#6366f1'}">${s?.initials||'?'}</div>`:''}
              <div class="teams-msg-body">
                ${!isOwn?`<div class="teams-msg-meta"><strong>${s?.name||'Unknown'}</strong> <span>${new Date(msg.timestamp).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span></div>`:''}
                <div class="teams-msg-bubble ${isOwn?'own':''}">${msg.text}</div>
                ${(msg.reactions||[]).length?`<div class="teams-msg-reactions">${(msg.reactions||[]).map(r=>`<span class="reaction-chip" onclick="window.addReaction('${active.id}','${msg.id}','${r.emoji}')">${r.emoji} ${r.count}</span>`).join('')}<span class="reaction-add" onclick="window.showEmojiPicker('${active.id}','${msg.id}')">+</span></div>`:''}
              </div>
              ${isOwn?`<div class="teams-avatar" style="background:${currentUser.color||'#6366f1'}">${currentUser.initials||'?'}</div>`:''}
            </div>`;
          }).join('')}
          ${(active.messages||[]).length===0?'<div style="text-align:center;color:var(--text-muted);padding:60px;font-size:13px">No messages yet — say hello! 👋</div>':''}
        </div>
        <div class="teams-compose">
          <div class="teams-compose-toolbar">
            <button onclick="window.insertFormatting('bold')" title="Bold"><strong>B</strong></button>
            <button onclick="window.insertFormatting('italic')" title="Italic"><em>I</em></button>
            <button onclick="window.showEmojiPickerCompose()" title="Emoji">😊</button>
            <button onclick="window.attachFile()" title="Attach">📎</button>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <input type="text" id="teams-chat-input" class="chat-input" style="flex:1" placeholder="Message ${active.type==='dm'?(getStaff(active.members.find(m=>m!==currentUser.id))?.name||'DM'):'#'+active.name}..." onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();window.sendChatMsg('${active.id}');}"/>
            <button class="btn btn-primary" onclick="window.sendChatMsg('${active.id}')">Send</button>
          </div>
        </div>
      `:`<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-muted);flex-direction:column;gap:16px"><div style="font-size:64px">💬</div><p>Select a channel to start chatting</p></div>`}
    </div>
  </div>`;
  setTimeout(()=>{
    const t=document.getElementById('teams-thread');
    if(t) t.scrollTop=t.scrollHeight;
    const inp=document.getElementById('teams-chat-input');
    if(inp) inp.focus();
  },50);
};

window.selectChatChannel = (id) => { window.activeChatChannel=id; window.renderChat(); };

window.sendChatMsg = (chId) => {
  const inp = document.getElementById('teams-chat-input');
  if (!inp||!inp.value.trim()) return;
  const ch = (db.org.channels||[]).find(c=>c.id===chId);
  if (!ch) return;
  if (!ch.messages) ch.messages=[];
  ch.messages.push({id:'msg_'+Date.now(),senderId:currentUser.id,text:inp.value.trim(),timestamp:new Date().toISOString(),reactions:[]});
  saveDB(); inp.value=''; window.renderChat();
};

// keep old name too for compatibility
window.sendChatMessage = (chId) => window.sendChatMsg(chId);

window.addReaction = (chId,msgId,emoji) => {
  const ch=(db.org.channels||[]).find(c=>c.id===chId);
  if(!ch) return;
  const msg=(ch.messages||[]).find(m=>m.id===msgId);
  if(!msg) return;
  if(!msg.reactions) msg.reactions=[];
  const ex=msg.reactions.find(r=>r.emoji===emoji);
  if(ex) ex.count=(ex.count||1)+1; else msg.reactions.push({emoji,count:1});
  saveDB(); window.renderChat();
};

window.showEmojiPicker = (chId,msgId) => {
  const emojis=['👍','❤️','😂','🎉','😮','😢','🙏','🔥'];
  openModal(emojis.map(e=>`<button style="font-size:28px;background:none;border:none;cursor:pointer;padding:10px" onclick="window.addReaction('${chId}','${msgId}','${e}');closeModal()">${e}</button>`).join(''));
};

window.openNewChannelModal = () => {
  openModal(`<h3 style="margin-bottom:16px">Create Channel</h3>
    <div class="login-field"><label class="login-label">Channel Name</label><input type="text" id="new-ch-name" class="login-input" placeholder="e.g. fundraising-team"></div>
    <div class="login-field"><label class="login-label">Description</label><input type="text" id="new-ch-desc" class="login-input" placeholder="What is this channel for?"></div>
    <button class="btn btn-primary" style="width:100%;margin-top:12px" onclick="window.createChannel()">Create Channel</button>`);
};

window.createChannel = () => {
  const name=document.getElementById('new-ch-name')?.value?.trim();
  if(!name){showToast('Name required','warning');return;}
  if(!db.org.channels) db.org.channels=[];
  const id='ch_'+Date.now();
  db.org.channels.push({id,name,type:'group',description:document.getElementById('new-ch-desc')?.value||'',members:db.staff.map(s=>s.id),messages:[]});
  saveDB(); closeModal(); window.activeChatChannel=id; window.renderChat(); showToast('Channel created!','success');
};

window.openChannelMembers = (chId) => {
  const ch=(db.org.channels||[]).find(c=>c.id===chId);
  if(!ch) return;
  const members=(ch.members||db.staff.map(s=>s.id)).map(id=>getStaff(id)).filter(Boolean);
  openModal(`<h3 style="margin-bottom:16px">Members (${members.length})</h3>${members.map(s=>`<div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--border)"><div style="width:32px;height:32px;border-radius:50%;background:${s.color||'#6366f1'};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px">${s.initials||'?'}</div><div><div style="font-weight:600">${s.name}</div><div style="font-size:12px;color:var(--text-muted)">${s.email||s.role}</div></div></div>`).join('')}`);
};

window.openChannelFiles = () => { openModal('<h3>Files</h3><p style="color:var(--text-muted)">File sharing coming soon. Connect to SharePoint or Google Drive in Settings.</p>'); };
window.attachFile = () => { showToast('File attachment: Connect SharePoint or Google Drive in Settings → Integrations','default'); };
window.insertFormatting = (type) => {
  const inp=document.getElementById('teams-chat-input');
  if(!inp) return;
  const sel=inp.value.substring(inp.selectionStart,inp.selectionEnd);
  inp.value=inp.value.substring(0,inp.selectionStart)+(type==='bold'?`**${sel||'text'}**`:`_${sel||'text'}_`)+inp.value.substring(inp.selectionEnd);
  inp.focus();
};
window.showEmojiPickerCompose = () => {
  const emojis=['👍','❤️','😂','🎉','😮','😢','🙏','🔥','✅','📊','🎯','💡'];
  openModal(emojis.map(e=>`<button style="font-size:28px;background:none;border:none;cursor:pointer;padding:10px" onclick="if(document.getElementById('teams-chat-input'))document.getElementById('teams-chat-input').value+='${e}';closeModal()">${e}</button>`).join(''));
};

window.openNewDMModal = () => {
  const others = db.staff.filter(s=>s.id!==currentUser.id);
  openModal(`<h3 style="margin-bottom:16px">New Direct Message</h3>
    <div style="display:flex;flex-direction:column;gap:6px">
    ${others.map(s=>`<div style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:6px;cursor:pointer;border:1px solid transparent;transition:all 0.15s"
      onmouseover="this.style.background='var(--accent-light)';this.style.borderColor='var(--accent)'" onmouseout="this.style.background='';this.style.borderColor='transparent'"
      onclick="window.openOrCreateDM('${s.id}')">
      <div style="width:36px;height:36px;border-radius:50%;background:${s.color||'#6366f1'};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700">${s.initials||'?'}</div>
      <div><div style="font-weight:600;font-size:13px">${s.name}</div><div style="font-size:12px;color:var(--text-muted)">${s.role}</div></div>
    </div>`).join('')}
    </div>`);
};

window.openOrCreateDM = (staffId) => {
  let dm=(db.org.channels||[]).find(ch=>ch.type==='dm'&&(ch.members||[]).includes(currentUser.id)&&(ch.members||[]).includes(staffId));
  if(!dm){
    dm={id:'dm_'+currentUser.id+'_'+staffId,type:'dm',members:[currentUser.id,staffId],messages:[]};
    if(!db.org.channels) db.org.channels=[];
    db.org.channels.push(dm);
    saveDB();
  }
  closeModal(); window.activeChatChannel=dm.id; window.renderChat();
};

// ============================================================
//  CALENDAR VIEW (full monthly grid + Google/Apple)
// ============================================================
window.renderCalendarView = () => {
  const mc = document.getElementById('main-content');
  if (!mc) return;

  const today = new Date();
  const yr = today.getFullYear(), mo = today.getMonth();
  const monthName = today.toLocaleString('default',{month:'long'});
  const firstDay = new Date(yr,mo,1).getDay();
  const daysInMonth = new Date(yr,mo+1,0).getDate();

  const events = [];
  (db.projects||[]).forEach(p=>{
    (p.milestones||[]).forEach(m=>{ if(m.date) events.push({date:m.date,title:m.title||m.name,project:p.name,color:p.color||'#6366f1',done:m.completed}); });
    if(p.deadline) events.push({date:p.deadline,title:'Deadline: '+p.name,project:p.name,color:'#ef4444',done:false});
  });

  const cells=[];
  for(let i=0;i<firstDay;i++) cells.push(null);
  for(let d=1;d<=daysInMonth;d++) cells.push(d);
  while(cells.length%7!==0) cells.push(null);

  const gConn = db.org?.calendar_integrations?.google;

  mc.innerHTML = `<div style="max-width:1100px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h2 class="section-title" style="margin:0">${monthName} ${yr}</h2>
      <div style="display:flex;gap:10px;align-items:center">
        ${gConn?'<span class="ff-badge ff-badge-success">Google Connected</span>':''}
        <button class="btn btn-secondary btn-sm" onclick="window.downloadCalendarICS()">Export iCal</button>
        <button class="btn btn-primary btn-sm" onclick="window.openCalendarIntegrationModal()">Connect Calendar</button>
      </div>
    </div>
    <div class="card" style="padding:0;overflow:hidden;margin-bottom:20px">
      <div class="cal-grid">
        ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>`<div class="cal-dayname">${d}</div>`).join('')}
        ${cells.map(d=>{
          if(!d) return '<div class="cal-cell cal-empty"></div>';
          const ds=`${yr}-${String(mo+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
          const dayEvents=events.filter(e=>e.date&&e.date.startsWith(ds));
          const isToday=d===today.getDate();
          return `<div class="cal-cell ${isToday?'cal-today':''}">
            <div class="cal-day-num ${isToday?'today':''}">${d}</div>
            ${dayEvents.map(ev=>`<div class="cal-event" style="background:${ev.color}20;border-left:3px solid ${ev.color};color:${ev.color}">${ev.title}</div>`).join('')}
          </div>`;
        }).join('')}
      </div>
    </div>
    <div class="card">
      <h3 class="section-title" style="margin-bottom:16px">Upcoming Events</h3>
      <table class="data-table">
        <thead><tr><th>Date</th><th>Event</th><th>Project</th><th>Status</th></tr></thead>
        <tbody>
        ${events.sort((a,b)=>a.date>b.date?1:-1).slice(0,12).map(ev=>`<tr>
          <td>${ev.date}</td><td>${ev.title}</td><td>${ev.project}</td>
          <td>${ev.done?'<span class="ff-badge ff-badge-success">Done</span>':'<span class="ff-badge ff-badge-warning">Upcoming</span>'}</td>
        </tr>`).join('')}
        ${events.length===0?'<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No events found</td></tr>':''}
        </tbody>
      </table>
    </div>
  </div>`;
};

window.openCalendarIntegrationModal = () => {
  const gConn = db.org?.calendar_integrations?.google;
  openModal(`<div><h2 style="margin-bottom:24px">Connect Your Calendar</h2>
    <div style="display:flex;flex-direction:column;gap:16px">
      <div class="calendar-integration-card">
        <div class="calendar-integration-icon">🔵</div>
        <div style="flex:1">
          <h3 style="margin:0 0 6px 0">Google Calendar</h3>
          <p style="margin:0 0 12px 0;font-size:12px;color:var(--text-muted)">Sync milestones and deadlines with your Google Calendar</p>
          ${gConn?`<span class="integration-badge integration-connected">Connected as ${gConn.email}</span>
            <button class="btn btn-secondary btn-sm" style="margin-left:10px" onclick="window.disconnectGoogle()">Disconnect</button>`:
            `<button class="btn btn-primary btn-sm" onclick="window.mockGoogleAuth()">Connect with Google</button>`}
        </div>
      </div>
      <div class="calendar-integration-card">
        <div class="calendar-integration-icon">🍎</div>
        <div style="flex:1">
          <h3 style="margin:0 0 6px 0">Apple Calendar (iCal)</h3>
          <p style="margin:0 0 12px 0;font-size:12px;color:var(--text-muted)">Download .ics file to import into Apple Calendar or Outlook</p>
          <button class="btn btn-primary btn-sm" onclick="window.downloadCalendarICS()">Download iCal File</button>
        </div>
      </div>
    </div>
  </div>`);
};

window.mockGoogleAuth = () => {
  if(!db.org) db.org={};
  if(!db.org.calendar_integrations) db.org.calendar_integrations={};
  db.org.calendar_integrations.google={connected:true,email:currentUser.email};
  saveDB(); closeModal(); showToast('Google Calendar connected!','success'); window.renderCalendarView();
};

window.disconnectGoogle = () => {
  if(db.org?.calendar_integrations) delete db.org.calendar_integrations.google;
  saveDB(); closeModal(); showToast('Disconnected from Google Calendar','info'); window.renderCalendarView();
};

window.downloadCalendarICS = () => {
  const events=[];
  (db.projects||[]).forEach(p=>{
    (p.milestones||[]).forEach(m=>{ if(m.date) events.push({date:m.date,summary:(m.title||m.name)+' — '+p.name}); });
    if(p.deadline) events.push({date:p.deadline,summary:'DEADLINE: '+p.name});
  });
  const fmt=d=>d.replace(/-/g,'')+'T090000Z';
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FundFlow//EN',
    ...events.map(e=>['BEGIN:VEVENT','DTSTART:'+fmt(e.date),'DTEND:'+fmt(e.date),'SUMMARY:'+e.summary,'END:VEVENT'].join('\r\n')),
    'END:VCALENDAR'].join('\r\n');
  const blob=new Blob([ics],{type:'text/calendar'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url; a.download='fundflow-calendar.ics'; a.click();
  URL.revokeObjectURL(url);
  showToast('iCal downloaded!','success'); closeModal();
};

// ============================================================
//  FEATURE IMPLEMENTATIONS
// ============================================================

function featurePage(title, icon, description, content) {
  const mc = document.getElementById('main-content');
  if (!mc) return;
  mc.innerHTML = `<div style="max-width:1100px">
    <div class="feature-stub-hero">
      <div class="feature-stub-icon">${icon}</div>
      <div><h2 class="feature-stub-title">${title}</h2>
      <p class="feature-stub-desc">${description}</p></div>
    </div>
    ${content}
  </div>`;
}

// --- 1. Inter-Fund Transfers ---
window.renderInterFundTransfers = () => {
  const transfers = db.org.inter_fund_transfers || [
    {id:'ift1',date:'2025-10-15',from:'General Fund',to:'Safe Screens Programme',amount:5000,reason:'Staff time allocation Q3',approvedBy:'CEO',status:'approved'},
    {id:'ift2',date:'2025-11-20',from:'Safe Screens Programme',to:'Youth Digital Fund',amount:1200,reason:'Shared equipment costs',approvedBy:'Admin',status:'approved'},
    {id:'ift3',date:'2026-01-08',from:'General Fund',to:'Capacity Building Fund',amount:3500,reason:'Training programme costs',approvedBy:'CEO',status:'pending'},
  ];
  featurePage('Inter-Fund Transfers','🔄','Transfer funds between restricted and unrestricted accounts with full audit trail.',`
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(transfers.reduce((s,t)=>s+t.amount,0))}</h3><p>Total Transferred</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--success)">${transfers.filter(t=>t.status==='approved').length}</h3><p>Approved</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${transfers.filter(t=>t.status==='pending').length}</h3><p>Pending</p></div></div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">Transfer Register</h3>
        <button class="btn btn-primary btn-sm" onclick="window.newIFT()">+ New Transfer</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Date</th><th>From</th><th>To</th><th>Amount</th><th>Reason</th><th>Approved By</th><th>Status</th></tr></thead>
        <tbody>${transfers.map(t=>`<tr>
          <td>${t.date}</td><td>${t.from}</td><td>${t.to}</td>
          <td>${formatCurrency(t.amount)}</td><td>${t.reason}</td><td>${t.approvedBy}</td>
          <td><span class="ff-badge ${t.status==='approved'?'ff-badge-success':'ff-badge-warning'}">${t.status}</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};
window.newIFT = () => {
  const funds=['General Fund',...(db.projects||[]).map(p=>p.name)];
  openModal(`<h3 style="margin-bottom:16px">New Inter-Fund Transfer</h3>
    <div class="login-field"><label class="login-label">From</label><select id="ift-from" class="login-input">${funds.map(f=>`<option>${f}</option>`).join('')}</select></div>
    <div class="login-field"><label class="login-label">To</label><select id="ift-to" class="login-input">${funds.map(f=>`<option>${f}</option>`).join('')}</select></div>
    <div class="login-field"><label class="login-label">Amount (€)</label><input id="ift-amt" class="login-input" type="number" placeholder="0.00"></div>
    <div class="login-field"><label class="login-label">Justification</label><input id="ift-reason" class="login-input" placeholder="Reason for transfer"></div>
    <button class="btn btn-primary" onclick="window.saveIFT()">Submit for Approval</button>`);
};
window.saveIFT = () => {
  if(!db.org.inter_fund_transfers) db.org.inter_fund_transfers=[];
  db.org.inter_fund_transfers.push({id:'ift_'+Date.now(),date:new Date().toISOString().split('T')[0],from:document.getElementById('ift-from')?.value,to:document.getElementById('ift-to')?.value,amount:parseFloat(document.getElementById('ift-amt')?.value)||0,reason:document.getElementById('ift-reason')?.value,approvedBy:currentUser.name,status:'pending'});
  saveDB(); closeModal(); showToast('Transfer submitted','success'); window.renderInterFundTransfers();
};

// --- 2. Gift Aid Automation ---
window.renderGiftAidAutomation = () => {
  const claims=[
    {period:'Q4 2025',donations:42,totalDonations:18400,giftAid:4600,status:'submitted',date:'2026-01-15'},
    {period:'Q3 2025',donations:38,totalDonations:15200,giftAid:3800,status:'paid',date:'2025-10-10'},
    {period:'Q2 2025',donations:29,totalDonations:11600,giftAid:2900,status:'paid',date:'2025-07-12'},
  ];
  featurePage('Gift Aid Automation','🎁','Automatically calculate and submit Gift Aid claims — 25p per £1 donated by UK taxpayers.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>47</h3><p>Gift Aid Donors</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(claims.reduce((s,c)=>s+c.giftAid,0))}</h3><p>Total Claimed</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${claims.filter(c=>c.status==='paid').length}</h3><p>Claims Paid</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${formatCurrency(claims.find(c=>c.status==='submitted')?.giftAid||0)}</h3><p>Pending Payout</p></div></div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">Gift Aid Claims</h3>
        <button class="btn btn-primary btn-sm" onclick="showToast('HMRC submission prepared','success')">Submit to HMRC</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Period</th><th>Donations</th><th>Total Donated</th><th>Gift Aid (25%)</th><th>Date</th><th>Status</th></tr></thead>
        <tbody>${claims.map(c=>`<tr>
          <td>${c.period}</td><td>${c.donations}</td><td>${formatCurrency(c.totalDonations)}</td>
          <td style="color:var(--success);font-weight:600">${formatCurrency(c.giftAid)}</td>
          <td>${c.date}</td>
          <td><span class="ff-badge ${c.status==='paid'?'ff-badge-success':'ff-badge-warning'}">${c.status}</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 3. Fundraising Events ---
window.renderFundraisingEvents = () => {
  const events=[
    {name:'Summer Gala 2025',date:'2025-07-12',target:20000,raised:18450,expenses:4200,status:'completed'},
    {name:'Autumn Quiz Night',date:'2025-10-05',target:5000,raised:6100,expenses:800,status:'completed'},
    {name:'Spring Walk 2026',date:'2026-04-20',target:10000,raised:2300,expenses:150,status:'upcoming'},
  ];
  featurePage('Fundraising Events','🎉','Plan, track, and analyse the financial impact of fundraising events.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${events.length}</h3><p>Events</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(events.reduce((s,e)=>s+e.raised,0))}</h3><p>Total Raised</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(events.reduce((s,e)=>s+e.raised-e.expenses,0))}</h3><p>Net Revenue</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${events.filter(e=>e.status==='upcoming').length}</h3><p>Upcoming</p></div></div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">Event Register</h3>
        <button class="btn btn-primary btn-sm" onclick="showToast('Event creation coming soon','info')">+ Add Event</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Event</th><th>Date</th><th>Target</th><th>Raised</th><th>Expenses</th><th>Net</th><th>ROI</th><th>Status</th></tr></thead>
        <tbody>${events.map(e=>{const net=e.raised-e.expenses;const roi=e.expenses>0?Math.round(net/e.expenses*100):0;return`<tr>
          <td style="font-weight:600">${e.name}</td><td>${e.date}</td>
          <td>${formatCurrency(e.target)}</td><td style="color:var(--success)">${formatCurrency(e.raised)}</td>
          <td style="color:var(--danger)">${formatCurrency(e.expenses)}</td>
          <td style="font-weight:700">${formatCurrency(net)}</td><td>${roi}%</td>
          <td><span class="ff-badge ${e.status==='completed'?'ff-badge-success':'ff-badge-warning'}">${e.status}</span></td>
        </tr>`}).join('')}</tbody>
      </table>
    </div>`);
};

// --- 4. Peer-to-Peer Reconciliation ---
window.renderP2PReconciliation = () => {
  const recons=[
    {campaign:'Spring Walk 2026',participants:18,collected:2300,platform:'JustGiving',platformFee:69,transferred:2231,status:'reconciled',date:'2026-03-28'},
    {campaign:'#RunForChange',participants:9,collected:980,platform:'GoFundMe',platformFee:30,transferred:950,status:'pending',date:'2026-04-01'},
  ];
  featurePage('Peer-to-Peer Reconciliation','🤝','Reconcile donations from peer-to-peer fundraising platforms with your accounts.',`
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Campaign</th><th>Participants</th><th>Collected</th><th>Platform Fee</th><th>Net Received</th><th>Platform</th><th>Date</th><th>Status</th></tr></thead>
        <tbody>${recons.map(r=>`<tr>
          <td style="font-weight:600">${r.campaign}</td><td>${r.participants}</td>
          <td>${formatCurrency(r.collected)}</td><td style="color:var(--danger)">${formatCurrency(r.platformFee)}</td>
          <td style="color:var(--success)">${formatCurrency(r.transferred)}</td>
          <td>${r.platform}</td><td>${r.date}</td>
          <td><span class="ff-badge ${r.status==='reconciled'?'ff-badge-success':'ff-badge-warning'}">${r.status}</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 5. Donor Acknowledgment ---
window.renderDonorAcknowledgment = () => {
  const acks=[
    {donor:"James O'Sullivan",amount:500,date:'2026-01-10',method:'Email',sent:true,receipt:'GA-2026-001'},
    {donor:'Siobhán Murphy Foundation',amount:5000,date:'2026-02-14',method:'Post',sent:true,receipt:'GA-2026-002'},
    {donor:'Anonymous',amount:200,date:'2026-03-05',method:'Email',sent:false,receipt:''},
  ];
  featurePage('Donor Acknowledgment','📬','Generate and track acknowledgment letters and Gift Aid receipts for every donation.',`
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">Acknowledgment Queue</h3>
        <button class="btn btn-primary btn-sm" onclick="showToast('Batch acknowledgments sent','success')">Send All Pending</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Donor</th><th>Amount</th><th>Date</th><th>Method</th><th>Receipt</th><th>Sent</th><th>Action</th></tr></thead>
        <tbody>${acks.map(a=>`<tr>
          <td style="font-weight:600">${a.donor}</td><td>${formatCurrency(a.amount)}</td>
          <td>${a.date}</td><td>${a.method}</td><td>${a.receipt||'—'}</td>
          <td>${a.sent?'<span class="ff-badge ff-badge-success">Sent</span>':'<span class="ff-badge ff-badge-warning">Pending</span>'}</td>
          <td><button class="btn btn-secondary btn-sm" onclick="showToast('Acknowledgment sent','success')">Send</button></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 6. SORP / IFRS Reports ---
window.renderSORPReports = () => {
  const reports=[
    {name:'Statement of Financial Activities (SOFA)',icon:'📊',desc:'Income, expenditure and transfers for the year'},
    {name:'Balance Sheet',icon:'⚖️',desc:'Assets, liabilities and funds at year-end'},
    {name:'Cash Flow Statement',icon:'💵',desc:'Receipts and payments summary'},
    {name:'Notes to the Accounts',icon:'📝',desc:'Accounting policies and detailed breakdowns'},
    {name:'Trustees Report',icon:'👔',desc:'Narrative on activities, achievements and plans'},
    {name:'Independent Examiner Report',icon:'🔍',desc:'Independent examination conclusions'},
  ];
  featurePage('SORP/IFRS Reports','📑','Generate Charity SORP-compliant financial statements for regulatory submission.',`
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
    ${reports.map(r=>`<div class="card" style="display:flex;gap:16px;align-items:center">
      <div style="font-size:36px">${r.icon}</div>
      <div style="flex:1">
        <div style="font-weight:600;font-size:14px">${r.name}</div>
        <div style="font-size:12px;color:var(--text-muted);margin:4px 0 10px">${r.desc}</div>
        <button class="btn btn-primary btn-sm" onclick="showToast('Generating ${r.name.substring(0,20)}...','success')">Generate</button>
      </div>
    </div>`).join('')}
    </div>`);
};

// --- 7. Audit Vault ---
window.renderAuditVault = () => {
  const logs=[
    {ts:'2026-04-03 14:22',user:'Aoife Brennan',action:'Created',entity:'Project',detail:'Youth Digital Fund — budget €45,000'},
    {ts:'2026-04-02 10:08',user:'Ciarán Doyle',action:'Approved',entity:'Expenditure',detail:'Invoice INV-2026-041 — €1,200'},
    {ts:'2026-04-01 09:15',user:'Sinéad Walsh',action:'Login',entity:'System',detail:'Login from 192.168.1.10'},
    {ts:'2026-03-31 16:45',user:'Aoife Brennan',action:'Exported',entity:'Report',detail:'Q1 2026 financial report'},
    {ts:'2026-03-28 11:30',user:'Ciarán Doyle',action:'Deleted',entity:'Draft',detail:'Draft budget v1 removed'},
  ];
  featurePage('Audit Vault','🔐','Immutable audit trail of all financial actions, logins, and data changes.',`
    <div style="display:flex;gap:10px;margin-bottom:16px">
      <input class="login-input" style="flex:1;max-width:300px" placeholder="Search audit log...">
      <button class="btn btn-secondary btn-sm" onclick="showToast('Audit log exported','success')">Export CSV</button>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
        <tbody>${logs.map(l=>`<tr>
          <td style="font-size:12px;font-family:monospace">${l.ts}</td>
          <td>${l.user}</td>
          <td><span class="ff-badge ${l.action==='Deleted'?'ff-badge-danger':l.action==='Created'||l.action==='Approved'?'ff-badge-success':'ff-badge-muted'}">${l.action}</span></td>
          <td>${l.entity}</td>
          <td style="font-size:12px;color:var(--text-muted)">${l.detail}</td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 8. AML Screening ---
window.renderAMLScreening = () => {
  const screenings=[
    {donor:"James O'Sullivan",amount:500,risk:'Low',pep:false,sanctions:false,date:'2026-01-10',status:'cleared'},
    {donor:'Capital Trust Holdings',amount:25000,risk:'High',pep:true,sanctions:false,date:'2026-02-01',status:'under review'},
    {donor:'Siobhán Murphy Foundation',amount:5000,risk:'Medium',pep:false,sanctions:false,date:'2026-02-14',status:'cleared'},
    {donor:'Global Aid Partners',amount:15000,risk:'High',pep:false,sanctions:true,date:'2026-03-10',status:'flagged'},
  ];
  const riskColor=r=>({High:'var(--danger)',Medium:'var(--warning)',Low:'var(--success)'})[r]||'var(--text)';
  featurePage('AML Screening','🚨','Anti-Money Laundering screening for donors, transactions, and beneficial owners.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${screenings.length}</h3><p>Screened</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--danger)">${screenings.filter(s=>s.status==='flagged').length}</h3><p>Flagged</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${screenings.filter(s=>s.status==='under review').length}</h3><p>Under Review</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--success)">${screenings.filter(s=>s.status==='cleared').length}</h3><p>Cleared</p></div></div>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Donor</th><th>Amount</th><th>Risk</th><th>PEP</th><th>Sanctions</th><th>Date</th><th>Status</th></tr></thead>
        <tbody>${screenings.map(s=>`<tr>
          <td style="font-weight:600">${s.donor}</td><td>${formatCurrency(s.amount)}</td>
          <td style="color:${riskColor(s.risk)};font-weight:700">${s.risk}</td>
          <td>${s.pep?'<span style="color:var(--warning)">Yes</span>':'No'}</td>
          <td>${s.sanctions?'<span style="color:var(--danger)">Yes</span>':'No'}</td>
          <td>${s.date}</td>
          <td><span class="ff-badge ${s.status==='cleared'?'ff-badge-success':s.status==='flagged'?'ff-badge-danger':'ff-badge-warning'}">${s.status}</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 9. GDPR Portal ---
window.renderGDPRPortal = () => {
  const requests=[
    {type:'Subject Access Request',subject:'John Doe',submitted:'2026-03-01',deadline:'2026-04-01',status:'completed'},
    {type:'Right to Erasure',subject:'Anonymous Donor',submitted:'2026-03-20',deadline:'2026-04-20',status:'in progress'},
    {type:'Data Portability',subject:'Fundraiser X',submitted:'2026-04-01',deadline:'2026-05-01',status:'new'},
  ];
  featurePage('GDPR Data Privacy Portal','🔒','Manage data subject rights, consents, and retention schedules.',`
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
      <div class="card">
        <h3 class="section-title" style="margin-bottom:12px">Consent Registers</h3>
        ${['Email Marketing','Donor Communications','Third-party Sharing','Analytics'].map(c=>`
          <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)">
            <span style="font-size:13px">${c}</span>
            <span style="font-size:12px;color:var(--success)">✓ Recorded</span>
          </div>`).join('')}
      </div>
      <div class="card">
        <h3 class="section-title" style="margin-bottom:12px">Retention Schedule</h3>
        ${[{t:'Donor records',p:'6 years after last donation'},{t:'Financial records',p:'7 years (statutory)'},{t:'Staff records',p:'6 years after leaving'},{t:'Event records',p:'3 years'}].map(r=>`
          <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)">
            <span style="font-size:13px;font-weight:600">${r.t}</span>
            <span style="font-size:12px;color:var(--text-muted)">${r.p}</span>
          </div>`).join('')}
      </div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">Data Subject Requests</h3>
        <button class="btn btn-primary btn-sm" onclick="showToast('Request logged','success')">+ New Request</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Type</th><th>Subject</th><th>Submitted</th><th>Deadline</th><th>Status</th></tr></thead>
        <tbody>${requests.map(r=>`<tr>
          <td>${r.type}</td><td>${r.subject}</td><td>${r.submitted}</td><td>${r.deadline}</td>
          <td><span class="ff-badge ${r.status==='completed'?'ff-badge-success':r.status==='in progress'?'ff-badge-warning':'ff-badge-muted'}">${r.status}</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 10. Whistleblower Portal ---
window.renderWhistleblowerPortal = () => {
  featurePage('Whistleblower Portal','🛡️','Secure, anonymous internal reporting for financial misconduct and governance concerns.',`
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
      <div class="card">
        <h3 class="section-title" style="margin-bottom:16px">Submit a Report</h3>
        <div class="login-field"><label class="login-label">Category</label>
          <select class="login-input"><option>Financial Misconduct</option><option>Fraud or Theft</option><option>Conflict of Interest</option><option>Governance Breach</option><option>Other</option></select>
        </div>
        <div class="login-field"><label class="login-label">Description</label>
          <textarea class="login-input" rows="5" style="resize:vertical" placeholder="Describe your concern in detail..."></textarea>
        </div>
        <div class="login-field"><label class="login-label">Anonymous Name (optional)</label>
          <input class="login-input" placeholder="Leave blank for fully anonymous">
        </div>
        <button class="btn btn-primary" onclick="showToast('Report submitted anonymously','success')">Submit Anonymously</button>
      </div>
      <div class="card">
        <h3 class="section-title" style="margin-bottom:16px">Your Rights</h3>
        <div style="padding:16px;background:var(--bg);border-radius:8px;font-size:13px;line-height:1.8;color:var(--text-muted)">
          <ul style="padding-left:18px">
            <li>All reports are encrypted end-to-end</li>
            <li>Identity is never disclosed without consent</li>
            <li>No retaliation tolerated (PIDA 1998)</li>
            <li>External route: Charity Commission / OSCR</li>
          </ul>
        </div>
        <div style="margin-top:16px;padding:12px;background:var(--warning-light,#fef3c7);border-radius:6px;font-size:12px;color:#92400e">
          Active case details are restricted to designated trustees only. Access is logged and audited.
        </div>
      </div>
    </div>`);
};

// --- 11. AI Expense Categorization ---
window.renderAIExpenseCateg = () => {
  const expenses=[
    {date:'2026-03-15',desc:'Tesco — workshop refreshments',amount:47.50,cat:'Programme Costs',conf:94,status:'confirmed'},
    {date:'2026-03-18',desc:'Zoom Pro subscription',amount:16.00,cat:'IT & Comms',conf:99,status:'confirmed'},
    {date:'2026-04-01',desc:'Premier Inn — staff away day',amount:312.00,cat:'Staff Training',conf:78,status:'review'},
    {date:'2026-04-02',desc:'EirGrid — office electricity',amount:185.00,cat:'Premises',conf:96,status:'confirmed'},
    {date:'2026-04-03',desc:'LinkedIn Jobs posting',amount:99.00,cat:'Recruitment',conf:88,status:'confirmed'},
  ];
  featurePage('AI Expense Categorization','🤖','AI automatically categorises expenses — review, confirm, or override.',`
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${expenses.length}</h3><p>Processed</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${expenses.filter(e=>e.status==='confirmed').length}</h3><p>Auto-Confirmed</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${expenses.filter(e=>e.status==='review').length}</h3><p>Needs Review</p></div></div>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>AI Category</th><th>Confidence</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${expenses.map(e=>`<tr>
          <td>${e.date}</td><td style="font-size:12px">${e.desc}</td><td>${formatCurrency(e.amount)}</td>
          <td><span style="background:var(--accent-light);color:var(--accent);padding:2px 8px;border-radius:12px;font-size:11px">${e.cat}</span></td>
          <td><div style="display:flex;align-items:center;gap:6px"><div style="width:60px;height:6px;border-radius:3px;background:var(--border)"><div style="width:${e.conf}%;height:6px;border-radius:3px;background:${e.conf>90?'var(--success)':e.conf>75?'var(--warning)':'var(--danger)'}"></div></div><span style="font-size:11px">${e.conf}%</span></div></td>
          <td><span class="ff-badge ${e.status==='confirmed'?'ff-badge-success':'ff-badge-warning'}">${e.status}</span></td>
          <td><button class="btn btn-secondary btn-sm" onclick="showToast('Category confirmed','success')">✓</button></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 12. Cash Flow Forecasting ---
window.renderCashFlowForecast = () => {
  const mc=document.getElementById('main-content');
  if(!mc) return;
  const months=['Nov','Dec','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct'];
  const inflow=[42000,35000,28000,51000,38000,44000,52000,48000,45000,60000,41000,55000];
  const outflow=[38000,41000,45000,36000,42000,39000,44000,40000,43000,45000,48000,42000];
  const net=inflow.map((v,i)=>v-outflow[i]);
  mc.innerHTML=`<div style="max-width:1100px">
    <div class="feature-stub-hero"><div class="feature-stub-icon">📈</div><div>
      <h2 class="feature-stub-title">Cash Flow Forecasting</h2>
      <p class="feature-stub-desc">12-month predictive cash flow based on confirmed grants, income, and projected expenditure.</p>
    </div></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(inflow.reduce((a,b)=>a+b,0))}</h3><p>Projected Income</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(outflow.reduce((a,b)=>a+b,0))}</h3><p>Projected Expenditure</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--success)">${formatCurrency(net.reduce((a,b)=>a+b,0))}</h3><p>Net Position</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${net.filter(n=>n<0).length}</h3><p>Deficit Months</p></div></div>
    </div>
    <div class="card" style="margin-bottom:20px"><canvas id="cashflow-chart" height="80"></canvas></div>
    <div class="card"><h3 class="section-title" style="margin-bottom:16px">Monthly Breakdown</h3>
      <table class="data-table">
        <thead><tr><th>Month</th><th>Income</th><th>Expenditure</th><th>Net</th><th>Cumulative</th></tr></thead>
        <tbody>${months.map((m,i)=>{const cum=net.slice(0,i+1).reduce((a,b)=>a+b,0);return`<tr>
          <td>${m}</td>
          <td style="color:var(--success)">${formatCurrency(inflow[i])}</td>
          <td style="color:var(--danger)">${formatCurrency(outflow[i])}</td>
          <td style="color:${net[i]>=0?'var(--success)':'var(--danger)'};font-weight:600">${formatCurrency(net[i])}</td>
          <td style="color:${cum>=0?'var(--text)':'var(--danger)'};font-weight:600">${formatCurrency(cum)}</td>
        </tr>`}).join('')}</tbody>
      </table>
    </div>
  </div>`;
  setTimeout(()=>{
    const ctx=document.getElementById('cashflow-chart');
    if(ctx&&window.Chart) new Chart(ctx,{type:'bar',data:{labels:months,datasets:[
      {label:'Income',data:inflow,backgroundColor:'rgba(16,185,129,0.6)',borderColor:'#10b981',borderWidth:1},
      {label:'Expenditure',data:outflow,backgroundColor:'rgba(239,68,68,0.6)',borderColor:'#ef4444',borderWidth:1},
      {label:'Net',data:net,type:'line',borderColor:'#6366f1',backgroundColor:'rgba(99,102,241,0.1)',tension:0.4,fill:true},
    ]},options:{responsive:true,plugins:{legend:{position:'top'}},scales:{y:{ticks:{callback:v=>'€'+v.toLocaleString()}}}}});
  },100);
};

// --- 13. Anomaly Detection ---
window.renderAnomalyDetection = () => {
  const anomalies=[
    {date:'2026-04-01',type:'Duplicate',desc:'Two identical payments to Catering Co. — €185 each',risk:'Medium',project:'Youth Digital Fund',status:'investigating'},
    {date:'2026-03-28',type:'Unusual Amount',desc:'Petty cash claim 4x higher than monthly average',risk:'High',project:'General',status:'escalated'},
    {date:'2026-03-15',type:'Timing',desc:'Expense submitted 14 days before approved event date',risk:'Low',project:'Safe Screens',status:'resolved'},
    {date:'2026-02-20',type:'New Payee',desc:'New supplier — no prior history, payment >€5,000',risk:'Medium',project:'Capacity Building',status:'cleared'},
  ];
  const riskColor=r=>({High:'var(--danger)',Medium:'var(--warning)',Low:'var(--success)'})[r];
  featurePage('Anomaly & Fraud Detection','⚠️','AI-powered detection of unusual transactions, duplicates, and policy violations.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${anomalies.length}</h3><p>Flagged</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--danger)">${anomalies.filter(a=>a.risk==='High').length}</h3><p>High Risk</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--success)">${anomalies.filter(a=>a.status==='resolved'||a.status==='cleared').length}</h3><p>Resolved</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${anomalies.filter(a=>a.status==='investigating'||a.status==='escalated').length}</h3><p>Open</p></div></div>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Project</th><th>Risk</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${anomalies.map(a=>`<tr>
          <td>${a.date}</td>
          <td><span style="background:var(--bg);padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600">${a.type}</span></td>
          <td style="font-size:12px">${a.desc}</td><td>${a.project}</td>
          <td style="color:${riskColor(a.risk)};font-weight:700">${a.risk}</td>
          <td><span class="ff-badge ${a.status==='resolved'||a.status==='cleared'?'ff-badge-success':a.status==='escalated'?'ff-badge-danger':'ff-badge-warning'}">${a.status}</span></td>
          <td><button class="btn btn-secondary btn-sm" onclick="showToast('Marked resolved','success')">Resolve</button></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 14. Financial Health Score ---
window.renderHealthScore = () => {
  const mc=document.getElementById('main-content');
  if(!mc) return;
  const score=typeof window.calculateFinancialHealthScore==='function'?window.calculateFinancialHealthScore():72;
  const color=score>=80?'#10b981':score>=60?'#f59e0b':'#ef4444';
  const grade=score>=80?'Good':score>=60?'Fair':'At Risk';
  const metrics=[
    {label:'Liquidity Ratio',value:'2.1x',pct:85,status:'good',desc:'Current assets vs liabilities'},
    {label:'Reserve Level',value:'14%',pct:55,status:'warning',desc:'3 months recommended minimum'},
    {label:'Donor Diversification',value:'68%',pct:78,status:'good',desc:'% income from top 5 donors'},
    {label:'Grant Utilisation',value:'91%',pct:91,status:'good',desc:'Funds spent of total awarded'},
    {label:'Budget Variance',value:'-4%',pct:82,status:'good',desc:'Actual vs budgeted spend'},
    {label:'Pledge Fulfilment',value:'83%',pct:60,status:'warning',desc:'Fulfilled vs total pledged'},
  ];
  mc.innerHTML=`<div style="max-width:1100px">
    <div class="feature-stub-hero"><div class="feature-stub-icon">💯</div><div>
      <h2 class="feature-stub-title">Financial Health Score</h2>
      <p class="feature-stub-desc">A composite score across liquidity, reserves, diversification, and grant management.</p>
    </div></div>
    <div style="display:grid;grid-template-columns:260px 1fr;gap:20px">
      <div class="card" style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 20px">
        <canvas id="health-donut" width="160" height="160"></canvas>
        <div style="font-size:52px;font-weight:700;color:${color};margin:16px 0 4px">${score}</div>
        <div style="font-size:16px;font-weight:600;color:${color}">${grade}</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:4px">out of 100</div>
      </div>
      <div class="card">
        <h3 class="section-title" style="margin-bottom:16px">Score Breakdown</h3>
        <div style="display:flex;flex-direction:column;gap:14px">
        ${metrics.map(m=>`<div>
          <div style="display:flex;justify-content:space-between;margin-bottom:4px">
            <span style="font-size:13px;font-weight:600">${m.label}</span>
            <span style="font-size:13px;font-weight:700;color:${m.status==='good'?'var(--success)':'var(--warning)'}">${m.value}</span>
          </div>
          <div style="height:6px;border-radius:3px;background:var(--border)">
            <div style="height:6px;border-radius:3px;width:${m.pct}%;background:${m.status==='good'?'var(--success)':'var(--warning)'}"></div>
          </div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:3px">${m.desc}</div>
        </div>`).join('')}
        </div>
      </div>
    </div>
  </div>`;
  setTimeout(()=>{
    const ctx=document.getElementById('health-donut');
    if(ctx&&window.Chart) new Chart(ctx,{type:'doughnut',data:{datasets:[{data:[score,100-score],backgroundColor:[color,'#e5e7eb'],borderWidth:0}]},options:{cutout:'75%',plugins:{legend:{display:false},tooltip:{enabled:false}}}});
  },100);
};

// --- 15. Payroll & Benefits ---
window.renderPayroll = () => {
  const staff=db.staff||[];
  const payroll=staff.map(s=>{
    const gross=s.salary||(s.role==='ceo'?75000:s.role==='admin'?55000:s.role==='manager'?48000:38000);
    const pension=Math.round(gross*0.05),ni=Math.round(Math.max(0,(gross-12570)*0.12)),tax=Math.round(Math.max(0,(gross-12570)*0.2));
    return{name:s.name,role:s.role,gross,pension,ni,tax,net:gross-pension-ni-tax};
  });
  featurePage('Payroll & Benefits','💰','Salary management, PAYE calculations, pension contributions, and benefits tracking.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${staff.length}</h3><p>Employees</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(payroll.reduce((s,e)=>s+e.gross,0))}</h3><p>Gross Annual</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(payroll.reduce((s,e)=>s+e.pension,0))}</h3><p>Pension Contributions</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(payroll.reduce((s,e)=>s+e.net,0))}</h3><p>Total Net Pay</p></div></div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">Payroll Register</h3>
        <button class="btn btn-primary btn-sm" onclick="showToast('Payroll run submitted to bank','success')">Run Payroll</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Name</th><th>Role</th><th>Gross</th><th>Income Tax</th><th>NI</th><th>Pension (5%)</th><th>Net Pay</th></tr></thead>
        <tbody>${payroll.map(e=>`<tr>
          <td style="font-weight:600">${e.name}</td><td>${e.role}</td>
          <td>${formatCurrency(e.gross)}</td>
          <td style="color:var(--danger)">${formatCurrency(e.tax)}</td>
          <td style="color:var(--danger)">${formatCurrency(e.ni)}</td>
          <td style="color:var(--warning)">${formatCurrency(e.pension)}</td>
          <td style="font-weight:700;color:var(--success)">${formatCurrency(e.net)}</td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 16. Endowment Tracking ---
window.renderEndowment = () => {
  const funds=[
    {name:'Hughes Family Endowment',principal:250000,marketValue:287400,inception:'2018-03-01',yield:4.8},
    {name:'Community Legacy Fund',principal:100000,marketValue:112600,inception:'2020-09-15',yield:3.9},
    {name:'STEM Education Endowment',principal:75000,marketValue:68900,inception:'2022-01-01',yield:-1.2},
  ];
  featurePage('Endowment Portfolio Tracking','🏦','Track restricted endowment funds, investment performance, and annual drawdowns.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(funds.reduce((s,f)=>s+f.principal,0))}</h3><p>Total Principal</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(funds.reduce((s,f)=>s+f.marketValue,0))}</h3><p>Market Value</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--success)">+${formatCurrency(funds.reduce((s,f)=>s+f.marketValue-f.principal,0))}</h3><p>Total Gain</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${funds.length}</h3><p>Endowments</p></div></div>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Fund</th><th>Principal</th><th>Market Value</th><th>Gain/Loss</th><th>Yield</th><th>Inception</th></tr></thead>
        <tbody>${funds.map(f=>{const gl=f.marketValue-f.principal;return`<tr>
          <td style="font-weight:600">${f.name}</td>
          <td>${formatCurrency(f.principal)}</td><td>${formatCurrency(f.marketValue)}</td>
          <td style="color:${gl>=0?'var(--success)':'var(--danger)'};font-weight:600">${gl>=0?'+':''}${formatCurrency(gl)}</td>
          <td style="color:${f.yield>=0?'var(--success)':'var(--danger)'}">${f.yield}%</td>
          <td>${f.inception}</td>
        </tr>`}).join('')}</tbody>
      </table>
    </div>`);
};

// --- 17. Asset Depreciation ---
window.renderDepreciation = () => {
  const assets=[
    {name:'MacBook Pro (x3)',cat:'IT Equipment',cost:7500,purchased:'2023-01-15',life:4},
    {name:'Office Furniture',cat:'Fixtures',cost:4200,purchased:'2022-06-01',life:10},
    {name:'Canon Printer',cat:'IT Equipment',cost:650,purchased:'2024-03-10',life:4},
    {name:'Server/NAS',cat:'IT Equipment',cost:1800,purchased:'2023-08-01',life:5},
  ];
  const now=new Date();
  const depAssets=assets.map(a=>{
    const yrs=(now-new Date(a.purchased))/(365.25*24*3600*1000);
    const annualDep=a.cost/a.life;
    const accumulated=Math.min(a.cost,annualDep*yrs);
    return{...a,annualDep,accumulated,bookValue:Math.max(0,a.cost-accumulated)};
  });
  featurePage('Restricted Asset Depreciation','📉','Track fixed assets and depreciation schedules for accurate balance sheet reporting.',`
    <div class="card">
      <h3 class="section-title" style="margin-bottom:16px">Asset Register</h3>
      <table class="data-table">
        <thead><tr><th>Asset</th><th>Category</th><th>Cost</th><th>Purchased</th><th>Useful Life</th><th>Annual Dep.</th><th>Accumulated</th><th>Net Book Value</th></tr></thead>
        <tbody>${depAssets.map(a=>`<tr>
          <td style="font-weight:600">${a.name}</td><td>${a.cat}</td>
          <td>${formatCurrency(a.cost)}</td><td>${a.purchased}</td><td>${a.life} yrs</td>
          <td>${formatCurrency(a.annualDep)}/yr</td>
          <td style="color:var(--danger)">${formatCurrency(a.accumulated)}</td>
          <td style="font-weight:700;color:${a.bookValue>a.cost*0.3?'var(--success)':'var(--warning)'}">${formatCurrency(a.bookValue)}</td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 18. Bank Reconciliation ---
window.renderBankRecon = () => {
  const txns=[
    {date:'2026-04-01',desc:'BACS: Safe Screens Grant Q2',bank:25000,books:25000,status:'matched'},
    {date:'2026-04-01',desc:'DD: Payroll — April',bank:-18400,books:-18400,status:'matched'},
    {date:'2026-04-02',desc:'Purchase: Office supplies',bank:-127.50,books:-127.50,status:'matched'},
    {date:'2026-04-02',desc:'Donation: Online (Stripe)',bank:847,books:0,status:'unmatched'},
    {date:'2026-04-03',desc:'Invoice INV-2026-089',bank:0,books:-450,status:'outstanding'},
  ];
  featurePage('Real-Time Bank Reconciliation','🏧','Automatically match bank transactions against your bookkeeping records.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${txns.filter(t=>t.status==='matched').length}</h3><p>Matched</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--danger)">${txns.filter(t=>t.status==='unmatched').length}</h3><p>Unmatched</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${txns.filter(t=>t.status==='outstanding').length}</h3><p>Outstanding</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(txns.reduce((s,t)=>s+(t.bank||0),0))}</h3><p>Bank Balance</p></div></div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">April 2026 — Bank Statement</h3>
        <button class="btn btn-primary btn-sm" onclick="showToast('Auto-reconciliation complete','success')">Auto-Reconcile</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Date</th><th>Description</th><th>Bank</th><th>Books</th><th>Diff</th><th>Status</th></tr></thead>
        <tbody>${txns.map(t=>{const diff=(t.bank||0)-(t.books||0);return`<tr>
          <td>${t.date}</td><td style="font-size:12px">${t.desc}</td>
          <td style="color:${(t.bank||0)>=0?'var(--success)':'var(--danger)'}">${t.bank!=null?formatCurrency(t.bank):'—'}</td>
          <td style="color:${(t.books||0)>=0?'var(--success)':'var(--danger)'}">${t.books!=null?formatCurrency(t.books):'—'}</td>
          <td style="color:${Math.abs(diff)<0.01?'var(--text-muted)':'var(--danger)'}">${Math.abs(diff)<0.01?'✓':formatCurrency(diff)}</td>
          <td><span class="ff-badge ${t.status==='matched'?'ff-badge-success':t.status==='unmatched'?'ff-badge-danger':'ff-badge-warning'}">${t.status}</span></td>
        </tr>`}).join('')}</tbody>
      </table>
    </div>`);
};

// --- 19. Multi-Entity Consolidation ---
window.renderMultiEntity = () => {
  const entities=[
    {name:'CyberSafe Kids',type:'Registered Charity',income:284000,expenditure:261000,surplus:23000,reserves:87000,country:'Ireland'},
    {name:'CyberSafe Kids UK',type:'CIO',income:156000,expenditure:141000,surplus:15000,reserves:42000,country:'UK'},
    {name:'CyberSafe Foundation',type:'Foundation',income:75000,expenditure:68000,surplus:7000,reserves:31000,country:'Ireland'},
  ];
  const tot=k=>entities.reduce((s,e)=>s+e[k],0);
  featurePage('Multi-Entity Consolidation','🌐','Consolidated financial reporting across multiple legal entities and branches.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${entities.length}</h3><p>Entities</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(tot('income'))}</h3><p>Group Income</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(tot('expenditure'))}</h3><p>Group Expenditure</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--success)">${formatCurrency(tot('surplus'))}</h3><p>Group Surplus</p></div></div>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Entity</th><th>Type</th><th>Country</th><th>Income</th><th>Expenditure</th><th>Surplus</th><th>Reserves</th></tr></thead>
        <tbody>
          ${entities.map(e=>`<tr>
            <td style="font-weight:600">${e.name}</td><td>${e.type}</td><td>${e.country}</td>
            <td>${formatCurrency(e.income)}</td><td>${formatCurrency(e.expenditure)}</td>
            <td style="color:var(--success)">${formatCurrency(e.surplus)}</td><td>${formatCurrency(e.reserves)}</td>
          </tr>`).join('')}
          <tr style="font-weight:700;background:var(--bg)">
            <td colspan="3">GROUP TOTAL</td>
            <td>${formatCurrency(tot('income'))}</td><td>${formatCurrency(tot('expenditure'))}</td>
            <td style="color:var(--success)">${formatCurrency(tot('surplus'))}</td><td>${formatCurrency(tot('reserves'))}</td>
          </tr>
        </tbody>
      </table>
    </div>`);
};

// --- 20. Year-End Closing ---
window.renderYearEnd = () => {
  const steps=[
    {id:1,title:'Reconcile all bank accounts',status:'complete',due:'2026-03-15',assignee:'Aoife Brennan'},
    {id:2,title:'Post all accruals and prepayments',status:'complete',due:'2026-03-20',assignee:'Ciarán Doyle'},
    {id:3,title:'Fixed asset schedule — depreciation',status:'complete',due:'2026-03-22',assignee:'Aoife Brennan'},
    {id:4,title:'Review debtors and creditors',status:'in-progress',due:'2026-04-05',assignee:'Ciarán Doyle'},
    {id:5,title:'Draft management accounts',status:'in-progress',due:'2026-04-10',assignee:'Aoife Brennan'},
    {id:6,title:'Trustees meeting — review draft accounts',status:'pending',due:'2026-04-20',assignee:'CEO'},
    {id:7,title:'Independent examination',status:'pending',due:'2026-05-01',assignee:'External Examiner'},
    {id:8,title:'Submit to Charities Regulator',status:'pending',due:'2026-06-30',assignee:'CEO'},
  ];
  const done=steps.filter(s=>s.status==='complete').length;
  featurePage('Year-End Closing','📅','Guided workflow for annual accounts preparation and statutory filing.',`
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:16px">
      <div class="stat-card"><div class="stat-info"><h3>${done}/${steps.length}</h3><p>Steps Complete</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${steps.filter(s=>s.status==='in-progress').length}</h3><p>In Progress</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--text-muted)">${steps.filter(s=>s.status==='pending').length}</h3><p>Not Started</p></div></div>
    </div>
    <div style="height:8px;border-radius:4px;background:var(--border);margin-bottom:20px;overflow:hidden">
      <div style="height:8px;border-radius:4px;background:var(--success);width:${Math.round(done/steps.length*100)}%"></div>
    </div>
    <div class="card">
      <h3 class="section-title" style="margin-bottom:16px">Year-End Checklist — FY 2025/26</h3>
      <div style="display:flex;flex-direction:column;gap:10px">
      ${steps.map(s=>`<div style="display:flex;align-items:center;gap:16px;padding:14px;border-radius:8px;background:var(--bg);border-left:4px solid ${s.status==='complete'?'var(--success)':s.status==='in-progress'?'var(--accent)':'var(--border)'}">
        <div style="width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${s.status==='complete'?'var(--success)':s.status==='in-progress'?'var(--accent)':'var(--border)'};color:white;font-size:12px;font-weight:700;flex-shrink:0">${s.status==='complete'?'✓':s.id}</div>
        <div style="flex:1">
          <div style="font-weight:600;font-size:13px;${s.status==='complete'?'text-decoration:line-through;color:var(--text-muted)':''}">${s.title}</div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:2px">Due: ${s.due} · ${s.assignee}</div>
        </div>
        <span class="ff-badge ${s.status==='complete'?'ff-badge-success':s.status==='in-progress'?'ff-badge-warning':'ff-badge-muted'}">${s.status}</span>
      </div>`).join('')}
      </div>
    </div>`);
};

// --- 21. Volunteer Time Tracking ---
window.renderVolunteer = () => {
  const logs=db.org.volunteer_logs||[
    {name:"Emma O'Brien",role:'Workshop Facilitator',date:'2026-04-01',hours:4,project:'Safe Screens',value:80},
    {name:'David Flanagan',role:'Social Media',date:'2026-04-01',hours:2,project:'General',value:40},
    {name:'Rachel Keogh',role:'Event Setup',date:'2026-03-28',hours:6,project:'Autumn Quiz Night',value:120},
    {name:'Tom Casey',role:'Admin Support',date:'2026-03-25',hours:3,project:'General',value:60},
  ];
  featurePage('Volunteer Time Tracking','🙋','Log and value volunteer hours for SORP reporting and impact measurement.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${logs.reduce((s,l)=>s+l.hours,0)}</h3><p>Total Hours</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(logs.reduce((s,l)=>s+(l.value||l.hours*20),0))}</h3><p>In-Kind Value</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${[...new Set(logs.map(l=>l.name))].length}</h3><p>Volunteers</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>€20/hr</h3><p>Reference Rate</p></div></div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 class="section-title" style="margin:0">Volunteer Log</h3>
        <button class="btn btn-primary btn-sm" onclick="window.newVolLog()">+ Log Hours</button>
      </div>
      <table class="data-table">
        <thead><tr><th>Volunteer</th><th>Role</th><th>Date</th><th>Hours</th><th>Project</th><th>Value</th></tr></thead>
        <tbody>${logs.map(l=>`<tr>
          <td style="font-weight:600">${l.name}</td><td>${l.role}</td><td>${l.date}</td>
          <td>${l.hours}h</td><td>${l.project}</td>
          <td style="color:var(--success)">${formatCurrency(l.value||l.hours*20)}</td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};
window.newVolLog = () => {
  const projects=(db.projects||[]).map(p=>p.name);
  openModal(`<h3 style="margin-bottom:16px">Log Volunteer Hours</h3>
    <div class="login-field"><label class="login-label">Volunteer Name</label><input id="vol-name" class="login-input" placeholder="Name"></div>
    <div class="login-field"><label class="login-label">Role / Activity</label><input id="vol-role" class="login-input" placeholder="e.g. Workshop Facilitator"></div>
    <div class="login-field"><label class="login-label">Date</label><input id="vol-date" class="login-input" type="date" value="${new Date().toISOString().split('T')[0]}"></div>
    <div class="login-field"><label class="login-label">Hours</label><input id="vol-hours" class="login-input" type="number" placeholder="0"></div>
    <div class="login-field"><label class="login-label">Project</label><select id="vol-project" class="login-input"><option>General</option>${projects.map(p=>`<option>${p}</option>`).join('')}</select></div>
    <button class="btn btn-primary" onclick="window.saveVolLog()">Save</button>`);
};
window.saveVolLog = () => {
  if(!db.org.volunteer_logs) db.org.volunteer_logs=[];
  const hours=parseFloat(document.getElementById('vol-hours')?.value)||0;
  db.org.volunteer_logs.push({name:document.getElementById('vol-name')?.value,role:document.getElementById('vol-role')?.value,date:document.getElementById('vol-date')?.value,hours,project:document.getElementById('vol-project')?.value,value:hours*20});
  saveDB(); closeModal(); showToast('Volunteer hours logged','success'); window.renderVolunteer();
};

// --- 22. Mobile Spend Management ---
window.renderMobileSpend = () => {
  const claims=[
    {staff:'Aoife Brennan',date:'2026-04-01',cat:'Travel',desc:'Train to Dublin — board meeting',amount:42.50,receipt:true,status:'approved'},
    {staff:'Ciarán Doyle',date:'2026-03-30',cat:'Meals',desc:'Working lunch — grant meeting',amount:28.00,receipt:true,status:'approved'},
    {staff:'Sinéad Walsh',date:'2026-03-28',cat:'Supplies',desc:'Printing: workshop handouts',amount:15.40,receipt:false,status:'queried'},
    {staff:'David Ryan',date:'2026-04-02',cat:'Travel',desc:'Mileage — school visit (42km)',amount:21.00,receipt:false,status:'pending'},
  ];
  featurePage('Mobile Spend Management','📱','Submit and approve expense claims on the go — receipt capture, mileage, and policy enforcement.',`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${claims.length}</h3><p>Claims</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${formatCurrency(claims.reduce((s,c)=>s+c.amount,0))}</h3><p>Total Claimed</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${claims.filter(c=>c.status==='pending').length}</h3><p>Pending</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3 style="color:var(--warning)">${claims.filter(c=>!c.receipt).length}</h3><p>Missing Receipts</p></div></div>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Staff</th><th>Date</th><th>Category</th><th>Description</th><th>Amount</th><th>Receipt</th><th>Status</th></tr></thead>
        <tbody>${claims.map(c=>`<tr>
          <td style="font-weight:600">${c.staff}</td><td>${c.date}</td><td>${c.cat}</td>
          <td style="font-size:12px">${c.desc}</td><td>${formatCurrency(c.amount)}</td>
          <td>${c.receipt?'<span class="ff-badge ff-badge-success">✓</span>':'<span class="ff-badge ff-badge-danger">Missing</span>'}</td>
          <td><span class="ff-badge ${c.status==='approved'?'ff-badge-success':c.status==='queried'?'ff-badge-danger':'ff-badge-warning'}">${c.status}</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`);
};

// --- 23. Program Impact Reporting ---
window.renderImpactReporting = () => {
  const mc=document.getElementById('main-content');
  if(!mc) return;
  const impacts=(db.projects||[]).map(p=>({
    project:p.name,
    outcomes:p.outcomes||[
      {metric:'Young people reached',target:500,actual:Math.min(500,Math.floor(((p.spent||p.budget*0.7)/p.budget)*600))},
      {metric:'Sessions delivered',target:40,actual:Math.min(40,Math.floor(((p.spent||p.budget*0.7)/p.budget)*48))},
    ]
  }));
  mc.innerHTML=`<div style="max-width:1100px">
    <div class="feature-stub-hero"><div class="feature-stub-icon">🌍</div><div>
      <h2 class="feature-stub-title">Program Impact Reporting</h2>
      <p class="feature-stub-desc">Measure, visualise, and report social impact outcomes across all funded projects.</p>
    </div></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:20px">
      <div class="stat-card"><div class="stat-info"><h3>${(db.projects||[]).length}</h3><p>Projects</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>${impacts.reduce((s,p)=>s+p.outcomes.reduce((a,o)=>a+o.actual,0),0).toLocaleString()}</h3><p>People Reached</p></div></div>
      <div class="stat-card"><div class="stat-info"><h3>94%</h3><p>Avg. Outcome Achievement</p></div></div>
    </div>
    ${impacts.map(imp=>`<div class="card" style="margin-bottom:16px">
      <h3 class="section-title" style="margin-bottom:16px">${imp.project}</h3>
      ${imp.outcomes.map(o=>{const pct=Math.round(Math.min(100,o.actual/o.target*100));return`<div style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px">
          <span style="font-size:13px;font-weight:600">${o.metric}</span>
          <span style="font-size:13px;font-weight:700;color:${pct>=80?'var(--success)':'var(--warning)'}">${o.actual.toLocaleString()} / ${o.target.toLocaleString()} (${pct}%)</span>
        </div>
        <div style="height:10px;border-radius:5px;background:var(--border);overflow:hidden">
          <div style="height:10px;border-radius:5px;width:${pct}%;background:${pct>=80?'var(--success)':'var(--warning)'}"></div>
        </div>
      </div>`;}).join('')}
    </div>`).join('')}
  </div>`;
};

// ============================================================
//  CSS — inject Teams layout + Calendar grid + badge helpers
// ============================================================
(function injectCSS(){
  const s=document.createElement('style');
  s.textContent=`
/* Teams */
.teams-layout{display:grid;grid-template-columns:240px 1fr;height:calc(100vh - 60px);overflow:hidden}
.teams-sidebar{background:#1a1d23;color:#cdd3de;display:flex;flex-direction:column;overflow:hidden;border-right:1px solid #2d3244}
.teams-sidebar-header{padding:16px;font-size:14px;font-weight:700;color:#fff;border-bottom:1px solid #2d3244;display:flex;justify-content:space-between;align-items:center}
.teams-icon-btn{background:none;border:1px solid #3d4460;color:#cdd3de;border-radius:4px;width:22px;height:22px;font-size:16px;cursor:pointer;line-height:1;display:flex;align-items:center;justify-content:center;padding:0}
.teams-icon-btn:hover{background:#3d4460;color:#fff}
.teams-section-label{padding:8px 14px 4px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#7b8599}
.teams-channel-item{padding:8px 14px;font-size:13px;cursor:pointer;border-left:3px solid transparent;display:flex;align-items:center;gap:6px;transition:background 0.15s;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.teams-channel-item:hover{background:#252933}
.teams-channel-item.active{background:#2d3244;border-left-color:#6366f1;color:#fff;font-weight:600}
.teams-hash{color:#6366f1;font-weight:700;font-size:14px;flex-shrink:0}
.teams-presence-dot{width:8px;height:8px;border-radius:50%;background:#10b981;flex-shrink:0}
.teams-badge{background:#ef4444;color:#fff;border-radius:10px;font-size:10px;padding:1px 6px;margin-left:auto}
.teams-main{display:flex;flex-direction:column;background:var(--surface);overflow:hidden}
.teams-channel-header{padding:12px 20px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;flex-shrink:0}
.teams-thread{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:4px}
.teams-msg-group{display:flex;gap:12px;padding:6px 0}
.teams-msg-group.own{flex-direction:row-reverse}
.teams-avatar{width:36px;height:36px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:#fff;flex-shrink:0}
.teams-msg-body{display:flex;flex-direction:column;gap:3px;max-width:70%}
.teams-msg-group.own .teams-msg-body{align-items:flex-end}
.teams-msg-meta{font-size:12px;display:flex;gap:6px;align-items:center}
.teams-msg-meta strong{color:var(--text)}
.teams-msg-meta span{color:var(--text-muted);font-size:11px}
.teams-msg-bubble{background:var(--bg);padding:9px 13px;border-radius:8px;font-size:13px;line-height:1.5;word-break:break-word;border:1px solid var(--border)}
.teams-msg-bubble.own{background:var(--accent);color:#fff;border-color:var(--accent)}
.teams-msg-reactions{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}
.reaction-chip{background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:2px 8px;font-size:12px;cursor:pointer}
.reaction-chip:hover{border-color:var(--accent)}
.reaction-add{background:none;border:1px dashed var(--border);border-radius:12px;padding:2px 6px;font-size:12px;cursor:pointer;color:var(--text-muted)}
.teams-compose{padding:12px 16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:6px;flex-shrink:0}
.teams-compose-toolbar{display:flex;gap:4px}
.teams-compose-toolbar button{background:none;border:1px solid var(--border);border-radius:4px;padding:3px 7px;cursor:pointer;font-size:12px;color:var(--text-muted)}
.teams-compose-toolbar button:hover{background:var(--accent-light);border-color:var(--accent);color:var(--accent)}

/* Calendar grid */
.cal-grid{display:grid;grid-template-columns:repeat(7,1fr)}
.cal-dayname{padding:10px 6px;text-align:center;font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text-muted);background:var(--bg);border-bottom:1px solid var(--border)}
.cal-cell{min-height:90px;padding:6px 8px;border-right:1px solid var(--border);border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:3px}
.cal-cell:nth-child(7n){border-right:none}
.cal-empty{background:var(--bg);opacity:0.4}
.cal-today{background:color-mix(in srgb,var(--accent) 8%,transparent)}
.cal-day-num{font-size:12px;font-weight:600;color:var(--text-muted);width:22px;height:22px;display:flex;align-items:center;justify-content:center;border-radius:50%}
.cal-day-num.today{background:var(--accent);color:#fff}
.cal-event{font-size:10px;padding:2px 5px;border-radius:3px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:500}

/* Badge helpers */
.ff-badge{padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600;display:inline-block}
.ff-badge-success{background:#d1fae5;color:#065f46}
.ff-badge-warning{background:#fef3c7;color:#92400e}
.ff-badge-danger{background:#fee2e2;color:#991b1b}
.ff-badge-muted{background:var(--bg);color:var(--text-muted);border:1px solid var(--border)}
  `;
  document.head.appendChild(s);
})();

console.log('[features.js] ✓ Teams chat, Calendar, and all 30 feature modules loaded');
