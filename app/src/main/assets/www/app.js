(function () {
  'use strict';

  const DAY_SHORT = ['', 'H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];
  const DAY_FULL = ['', 'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'];
  const TYPE_LABELS = { LECTURE: 'Előadás', PRACTICE: 'Gyakorlat', LAB: 'Labor', OTHER: 'Egyéb' };
  const ATT_LABELS = { PRESENT: 'Jelen volt', ABSENT: 'Hiányzott', EXCUSED: 'Igazolt', CANCELLED: 'Elmaradt' };
  const ACCENTS = ['#0B57D0', '#137333', '#6750A4', '#006A6A', '#B3261E', '#B06000'];
  const ACCENT_TOKENS = {
    '#0B57D0': { lc: '#D3E3FD', loc: '#041E49', lp: '#C2E7FF', lop: '#001D35', dc: '#0842A0', doc: '#D3E3FD', dp: '#004A77', dop: '#C2E7FF', da: '#A8C7FA', daf: '#062E6F' },
    '#137333': { lc: '#CEEAD6', loc: '#072711', lp: '#C4EED0', lop: '#072711', dc: '#0F5223', doc: '#C4EED0', dp: '#0F5223', dop: '#C4EED0', da: '#81C995', daf: '#0A3818' },
    '#6750A4': { lc: '#EADDFF', loc: '#21005D', lp: '#E8DEF8', lop: '#1D192B', dc: '#4F378B', doc: '#EADDFF', dp: '#4A4458', dop: '#E8DEF8', da: '#D0BCFF', daf: '#381E72' },
    '#006A6A': { lc: '#CBEAE9', loc: '#002020', lp: '#CCE8E7', lop: '#051F1F', dc: '#004F4F', doc: '#CBEAE9', dp: '#334B4B', dop: '#CCE8E7', da: '#80D5D4', daf: '#003737' },
    '#B3261E': { lc: '#FFDAD6', loc: '#410002', lp: '#F9DEDC', lop: '#410E0B', dc: '#8C1D18', doc: '#FFDAD6', dp: '#531E1B', dop: '#F9DEDC', da: '#F2B8B5', daf: '#601410' },
    '#B06000': { lc: '#FFE0B2', loc: '#2E1500', lp: '#FFDCBE', lop: '#2C1600', dc: '#6E3B00', doc: '#FFE0B2', dp: '#5C3A16', dop: '#FFDCBE', da: '#FFB870', daf: '#4A2800' },
  };

  const ui = {
    tab: 'home',
    calMode: 'month',     // 'month' | 'log'
    calMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    selectedDay: toDayKey(Date.now()),
    logFilter: 'ALL',
    subMode: 'subjects',  // 'subjects' | 'days' | 'timetable'
    typeFilter: 'ALL',
    examFilter: 'ALL',
    settingsOpen: false,
    sheet: null,          // null | { type, ... }
    theme: localStorage.getItem('filctoll_theme') || 'light',
  };

  let state = null;
  let toastTimer = null;

  // ---- DOM refs ----
  const $title = document.getElementById('page-title');
  const $trackingPill = document.getElementById('tracking-pill');
  const $viewRoot = document.getElementById('view-root');
  const $overlay = document.getElementById('overlay-root');
  const $sheetBackdrop = document.getElementById('sheet-backdrop');
  const $sheetPanel = document.getElementById('sheet-panel');
  const $toast = document.getElementById('toast');
  const $btnSync = document.getElementById('btn-sync');
  const $btnPc = document.getElementById('btn-pc');
  const $btnSettings = document.getElementById('btn-settings');
  const $pcDot = document.getElementById('pc-dot');
  const $updateDot = document.getElementById('update-dot');
  const $badgeHome = document.getElementById('nav-badge-home');

  // ---- Utilities ----
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toDayKey(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function fmtTime(ms) {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function fmtMin(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function parseTimeMin(str) {
    const [h, m] = (str || '08:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  function fmtDateShort(ms) {
    const d = new Date(ms);
    const dow = DAY_SHORT[d.getDay() === 0 ? 7 : d.getDay()];
    return `${d.getMonth() + 1}. ${d.getDate()}. (${dow})`;
  }

  function fmtScore(n) {
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ',');
  }

  let lastNativeTheme = null;

  function applyTheme(hex) {
    document.documentElement.setAttribute('data-theme', ui.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = ui.theme === 'dark' ? '#111318' : '#F0F4F9';
    if (window.Filctoll && window.Filctoll.isNative && lastNativeTheme !== ui.theme) {
      lastNativeTheme = ui.theme;
      Filctoll.invoke('setSystemTheme', { dark: ui.theme === 'dark' });
    }
    const key = (hex || '#0B57D0').toUpperCase();
    const tok = ACCENT_TOKENS[key] || ACCENT_TOKENS['#0B57D0'];
    const root = document.documentElement.style;
    if (ui.theme === 'dark') {
      root.setProperty('--accent', tok.da);
      root.setProperty('--accent-fg', tok.daf);
      root.setProperty('--accent-container', tok.dc);
      root.setProperty('--accent-on-container', tok.doc);
      root.setProperty('--nav-pill', tok.dp);
      root.setProperty('--nav-on-pill', tok.dop);
      root.setProperty('--fab-bg', tok.dp);
      root.setProperty('--fab-fg', tok.dop);
    } else {
      root.setProperty('--accent', key in ACCENT_TOKENS ? key : '#0B57D0');
      root.setProperty('--accent-fg', '#FFFFFF');
      root.setProperty('--accent-container', tok.lc);
      root.setProperty('--accent-on-container', tok.loc);
      root.setProperty('--nav-pill', tok.lp);
      root.setProperty('--nav-on-pill', tok.lop);
      root.setProperty('--fab-bg', tok.lp);
      root.setProperty('--fab-fg', tok.lop);
    }
  }

  function showToast(msg) {
    if (!msg) return;
    $toast.textContent = msg;
    $toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.add('hidden'), 3200);
  }

  function statusPillHtml(session) {
    const now = state.now;
    if (session.begin <= now && session.end > now && !session.confirmed) {
      return '<span class="pill pill-accent">● Folyamatban</span>';
    }
    const eff = session.effective;
    if (eff === 'PRESENT') return '<span class="pill pill-ok">✓ Jelen volt</span>';
    if (eff === 'ABSENT') return '<span class="pill pill-danger">✕ Hiányzott</span>';
    if (eff === 'EXCUSED') return '<span class="pill pill-info">★ Igazolt</span>';
    if (eff === 'CANCELLED') return '<span class="pill pill-muted">Elmaradt</span>';
    if (session.end <= now) return '<span class="pill pill-warn">Bizonytalan</span>';
    return '<span class="pill pill-muted">Közelgő</span>';
  }

  // ---- Top Bar & Nav ----
  function updateChrome() {
    if (!state) return;
    applyTheme(state.settings.accentColor);

    const titles = { home: 'Áttekintés', calendar: 'Naptár', subjects: 'Tárgyak', exams: 'ZH-k' };
    $title.textContent = titles[ui.tab] || 'Filctoll';

    const on = state.settings.trackingEnabled;
    $trackingPill.className = `status-pill ${on ? 'on' : 'off'}`;
    $trackingPill.querySelector('.label').textContent = on ? 'Aktív' : 'Ki';

    $btnSync.classList.toggle('spinning', Boolean(state.syncing || state.feedBusy));
    $pcDot.classList.toggle('hidden', !state.pcView.running);
    $updateDot.classList.toggle('hidden', !state.update.updateAvailable);

    const pendingCount = state.sessions.filter((s) => s.needsConfirmation && !s.isBackfilled).length;
    $badgeHome.textContent = pendingCount > 99 ? '99+' : String(pendingCount);
    $badgeHome.classList.toggle('hidden', pendingCount === 0);

    document.querySelectorAll('.nav-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.tab === ui.tab);
    });
  }

  // ---- Render Router ----
  function render() {
    if (!state) return;
    updateChrome();

    const savedViewScroll = $viewRoot.scrollTop;
    if (ui.tab === 'home') renderHome();
    else if (ui.tab === 'calendar') renderCalendar();
    else if (ui.tab === 'subjects') renderSubjects();
    else if (ui.tab === 'exams') renderExams();
    $viewRoot.scrollTop = savedViewScroll;

    if (ui.settingsOpen) renderSettings();
    if (ui.sheet) renderSheet();
  }

  // =========================================================================
  // 1. ÁTTEKINTÉS (HOME)
  // =========================================================================
  function renderHome() {
    const now = state.now;
    const todayKey = toDayKey(now);
    const sessions = state.sessions;

    const pending = sessions.filter((s) => s.needsConfirmation && !s.isBackfilled).sort((a, b) => b.begin - a.begin);
    const backfilled = sessions.filter((s) => s.isBackfilled && !s.confirmed);
    const today = sessions.filter((s) => toDayKey(s.begin) === todayKey).sort((a, b) => a.begin - b.begin);
    const upcoming = sessions.filter((s) => s.begin > now && toDayKey(s.begin) !== todayKey).sort((a, b) => a.begin - b.begin).slice(0, 6);

    const past = sessions.filter((s) => s.begin >= state.historyFrom && s.end <= now && s.effective !== 'CANCELLED');
    const presentCount = past.filter((s) => s.effective === 'PRESENT').length;
    const absentCount = past.filter((s) => s.effective === 'ABSENT').length;

    const missingPlaces = state.places.filter((p) => !p.hasCoordinates && !p.isDefault);
    const hasDefaultPlace = state.places.some((p) => p.isDefault && p.hasCoordinates);
    const hasSchedule = state.feeds.length > 0 || state.settings.calendarIds.length > 0 || state.manualSubjects.length > 0;
    const needsSetup = !state.permissions.location || !state.permissions.backgroundLocation || !hasSchedule || !state.settings.trackingEnabled;

    const totalTracked = presentCount + absentCount;
    const pct = totalTracked > 0 ? Math.round((presentCount / totalTracked) * 100) : 100;

    let html = `
      <div class="m3-hero">
        <div>
          <div class="m3-hero-big tabular">${totalTracked > 0 ? `${pct}% jelenlét` : 'Készen áll'}</div>
          <div class="m3-hero-sub">${state.settings.trackingEnabled ? 'Követés aktív' : 'Követés kikapcsolva'}${pending.length ? ` · ${pending.length} megerősítendő` : ''}</div>
        </div>
        <div class="m3-mini-grid tabular">
          <div class="m3-mini">
            <div class="m3-mini-val" style="color:var(--ok)">${presentCount}</div>
            <div class="m3-mini-lbl">Jelen</div>
          </div>
          <div class="m3-mini">
            <div class="m3-mini-val" style="color:var(--danger)">${absentCount}</div>
            <div class="m3-mini-lbl">Hiány</div>
          </div>
        </div>
      </div>
    `;

    if (needsSetup) {
      html += `
        <div class="card highlight stack">
          <div class="row-between">
            <div>
              <div class="session-title">Gyors beállítás</div>
              <div class="subtext">Kapcsold be az automatikus jelenlétkövetést</div>
            </div>
            <label class="switch" aria-label="Követés kapcsolója">
              <input type="checkbox" data-action="toggle-tracking" ${state.settings.trackingEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>
          <div class="row-wrap">
            ${!state.permissions.location ? '<button class="btn btn-sm btn-primary" data-action="req-location">Helymeghatározás</button>' : ''}
            ${state.permissions.location && !state.permissions.backgroundLocation ? '<button class="btn btn-sm btn-primary" data-action="req-bg-location">Háttér helyadat</button>' : ''}
            ${!state.permissions.notifications ? '<button class="btn btn-sm" data-action="req-notif">Értesítések</button>' : ''}
            ${!hasSchedule ? '<button class="btn btn-sm" data-action="open-settings">Órarend hozzáadása</button>' : ''}
          </div>
        </div>
      `;
    }

    if (missingPlaces.length > 0 && !hasDefaultPlace) {
      html += `
        <div class="card warn row-between clickable" data-action="open-settings">
          <div>
            <div class="session-title">${missingPlaces.length} ismeretlen helyszín</div>
            <div class="subtext">Állítsd be a koordinátát vagy az alapértelmezett helyszínt</div>
          </div>
          <span class="pill pill-warn">Javítás →</span>
        </div>
      `;
    }

    if (backfilled.length > 0) {
      html += `
        <div class="card row-between clickable" data-action="goto-log">
          <div>
            <div class="session-title">${backfilled.length} visszamenőleges óra</div>
            <div class="subtext">A Naplóban egyszerre is megjelölheted őket</div>
          </div>
          <span class="pill pill-info">Napló →</span>
        </div>
      `;
    }

    // Megerősítésre vár
    if (pending.length > 0) {
      html += `
        <div class="section-head">
          <h2 class="section-title">Megerősítésre vár (${pending.length})</h2>
          <button class="btn btn-ghost btn-sm" data-action="accept-all">Összes elfogadása</button>
        </div>
        <div class="stack">
          ${pending.map((s) => renderSessionCard(s, true)).join('')}
        </div>
      `;
    }

    // Ma
    html += `
      <div class="section-head">
        <h2 class="section-title">Ma · ${fmtDateShort(now)}</h2>
      </div>
    `;
    if (today.length === 0) {
      html += `<div class="card empty-state"><strong>Ma nincs órád</strong><span>Élvezd a szabadnapot!</span></div>`;
    } else {
      html += `<div class="stack">${today.map((s) => renderSessionCard(s, false)).join('')}</div>`;
    }

    // Közelgő
    if (upcoming.length > 0) {
      html += `
        <div class="section-head">
          <h2 class="section-title">Közelgő órák</h2>
        </div>
        <div class="stack">
          ${upcoming.map((s) => renderSessionCard(s, false, true)).join('')}
        </div>
      `;
    }

    $viewRoot.innerHTML = html;
  }

  function renderSessionCard(s, showQuick, showDate = false) {
    const timeRange = `${showDate ? fmtDateShort(s.begin) + ' · ' : ''}${fmtTime(s.begin)}–${fmtTime(s.end)}`;
    return `
      <div class="card clickable session-card ${showQuick ? 'alert-tonal' : ''}" data-open-session="${s.id}">
        <div class="session-top">
          <div>
            <div class="session-title">${esc(s.title)}</div>
            <div class="session-meta tabular">
              <span>${esc(timeRange)}</span>
              ${s.location ? `<span>· ${esc(s.location)}</span>` : ''}
            </div>
          </div>
          ${statusPillHtml(s)}
        </div>
        ${s.detectionNote && !s.confirmed ? `<div class="session-note">${esc(s.detectionNote)}</div>` : ''}
        ${showQuick ? `
          <div class="quick-actions">
            <button class="btn btn-ok btn-sm" data-confirm-id="${s.id}" data-confirm-att="PRESENT">✓ Ott voltam</button>
            <button class="btn btn-danger btn-sm" data-confirm-id="${s.id}" data-confirm-att="ABSENT">✕ Hiányoztam</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  // =========================================================================
  // 2. NAPTÁR (HÓNAP + NAPLÓ)
  // =========================================================================
  function renderCalendar() {
    let html = `
      <div class="segmented">
        <button class="seg-btn ${ui.calMode === 'month' ? 'active' : ''}" data-cal-mode="month">Hónap</button>
        <button class="seg-btn ${ui.calMode === 'log' ? 'active' : ''}" data-cal-mode="log">Napló</button>
      </div>
    `;

    if (ui.calMode === 'month') {
      const y = ui.calMonth.getFullYear();
      const m = ui.calMonth.getMonth();
      const monthName = ui.calMonth.toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' });
      const firstDay = new Date(y, m, 1);
      const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
      const gridStart = new Date(y, m, 1 - startOffset);
      const todayKey = toDayKey(state.now);

      const byDay = new Map();
      state.sessions.forEach((s) => {
        const k = toDayKey(s.begin);
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k).push(s);
      });

      let cells = '';
      for (let i = 0; i < 42; i++) {
        const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        const key = toDayKey(d.getTime());
        const outside = d.getMonth() !== m;
        const list = byDay.get(key) || [];
        const dots = list.slice(0, 4).map((s) => `<span class="cal-dot ${s.effective || s.detection}"></span>`).join('');
        cells += `
          <button class="cal-day ${outside ? 'outside' : ''} ${key === todayKey ? 'today' : ''} ${key === ui.selectedDay ? 'selected' : ''}" data-select-day="${key}">
            <span class="cal-day-num">${d.getDate()}</span>
            <span class="cal-dots">${dots}</span>
          </button>
        `;
      }

      const daySessions = (byDay.get(ui.selectedDay) || []).sort((a, b) => a.begin - b.begin);

      html += `
        <div class="card">
          <div class="cal-header">
            <button class="icon-btn" data-cal-nav="-1" aria-label="Előző hónap">‹</button>
            <span class="cal-month">${esc(monthName)}</span>
            <button class="icon-btn" data-cal-nav="1" aria-label="Következő hónap">›</button>
          </div>
          <div class="cal-weekdays">
            <span>H</span><span>K</span><span>Sze</span><span>Cs</span><span>P</span><span>Szo</span><span>V</span>
          </div>
          <div class="cal-grid">${cells}</div>
        </div>
        <div class="section-head">
          <h2 class="section-title">${esc(ui.selectedDay)} órái (${daySessions.length})</h2>
        </div>
        ${daySessions.length
          ? `<div class="stack">${daySessions.map((s) => renderSessionCard(s, s.needsConfirmation)).join('')}</div>`
          : `<div class="card empty-state"><strong>Ezen a napon nincs óra</strong></div>`
        }
      `;
    } else {
      // Napló nézet
      const backfilled = state.sessions.filter((s) => s.isBackfilled && !s.confirmed);
      const filters = [
        ['ALL', 'Összes'],
        ['PENDING', 'Jelöletlen'],
        ['PRESENT', 'Jelen volt'],
        ['ABSENT', 'Hiányzott'],
        ['EXCUSED', 'Igazolt'],
      ];
      let list = state.sessions
        .filter((s) => s.begin <= state.now)
        .sort((a, b) => b.begin - a.begin);

      if (ui.logFilter === 'PENDING') list = list.filter((s) => !s.effective);
      else if (ui.logFilter !== 'ALL') list = list.filter((s) => s.effective === ui.logFilter);

      html += `
        <div class="chip-row">
          ${filters.map(([k, lbl]) => `<button class="chip ${ui.logFilter === k ? 'active' : ''}" data-log-filter="${k}">${lbl}</button>`).join('')}
        </div>
      `;

      if (backfilled.length > 0) {
        html += `
          <div class="card warn stack-sm">
            <div class="session-title">${backfilled.length} jelöletlen visszamenőleges óra</div>
            <div class="subtext">Jelöld meg egyszerre a félév korábbi óráit:</div>
            <div class="quick-actions" style="margin-top:4px">
              <button class="btn btn-ok btn-sm" data-backfill="PRESENT">Mind: Jelen voltam</button>
              <button class="btn btn-danger btn-sm" data-backfill="ABSENT">Mind: Hiányoztam</button>
            </div>
          </div>
        `;
      }

      html += list.length
        ? `<div class="stack">${list.slice(0, 120).map((s) => renderSessionCard(s, false, true)).join('')}</div>`
        : `<div class="card empty-state"><strong>Nincs megjeleníthető óra</strong></div>`;
    }

    $viewRoot.innerHTML = html;
  }

  // =========================================================================
  // 3. TÁRGYAK (TÁRGYAK + NAPOK + ÓRAREND)
  // =========================================================================
  function renderSubjects() {
    let html = `
      <div class="segmented">
        <button class="seg-btn ${ui.subMode === 'subjects' ? 'active' : ''}" data-sub-mode="subjects">Tárgyak</button>
        <button class="seg-btn ${ui.subMode === 'days' ? 'active' : ''}" data-sub-mode="days">Napok</button>
        <button class="seg-btn ${ui.subMode === 'timetable' ? 'active' : ''}" data-sub-mode="timetable">Órarend</button>
      </div>
    `;

    if (ui.subMode === 'subjects') {
      const types = [['ALL', 'Mind'], ['PRACTICE', 'Gyakorlat'], ['LAB', 'Labor'], ['LECTURE', 'Előadás'], ['OTHER', 'Egyéb']];
      const manualNames = new Set(state.manualSubjects.map((m) => m.name));
      const filtered = state.subjects.filter((st) => ui.typeFilter === 'ALL' || st.type === ui.typeFilter);

      html += `
        <div class="chip-row">
          ${types.map(([k, lbl]) => `<button class="chip ${ui.typeFilter === k ? 'active' : ''}" data-type-filter="${k}">${lbl}</button>`).join('')}
        </div>
      `;

      if (filtered.length === 0) {
        html += ui.typeFilter === 'ALL'
          ? `<div class="card empty-state"><strong>Még nincs tárgy</strong><span>Adj hozzá órarendet a Beállításokban vagy vegyél fel saját tárgyat!</span></div>`
          : `<div class="card empty-state"><strong>Nincs ilyen típusú tárgy</strong><span>Válassz másik szűrőt vagy kapcsold vissza a „Mind” opciót.</span></div>`;
      } else {
        html += `<div class="stack">${filtered.map((st) => {
          const pct = st.limit && st.limit > 0 ? Math.min(100, (st.absent / st.limit) * 100) : 0;
          const barCls = st.remaining != null && st.remaining < 0 ? 'danger' : (st.remaining === 0 ? 'warn' : (st.secured ? 'ok' : ''));
          let badge = '<span class="pill pill-muted">Nincs korlát</span>';
          if (st.secured) badge = '<span class="pill pill-ok">✓ Megvan a jelenlét</span>';
          else if (st.remaining != null && st.remaining < 0) badge = `<span class="pill pill-danger">Túllépve (${Math.abs(st.remaining)})</span>`;
          else if (st.remaining != null) badge = `<span class="pill ${st.remaining === 0 ? 'pill-warn' : 'pill-accent'}">Még ${st.remaining} hiányzás</span>`;

          const isManual = manualNames.has(st.title);
          return `
            <div class="card clickable stack-sm" data-open-subject="${esc(st.title)}">
              <div class="row-between">
                <div>
                  <div class="session-title">${esc(st.title)}</div>
                  <div class="row-wrap" style="margin-top:4px">
                    <span class="pill pill-muted">${TYPE_LABELS[st.type] || 'Egyéb'}</span>
                    ${isManual ? '<span class="pill pill-info">Saját tárgy</span>' : ''}
                  </div>
                </div>
                ${badge}
              </div>
              ${st.limit != null ? `
                <div class="progress-track"><div class="progress-fill ${barCls}" style="width:${pct}%"></div></div>
              ` : ''}
              <div class="row-between micro tabular">
                <span>Jelen: <b>${st.present}</b> · Hiányzás: <b>${st.absent}${st.limit != null ? '/' + st.limit : ''}</b>${st.excused ? ` · Igazolt: <b>${st.excused}</b>` : ''}</span>
                <span>Hátralévő: <b>${st.upcoming}</b></span>
              </div>
            </div>
          `;
        }).join('')}</div>`;
      }
    } else if (ui.subMode === 'days') {
      if (state.weekdays.length === 0) {
        html += `<div class="card empty-state"><strong>Nincs elegendő órarend-adat</strong><span>Szinkronizáld az órarendedet a napok nézethez.</span></div>`;
      } else {
        html += `<div class="stack">${state.weekdays.map((w) => {
          let pill = '<span class="pill pill-muted">Nincs korlát</span>';
          if (w.exceeded) pill = '<span class="pill pill-danger">Korlát túllépve</span>';
          else if (w.allSecured) pill = '<span class="pill pill-ok">✓ Kihagyható</span>';
          else if (w.skippable != null) pill = `<span class="pill ${w.skippable === 0 ? 'pill-warn' : 'pill-accent'}">${w.skippable}× kihagyható</span>`;

          return `
            <div class="card stack-sm">
              <div class="row-between">
                <div class="session-title">${DAY_FULL[w.day]}</div>
                ${pill}
              </div>
              <div>
                ${w.courses.map((c) => `
                  <div class="list-row">
                    <div>
                      <div style="font-weight:600;font-size:13.5px">${esc(c.title)}</div>
                      <div class="micro tabular">${esc(c.start)} · ${TYPE_LABELS[c.type] || ''}</div>
                    </div>
                    <span class="micro tabular">
                      ${c.limit != null ? `${c.absent}/${c.limit}` : `${c.absent} hiányzás`}
                    </span>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}</div>`;
      }
    } else {
      // Kézi órarend nézet
      if (state.manualSubjects.length === 0) {
        html += `<div class="card empty-state"><strong>Nincs kézi tárgy</strong><span>A + Új tárgy gombbal felvehetsz heti vagy 2–4 hetente ismétlődő órákat.</span></div>`;
      } else {
        html += `<div class="stack">${state.manualSubjects.map((m) => `
          <div class="card clickable stack-sm" data-edit-manual="${m.id}">
            <div class="row-between">
              <div class="session-title">${esc(m.name)}</div>
              <span class="pill pill-info">${m.slots.length} óra/hét</span>
            </div>
            ${m.slots.length ? m.slots.map((sl) => `
              <div class="subtext tabular">
                ${DAY_FULL[sl.day]} · ${fmtMin(sl.from)}–${fmtMin(sl.to)}
                ${sl.location ? `· ${esc(sl.location)}` : ''}
                ${sl.interval > 1 ? `<span class="pill pill-muted" style="margin-left:6px">${sl.interval} hetente</span>` : ''}
              </div>
            `).join('') : '<div class="micro">Nincs beállított időpont</div>'}
          </div>
        `).join('')}</div>`;
      }
    }

    html += `
      <button class="fab" data-action="new-manual-subject">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
        Új tárgy
      </button>
    `;

    $viewRoot.innerHTML = html;
  }

  // =========================================================================
  // 4. ZH-K (EXAMS)
  // =========================================================================
  function renderExams() {
    const counts = new Map();
    state.exams.forEach((e) => counts.set(e.subject, (counts.get(e.subject) || 0) + 1));
    const subjects = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, 'hu'));

    const filtered = ui.examFilter === 'ALL'
      ? state.exams
      : state.exams.filter((e) => e.subject === ui.examFilter);

    const groups = new Map();
    filtered.forEach((e) => {
      if (!groups.has(e.subject)) groups.set(e.subject, []);
      groups.get(e.subject).push(e);
    });

    let html = `
      <div class="field">
        <select id="exam-filter" class="select">
          <option value="ALL" ${ui.examFilter === 'ALL' ? 'selected' : ''}>Minden tárgy (${state.exams.length} ZH)</option>
          ${subjects.map((s) => `<option value="${esc(s)}" ${ui.examFilter === s ? 'selected' : ''}>${esc(s)} (${counts.get(s)})</option>`).join('')}
        </select>
      </div>
    `;

    if (groups.size === 0) {
      html += `<div class="card empty-state"><strong>Még nincs rögzített ZH</strong><span>Nyomd meg az „Új ZH” gombot az eredményeid követéséhez!</span></div>`;
    } else {
      html += `<div class="stack">${Array.from(groups.entries()).map(([sub, list]) => {
        const sumScore = list.reduce((a, b) => a + b.score, 0);
        const sumMax = list.reduce((a, b) => a + b.maxScore, 0);
        const pct = sumMax > 0 ? Math.round((sumScore / sumMax) * 100) : 0;
        const barCls = pct >= 50 ? 'ok' : (pct >= 40 ? 'warn' : 'danger');
        return `
          <div class="card stack-sm">
            <div class="row-between">
              <div class="session-title">${esc(sub)}</div>
              <span class="pill ${pct >= 50 ? 'pill-ok' : 'pill-warn'} tabular">${pct}%</span>
            </div>
            <div class="progress-track"><div class="progress-fill ${barCls}" style="width:${Math.min(100, pct)}%"></div></div>
            <div class="micro tabular">Összesen: <b>${fmtScore(sumScore)} / ${fmtScore(sumMax)} pont</b></div>
            <div class="divider"></div>
            <div>
              ${list.sort((a, b) => (b.date || 0) - (a.date || 0)).map((e) => {
                const ep = e.maxScore > 0 ? Math.round((e.score / e.maxScore) * 100) : 0;
                return `
                  <div class="list-row clickable" data-edit-exam="${e.id}">
                    <div>
                      <div style="font-weight:600;font-size:14px">${esc(e.name)}</div>
                      ${e.date ? `<div class="micro">${fmtDateShort(e.date)}</div>` : ''}
                    </div>
                    <div style="text-align:right" class="tabular">
                      <div style="font-weight:700">${fmtScore(e.score)} / ${fmtScore(e.maxScore)}</div>
                      <div class="micro">${ep}%</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }).join('')}</div>`;
    }

    html += `
      <button class="fab" data-action="new-exam">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
        Új ZH
      </button>
    `;

    $viewRoot.innerHTML = html;
  }

  // =========================================================================
  // 5. BEÁLLÍTÁSOK (FULLSCREEN OVERLAY)
  // =========================================================================
  function renderSettings() {
    const s = state.settings;
    const p = state.permissions;
    const u = state.update;

    const prevBody = $overlay.querySelector('.overlay-body');
    const savedScroll = prevBody ? prevBody.scrollTop : 0;
    const prevFeedUrl = ($overlay.querySelector('#feed-url-input') || {}).value || '';

    $overlay.classList.remove('hidden');
    $overlay.setAttribute('aria-hidden', 'false');
    $overlay.innerHTML = `
      <div class="overlay-header">
        <button class="icon-btn" data-action="close-settings" aria-label="Vissza">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <h2>Beállítások</h2>
      </div>
      <div class="overlay-body">
        <!-- Követés -->
        <div class="section-title">Jelenlétkövetés</div>
        <div class="card stack">
          <div class="row-between">
            <div>
              <div style="font-weight:650">Automatikus követés</div>
              <div class="micro">Helymérés és geofence az órák alatt</div>
            </div>
            <label class="switch">
              <input type="checkbox" data-action="toggle-tracking" ${s.trackingEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>
          <div class="divider"></div>
          <div class="row-between">
            <div>
              <div style="font-weight:650">Csak gyakorlat és labor</div>
              <div class="micro">Az előadások rejtve maradnak</div>
            </div>
            <label class="switch">
              <input type="checkbox" data-action="toggle-only-pl" ${s.onlyPracticeLab ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>
          <div class="divider"></div>
          <div class="row-between">
            <div>
              <div style="font-weight:650">Értesítés jelenlétnél is</div>
              <div class="micro">Alapból csak hiányzásnál/bizonytalannál szól</div>
            </div>
            <label class="switch">
              <input type="checkbox" data-action="toggle-notify-present" ${s.notifyPresent ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>
          <div class="divider"></div>
          <div class="row-between">
            <div>
              <div style="font-weight:650">Követési idősáv</div>
              <div class="micro">${s.windowEnabled ? `${fmtMin(s.windowFrom)}–${fmtMin(s.windowTo)} (${s.windowDays.map((d) => DAY_SHORT[d]).join(', ')})` : 'Minden nap, egész nap'}</div>
            </div>
            <button class="btn btn-sm" data-action="open-window-sheet">Szerkesztés</button>
          </div>
        </div>

        <!-- Engedélyek -->
        <div class="section-title">Engedélyek</div>
        <div class="card">
          ${permRow('Pontos helymeghatározás', p.fineLocation, 'req-location')}
          ${permRow('Helymeghatározás háttérben', p.backgroundLocation, 'req-bg-location')}
          ${permRow('Értesítések', p.notifications, 'req-notif')}
          ${permRow('Telefon naptárai', p.calendar, 'req-calendar')}
          ${permRow('Akkumulátor-kímélés kikapcsolva', p.batteryUnrestricted, 'req-battery')}
        </div>

        <!-- Órarend források -->
        <div class="section-title">Órarend források (iCal / Neptun)</div>
        <div class="card stack">
          <div class="row">
            <input id="feed-url-input" class="input" type="url" placeholder="https://... vagy webcal://... (Neptun iCal)" />
            <button class="btn btn-primary" data-action="add-feed-url">Mentés</button>
          </div>
          <div class="row-wrap">
            <button class="btn btn-sm" data-action="pick-ics">.ics fájl importálása</button>
            <button class="btn btn-sm" data-action="refresh-feeds">iCal frissítése</button>
          </div>
          ${state.feeds.length ? `
            <div class="divider"></div>
            <div>
              ${state.feeds.map((f) => `
                <div class="list-row">
                  <div style="min-width:0">
                    <div style="font-weight:600;font-size:13.5px">${esc(f.name)}</div>
                    <div class="micro">${f.upcomingCount} közelgő óra${f.lastError ? ` · <span style="color:var(--danger)">${esc(f.lastError)}</span>` : ''}</div>
                  </div>
                  <button class="btn btn-danger btn-sm" data-remove-feed="${f.id}">Törlés</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <!-- Telefon naptárai & kulcsszó -->
        <div class="section-title">Telefon naptárai & szűrő</div>
        <div class="card stack">
          ${state.calendars.length ? state.calendars.map((c) => `
            <div class="list-row">
              <div>
                <div style="font-weight:600;font-size:13.5px">${esc(c.name)}</div>
                <div class="micro">${esc(c.account)} · ${c.upcomingCount} óra</div>
              </div>
              <div class="row">
                ${!c.syncEnabled ? `<button class="btn btn-sm" data-enable-cal-sync="${c.id}">Szinkron be</button>` : ''}
                <label class="switch">
                  <input type="checkbox" data-toggle-cal="${c.id}" ${s.calendarIds.includes(c.id) ? 'checked' : ''} />
                  <span class="switch-track"></span>
                </label>
              </div>
            </div>
          `).join('') : '<div class="subtext">Nincs elérhető telefonos naptár (vagy nincs naptár-engedély).</div>'}
          <div class="divider"></div>
          <div class="field">
            <label for="kw-filter">Kulcsszó-szűrő (vesszővel elválasztva)</label>
            <div class="row">
              <input id="kw-filter" class="input" value="${esc(s.keywordFilter)}" placeholder="pl. BME, gyakorlat, labor" />
              <button class="btn btn-sm" data-action="save-kw">Mentés</button>
            </div>
          </div>
        </div>

        <!-- Helyszínek -->
        <div class="section-title">Helyszínek (${state.places.length})</div>
        <div class="card stack">
          <button class="btn btn-sm" data-action="set-default-place">📍 Alapértelmezett helyszín = Itt vagyok most</button>
          ${state.places.length ? `
            <div class="divider"></div>
            <div>
              ${state.places.map((pl) => `
                <div class="list-row">
                  <div style="min-width:0">
                    <div style="font-weight:600;font-size:13.5px">${pl.isDefault ? 'Alapértelmezett helyszín' : esc(pl.label)}</div>
                    <div class="micro">${pl.hasCoordinates ? `${Math.round(pl.radius)} m sugár · ${esc(pl.address || pl.source)}` : 'Nincs koordináta beállítva'}</div>
                  </div>
                  <div class="row">
                    <button class="btn btn-sm" data-place-here="${pl.id}" title="Itt vagyok most">📍</button>
                    <button class="btn btn-danger btn-sm" data-del-place="${pl.id}">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <!-- Megjelenés -->
        <div class="section-title">Megjelenés</div>
        <div class="card stack">
          <div class="row-between">
            <div>
              <div style="font-weight:600">Sötét téma</div>
              <div class="micro">Google Material 3 világos vagy sötét mód</div>
            </div>
            <label class="switch">
              <input type="checkbox" data-action="toggle-theme" ${ui.theme === 'dark' ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>
          <div class="divider"></div>
          <div class="field">
            <label>Kiemelőszín</label>
            <div class="swatch-row">
              ${ACCENTS.map((hex) => `
                <button class="swatch ${(s.accentColor || '#0B57D0').toUpperCase() === hex ? 'active' : ''}" style="background:${hex}" data-accent="${hex}" aria-label="Szín ${hex}"></button>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Mentés és export -->
        <div class="section-title">Mentés és export</div>
        <div class="card row-wrap">
          <button class="btn btn-sm" data-action="export-backup">JSON mentés</button>
          <button class="btn btn-sm" data-action="import-backup">JSON visszatöltés</button>
          <button class="btn btn-sm" data-action="export-csv">CSV export (Excel)</button>
        </div>

        <!-- Frissítések -->
        <div class="section-title">Alkalmazás frissítése</div>
        <div class="card stack-sm">
          <div class="row-between">
            <div>
              <div style="font-weight:650">Filctoll v${esc(u.currentVersion)}</div>
              <div class="micro">${u.updateAvailable ? `Új verzió elérhető: v${esc(u.latest.version)}` : (u.error || 'HTML/CSS/JS + natív Android')}</div>
            </div>
            ${u.updateAvailable
              ? `<button class="btn btn-primary btn-sm" data-action="install-update">Telepítés</button>`
              : `<button class="btn btn-sm" data-action="check-update">${u.checking ? 'Keresés…' : 'Ellenőrzés'}</button>`
            }
          </div>
          ${u.progress != null ? `<div class="progress-track"><div class="progress-fill" style="width:${Math.round(u.progress * 100)}%"></div></div>` : ''}
        </div>
      </div>
    `;
    const newBody = $overlay.querySelector('.overlay-body');
    if (newBody) newBody.scrollTop = savedScroll;
    if (prevFeedUrl) {
      const feedInp = $overlay.querySelector('#feed-url-input');
      if (feedInp) feedInp.value = prevFeedUrl;
    }
  }

  function permRow(label, ok, action) {
    return `
      <div class="list-row">
        <span style="font-size:13.5px;font-weight:550">${label}</span>
        ${ok
          ? '<span class="pill pill-ok">✓ Engedélyezve</span>'
          : `<button class="btn btn-primary btn-sm" data-action="${action}">Engedélyezés</button>`
        }
      </div>
    `;
  }

  // =========================================================================
  // BOTTOM SHEETS
  // =========================================================================
  function openSheet(sheetObj) {
    ui.sheet = sheetObj;
    renderSheet();
  }

  function closeSheet() {
    ui.sheet = null;
    $sheetBackdrop.classList.add('hidden');
    $sheetBackdrop.setAttribute('aria-hidden', 'true');
  }

  function renderSheet() {
    if (!ui.sheet) { closeSheet(); return; }
    $sheetBackdrop.classList.remove('hidden');
    $sheetBackdrop.setAttribute('aria-hidden', 'false');

    const sh = ui.sheet;
    let body = '';

    if (sh.type === 'session') {
      const s = state.sessions.find((x) => x.id === sh.id);
      if (!s) { closeSheet(); return; }
      const cur = s.confirmed || '';
      body = `
        <div class="sheet-handle"></div>
        <h3 class="sheet-title">${esc(s.title)}</h3>
        <div class="subtext tabular">${fmtDateShort(s.begin)} · ${fmtTime(s.begin)}–${fmtTime(s.end)}</div>
        ${s.detectionNote ? `<div class="session-note">${esc(s.detectionNote)}</div>` : ''}
        <div class="field">
          <label>Jelenlét állapota</label>
          <div class="grid-2">
            ${['PRESENT', 'ABSENT', 'EXCUSED', 'CANCELLED'].map((k) => `
              <button class="btn ${cur === k ? 'btn-primary' : ''}" data-pick-att="${k}">${ATT_LABELS[k]}</button>
            `).join('')}
          </div>
        </div>
        <div class="field">
          <label for="sh-loc">Helyszín (az óra minden ismétlődéséhez)</label>
          <input id="sh-loc" class="input" value="${esc(s.location || '')}" placeholder="pl. IB025 vagy üresen visszaállítás" />
        </div>
        <div class="row-between">
          <button class="btn btn-ghost" data-action="close-sheet">Mégse</button>
          <button class="btn btn-primary" data-save-session="${s.id}">Mentés</button>
        </div>
      `;
    } else if (sh.type === 'subject') {
      const st = state.subjects.find((x) => x.title === sh.title);
      if (!st) { closeSheet(); return; }
      const manual = state.manualSubjects.find((m) => m.name === sh.title);
      body = `
        <div class="sheet-handle"></div>
        <h3 class="sheet-title">${esc(st.title)}</h3>
        <div class="field">
          <label for="sh-limit">Megengedett hiányzások száma (üres = nincs korlát)</label>
          <input id="sh-limit" class="input" type="number" min="0" max="50" value="${st.limit ?? ''}" placeholder="pl. 3" />
        </div>
        <div class="field">
          <label for="sh-type">Óratípus</label>
          <select id="sh-type" class="select">
            ${Object.entries(TYPE_LABELS).map(([k, lbl]) => `<option value="${k}" ${st.type === k ? 'selected' : ''}>${lbl}</option>`).join('')}
          </select>
        </div>
        ${manual ? `<button class="btn btn-full" data-edit-manual="${manual.id}">Kézi tárgy és órarend szerkesztése</button>` : ''}
        <div class="row-between">
          <button class="btn btn-ghost" data-action="close-sheet">Mégse</button>
          <button class="btn btn-primary" data-save-subject="${esc(st.title)}">Mentés</button>
        </div>
      `;
    } else if (sh.type === 'manual') {
      const m = sh.draft;
      body = `
        <div class="sheet-handle"></div>
        <h3 class="sheet-title">${m.id ? 'Tárgy szerkesztése' : 'Új kézi tárgy'}</h3>
        <div class="field">
          <label for="ms-name">Tárgy neve</label>
          <input id="ms-name" class="input" value="${esc(m.name)}" placeholder="pl. Analízis 2 (G04)" />
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="ms-limit">Max. hiányzás</label>
            <input id="ms-limit" class="input" type="number" min="0" value="${m.limit ?? ''}" placeholder="pl. 3" />
          </div>
          <div class="field">
            <label for="ms-type">Típus</label>
            <select id="ms-type" class="select">
              ${Object.entries(TYPE_LABELS).map(([k, lbl]) => `<option value="${k}" ${m.type === k ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="section-head">
          <span class="section-title">Heti órák (${m.slots.length})</span>
          <button class="btn btn-sm" data-action="add-slot">+ Óra</button>
        </div>
        <div class="stack-sm">
          ${m.slots.map((sl, idx) => `
            <div class="card stack-sm" style="padding:10px 12px">
              <div class="grid-2">
                <select class="select" data-slot-field="day" data-slot-idx="${idx}">
                  ${[1, 2, 3, 4, 5, 6, 7].map((d) => `<option value="${d}" ${sl.day === d ? 'selected' : ''}>${DAY_FULL[d]}</option>`).join('')}
                </select>
                <select class="select" data-slot-field="interval" data-slot-idx="${idx}">
                  ${[1, 2, 3, 4].map((iv) => `<option value="${iv}" ${sl.interval === iv ? 'selected' : ''}>${iv === 1 ? 'Minden héten' : iv + ' hetente'}</option>`).join('')}
                </select>
              </div>
              <div class="grid-2">
                <input class="input" type="time" value="${fmtMin(sl.from)}" data-slot-field="from" data-slot-idx="${idx}" />
                <input class="input" type="time" value="${fmtMin(sl.to)}" data-slot-field="to" data-slot-idx="${idx}" />
              </div>
              <div class="row">
                <input class="input" value="${esc(sl.location || '')}" placeholder="Helyszín (pl. IB025)" data-slot-field="location" data-slot-idx="${idx}" />
                <button class="btn btn-danger btn-sm" data-del-slot="${idx}">✕</button>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="row-between">
          ${m.id ? `<button class="btn btn-danger btn-sm" data-delete-manual="${m.id}">Törlés</button>` : '<span></span>'}
          <div class="row">
            <button class="btn btn-ghost" data-action="close-sheet">Mégse</button>
            <button class="btn btn-primary" data-action="save-manual">Mentés</button>
          </div>
        </div>
      `;
    } else if (sh.type === 'exam') {
      const e = sh.exam;
      const allSubjects = Array.from(new Set([...state.subjects.map((x) => x.title), ...state.exams.map((x) => x.subject)])).sort((a, b) => a.localeCompare(b, 'hu'));
      body = `
        <div class="sheet-handle"></div>
        <h3 class="sheet-title">${e.id ? 'ZH szerkesztése' : 'Új ZH eredmény'}</h3>
        <div class="field">
          <label for="ex-sub">Tárgy</label>
          <input id="ex-sub" class="input" list="subject-datalist" value="${esc(e.subject)}" placeholder="Tárgy neve" />
          <datalist id="subject-datalist">${allSubjects.map((s) => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        </div>
        <div class="field">
          <label for="ex-name">Megnevezés</label>
          <input id="ex-name" class="input" value="${esc(e.name)}" placeholder="pl. 1. nagy ZH" />
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="ex-score">Elért pont</label>
            <input id="ex-score" class="input" type="text" inputmode="decimal" value="${e.score !== '' ? fmtScore(e.score) : ''}" placeholder="pl. 34,5" />
          </div>
          <div class="field">
            <label for="ex-max">Max. pont</label>
            <input id="ex-max" class="input" type="text" inputmode="decimal" value="${e.maxScore !== '' ? fmtScore(e.maxScore) : ''}" placeholder="pl. 40" />
          </div>
        </div>
        <div class="row-between">
          ${e.id ? `<button class="btn btn-danger btn-sm" data-delete-exam="${e.id}">Törlés</button>` : '<span></span>'}
          <div class="row">
            <button class="btn btn-ghost" data-action="close-sheet">Mégse</button>
            <button class="btn btn-primary" data-save-exam="${e.id || 0}">Mentés</button>
          </div>
        </div>
      `;
    } else if (sh.type === 'pc') {
      const pc = state.pcView;
      body = `
        <div class="sheet-handle"></div>
        <div class="row-between">
          <h3 class="sheet-title">PC-s nézet (Wi-Fi)</h3>
          <label class="switch">
            <input type="checkbox" data-action="toggle-pc" ${pc.running ? 'checked' : ''} />
            <span class="switch-track"></span>
          </label>
        </div>
        <div class="subtext">Nyisd meg a gép böngészőjéből ugyanazon a Wi-Fi hálózaton. 30 perc tétlenség után magától leáll.</div>
        ${pc.url ? `<div class="card mono" style="text-align:center;color:var(--accent)">${esc(pc.url)}</div>` : ''}
        ${pc.error ? `<div class="card warn subtext">${esc(pc.error)}</div>` : ''}
        ${pc.pending && pc.pending.length ? `
          <div class="section-title">Jóváhagyásra váró böngészők</div>
          ${pc.pending.map((d) => `
            <div class="card row-between">
              <span class="mono">${esc(d.address)}</span>
              <div class="row">
                <button class="btn btn-ok btn-sm" data-pc-approve="${esc(d.token)}">Engedélyez</button>
                <button class="btn btn-danger btn-sm" data-pc-reject="${esc(d.token)}">Tilt</button>
              </div>
            </div>
          `).join('')}
        ` : ''}
        <div class="row-between">
          <span class="micro">Jóváhagyott eszközök: ${pc.approvedCount}</span>
          ${pc.approvedCount > 0 ? '<button class="btn btn-sm" data-action="forget-pc">Eszközök elfelejtése</button>' : ''}
        </div>
      `;
    } else if (sh.type === 'window') {
      const s = state.settings;
      body = `
        <div class="sheet-handle"></div>
        <div class="row-between">
          <h3 class="sheet-title">Követési idősáv</h3>
          <label class="switch">
            <input id="win-enabled" type="checkbox" ${s.windowEnabled ? 'checked' : ''} />
            <span class="switch-track"></span>
          </label>
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="win-from">Kezdés</label>
            <input id="win-from" class="input" type="time" value="${fmtMin(s.windowFrom)}" />
          </div>
          <div class="field">
            <label for="win-to">Vége</label>
            <input id="win-to" class="input" type="time" value="${fmtMin(s.windowTo)}" />
          </div>
        </div>
        <div class="field">
          <label>Aktív napok</label>
          <div class="row-wrap" id="win-days">
            ${[1, 2, 3, 4, 5, 6, 7].map((d) => `
              <button class="chip ${s.windowDays.includes(d) ? 'active' : ''}" data-win-day="${d}">${DAY_SHORT[d]}</button>
            `).join('')}
          </div>
        </div>
        <div class="row-between">
          <button class="btn btn-ghost" data-action="close-sheet">Mégse</button>
          <button class="btn btn-primary" data-action="save-window">Mentés</button>
        </div>
      `;
    }

    const savedSheetScroll = $sheetPanel.scrollTop;
    $sheetPanel.innerHTML = body;
    $sheetPanel.scrollTop = savedSheetScroll;
  }

  // =========================================================================
  // EVENT DELEGATION
  // =========================================================================
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.tab = btn.dataset.tab;
      $viewRoot.scrollTop = 0;
      render();
    });
  });

  $btnSync.addEventListener('click', () => Filctoll.invoke('syncNow', { quiet: false }));
  $btnPc.addEventListener('click', () => openSheet({ type: 'pc' }));
  $btnSettings.addEventListener('click', () => { ui.settingsOpen = true; renderSettings(); });
  $sheetBackdrop.addEventListener('click', (e) => { if (e.target === $sheetBackdrop) closeSheet(); });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action], [data-confirm-id], [data-open-session], [data-cal-mode], [data-cal-nav], [data-select-day], [data-log-filter], [data-backfill], [data-sub-mode], [data-type-filter], [data-open-subject], [data-edit-manual], [data-edit-exam], [data-accent], [data-remove-feed], [data-enable-cal-sync], [data-place-here], [data-del-place], [data-pick-att], [data-save-session], [data-save-subject], [data-del-slot], [data-delete-manual], [data-save-exam], [data-delete-exam], [data-pc-approve], [data-pc-reject], [data-win-day]');
    if (!el) return;

    // Quick confirm buttons inside session card (stop propagation so card doesn't open)
    if (el.dataset.confirmId) {
      e.stopPropagation();
      Filctoll.invoke('confirmSession', { sessionId: Number(el.dataset.confirmId), attendance: el.dataset.confirmAtt });
      return;
    }

    if (el.dataset.openSession) {
      openSheet({ type: 'session', id: Number(el.dataset.openSession), pickedAtt: null });
      return;
    }

    if (el.dataset.calMode) { ui.calMode = el.dataset.calMode; render(); return; }
    if (el.dataset.calNav) {
      ui.calMonth = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() + Number(el.dataset.calNav), 1);
      render(); return;
    }
    if (el.dataset.selectDay) { ui.selectedDay = el.dataset.selectDay; render(); return; }
    if (el.dataset.logFilter) { ui.logFilter = el.dataset.logFilter; render(); return; }
    if (el.dataset.backfill) { Filctoll.invoke('confirmAllBackfilled', { attendance: el.dataset.backfill }); return; }

    if (el.dataset.subMode) { ui.subMode = el.dataset.subMode; render(); return; }
    if (el.dataset.typeFilter) { ui.typeFilter = el.dataset.typeFilter; render(); return; }
    if (el.dataset.openSubject) { openSheet({ type: 'subject', title: el.dataset.openSubject }); return; }

    if (el.dataset.editManual) {
      const m = state.manualSubjects.find((x) => x.id === Number(el.dataset.editManual));
      if (!m) return;
      const st = state.subjects.find((x) => x.title === m.name);
      openSheet({
        type: 'manual',
        draft: { id: m.id, name: m.name, limit: st ? st.limit : null, type: st ? st.type : 'PRACTICE', slots: m.slots.map((s) => ({ ...s })) },
      });
      return;
    }

    if (el.dataset.editExam) {
      const ex = state.exams.find((x) => x.id === Number(el.dataset.editExam));
      if (ex) openSheet({ type: 'exam', exam: { ...ex } });
      return;
    }

    if (el.dataset.accent) { Filctoll.invoke('setAccentColor', { hex: el.dataset.accent }); return; }
    if (el.dataset.removeFeed) { Filctoll.invoke('removeFeed', { id: Number(el.dataset.removeFeed) }); return; }
    if (el.dataset.enableCalSync) { Filctoll.invoke('enableCalendarSync', { id: Number(el.dataset.enableCalSync) }); return; }
    if (el.dataset.placeHere) { Filctoll.invoke('setPlaceToCurrentLocation', { placeId: Number(el.dataset.placeHere) }); return; }
    if (el.dataset.delPlace) { Filctoll.invoke('deletePlace', { placeId: Number(el.dataset.delPlace) }); return; }
    if (el.dataset.pcApprove) { Filctoll.invoke('approvePcDevice', { token: el.dataset.pcApprove }); return; }
    if (el.dataset.pcReject) { Filctoll.invoke('rejectPcDevice', { token: el.dataset.pcReject }); return; }

    if (el.dataset.pickAtt && ui.sheet && ui.sheet.type === 'session') {
      ui.sheet.pickedAtt = el.dataset.pickAtt;
      $sheetPanel.querySelectorAll('[data-pick-att]').forEach((b) => b.classList.toggle('btn-primary', b.dataset.pickAtt === el.dataset.pickAtt));
      return;
    }

    if (el.dataset.saveSession) {
      const s = state.sessions.find((x) => x.id === Number(el.dataset.saveSession));
      const locInput = document.getElementById('sh-loc');
      const att = ui.sheet.pickedAtt || (s ? s.confirmed : null);
      const locChanged = s && locInput && locInput.value !== (s.location || '');
      Filctoll.invoke('saveSession', { sessionId: Number(el.dataset.saveSession), attendance: att || '', location: locChanged ? locInput.value : null });
      closeSheet();
      return;
    }

    if (el.dataset.saveSubject) {
      const title = el.dataset.saveSubject;
      const rawLim = document.getElementById('sh-limit').value.trim();
      const type = document.getElementById('sh-type').value;
      Filctoll.invoke('setLimit', { title, max: rawLim === '' ? null : Number(rawLim) });
      Filctoll.invoke('setCourseType', { title, type });
      closeSheet();
      return;
    }

    if (el.dataset.delSlot !== undefined && ui.sheet && ui.sheet.type === 'manual') {
      syncManualDraftFromDom();
      ui.sheet.draft.slots.splice(Number(el.dataset.delSlot), 1);
      renderSheet();
      return;
    }

    if (el.dataset.deleteManual) {
      Filctoll.invoke('deleteManualSubject', { id: Number(el.dataset.deleteManual) });
      closeSheet();
      return;
    }

    if (el.dataset.saveExam !== undefined) {
      const subject = document.getElementById('ex-sub').value.trim();
      const name = document.getElementById('ex-name').value.trim();
      const score = parseFloat(document.getElementById('ex-score').value.replace(',', '.'));
      const maxScore = parseFloat(document.getElementById('ex-max').value.replace(',', '.'));
      if (!subject || !name || isNaN(score) || isNaN(maxScore) || maxScore <= 0) {
        showToast('Tölts ki minden mezőt érvényes számokkal');
        return;
      }
      Filctoll.invoke('saveExam', { id: Number(el.dataset.saveExam), subject, name, score, maxScore, date: Date.now() });
      closeSheet();
      return;
    }

    if (el.dataset.deleteExam) {
      Filctoll.invoke('deleteExam', { id: Number(el.dataset.deleteExam) });
      closeSheet();
      return;
    }

    if (el.dataset.winDay) {
      el.classList.toggle('active');
      return;
    }

    switch (el.dataset.action) {
      case 'open-settings': ui.settingsOpen = true; renderSettings(); break;
      case 'close-settings': ui.settingsOpen = false; $overlay.classList.add('hidden'); $overlay.setAttribute('aria-hidden', 'true'); break;
      case 'close-sheet': closeSheet(); break;
      case 'goto-log': ui.tab = 'calendar'; ui.calMode = 'log'; render(); break;
      case 'accept-all': Filctoll.invoke('acceptAll'); break;
      case 'req-location': Filctoll.invoke('requestLocationPermission'); break;
      case 'req-bg-location': Filctoll.invoke('requestBackgroundLocation'); break;
      case 'req-notif': Filctoll.invoke('requestNotificationPermission'); break;
      case 'req-calendar': Filctoll.invoke('requestCalendarPermission'); break;
      case 'req-battery': Filctoll.invoke('requestBatteryExemption'); break;
      case 'pick-ics': Filctoll.invoke('pickIcsFile'); break;
      case 'refresh-feeds': Filctoll.invoke('refreshFeeds'); break;
      case 'export-backup': Filctoll.invoke('exportBackup'); break;
      case 'import-backup': Filctoll.invoke('importBackup'); break;
      case 'export-csv': Filctoll.invoke('exportCsv'); break;
      case 'check-update': Filctoll.invoke('checkForUpdate', { quiet: false }); break;
      case 'install-update': Filctoll.invoke('downloadAndInstall'); break;
      case 'forget-pc': Filctoll.invoke('forgetPcDevices'); break;
      case 'set-default-place': Filctoll.invoke('setPlaceToCurrentLocation', { placeId: null }); break;
      case 'open-window-sheet': openSheet({ type: 'window' }); break;
      case 'add-feed-url': {
        const input = document.getElementById('feed-url-input');
        if (input && input.value.trim()) {
          Filctoll.invoke('addFeedUrl', { url: input.value.trim() });
          input.value = '';
        }
        break;
      }
      case 'save-kw': {
        const input = document.getElementById('kw-filter');
        Filctoll.invoke('setKeywordFilter', { text: input ? input.value : '' });
        break;
      }
      case 'new-manual-subject': {
        const mondayEpoch = Math.floor(Date.now() / 86400000);
        openSheet({
          type: 'manual',
          draft: { id: 0, name: '', limit: 3, type: 'PRACTICE', slots: [{ id: 0, day: 1, from: 10 * 60, to: 12 * 60, location: '', interval: 1, anchorWeek: mondayEpoch }] },
        });
        break;
      }
      case 'add-slot': {
        if (ui.sheet && ui.sheet.type === 'manual') {
          syncManualDraftFromDom();
          ui.sheet.draft.slots.push({ id: 0, day: 1, from: 10 * 60, to: 12 * 60, location: '', interval: 1, anchorWeek: Math.floor(Date.now() / 86400000) });
          renderSheet();
        }
        break;
      }
      case 'save-manual': {
        syncManualDraftFromDom();
        const d = ui.sheet.draft;
        Filctoll.invoke('saveManualSubject', d);
        closeSheet();
        break;
      }
      case 'new-exam': {
        const defSub = ui.examFilter !== 'ALL' ? ui.examFilter : (state.subjects[0] ? state.subjects[0].title : '');
        const nextIdx = state.exams.filter((x) => x.subject === defSub).length + 1;
        openSheet({ type: 'exam', exam: { id: 0, subject: defSub, name: `${nextIdx}. ZH`, score: '', maxScore: 40 } });
        break;
      }
      case 'save-window': {
        const enabled = document.getElementById('win-enabled').checked;
        const from = parseTimeMin(document.getElementById('win-from').value);
        const to = parseTimeMin(document.getElementById('win-to').value);
        const days = Array.from(document.querySelectorAll('#win-days .chip.active')).map((c) => Number(c.dataset.winDay));
        Filctoll.invoke('setTrackingWindow', { enabled, from, to, days });
        closeSheet();
        break;
      }
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'exam-filter') { ui.examFilter = t.value; render(); return; }
    if (t.dataset.toggleCal) { Filctoll.invoke('toggleCalendar', { id: Number(t.dataset.toggleCal) }); return; }
    switch (t.dataset.action) {
      case 'toggle-tracking': Filctoll.invoke('setTracking', { enabled: t.checked }); break;
      case 'toggle-only-pl': Filctoll.invoke('setOnlyPracticeLab', { value: t.checked }); break;
      case 'toggle-notify-present': Filctoll.invoke('setNotifyPresent', { value: t.checked }); break;
      case 'toggle-pc': Filctoll.invoke('setPcView', { enabled: t.checked }); break;
      case 'toggle-theme':
        ui.theme = t.checked ? 'dark' : 'light';
        localStorage.setItem('filctoll_theme', ui.theme);
        applyTheme(state ? state.settings.accentColor : '#0B57D0');
        break;
    }
  });

  function syncManualDraftFromDom() {
    if (!ui.sheet || ui.sheet.type !== 'manual') return;
    const d = ui.sheet.draft;
    const nameEl = document.getElementById('ms-name');
    const limEl = document.getElementById('ms-limit');
    const typeEl = document.getElementById('ms-type');
    if (nameEl) d.name = nameEl.value;
    if (limEl) d.limit = limEl.value.trim() === '' ? null : Number(limEl.value);
    if (typeEl) d.type = typeEl.value;
    $sheetPanel.querySelectorAll('[data-slot-field]').forEach((inp) => {
      const sl = d.slots[Number(inp.dataset.slotIdx)];
      if (!sl) return;
      const f = inp.dataset.slotField;
      if (f === 'day' || f === 'interval') sl[f] = Number(inp.value);
      else if (f === 'from' || f === 'to') sl[f] = parseTimeMin(inp.value);
      else sl[f] = inp.value;
    });
  }

  // ---- Android Back Button ----
  window.__filctollBack = function () {
    if (ui.sheet) { closeSheet(); return true; }
    if (ui.settingsOpen) {
      ui.settingsOpen = false;
      $overlay.classList.add('hidden');
      $overlay.setAttribute('aria-hidden', 'true');
      return true;
    }
    if (ui.tab !== 'home') {
      ui.tab = 'home';
      render();
      return true;
    }
    return false;
  };

  // ---- Init ----
  applyTheme('#0B57D0');
  Filctoll.onState((snapshot) => {
    state = snapshot;
    render();
  });
  Filctoll.onToast((msg) => showToast(msg));
  Filctoll.requestState();
})();
