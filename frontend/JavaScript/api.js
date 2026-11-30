/* ==========================================================================
   MEMBER 3 — API Client & Full CRUD REST Router (api/api.js)
   - Temporarily stores student marks, enrollments & CRUD changes in
     sessionStorage (with automatic in-memory fallback if storage is blocked).
   - Connects Admin (Member 1) & User (Member 2) to JSON Seeds (Member 4).
   ========================================================================== */

(function () {
  const DB_KEY = 'learna_lms_temp_db_v5';
  const SESSION_KEY = 'learna_lms_temp_session_v4';
  const LOG_KEY = 'learna_lms_temp_logs_v4';

  // In-memory fallbacks so CRUD always works even in strict sandboxed iframes
  let memoryDB = null;
  let memorySession = null;
  let memoryLogs = [];
  let onDataMutated = null;

  function storageGet(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }

  function storageSet(key, val) {
    try { sessionStorage.setItem(key, val); } catch (e) {}
  }

  function storageRemove(key) {
    try { sessionStorage.removeItem(key); } catch (e) {}
  }

  async function loadJsonSeeds(basePath) {
    const files = ['users', 'courses', 'assignments', 'submissions', 'payments'];
    try {
      const results = await Promise.all(
        files.map(name => fetch(`${basePath}${name}.json`).then(r => {
          if (!r.ok) throw new Error('JSON fetch failed');
          return r.json();
        }))
      );
      return {
        users: results[0],
        courses: results[1],
        assignments: results[2],
        submissions: results[3],
        payments: results[4]
      };
    } catch (e) {
      if (window.LMS_JSON_SEED) {
        return JSON.parse(JSON.stringify(window.LMS_JSON_SEED));
      }
      return { users: [], courses: [], assignments: [], submissions: [], payments: [] };
    }
  }

  function persistDB(db) {
    memoryDB = db;
    storageSet(DB_KEY, JSON.stringify(db));
    if (typeof onDataMutated === 'function') {
      try { onDataMutated(); } catch (e) {}
    }
  }

  function readLogs() {
    const raw = storageGet(LOG_KEY);
    if (raw) {
      try { memoryLogs = JSON.parse(raw); } catch (e) {}
    }
    return memoryLogs;
  }

  function appendLog(entry) {
    const logs = readLogs();
    logs.unshift(entry);
    memoryLogs = logs.slice(0, 30);
    storageSet(LOG_KEY, JSON.stringify(memoryLogs));
  }

  async function init(basePath = '../') {
    const stored = storageGet(DB_KEY);
    if (stored) {
      try {
        memoryDB = JSON.parse(stored);
        return memoryDB;
      } catch (e) {}
    }
    if (memoryDB) return memoryDB;
    const seeded = await loadJsonSeeds(basePath);
    memoryDB = seeded;
    storageSet(DB_KEY, JSON.stringify(seeded));
    return seeded;
  }

  function getSession() {
    const raw = storageGet(SESSION_KEY);
    if (raw) {
      try {
        memorySession = JSON.parse(raw);
        return memorySession;
      } catch (e) {}
    }
    return memorySession;
  }

  function setSession(user) {
    if (!user) {
      memorySession = null;
      storageRemove(SESSION_KEY);
    } else {
      memorySession = { id: user.id, name: user.name, email: user.email, role: user.role };
      storageSet(SESSION_KEY, JSON.stringify(memorySession));
    }
  }

  function makeResponse(status, data, message, method, endpoint) {
    const res = {
      status,
      ok: status >= 200 && status < 300,
      method,
      endpoint,
      message,
      data,
      timestamp: new Date().toLocaleTimeString()
    };
    appendLog({ status, method, endpoint, message, timestamp: res.timestamp });
    return res;
  }

  async function request(method, endpoint, payload = {}, basePath = '../') {
    const db = await init(basePath);
    const m = (method || 'GET').toUpperCase();
    const ep = (endpoint || '').trim();

    /* --- AUTH --- */
    if (m === 'POST' && ep === '/api/auth/login') {
      const email = (payload.email || '').trim().toLowerCase();
      const user = db.users.find(u => u.email.toLowerCase() === email && u.password === payload.password && (!payload.role || u.role === payload.role));
      if (!user) return makeResponse(401, null, 'Invalid credentials or wrong role.', m, ep);
      setSession(user);
      return makeResponse(200, user, `Logged in as ${user.name}`, m, ep);
    }

    if (m === 'POST' && ep === '/api/auth/signup') {
      const email = (payload.email || '').trim().toLowerCase();
      const name = (payload.name || '').trim();
      const namePattern = /^\p{L}+(?:[ '-]\p{L}+)*$/u;
      const emailPattern = /^[A-Z0-9](?:[A-Z0-9._%+-]*[A-Z0-9])?@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)*\.[A-Z]{2,}$/i;
      const password = payload.password || '';
      const strongPassword = password.length >= 8 && password.length <= 64 &&
        /[A-Z]/.test(password) && /[a-z]/.test(password) &&
        /[0-9]/.test(password) && /[^A-Za-z0-9\s]/.test(password) &&
        !/\s/.test(password);
      if (!name || name.length < 2 || name.length > 60 || !namePattern.test(name)) {
        return makeResponse(400, null, 'Please enter a valid full name using letters, spaces, hyphens or apostrophes only.', m, ep);
      }
      if (email.length > 254 || !emailPattern.test(email) || email.includes('..')) {
        return makeResponse(400, null, 'Please enter a valid email address.', m, ep);
      }
      if (!strongPassword) {
        return makeResponse(400, null, 'Password must be 8–64 characters and include uppercase, lowercase, a number, a special character, and no spaces.', m, ep);
      }
      if (db.users.some(u => u.email.toLowerCase() === email)) {
        return makeResponse(409, null, 'Email already registered.', m, ep);
      }
      const newUser = {
        id: `usr-${payload.role === 'admin' ? 'adm' : 'stu'}-${Date.now()}`,
        name,
        email,
        password: payload.password,
        role: payload.role === 'admin' ? 'admin' : 'user',
        enrolledCourseIds: payload.role === 'admin' ? [] : ['CS101'],
        completedLessons: [],
        specialization: payload.role === 'admin' ? 'General Studies' : undefined,
        bio: payload.role === 'admin' ? 'New Learna instructor.' : undefined
      };
      db.users.unshift(newUser);
      persistDB(db);
      setSession(newUser);
      return makeResponse(201, newUser, `Account created for ${newUser.name}`, m, ep);
    }

    if (m === 'GET' && ep === '/api/auth/session') {
      const sess = getSession();
      if (!sess) return makeResponse(401, null, 'No active session', m, ep);
      const full = db.users.find(u => u.id === sess.id) || sess;
      return makeResponse(200, full, 'Active session loaded', m, ep);
    }

    if (m === 'POST' && ep === '/api/auth/logout') {
      setSession(null);
      return makeResponse(200, null, 'Logged out', m, ep);
    }

    /* --- USERS / STUDENTS FULL CRUD --- */
    if (m === 'GET' && ep === '/api/users') {
      return makeResponse(200, db.users, `Loaded ${db.users.length} users`, m, ep);
    }

    if (m === 'POST' && ep === '/api/users') {
      const email = (payload.email || '').trim().toLowerCase();
      if (!payload.name || !email) return makeResponse(400, null, 'Student name and email are required.', m, ep);
      if (db.users.some(u => u.email.toLowerCase() === email)) {
        return makeResponse(409, null, 'A user with this email already exists.', m, ep);
      }
      const newStudent = {
        id: payload.id || `usr-stu-${Date.now()}`,
        name,
        email,
        password: payload.password || '123',
        role: payload.role === 'admin' ? 'admin' : 'user',
        enrolledCourseIds: Array.isArray(payload.enrolledCourseIds) ? payload.enrolledCourseIds : ['CS101'],
        completedLessons: []
      };
      db.users.unshift(newStudent);
      persistDB(db);
      return makeResponse(201, newStudent, `Created student ${newStudent.name}`, m, ep);
    }

    const userEnrollMatch = ep.match(/^\/api\/users\/([^/]+)\/enroll$/);
    if (m === 'POST' && userEnrollMatch) {
      const u = db.users.find(x => x.id === userEnrollMatch[1]);
      if (!u) return makeResponse(404, null, 'User not found', m, ep);
      u.enrolledCourseIds = u.enrolledCourseIds || [];
      const cid = payload.courseId;
      const enrolled = u.enrolledCourseIds.includes(cid);
      u.enrolledCourseIds = enrolled ? u.enrolledCourseIds.filter(id => id !== cid) : [cid, ...u.enrolledCourseIds];
      persistDB(db);
      return makeResponse(200, u, enrolled ? `Unenrolled from ${cid}` : `Enrolled in ${cid}`, m, ep);
    }

    const userProgressMatch = ep.match(/^\/api\/users\/([^/]+)\/progress$/);
    if (m === 'POST' && userProgressMatch) {
      const u = db.users.find(x => x.id === userProgressMatch[1]);
      if (!u) return makeResponse(404, null, 'User not found', m, ep);
      u.completedLessons = u.completedLessons || [];
      const lid = payload.lessonId;
      const done = u.completedLessons.includes(lid);
      u.completedLessons = done ? u.completedLessons.filter(id => id !== lid) : [lid, ...u.completedLessons];
      persistDB(db);
      return makeResponse(200, u, done ? 'Lesson marked incomplete' : 'Lesson marked complete', m, ep);
    }

    const userProfileMatch = ep.match(/^\/api\/users\/([^/]+)\/profile$/);
    if (m === 'PUT' && userProfileMatch) {
      const u = db.users.find(x => x.id === userProfileMatch[1]);
      if (!u) return makeResponse(404, null, 'User not found', m, ep);
      Object.assign(u, {
        name: payload.name || u.name,
        email: payload.email || u.email,
        specialization: payload.specialization ?? u.specialization,
        bio: payload.bio ?? u.bio
      });
      persistDB(db);
      const sess = getSession();
      if (sess && sess.id === u.id) setSession(u);
      return makeResponse(200, u, 'Profile updated', m, ep);
    }

    const userIdMatch = ep.match(/^\/api\/users\/([^/]+)$/);
    if (m === 'PUT' && userIdMatch) {
      const u = db.users.find(x => x.id === userIdMatch[1]);
      if (!u) return makeResponse(404, null, 'User not found', m, ep);
      if (payload.name) u.name = payload.name.trim();
      if (payload.email) u.email = payload.email.trim().toLowerCase();
      if (Array.isArray(payload.enrolledCourseIds)) u.enrolledCourseIds = payload.enrolledCourseIds;
      persistDB(db);
      return makeResponse(200, u, `Updated student ${u.name}`, m, ep);
    }

    if (m === 'DELETE' && userIdMatch) {
      const idx = db.users.findIndex(x => x.id === userIdMatch[1]);
      if (idx === -1) return makeResponse(404, null, 'User not found', m, ep);
      const [removed] = db.users.splice(idx, 1);
      db.submissions = db.submissions.filter(s => s.studentId !== removed.id);
      persistDB(db);
      return makeResponse(200, { deletedId: removed.id }, `Deleted student ${removed.name}`, m, ep);
    }

    /* --- COURSES FULL CRUD --- */
    if (m === 'GET' && ep === '/api/courses') {
      return makeResponse(200, db.courses, `Loaded ${db.courses.length} courses`, m, ep);
    }

    if (m === 'POST' && ep === '/api/courses') {
      if (!payload.title) return makeResponse(400, null, 'Course title is required.', m, ep);
      const newCourse = {
        id: payload.id || ('CS' + Math.floor(400 + Math.random() * 500)),
        title: payload.title.trim(),
        category: payload.category || 'Web Development',
        level: payload.level || 'Beginner',
        price: Number(payload.price) || 0,
        instructor: payload.instructor || 'Instructor Dhairya',
        image: payload.image || '../assets/web-development.jpeg',
        description: payload.description || 'New LMS course.',
        lessons: [
          {
            id: 'lsn-' + Date.now(),
            title: 'Lesson 01: Course Overview',
            duration: '15 min',
            content: `Welcome to ${payload.title}. Review core concepts and syllabus milestones.`,
            takeaways: ['Syllabus walkthrough', 'Setup environment', 'First hands-on exercise']
          }
        ]
      };
      db.courses.unshift(newCourse);
      persistDB(db);
      return makeResponse(201, newCourse, `Created course ${newCourse.id}`, m, ep);
    }

    const courseLessonMatch = ep.match(/^\/api\/courses\/([^/]+)\/lessons$/);
    if (m === 'POST' && courseLessonMatch) {
      const c = db.courses.find(x => x.id === courseLessonMatch[1]);
      if (!c) return makeResponse(404, null, 'Course not found', m, ep);
      const newLesson = {
        id: 'lsn-' + Date.now(),
        title: payload.title || 'New Lesson',
        duration: payload.duration || '20 min',
        content: payload.content || '',
        takeaways: payload.takeaways && payload.takeaways.length ? payload.takeaways : ['Key concept summary']
      };
      c.lessons.unshift(newLesson);
      persistDB(db);
      return makeResponse(201, newLesson, `Added lesson to ${c.id}`, m, ep);
    }

    const courseIdMatch = ep.match(/^\/api\/courses\/([^/]+)$/);
    if (m === 'PUT' && courseIdMatch) {
      const c = db.courses.find(x => x.id === courseIdMatch[1]);
      if (!c) return makeResponse(404, null, 'Course not found', m, ep);
      Object.assign(c, {
        title: payload.title || c.title,
        category: payload.category || c.category,
        level: payload.level || c.level,
        price: payload.price !== undefined ? Number(payload.price) : (c.price || 0),
        description: payload.description || c.description
      });
      persistDB(db);
      return makeResponse(200, c, `Updated course ${c.id}`, m, ep);
    }

    if (m === 'DELETE' && courseIdMatch) {
      const before = db.courses.length;
      db.courses = db.courses.filter(x => x.id !== courseIdMatch[1]);
      if (db.courses.length === before) return makeResponse(404, null, 'Course not found', m, ep);
      persistDB(db);
      return makeResponse(200, { deletedId: courseIdMatch[1] }, `Deleted course ${courseIdMatch[1]}`, m, ep);
    }

    /* --- ASSIGNMENTS FULL CRUD --- */
    if (m === 'GET' && ep === '/api/assignments') {
      return makeResponse(200, db.assignments, `Loaded ${db.assignments.length} assignments`, m, ep);
    }

    if (m === 'POST' && ep === '/api/assignments') {
      if (!payload.title) return makeResponse(400, null, 'Assignment title is required.', m, ep);
      const asg = {
        id: 'asg-' + Date.now(),
        title: payload.title.trim(),
        courseId: payload.courseId || 'CS101',
        instructor: payload.instructor || 'Instructor Dhairya',
        dueDate: payload.dueDate || '2026-10-15',
        maxMarks: Number(payload.maxMarks) || 10,
        description: payload.description || ''
      };
      db.assignments.unshift(asg);
      persistDB(db);
      return makeResponse(201, asg, `Published assignment ${asg.title}`, m, ep);
    }

    const asgIdMatch = ep.match(/^\/api\/assignments\/([^/]+)$/);
    if (m === 'PUT' && asgIdMatch) {
      const a = db.assignments.find(x => x.id === asgIdMatch[1]);
      if (!a) return makeResponse(404, null, 'Assignment not found', m, ep);
      Object.assign(a, {
        title: payload.title || a.title,
        courseId: payload.courseId || a.courseId,
        dueDate: payload.dueDate || a.dueDate,
        maxMarks: payload.maxMarks ? Number(payload.maxMarks) : a.maxMarks,
        description: payload.description ?? a.description
      });
      persistDB(db);
      return makeResponse(200, a, `Updated assignment ${a.title}`, m, ep);
    }

    if (m === 'DELETE' && asgIdMatch) {
      const before = db.assignments.length;
      db.assignments = db.assignments.filter(x => x.id !== asgIdMatch[1]);
      if (db.assignments.length === before) return makeResponse(404, null, 'Assignment not found', m, ep);
      db.submissions = db.submissions.filter(s => s.assignmentId !== asgIdMatch[1]);
      persistDB(db);
      return makeResponse(200, { deletedId: asgIdMatch[1] }, `Deleted assignment ${asgIdMatch[1]}`, m, ep);
    }

    /* --- SUBMISSIONS & MARKS FULL CRUD --- */
    if (m === 'GET' && ep === '/api/submissions') {
      return makeResponse(200, db.submissions, `Loaded ${db.submissions.length} submissions`, m, ep);
    }

    if (m === 'POST' && ep === '/api/submissions') {
      const asg = db.assignments.find(a => a.id === payload.assignmentId);
      const stu = db.users.find(u => u.id === payload.studentId);
      const maxM = asg ? asg.maxMarks : (Number(payload.maxMarks) || 10);
      const hasMarks = payload.marks !== undefined && payload.marks !== null && payload.marks !== '';
      const sub = {
        id: 'sub-' + Date.now(),
        assignmentId: payload.assignmentId || 'asg-1',
        studentId: payload.studentId || (stu ? stu.id : 'usr-stu-1'),
        studentName: payload.studentName || (stu ? stu.name : 'Student'),
        fileName: payload.fileName || 'submission.zip',
        submittedOn: new Date().toISOString().slice(0, 10),
        status: hasMarks ? 'Evaluated' : 'Pending',
        marks: hasMarks ? Math.min(Number(payload.marks), maxM) : null,
        maxMarks: maxM,
        feedback: payload.feedback || ''
      };
      db.submissions.unshift(sub);
      persistDB(db);
      return makeResponse(201, sub, `Saved submission ${sub.fileName}`, m, ep);
    }

    const evalMatch = ep.match(/^\/api\/submissions\/([^/]+)\/evaluate$/);
    if (m === 'PUT' && evalMatch) {
      const sub = db.submissions.find(s => s.id === evalMatch[1]);
      if (!sub) return makeResponse(404, null, 'Submission not found', m, ep);
      sub.marks = Math.min(Number(payload.marks), sub.maxMarks);
      sub.feedback = payload.feedback || 'Evaluated by instructor.';
      sub.status = 'Evaluated';
      persistDB(db);
      return makeResponse(200, sub, `Evaluated ${sub.studentName} (${sub.marks}/${sub.maxMarks})`, m, ep);
    }

    const subIdMatch = ep.match(/^\/api\/submissions\/([^/]+)$/);
    if (m === 'DELETE' && subIdMatch) {
      const before = db.submissions.length;
      db.submissions = db.submissions.filter(s => s.id !== subIdMatch[1]);
      if (db.submissions.length === before) return makeResponse(404, null, 'Submission not found', m, ep);
      persistDB(db);
      return makeResponse(200, { deletedId: subIdMatch[1] }, `Deleted submission ${subIdMatch[1]}`, m, ep);
    }

    /* --- PAYMENTS (Checkout + Auto-Enroll, Latest on Top) --- */
    if (m === 'GET' && ep === '/api/payments') {
      db.payments = db.payments || [];
      return makeResponse(200, db.payments, `Loaded ${db.payments.length} payments`, m, ep);
    }

    if (m === 'POST' && ep === '/api/payments') {
      db.payments = db.payments || [];
      const stu = db.users.find(u => u.id === payload.studentId);
      const course = db.courses.find(c => c.id === payload.courseId);
      if (!course) return makeResponse(404, null, 'Course not found', m, ep);
      const baseAmount = Number(payload.amount !== undefined ? payload.amount : (course.price || 0));
      const coupon = (payload.coupon || '').trim().toUpperCase();
      const finalAmount = coupon === 'LEARN20' ? Math.round(baseAmount * 0.8) : baseAmount;
      const payment = {
        id: 'pay-' + Date.now(),
        transactionId: 'TXN-' + new Date().getFullYear() + '-' + Math.floor(10000 + Math.random() * 90000),
        studentId: payload.studentId || (stu ? stu.id : 'usr-stu-1'),
        studentName: payload.studentName || (stu ? stu.name : 'Student'),
        courseId: course.id,
        courseTitle: course.title,
        amount: finalAmount,
        method: payload.method || 'UPI',
        couponApplied: coupon === 'LEARN20' ? 'LEARN20 (20% OFF)' : null,
        status: 'Paid',
        paidAt: new Date().toISOString().replace('T', ' ').slice(0, 16)
      };
      db.payments.unshift(payment);
      if (stu) {
        stu.enrolledCourseIds = stu.enrolledCourseIds || [];
        if (!stu.enrolledCourseIds.includes(course.id)) {
          stu.enrolledCourseIds.unshift(course.id);
        }
      }
      persistDB(db);
      return makeResponse(201, payment, `Payment ₹${finalAmount} successful (${payment.transactionId})`, m, ep);
    }

    const payIdMatch = ep.match(/^\/api\/payments\/([^/]+)$/);
    if (m === 'DELETE' && payIdMatch) {
      db.payments = db.payments || [];
      const before = db.payments.length;
      db.payments = db.payments.filter(p => p.id !== payIdMatch[1]);
      if (db.payments.length === before) return makeResponse(404, null, 'Payment not found', m, ep);
      persistDB(db);
      return makeResponse(200, { deletedId: payIdMatch[1] }, `Refunded payment ${payIdMatch[1]}`, m, ep);
    }

    /* --- JSON STORE --- */
    if (m === 'GET' && ep === '/api/json/export') {
      return makeResponse(200, db, 'Exported temporary JSON snapshot', m, ep);
    }

    if (m === 'POST' && ep === '/api/json/reset') {
      const fresh = await loadJsonSeeds(basePath);
      persistDB(fresh);
      return makeResponse(200, fresh, 'Reset temporary database from Member 4 JSON seed', m, ep);
    }

    return makeResponse(404, null, `Endpoint ${m} ${ep} not found`, m, ep);
  }

  /* ---------- Shared UI Helpers ---------- */
  function toast(message, type = 'default') {
    let wrap = document.querySelector('.toast-container');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-container';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function mountApiDrawer(basePath = '../', onMutateCallback = null) {
    if (onMutateCallback) onDataMutated = onMutateCallback;
    if (document.getElementById('apiInspectorFab')) return;

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'apiInspectorFab';
    fab.className = 'api-fab';
    fab.innerHTML = '<span class="api-dot"></span> API &amp; JSON';
    document.body.appendChild(fab);

    const drawer = document.createElement('div');
    drawer.id = 'apiDrawer';
    drawer.className = 'drawer-backdrop';
    drawer.innerHTML = `
      <div class="drawer-panel">
        <div class="modal-header">
          <div>
            <h3 class="section-title">Member 3 &amp; 4: API CRUD &amp; JSON</h3>
            <p class="section-subtitle">Temporary sessionStorage DB + Live CRUD Tester</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="closeApiDrawer">&times;</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
          <button type="button" class="btn btn-primary btn-sm" data-drawer-tab="tester">CRUD Tester</button>
          <button type="button" class="btn btn-secondary btn-sm" data-drawer-tab="endpoints">Endpoints</button>
          <button type="button" class="btn btn-secondary btn-sm" data-drawer-tab="logs">Live Logs</button>
          <button type="button" class="btn btn-secondary btn-sm" data-drawer-tab="json">JSON Data</button>
        </div>
        <div id="apiDrawerBody"></div>
      </div>
    `;
    document.body.appendChild(drawer);

    let activeTab = 'tester';

    const PRESETS = {
      'GET /api/users': { method: 'GET', path: '/api/users', body: '' },
      'POST /api/users': { method: 'POST', path: '/api/users', body: JSON.stringify({ name: 'Neha Verma', email: 'neha@learna.edu', enrolledCourseIds: ['CS101', 'CS202'] }, null, 2) },
      'POST /api/courses': { method: 'POST', path: '/api/courses', body: JSON.stringify({ title: 'React Fundamentals', category: 'Web Development', level: 'Intermediate', description: 'Components, hooks, and state.' }, null, 2) },
      'PUT /api/submissions/sub-3/evaluate': { method: 'PUT', path: '/api/submissions/sub-3/evaluate', body: JSON.stringify({ marks: 9, feedback: 'Well structured HTML!' }, null, 2) },
      'POST /api/payments': { method: 'POST', path: '/api/payments', body: JSON.stringify({ studentId: 'usr-stu-1', courseId: 'CS303', method: 'UPI', coupon: 'LEARN20' }, null, 2) },
      'DELETE /api/courses/CS303': { method: 'DELETE', path: '/api/courses/CS303', body: '' }
    };

    async function renderTab() {
      const body = document.getElementById('apiDrawerBody');
      if (activeTab === 'tester') {
        body.innerHTML = `
          <div class="form-group">
            <label class="form-label" for="apiPresetSelect">Quick CRUD Preset</label>
            <select class="form-select" id="apiPresetSelect">
              ${Object.keys(PRESETS).map(k => `<option value="${k}">${k}</option>`).join('')}
            </select>
          </div>
          <div style="display:grid;grid-template-columns:110px 1fr;gap:8px;margin-bottom:12px;">
            <select class="form-select" id="apiMethodSelect">
              <option>GET</option><option>POST</option><option>PUT</option><option>DELETE</option>
            </select>
            <input class="form-input" id="apiPathInput" value="/api/users" />
          </div>
          <div class="form-group">
            <label class="form-label" for="apiBodyInput">JSON Payload (for POST / PUT)</label>
            <textarea class="form-textarea" id="apiBodyInput" style="font-family:monospace;font-size:0.78rem;min-height:95px;" placeholder='{"title":"..."}'></textarea>
          </div>
          <button type="button" class="btn btn-primary btn-block btn-sm" id="sendApiReqBtn">Send API Request</button>
          <div style="margin-top:14px;">
            <div style="font-size:0.78rem;font-weight:600;color:var(--text-muted);margin-bottom:6px;">Response</div>
            <pre class="code-block" id="apiTestOutput">Click "Send API Request" to test live CRUD...</pre>
          </div>
        `;
        const presetSel = document.getElementById('apiPresetSelect');
        const methodSel = document.getElementById('apiMethodSelect');
        const pathInp = document.getElementById('apiPathInput');
        const bodyInp = document.getElementById('apiBodyInput');
        const outPre = document.getElementById('apiTestOutput');

        presetSel.addEventListener('change', () => {
          const p = PRESETS[presetSel.value];
          if (!p) return;
          methodSel.value = p.method;
          pathInp.value = p.path;
          bodyInp.value = p.body;
        });

        document.getElementById('sendApiReqBtn').addEventListener('click', async () => {
          let parsed = {};
          const raw = bodyInp.value.trim();
          if (raw) {
            try { parsed = JSON.parse(raw); }
            catch (err) {
              outPre.textContent = 'Invalid JSON body: ' + err.message;
              return;
            }
          }
          const res = await request(methodSel.value, pathInp.value, parsed, basePath);
          outPre.textContent = JSON.stringify(res, null, 2);
          toast(`${res.status} ${res.message}`, res.ok ? 'success' : 'error');
        });
      } else if (activeTab === 'endpoints') {
        const rows = [];
        Object.entries(window.LMS_ENDPOINTS || {}).forEach(([, eps]) => {
          Object.values(eps).forEach(ep => {
            rows.push(`<div style="padding:10px 12px;border-radius:12px;background:var(--bg);border:1px solid var(--border);margin-bottom:8px;">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;">
                <span class="badge badge-primary">${ep.method}</span>
                <code style="font-size:0.8rem;font-weight:600;color:var(--text);">${ep.path}</code>
              </div>
              <div style="font-size:0.76rem;color:var(--text-muted);">${ep.description}</div>
            </div>`);
          });
        });
        body.innerHTML = rows.join('');
      } else if (activeTab === 'logs') {
        const logs = readLogs();
        body.innerHTML = logs.length
          ? logs.map(l => `<div style="padding:10px 12px;border-radius:12px;background:var(--bg);border:1px solid var(--border);margin-bottom:8px;font-size:0.78rem;">
              <div style="display:flex;justify-content:space-between;gap:8px;">
                <span><strong style="color:var(--primary);">${l.method}</strong> <code>${l.endpoint}</code></span>
                <span class="badge ${l.status < 300 ? 'badge-success' : 'badge-danger'}">${l.status}</span>
              </div>
              <div style="color:var(--text-muted);margin-top:4px;">${l.message} &middot; ${l.timestamp}</div>
            </div>`).join('')
          : '<p class="section-subtitle">Perform any action to see live API calls.</p>';
      } else {
        const res = await request('GET', '/api/json/export', {}, basePath);
        body.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span class="section-subtitle">Temporary Session JSON Store</span>
            <button type="button" class="btn btn-danger btn-sm" id="resetJsonBtn">Reset Seed</button>
          </div>
          <pre class="code-block">${JSON.stringify(res.data, null, 2).replace(/</g, '&lt;')}</pre>
        `;
        document.getElementById('resetJsonBtn').addEventListener('click', async () => {
          await request('POST', '/api/json/reset', {}, basePath);
          toast('Temporary store reset to Member 4 JSON seed!', 'success');
          renderTab();
        });
      }
    }

    fab.addEventListener('click', () => { drawer.classList.add('open'); renderTab(); });
    document.getElementById('closeApiDrawer').addEventListener('click', () => drawer.classList.remove('open'));
    drawer.addEventListener('click', e => { if (e.target === drawer) drawer.classList.remove('open'); });
    drawer.querySelectorAll('[data-drawer-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.drawerTab;
        drawer.querySelectorAll('[data-drawer-tab]').forEach(b => {
          b.className = `btn ${b.dataset.drawerTab === activeTab ? 'btn-primary' : 'btn-secondary'} btn-sm`;
        });
        renderTab();
      });
    });
  }

  window.LMSApi = {
    init,
    request,
    getSession,
    setSession,
    toast,
    mountApiDrawer,
    initials: name => (name || 'U').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase(),
    grade: pct => pct >= 90 ? { letter: 'A+', cls: 'badge-success' } : pct >= 80 ? { letter: 'A', cls: 'badge-primary' } : pct >= 70 ? { letter: 'B', cls: 'badge-warning' } : { letter: 'C', cls: 'badge-danger' }
  };
})();
