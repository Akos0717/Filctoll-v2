/**
 * Filctoll Bridge:
 * - Android WebView-ban a natív `window.FilctollAndroid` interfészt hívja.
 * - Böngészőben (előnézet / fejlesztés) teljes, localStorage alapú demo motort ad.
 */
(function () {
  const isNative = typeof window.FilctollAndroid === 'object' && window.FilctollAndroid !== null;
  const STORAGE_KEY = 'filctoll_v2_preview_state';

  const listeners = { state: [], toast: [] };

  window.__filctollState = function (snapshot) {
    listeners.state.forEach((fn) => fn(snapshot));
  };

  window.__filctollToast = function (msg) {
    listeners.toast.forEach((fn) => fn(msg));
  };

  // ---- Demo / Preview Engine (csak böngészőben fut) ----

  function createInitialPreview() {
    const now = Date.now();
    const d = new Date(now);
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const H = 3600 * 1000;
    const D = 24 * H;
    const semStart = new Date(d.getFullYear(), d.getMonth() >= 7 ? 7 : 1, d.getMonth() >= 7 ? 25 : 1).getTime();

    const sessions = [
      {
        id: 1, eventId: 101, calendarId: -1,
        title: 'Analízis 2 (G04)', location: 'IB025',
        begin: dayStart - 3 * D + 10 * H, end: dayStart - 3 * D + 12 * H,
        detection: 'PRESENT', detectionNote: 'Helyszínen mérve (42 m)', confirmed: 'PRESENT',
      },
      {
        id: 2, eventId: 102, calendarId: -1,
        title: 'Programozás alapjai 2 (L02)', location: 'QBF10',
        begin: dayStart - 2 * D + 14 * H, end: dayStart - 2 * D + 16 * H,
        detection: 'ABSENT', detectionNote: 'Körzeten kívül mérve (1.4 km)', confirmed: null,
      },
      {
        id: 3, eventId: 103, calendarId: -1,
        title: 'Digitális technika (G01)', location: 'E1B',
        begin: dayStart - 1 * D + 8 * H + 15 * 60000, end: dayStart - 1 * D + 10 * H,
        detection: 'PRESENT', detectionNote: 'Geofence belépés rögzítve', confirmed: 'PRESENT',
      },
      {
        id: 4, eventId: 104, calendarId: -1,
        title: 'Analízis 2 (G04)', location: 'IB025',
        begin: dayStart + 10 * H, end: dayStart + 12 * H,
        detection: 'PENDING', detectionNote: null, confirmed: null,
      },
      {
        id: 5, eventId: 105, calendarId: -1,
        title: 'Programozás alapjai 2 (L02)', location: 'QBF10',
        begin: dayStart + 14 * H + 15 * 60000, end: dayStart + 16 * H,
        detection: 'PENDING', detectionNote: null, confirmed: null,
      },
      {
        id: 6, eventId: 106, calendarId: -1,
        title: 'Fizika 1 (E01)', location: 'F29',
        begin: dayStart + 1 * D + 8 * H + 15 * 60000, end: dayStart + 1 * D + 10 * H,
        detection: 'PENDING', detectionNote: null, confirmed: null,
      },
      {
        id: 7, eventId: 107, calendarId: -1,
        title: 'Digitális technika (G01)', location: 'E1B',
        begin: dayStart + 2 * D + 10 * H, end: dayStart + 2 * D + 12 * H,
        detection: 'PENDING', detectionNote: null, confirmed: null,
      },
    ];

    return {
      settings: {
        trackingEnabled: true,
        trackingStart: semStart,
        statsFrom: 0,
        calendarIds: [1],
        keywordFilter: '',
        notifyPresent: false,
        onlyPracticeLab: false,
        windowEnabled: true,
        windowFrom: 8 * 60,
        windowTo: 18 * 60,
        windowDays: [1, 2, 3, 4, 5],
        accentColor: '#0B57D0',
      },
      permissions: {
        calendar: true,
        location: true,
        fineLocation: true,
        backgroundLocation: true,
        notifications: true,
        batteryUnrestricted: true,
        essentialsGranted: true,
      },
      sessions,
      limits: {
        'Analízis 2 (G04)': 4,
        'Programozás alapjai 2 (L02)': 3,
        'Digitális technika (G01)': 3,
      },
      courseTypes: {},
      places: [
        { id: 1, key: 'bme:i', label: 'BME I épület', lat: 47.4726, lng: 19.0597, address: 'Magyar tudósok körútja 2.', radius: 150, source: 'GEOCODED', hasCoordinates: true, isDefault: false },
        { id: 2, key: 'bme:q', label: 'BME Q épület', lat: 47.4734, lng: 19.0598, address: 'Magyar tudósok körútja 2.', radius: 150, source: 'GEOCODED', hasCoordinates: true, isDefault: false },
        { id: 3, key: 'bme:e', label: 'BME E épület', lat: 47.4773, lng: 19.0576, address: 'Egry József u. 1.', radius: 150, source: 'GEOCODED', hasCoordinates: true, isDefault: false },
      ],
      manualSubjects: [
        {
          id: 1,
          name: 'Konzultáció (Saját)',
          slots: [
            { id: 1, day: 3, from: 16 * 60, to: 17 * 60 + 30, location: 'IB025', interval: 2, anchorWeek: Math.floor(Date.now() / 86400000) },
          ],
        },
      ],
      exams: [
        { id: 1, subject: 'Analízis 2 (G04)', name: '1. nagy ZH', score: 34.5, maxScore: 40, date: dayStart - 10 * D },
        { id: 2, subject: 'Programozás alapjai 2 (L02)', name: '1. géptermi ZH', score: 27, maxScore: 30, date: dayStart - 5 * D },
        { id: 3, subject: 'Digitális technika (G01)', name: '1. kis ZH', score: 15, maxScore: 20, date: dayStart - 2 * D },
      ],
      calendars: [
        { id: 1, name: 'Neptun Órarend', account: 'hallgato@example.com', syncEnabled: true, upcomingCount: 14 },
      ],
      feeds: [
        { id: 1, name: 'Neptun iCal', url: 'https://neptun.bme.hu/ical/demo.ics', lastSync: now - 1800000, lastError: null, upcomingCount: 14 },
      ],
      pcView: { running: false, url: null, error: null, lastAccess: 0, approvedCount: 1, pending: [] },
      update: { currentVersion: '2.0', checking: false, checked: true, updateAvailable: false, progress: null, error: null, latest: null },
    };
  }

  let previewDb = null;

  function loadPreview() {
    if (previewDb) return previewDb;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        previewDb = JSON.parse(raw);
        return previewDb;
      }
    } catch (_) {}
    previewDb = createInitialPreview();
    savePreview();
    return previewDb;
  }

  function savePreview() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(previewDb)); } catch (_) {}
  }

  function detectType(title) {
    const t = title.toLowerCase();
    if (/\(l\d|\blabor\b/.test(t)) return 'LAB';
    if (/\(g\d|\bgyak/.test(t)) return 'PRACTICE';
    if (/\(e\d|\belőad/.test(t)) return 'LECTURE';
    return 'OTHER';
  }

  function buildPreviewSnapshot() {
    const db = loadPreview();
    const now = Date.now();
    const d = new Date(now);
    const historyFrom = db.settings.statsFrom > 0
      ? db.settings.statsFrom
      : new Date(d.getFullYear(), d.getMonth() >= 7 ? 7 : 1, d.getMonth() >= 7 ? 25 : 1).getTime();

    const sessions = db.sessions.map((s) => {
      const effective = s.confirmed || (s.detection === 'PRESENT' ? 'PRESENT' : s.detection === 'ABSENT' ? 'ABSENT' : null);
      return {
        ...s,
        effective,
        needsConfirmation: !s.confirmed && s.detection !== 'PENDING',
        isBackfilled: s.detection === 'UNKNOWN' && (s.detectionNote || '').includes('Visszamenőleg'),
      };
    });

    const titleSet = new Set([...sessions.map((s) => s.title), ...db.manualSubjects.map((m) => m.name)]);
    const subjects = Array.from(titleSet).map((title) => {
      const type = db.courseTypes[title] || detectType(title);
      const past = sessions.filter((s) => s.title === title && s.begin >= historyFrom && s.end <= now && s.effective !== 'CANCELLED');
      const upcoming = sessions.filter((s) => s.title === title && s.begin >= historyFrom && s.end > now && s.effective !== 'CANCELLED').length;
      const present = past.filter((s) => s.effective === 'PRESENT').length;
      const absent = past.filter((s) => s.effective === 'ABSENT').length;
      const excused = past.filter((s) => s.effective === 'EXCUSED').length;
      const undecided = past.filter((s) => !s.effective).length;
      const unconfirmed = past.filter((s) => s.needsConfirmation).length;
      const limit = db.limits[title] ?? null;
      const remaining = limit != null ? limit - absent : null;
      const secured = remaining != null && remaining >= 0 && upcoming <= remaining;
      return {
        title, type, typeOverridden: Boolean(db.courseTypes[title]),
        present, absent, excused, undecided, unconfirmed, limit, upcoming,
        total: present + absent + excused + undecided, remaining, secured,
      };
    }).sort((a, b) => (b.absent - a.absent) || a.title.localeCompare(b.title, 'hu'));

    const byDay = new Map();
    sessions.filter((s) => s.begin >= historyFrom && s.effective !== 'CANCELLED').forEach((s) => {
      const dt = new Date(s.begin);
      const dow = dt.getDay() === 0 ? 7 : dt.getDay();
      if (!byDay.has(dow)) byDay.set(dow, new Map());
      if (!byDay.get(dow).has(s.title)) {
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        byDay.get(dow).set(s.title, `${hh}:${mm}`);
      }
    });

    const weekdays = Array.from(byDay.entries()).sort((a, b) => a[0] - b[0]).map(([day, map]) => {
      const courses = Array.from(map.entries()).map(([title, start]) => {
        const st = subjects.find((x) => x.title === title);
        return {
          title, start, type: st ? st.type : 'OTHER',
          absent: st ? st.absent : 0, limit: st ? st.limit : null,
          remaining: st ? st.remaining : null, secured: st ? st.secured : false,
        };
      }).sort((a, b) => a.start.localeCompare(b.start));
      const limitedUnsecured = courses.filter((c) => !c.secured && c.remaining != null);
      const skippable = limitedUnsecured.length ? Math.max(0, Math.min(...limitedUnsecured.map((c) => c.remaining))) : null;
      const allSecured = courses.some((c) => c.limit != null) && courses.every((c) => c.limit == null || c.secured);
      return {
        day, upcomingDays: 4, skippable, allSecured,
        hasUnlimited: courses.some((c) => c.limit == null),
        exceeded: courses.some((c) => c.remaining != null && c.remaining < 0),
        courses,
      };
    });

    return {
      now,
      historyFrom,
      syncing: false,
      feedBusy: false,
      settings: db.settings,
      permissions: db.permissions,
      sessions,
      subjects,
      weekdays,
      places: db.places,
      manualSubjects: db.manualSubjects,
      exams: db.exams.map((e) => ({ ...e, percent: e.maxScore > 0 ? (e.score / e.maxScore) * 100 : 0 })),
      calendars: db.calendars,
      feeds: db.feeds,
      pcView: db.pcView,
      update: db.update,
    };
  }

  function emitPreview(toast) {
    savePreview();
    window.__filctollState(buildPreviewSnapshot());
    if (toast) window.__filctollToast(toast);
  }

  function handlePreviewAction(action, payload) {
    const db = loadPreview();
    switch (action) {
      case 'syncNow': emitPreview(payload.quiet ? null : 'Szinkronizálva (előnézet)'); break;
      case 'setTracking': db.settings.trackingEnabled = !!payload.enabled; emitPreview(payload.enabled ? 'Követés bekapcsolva' : 'Követés kikapcsolva'); break;
      case 'setNotifyPresent': db.settings.notifyPresent = !!payload.value; emitPreview(); break;
      case 'setOnlyPracticeLab': db.settings.onlyPracticeLab = !!payload.value; emitPreview(); break;
      case 'setKeywordFilter': db.settings.keywordFilter = payload.text || ''; emitPreview('Szűrő mentve'); break;
      case 'setAccentColor': db.settings.accentColor = payload.hex || '#0B57D0'; emitPreview(); break;
      case 'setTrackingWindow':
        db.settings.windowEnabled = !!payload.enabled;
        db.settings.windowFrom = payload.from;
        db.settings.windowTo = payload.to;
        db.settings.windowDays = payload.days || [1, 2, 3, 4, 5];
        emitPreview('Követési idősáv mentve');
        break;
      case 'confirmSession': {
        const s = db.sessions.find((x) => x.id === payload.sessionId);
        if (s) s.confirmed = payload.attendance || null;
        emitPreview();
        break;
      }
      case 'saveSession': {
        const s = db.sessions.find((x) => x.id === payload.sessionId);
        if (s) {
          s.confirmed = payload.attendance || null;
          if (payload.location !== undefined && payload.location !== null) s.location = payload.location;
        }
        emitPreview('Óra mentve');
        break;
      }
      case 'acceptAll':
        db.sessions.forEach((s) => {
          if (!s.confirmed && (s.detection === 'PRESENT' || s.detection === 'ABSENT')) s.confirmed = s.detection;
        });
        emitPreview('Az automatikus felismerések elfogadva');
        break;
      case 'setLimit':
        if (payload.max == null) delete db.limits[payload.title];
        else db.limits[payload.title] = payload.max;
        emitPreview();
        break;
      case 'setCourseType':
        if (!payload.type) delete db.courseTypes[payload.title];
        else db.courseTypes[payload.title] = payload.type;
        emitPreview();
        break;
      case 'saveManualSubject': {
        const name = (payload.name || '').trim();
        if (!name) { window.__filctollToast('Add meg a tárgy nevét'); return; }
        const id = payload.id || (Math.max(0, ...db.manualSubjects.map((x) => x.id)) + 1);
        const item = { id, name, slots: payload.slots || [] };
        const idx = db.manualSubjects.findIndex((x) => x.id === id);
        if (idx >= 0) db.manualSubjects[idx] = item;
        else db.manualSubjects.push(item);
        if (payload.limit == null) delete db.limits[name]; else db.limits[name] = payload.limit;
        if (payload.type) db.courseTypes[name] = payload.type;
        emitPreview(`„${name}” mentve`);
        break;
      }
      case 'deleteManualSubject':
        db.manualSubjects = db.manualSubjects.filter((x) => x.id !== payload.id);
        emitPreview('Tárgy törölve');
        break;
      case 'saveExam': {
        const id = payload.id || (Math.max(0, ...db.exams.map((x) => x.id)) + 1);
        const ex = { id, subject: payload.subject, name: payload.name, score: +payload.score, maxScore: +payload.maxScore, date: payload.date || Date.now() };
        const idx = db.exams.findIndex((x) => x.id === id);
        if (idx >= 0) db.exams[idx] = ex; else db.exams.push(ex);
        emitPreview('ZH mentve');
        break;
      }
      case 'deleteExam':
        db.exams = db.exams.filter((x) => x.id !== payload.id);
        emitPreview('ZH törölve');
        break;
      case 'setPcView':
        db.pcView.running = !!payload.enabled;
        db.pcView.url = payload.enabled ? 'http://192.168.1.42:8765' : null;
        emitPreview(payload.enabled ? 'PC-s nézet elindítva' : 'PC-s nézet leállítva');
        break;
      case 'addFeedUrl':
        db.feeds.push({ id: Date.now(), name: 'Új iCal naptár', url: payload.url, lastSync: Date.now(), lastError: null, upcomingCount: 0 });
        emitPreview('iCal link hozzáadva');
        break;
      case 'removeFeed':
        db.feeds = db.feeds.filter((f) => f.id !== payload.id);
        emitPreview('Naptár eltávolítva');
        break;
      case 'setRadius': {
        const p = db.places.find((x) => x.id === payload.placeId);
        if (p) p.radius = payload.radius;
        emitPreview('Sugár mentve');
        break;
      }
      case 'deletePlace':
        db.places = db.places.filter((x) => x.id !== payload.placeId);
        emitPreview('Helyszín törölve');
        break;
      case 'checkForUpdate':
        emitPreview('A legfrissebb verziót használod (2.0)');
        break;
      default:
        emitPreview('Ez a funkció natív Androidon aktív');
    }
  }

  window.Filctoll = {
    isNative,
    onState(fn) { listeners.state.push(fn); },
    onToast(fn) { listeners.toast.push(fn); },
    requestState() {
      if (isNative) {
        window.FilctollAndroid.requestState();
      } else {
        window.__filctollState(buildPreviewSnapshot());
      }
    },
    invoke(action, payload = {}) {
      if (isNative) {
        window.FilctollAndroid.invoke(action, JSON.stringify(payload));
      } else {
        handlePreviewAction(action, payload);
      }
    },
  };
})();
