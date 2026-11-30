/* ==========================================================================
   MEMBER 2 — User / Student Portal Logic (user/user.js)
   Communicates exclusively through Member 3's LMSApi endpoints
   ========================================================================== */

(async function () {
  await LMSApi.init('../JavaScript/');
  LMSApi.mountApiDrawer('../JavaScript/', () => refreshData());

  const sessRes = await LMSApi.request('GET', '/api/auth/session');
  if (!sessRes.ok) {
    window.location.href = '../login.html';
    return;
  }
  if (sessRes.data.role === 'admin') {
    window.location.href = '../admin.html';
    return;
  }

  let currentUser = sessRes.data;
  let courses = [];
  let assignments = [];
  let submissions = [];
  let activeTab = 'dashboard';
  let activeCourseId = null;
  let activeLessonId = null;

  document.getElementById('navAvatar').textContent = LMSApi.initials(currentUser.name);
  document.getElementById('navUserName').textContent = currentUser.name;

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await LMSApi.request('POST', '/api/auth/logout');
    window.location.href = '../index.html';
  });

  document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('navLinks').classList.toggle('open');
  });

  document.getElementById('printBtn').addEventListener('click', () => window.print());
  document.getElementById('courseSearch').addEventListener('input', renderCourses);
  document.getElementById('categoryFilter').addEventListener('change', renderCourses);
  document.getElementById('closeViewerBtn').addEventListener('click', () => {
    activeCourseId = null;
    activeLessonId = null;
    document.getElementById('lessonViewer').style.display = 'none';
  });

  const submitModal = document.getElementById('submitModal');
  const checkoutModal = document.getElementById('checkoutModal');
  document.getElementById('closeCheckoutModal').addEventListener('click', () => checkoutModal.classList.remove('open'));
  checkoutModal.addEventListener('click', e => { if (e.target === checkoutModal) checkoutModal.classList.remove('open'); });
  let checkoutBasePrice = 0;

  function openCheckout(course) {
    checkoutBasePrice = Number(course.price) || 0;
    document.getElementById('chkCourseIdInput').value = course.id;
    document.getElementById('chkCourseId').textContent = `${course.id} • ${course.category}`;
    document.getElementById('chkCourseTitle').textContent = course.title;
    document.getElementById('chkCoupon').value = '';
    document.getElementById('chkAmount').textContent = `₹${checkoutBasePrice}`;
    checkoutModal.classList.add('open');
  }

  document.getElementById('chkCoupon').addEventListener('input', (e) => {
    const code = e.target.value.trim().toUpperCase();
    const finalAmt = code === 'LEARN20' ? Math.round(checkoutBasePrice * 0.8) : checkoutBasePrice;
    document.getElementById('chkAmount').textContent = code === 'LEARN20' ? `₹${finalAmt} (20% OFF)` : `₹${checkoutBasePrice}`;
  });

  document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await LMSApi.request('POST', '/api/payments', {
      studentId: currentUser.id,
      studentName: currentUser.name,
      courseId: document.getElementById('chkCourseIdInput').value,
      method: document.getElementById('chkMethod').value,
      coupon: document.getElementById('chkCoupon').value.trim()
    });
    if (res.ok) {
      e.target.reset();
      checkoutModal.classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    } else {
      LMSApi.toast(res.message, 'error');
    }
  });
  document.getElementById('closeSubmitModal').addEventListener('click', () => submitModal.classList.remove('open'));
  submitModal.addEventListener('click', e => { if (e.target === submitModal) submitModal.classList.remove('open'); });

  function switchTab(tab) {
    activeTab = tab;
    document.getElementById('navLinks').classList.remove('open');
    document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    ['dashboard', 'courses', 'assignments', 'progress'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      el.style.display = t === tab ? 'block' : 'none';
      if (t === tab) {
        el.classList.remove('fade-view');
        void el.offsetWidth;
        el.classList.add('fade-view');
      }
    });
    renderActiveTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.querySelectorAll('[data-tab]').forEach(el => {
    el.addEventListener('click', () => switchTab(el.dataset.tab));
  });

  function coursePct(course) {
    const done = currentUser.completedLessons || [];
    if (!course.lessons.length) return 0;
    return Math.round((course.lessons.filter(l => done.includes(l.id)).length / course.lessons.length) * 100);
  }

  async function refreshData() {
    const [uRes, cRes, aRes, sRes] = await Promise.all([
      LMSApi.request('GET', '/api/auth/session'),
      LMSApi.request('GET', '/api/courses'),
      LMSApi.request('GET', '/api/assignments'),
      LMSApi.request('GET', '/api/submissions')
    ]);
    if (uRes.ok) currentUser = uRes.data;
    courses = cRes.data || [];
    assignments = aRes.data || [];
    submissions = (sRes.data || []).filter(s => s.studentId === currentUser.id);
    renderActiveTab();
  }

  function renderActiveTab() {
    if (activeTab === 'dashboard') renderDashboard();
    if (activeTab === 'courses') { renderCourses(); renderViewer(); }
    if (activeTab === 'assignments') renderAssignments();
    if (activeTab === 'progress') renderProgress();
  }

  function renderDashboard() {
    const enrolled = courses.filter(c => (currentUser.enrolledCourseIds || []).includes(c.id));
    const doneCount = (currentUser.completedLessons || []).length;
    const avgProg = enrolled.length ? Math.round(enrolled.reduce((s, c) => s + coursePct(c), 0) / enrolled.length) : 0;
    const evaluated = submissions.filter(s => s.status === 'Evaluated');
    const avgMarks = evaluated.length ? Math.round(evaluated.reduce((s, x) => s + (x.marks / x.maxMarks) * 100, 0) / evaluated.length) : 0;

    document.getElementById('welcomeHeading').textContent = `Welcome back, ${currentUser.name}!`;
    document.getElementById('userStats').innerHTML = `
      <div class="card stat-card card-hover"><div class="stat-icon">&#128218;</div><div><div class="stat-value">${enrolled.length}</div><div class="stat-label">Enrolled Courses</div></div></div>
      <div class="card stat-card card-hover"><div class="stat-icon">&#9989;</div><div><div class="stat-value">${doneCount}</div><div class="stat-label">Lessons Completed</div></div></div>
      <div class="card stat-card card-hover"><div class="stat-icon">&#128200;</div><div><div class="stat-value">${avgProg}%</div><div class="stat-label">Course Progress</div></div></div>
      <div class="card stat-card card-hover"><div class="stat-icon">&#127942;</div><div><div class="stat-value">${avgMarks ? avgMarks + '%' : '--'}</div><div class="stat-label">Average Marks</div></div></div>
    `;

    const grid = document.getElementById('enrolledGrid');
    grid.innerHTML = enrolled.length ? enrolled.map(c => {
      const pct = coursePct(c);
      return `
        <article class="card card-hover" style="padding:18px;background:var(--bg);">
          <div class="course-img-wrap" style="height:120px;margin-bottom:12px;">
            <img src="${c.image}" alt="${c.title}" />
            <div class="course-img-overlay">
              <span class="badge" style="background:rgba(255,255,255,0.22);color:#fff;width:fit-content;">${c.category}</span>
              <strong style="font-size:0.95rem;">${c.title}</strong>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:${pct > 0 ? '6px' : '12px'};">
            <span>${c.lessons.length} Lessons</span><strong style="color:${pct > 0 ? 'var(--primary)' : 'var(--text-muted)'};">${pct > 0 ? pct + '%' : 'Not started'}</strong>
          </div>
          ${pct > 0 ? `<div class="progress-track" style="margin-bottom:12px;"><div class="progress-fill" style="width:${pct}%;"></div></div>` : ''}
          <button type="button" class="btn btn-primary btn-sm btn-block" data-open-course="${c.id}">Continue Learning</button>
        </article>
      `;
    }).join('') : '<p class="section-subtitle">No enrolled courses yet. Explore Courses to enroll.</p>';

    grid.querySelectorAll('[data-open-course]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCourseId = btn.dataset.openCourse;
        activeLessonId = null;
        switchTab('courses');
      });
    });

    document.getElementById('recentEvaluations').innerHTML = evaluated.length ? evaluated.slice(0, 4).map(s => {
      const asg = assignments.find(a => a.id === s.assignmentId);
      const pct = Math.round((s.marks / s.maxMarks) * 100);
      const g = LMSApi.grade(pct);
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-radius:14px;background:var(--bg);border:1px solid var(--border);">
          <div>
            <div style="font-weight:600;font-size:0.86rem;">${asg ? asg.title : 'Assignment'}</div>
            <div style="font-size:0.76rem;color:var(--text-muted);">${s.feedback || 'Evaluated'}</div>
          </div>
          <span class="badge ${g.cls}">${s.marks}/${s.maxMarks} (${g.letter})</span>
        </div>
      `;
    }).join('') : '<p class="section-subtitle">No evaluated submissions yet.</p>';
  }

  function renderCourses() {
    const q = document.getElementById('courseSearch').value.trim().toLowerCase();
    const cat = document.getElementById('categoryFilter').value;
    const enrolledIds = currentUser.enrolledCourseIds || [];

    const filtered = courses.filter(c =>
      (cat === 'all' || c.category === cat) &&
      (!q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
    );

    const grid = document.getElementById('catalogGrid');
    grid.innerHTML = filtered.length ? filtered.map(c => {
      const isEnrolled = enrolledIds.includes(c.id);
      const pct = coursePct(c);
      return `
        <article class="card card-hover" style="display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div class="course-img-wrap">
              <img src="${c.image}" alt="${c.title}" />
              <div class="course-img-overlay">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="badge" style="background:rgba(255,255,255,0.24);color:#fff;">${c.category}</span>
                  <span style="font-size:0.74rem;">${c.level}</span>
                </div>
                <strong style="font-size:1.05rem;">${c.title}</strong>
              </div>
            </div>
            <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:12px;">${c.description}</p>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;color:var(--text-muted);margin-bottom:12px;">
              <span><strong style="color:var(--text);">${c.instructor}</strong> &middot; ${c.lessons.length} Lessons</span>
              <span class="badge ${c.price > 0 ? 'badge-primary' : 'badge-success'}">${c.price > 0 ? '₹' + c.price : 'Free'}</span>
            </div>
            ${isEnrolled && pct > 0 ? `
              <div style="margin-bottom:14px;">
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:5px;"><span>Progress</span><strong style="color:var(--primary);">${pct}%</strong></div>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
              </div>
            ` : ''}
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-primary btn-sm btn-block" data-view-course="${c.id}">${isEnrolled ? 'Open Lessons' : 'Preview'}</button>
            <button type="button" class="btn ${isEnrolled ? 'btn-outline' : 'btn-secondary'} btn-sm" data-enroll="${c.id}">${isEnrolled ? 'Enrolled' : (c.price > 0 ? 'Buy ₹' + c.price : 'Enroll')}</button>
          </div>
        </article>
      `;
    }).join('') : '<div class="card" style="grid-column:1/-1;text-align:center;"><p class="section-subtitle">No matching courses found.</p></div>';

    grid.querySelectorAll('[data-view-course]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCourseId = btn.dataset.viewCourse;
        activeLessonId = null;
        renderViewer();
        document.getElementById('lessonViewer').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    grid.querySelectorAll('[data-enroll]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const course = courses.find(x => x.id === btn.dataset.enroll);
        const already = (currentUser.enrolledCourseIds || []).includes(btn.dataset.enroll);
        if (!already && course && Number(course.price) > 0) {
          openCheckout(course);
          return;
        }
        const res = await LMSApi.request('POST', `/api/users/${currentUser.id}/enroll`, { courseId: btn.dataset.enroll });
        if (res.ok) {
          LMSApi.toast(res.message, 'success');
          await refreshData();
        }
      });
    });
  }

  function renderViewer() {
    const viewer = document.getElementById('lessonViewer');
    if (!activeCourseId) { viewer.style.display = 'none'; return; }
    const course = courses.find(c => c.id === activeCourseId);
    if (!course) { viewer.style.display = 'none'; return; }

    viewer.style.display = 'block';
    document.getElementById('viewerBadge').textContent = `${course.id} • ${course.category}`;
    document.getElementById('viewerTitle').textContent = course.title;
    document.getElementById('viewerDesc').textContent = course.description;

    const pct = coursePct(course);
    const pctWrap = document.getElementById('viewerPctBar').parentElement.parentElement;
    pctWrap.style.display = pct > 0 ? 'block' : 'none';
    document.getElementById('viewerPctText').textContent = pct + '%';
    document.getElementById('viewerPctBar').style.width = pct + '%';

    if (!activeLessonId || !course.lessons.some(l => l.id === activeLessonId)) {
      activeLessonId = course.lessons[0] ? course.lessons[0].id : null;
    }

    const doneIds = currentUser.completedLessons || [];
    const lesson = course.lessons.find(l => l.id === activeLessonId);
    const body = document.getElementById('lessonBody');

    if (!lesson) {
      body.innerHTML = '<p class="section-subtitle">No lessons in this course yet.</p>';
    } else {
      const isDone = doneIds.includes(lesson.id);
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <span class="badge ${isDone ? 'badge-success' : 'badge-primary'}">${isDone ? 'Completed' : 'In Progress'} &middot; ${lesson.duration}</span>
          <button type="button" class="btn ${isDone ? 'btn-outline' : 'btn-primary'} btn-sm" id="toggleLessonDoneBtn">
            ${isDone ? 'Mark Incomplete' : 'Mark Lesson Complete'}
          </button>
        </div>
        <h3 style="font-size:1.22rem;font-weight:700;margin-bottom:10px;">${lesson.title}</h3>
        <p style="font-size:0.92rem;color:var(--text-muted);margin-bottom:16px;">${lesson.content}</p>
        <div style="background:#fff;border-radius:14px;padding:16px;border:1px solid var(--border);">
          <strong style="display:block;font-size:0.85rem;margin-bottom:8px;color:var(--primary);">What You Will Learn</strong>
          <ul style="padding-left:18px;display:grid;gap:6px;font-size:0.86rem;">
            ${(lesson.takeaways || []).map(t => `<li>${t}</li>`).join('')}
          </ul>
        </div>
      `;
      document.getElementById('toggleLessonDoneBtn').addEventListener('click', async () => {
        const res = await LMSApi.request('POST', `/api/users/${currentUser.id}/progress`, { lessonId: lesson.id });
        if (res.ok) {
          LMSApi.toast(res.message, 'success');
          await refreshData();
        }
      });
    }

    const list = document.getElementById('lessonList');
    list.innerHTML = course.lessons.map(l => {
      const done = doneIds.includes(l.id);
      return `
        <div class="lesson-item ${l.id === activeLessonId ? 'active' : ''}" data-select-lesson="${l.id}">
          <div>
            <div style="font-size:0.84rem;font-weight:600;">${l.title}</div>
            <div style="font-size:0.74rem;color:var(--text-muted);">${l.duration}</div>
          </div>
          <span class="badge ${done ? 'badge-success' : 'badge-primary'}">${done ? '&#10003;' : 'Read'}</span>
        </div>
      `;
    }).join('');

    list.querySelectorAll('[data-select-lesson]').forEach(el => {
      el.addEventListener('click', () => {
        activeLessonId = el.dataset.selectLesson;
        renderViewer();
      });
    });
  }

  function renderAssignments() {
    const grid = document.getElementById('assignmentsGrid');
    grid.innerHTML = assignments.map(asg => {
      const course = courses.find(c => c.id === asg.courseId);
      const sub = submissions.find(s => s.assignmentId === asg.id);
      const statusCls = sub ? (sub.status === 'Evaluated' ? 'badge-success' : 'badge-primary') : 'badge-warning';
      const statusLabel = sub ? sub.status : 'Not Submitted';
      return `
        <article class="card card-hover" style="border-left:5px solid var(--primary);">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;">
            <div>
              <h3 style="font-size:1.05rem;font-weight:600;">${asg.title}</h3>
              <div style="font-size:0.8rem;color:var(--text-muted);">${course ? course.title : asg.courseId} &middot; ${asg.instructor}</div>
            </div>
            <span class="badge ${statusCls}">${statusLabel}</span>
          </div>
          <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">${asg.description}</p>
          <div style="display:flex;justify-content:space-between;align-items:center;padding-top:14px;border-top:1px solid var(--border);gap:10px;flex-wrap:wrap;">
            <div style="font-size:0.8rem;color:var(--text-muted);">
              Due: <strong style="color:var(--text);">${asg.dueDate}</strong> &middot;
              Marks: <strong style="color:var(--primary);">${sub && sub.marks !== null ? `${sub.marks}/${asg.maxMarks}` : `--/${asg.maxMarks}`}</strong>
            </div>
            ${sub
              ? `<span style="font-size:0.78rem;color:var(--text-muted);">File: <strong>${sub.fileName}</strong></span>`
              : `<button type="button" class="btn btn-primary btn-sm" data-open-submit="${asg.id}" data-asg-title="${asg.title}">Submit Work</button>`}
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-open-submit]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('submitAsgId').value = btn.dataset.openSubmit;
        document.getElementById('submitModalTitle').textContent = `Submit: ${btn.dataset.asgTitle}`;
        submitModal.classList.add('open');
      });
    });
  }

  document.getElementById('submitAssignmentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const assignmentId = document.getElementById('submitAsgId').value;
    const fileName = document.getElementById('submitFileName').value.trim();
    if (!fileName) return;
    const res = await LMSApi.request('POST', '/api/submissions', {
      assignmentId,
      studentId: currentUser.id,
      studentName: currentUser.name,
      fileName
    });
    if (res.ok) {
      e.target.reset();
      submitModal.classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    }
  });

  function renderProgress() {
    const evaluated = submissions.filter(s => s.status === 'Evaluated');
    const avgPct = evaluated.length
      ? Math.round(evaluated.reduce((sum, s) => sum + (s.marks / s.maxMarks) * 100, 0) / evaluated.length)
      : 0;
    const gpa = ((avgPct / 100) * 4).toFixed(2);
    const circ = 2 * Math.PI * 56;

    document.getElementById('scoreRing').style.strokeDashoffset = (circ - (avgPct / 100) * circ).toFixed(2);
    document.getElementById('ringScore').textContent = avgPct + '%';
    document.getElementById('gpaPill').textContent = `GPA ${gpa} / 4.00`;
    document.getElementById('standingNote').textContent = avgPct >= 80
      ? 'Strong academic momentum across evaluated assignments.'
      : 'Keep submitting assignments and finishing lessons to boost your GPA.';

    document.getElementById('progressQuickMeta').innerHTML = `
      <span><strong>${(currentUser.completedLessons || []).length}</strong> Lessons Done</span>
      <span><strong>${submissions.length}</strong> Submitted</span>
      <span>Grade: <strong style="color:var(--primary);">${LMSApi.grade(avgPct).letter}</strong></span>
    `;

    document.getElementById('progressCourseBars').innerHTML = courses.map(c => {
      const pct = coursePct(c);
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:5px;">
            <span style="font-weight:500;">${c.title}</span>
            <strong style="color:var(--primary);">${pct}%</strong>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
        </div>
      `;
    }).join('');

    document.getElementById('gradebookBody').innerHTML = submissions.length ? submissions.map(s => {
      const asg = assignments.find(a => a.id === s.assignmentId);
      const course = asg ? courses.find(c => c.id === asg.courseId) : null;
      return `
        <tr>
          <td><strong>${asg ? asg.title : s.assignmentId}</strong></td>
          <td>${course ? course.title : '--'}</td>
          <td style="color:var(--text-muted);">${s.fileName}</td>
          <td><span class="badge ${s.status === 'Evaluated' ? 'badge-success' : 'badge-warning'}">${s.status}</span></td>
          <td><strong>${s.marks !== null ? `${s.marks} / ${s.maxMarks}` : 'Pending'}</strong></td>
          <td style="color:var(--text-muted);">${s.feedback || 'Awaiting instructor review'}</td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:22px;">No submissions yet.</td></tr>';
  }

  await refreshData();
})();
