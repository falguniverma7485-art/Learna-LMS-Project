/* ==========================================================================
   MEMBER 1 — Admin / Instructor Portal Logic (admin/admin.js)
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
  if (sessRes.data.role !== 'admin') {
    window.location.href = '../user.html';
    return;
  }

  let currentUser = sessRes.data;
  let users = [];
  let courses = [];
  let assignments = [];
  let submissions = [];
  let activeTab = 'dashboard';

  function syncNav() {
    document.getElementById('navAvatar').textContent = LMSApi.initials(currentUser.name);
    document.getElementById('navUserName').textContent = currentUser.name;
  }
  syncNav();

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await LMSApi.request('POST', '/api/auth/logout');
    window.location.href = '../index.html';
  });

  document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('navLinks').classList.toggle('open');
  });

  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => document.getElementById(btn.dataset.closeModal).classList.remove('open'));
  });
  document.querySelectorAll('.modal-backdrop').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
  });

  function switchTab(tab) {
    activeTab = tab;
    document.getElementById('navLinks').classList.remove('open');
    document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    ['dashboard', 'courses', 'evaluations', 'profile'].forEach(t => {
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

  function openCourseModal(course = null) {
    document.getElementById('courseModalTitle').textContent = course ? `Edit Course (${course.id})` : 'Create New Course';
    document.getElementById('editCourseId').value = course ? course.id : '';
    document.getElementById('cTitle').value = course ? course.title : '';
    document.getElementById('cCategory').value = course ? course.category : 'Web Development';
    document.getElementById('cLevel').value = course ? course.level : 'Beginner';
    document.getElementById('cPrice').value = course ? (course.price || 0) : 0;
    document.getElementById('cDesc').value = course ? course.description : '';
    document.getElementById('courseModal').classList.add('open');
  }

  function openAsgModal() {
    document.getElementById('aCourse').innerHTML = courses.map(c => `<option value="${c.id}">${c.id} — ${c.title}</option>`).join('');
    document.getElementById('asgModal').classList.add('open');
  }

  document.getElementById('heroNewCourseBtn').addEventListener('click', () => openCourseModal());
  document.getElementById('openCreateCourseBtn').addEventListener('click', () => openCourseModal());
  document.getElementById('heroNewAsgBtn').addEventListener('click', openAsgModal);
  document.getElementById('openCreateAsgBtn').addEventListener('click', openAsgModal);
  document.getElementById('openAddStudentBtn').addEventListener('click', () => openStudentModal());

  function openStudentModal(stu = null) {
    document.getElementById('studentModalTitle').textContent = stu ? `Edit Student (${stu.name})` : 'Add Student';
    document.getElementById('editStudentId').value = stu ? stu.id : '';
    document.getElementById('sName').value = stu ? stu.name : '';
    document.getElementById('sEmail').value = stu ? stu.email : '';
    const enrolled = stu ? (stu.enrolledCourseIds || []) : ['CS101'];
    document.getElementById('sCourseCheckboxes').innerHTML = courses.map(c => `
      <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;cursor:pointer;">
        <input type="checkbox" value="${c.id}" ${enrolled.includes(c.id) ? 'checked' : ''} />
        <span><strong>${c.id}</strong> — ${c.title}</span>
      </label>
    `).join('');
    document.getElementById('studentModal').classList.add('open');
  }

  async function refreshData() {
    const [sRes, uRes, cRes, aRes, subRes] = await Promise.all([
      LMSApi.request('GET', '/api/auth/session'),
      LMSApi.request('GET', '/api/users'),
      LMSApi.request('GET', '/api/courses'),
      LMSApi.request('GET', '/api/assignments'),
      LMSApi.request('GET', '/api/submissions')
    ]);
    if (sRes.ok) currentUser = sRes.data;
    users = uRes.data || [];
    courses = cRes.data || [];
    assignments = aRes.data || [];
    submissions = subRes.data || [];
    syncNav();
    renderActiveTab();
  }

  function renderActiveTab() {
    if (activeTab === 'dashboard') renderDashboard();
    if (activeTab === 'courses') renderCourses();
    if (activeTab === 'evaluations') renderEvaluations();
    if (activeTab === 'profile') renderProfile();
  }

  function renderDashboard() {
    const students = users.filter(u => u.role === 'user');
    const totalLessons = courses.reduce((s, c) => s + c.lessons.length, 0);
    const pendingSubs = submissions.filter(s => s.status !== 'Evaluated');

    document.getElementById('adminWelcome').textContent = `Welcome, ${currentUser.name}`;
    document.getElementById('adminStats').innerHTML = `
      <div class="card stat-card card-hover"><div class="stat-icon">&#127891;</div><div><div class="stat-value">${courses.length}</div><div class="stat-label">Active Courses</div></div></div>
      <div class="card stat-card card-hover"><div class="stat-icon">&#128101;</div><div><div class="stat-value">${students.length}</div><div class="stat-label">Enrolled Students</div></div></div>
      <div class="card stat-card card-hover"><div class="stat-icon">&#128214;</div><div><div class="stat-value">${totalLessons}</div><div class="stat-label">Total Lessons</div></div></div>
      <div class="card stat-card card-hover"><div class="stat-icon">&#128221;</div><div><div class="stat-value">${pendingSubs.length}</div><div class="stat-label">Pending Reviews</div></div></div>
    `;

    document.getElementById('rosterBody').innerHTML = students.map(stu => {
      const enrolled = courses.filter(c => (stu.enrolledCourseIds || []).includes(c.id));
      const done = stu.completedLessons || [];
      const avg = enrolled.length
        ? Math.round(enrolled.reduce((sum, c) => sum + (c.lessons.length ? (c.lessons.filter(l => done.includes(l.id)).length / c.lessons.length) * 100 : 0), 0) / enrolled.length)
        : 0;
      return `
        <tr>
          <td><strong>${stu.name}</strong></td>
          <td style="color:var(--text-muted);">${stu.email}</td>
          <td><span class="badge badge-primary">${enrolled.length} courses</span></td>
          <td style="min-width:120px;"><div style="display:flex;align-items:center;gap:8px;"><div class="progress-track"><div class="progress-fill" style="width:${avg}%;"></div></div><span style="font-size:0.8rem;font-weight:600;">${avg}%</span></div></td>
          <td style="white-space:nowrap;"><button type="button" class="btn btn-secondary btn-sm" data-edit-stu="${stu.id}">Edit</button> <button type="button" class="btn btn-danger btn-sm" data-del-stu="${stu.id}">Del</button></td>
        </tr>
      `;
    }).join('');

    document.getElementById('rosterBody').querySelectorAll('[data-edit-stu]').forEach(btn => {
      btn.addEventListener('click', () => openStudentModal(users.find(u => u.id === btn.dataset.editStu)));
    });
    document.getElementById('rosterBody').querySelectorAll('[data-del-stu]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await LMSApi.request('DELETE', `/api/users/${btn.dataset.delStu}`);
        if (res.ok) { LMSApi.toast(res.message, 'success'); await refreshData(); }
      });
    });

    const qEl = document.getElementById('pendingQueue');
    qEl.innerHTML = pendingSubs.length ? pendingSubs.map(sub => {
      const asg = assignments.find(a => a.id === sub.assignmentId);
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:var(--bg);border:1px solid var(--border);">
          <div>
            <div style="font-weight:600;font-size:0.86rem;">${sub.studentName}</div>
            <div style="font-size:0.76rem;color:var(--text-muted);">${asg ? asg.title : sub.assignmentId} &middot; ${sub.fileName}</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-eval-sub="${sub.id}">Evaluate</button>
        </div>
      `;
    }).join('') : '<p class="section-subtitle">All submissions are graded!</p>';

    qEl.querySelectorAll('[data-eval-sub]').forEach(btn => {
      btn.addEventListener('click', () => openEvalModal(btn.dataset.evalSub));
    });
  }

  function renderCourses() {
    const grid = document.getElementById('adminCoursesGrid');
    grid.innerHTML = courses.map(c => `
      <article class="card card-hover" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="course-img-wrap">
            <img src="${c.image}" alt="${c.title}" />
            <div class="course-img-overlay">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="badge" style="background:rgba(255,255,255,0.24);color:#fff;">${c.id}</span>
                <span style="font-size:0.74rem;">${c.level}</span>
              </div>
              <strong style="font-size:1.05rem;">${c.title}</strong>
            </div>
          </div>
          <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:10px;">${c.description}</p>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;color:var(--text-muted);margin-bottom:14px;"><span>${c.category} &middot; <strong>${c.lessons.length} Lessons</strong></span><span class="badge ${c.price > 0 ? 'badge-primary' : 'badge-success'}">${c.price > 0 ? '₹' + c.price : 'Free'}</span></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" data-add-lesson="${c.id}">+ Lesson</button>
          <button type="button" class="btn btn-secondary btn-sm" data-edit-course="${c.id}">Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-del-course="${c.id}">Delete</button>
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('[data-edit-course]').forEach(btn => {
      btn.addEventListener('click', () => openCourseModal(courses.find(c => c.id === btn.dataset.editCourse)));
    });
    grid.querySelectorAll('[data-add-lesson]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('lessonCourseId').value = btn.dataset.addLesson;
        document.getElementById('lessonModal').classList.add('open');
      });
    });
    grid.querySelectorAll('[data-del-course]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await LMSApi.request('DELETE', `/api/courses/${btn.dataset.delCourse}`);
        if (res.ok) { LMSApi.toast(res.message, 'success'); await refreshData(); }
      });
    });
  }

  function renderEvaluations() {
    document.getElementById('submissionsBody').innerHTML = submissions.map(s => {
      const asg = assignments.find(a => a.id === s.assignmentId);
      return `
        <tr>
          <td><strong>${s.studentName}</strong></td>
          <td>${asg ? asg.title : s.assignmentId}</td>
          <td style="color:var(--text-muted);">${s.fileName}</td>
          <td style="color:var(--text-muted);white-space:nowrap;">${s.submittedOn}</td>
          <td><span class="badge ${s.status === 'Evaluated' ? 'badge-success' : 'badge-warning'}">${s.status}</span></td>
          <td><strong>${s.marks !== null ? `${s.marks}/${s.maxMarks}` : '--'}</strong></td>
          <td style="white-space:nowrap;"><button type="button" class="btn btn-secondary btn-sm" data-eval-sub="${s.id}">${s.status === 'Evaluated' ? 'Update' : 'Evaluate'}</button> <button type="button" class="btn btn-danger btn-sm" data-del-sub="${s.id}">Del</button></td>
        </tr>
      `;
    }).join('');

    document.getElementById('submissionsBody').querySelectorAll('[data-eval-sub]').forEach(btn => {
      btn.addEventListener('click', () => openEvalModal(btn.dataset.evalSub));
    });
    document.getElementById('submissionsBody').querySelectorAll('[data-del-sub]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await LMSApi.request('DELETE', `/api/submissions/${btn.dataset.delSub}`);
        if (res.ok) { LMSApi.toast(res.message, 'success'); await refreshData(); }
      });
    });

    document.getElementById('adminAssignmentsList').innerHTML = assignments.map(a => {
      const course = courses.find(c => c.id === a.courseId);
      return `
        <div style="padding:16px;border-radius:16px;background:var(--bg);border:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <strong style="font-size:0.94rem;">${a.title}</strong>
            <span class="badge badge-primary">${a.maxMarks} Marks</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px;">${course ? course.title : a.courseId} &middot; Due ${a.dueDate}</div>
          <p style="font-size:0.82rem;color:var(--text-muted);">${a.description}</p>
        </div>
      `;
    }).join('');
  }

  function openEvalModal(subId) {
    const sub = submissions.find(s => s.id === subId);
    if (!sub) return;
    document.getElementById('evalSubId').value = sub.id;
    document.getElementById('evalStudentInfo').value = `${sub.studentName} — ${sub.fileName}`;
    const marksInput = document.getElementById('evalMarks');
    marksInput.max = sub.maxMarks;
    marksInput.value = sub.marks !== null ? sub.marks : sub.maxMarks;
    document.getElementById('evalFeedback').value = sub.feedback || '';
    document.getElementById('evalModal').classList.add('open');
  }

  function renderProfile() {
    document.getElementById('profName').value = currentUser.name || '';
    document.getElementById('profEmail').value = currentUser.email || '';
    document.getElementById('profSpec').value = currentUser.specialization || '';
    document.getElementById('profBio').value = currentUser.bio || '';
  }

  document.getElementById('courseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editCourseId').value;
    const payload = {
      title: document.getElementById('cTitle').value.trim(),
      category: document.getElementById('cCategory').value,
      level: document.getElementById('cLevel').value,
      price: Number(document.getElementById('cPrice').value) || 0,
      description: document.getElementById('cDesc').value.trim(),
      instructor: currentUser.name
    };
    const res = editId
      ? await LMSApi.request('PUT', `/api/courses/${editId}`, payload)
      : await LMSApi.request('POST', '/api/courses', payload);
    if (res.ok) {
      e.target.reset();
      document.getElementById('courseModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      document.getElementById('studentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editStudentId').value;
    const checked = [...document.querySelectorAll('#sCourseCheckboxes input:checked')].map(i => i.value);
    const payload = {
      name: document.getElementById('sName').value.trim(),
      email: document.getElementById('sEmail').value.trim(),
      enrolledCourseIds: checked
    };
    const res = editId
      ? await LMSApi.request('PUT', `/api/users/${editId}`, payload)
      : await LMSApi.request('POST', '/api/users', payload);
    if (res.ok) {
      e.target.reset();
      document.getElementById('studentModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    } else {
      LMSApi.toast(res.message, 'error');
    }
  });

  await refreshData();
    }
  });

  document.getElementById('lessonForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cid = document.getElementById('lessonCourseId').value;
    const rawPts = document.getElementById('lTakeaways').value.trim();
    const res = await LMSApi.request('POST', `/api/courses/${cid}/lessons`, {
      title: document.getElementById('lTitle').value.trim(),
      duration: document.getElementById('lDuration').value.trim(),
      content: document.getElementById('lContent').value.trim(),
      takeaways: rawPts ? rawPts.split(',').map(x => x.trim()).filter(Boolean) : []
    });
    if (res.ok) {
      e.target.reset();
      document.getElementById('lessonModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      document.getElementById('studentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editStudentId').value;
    const checked = [...document.querySelectorAll('#sCourseCheckboxes input:checked')].map(i => i.value);
    const payload = {
      name: document.getElementById('sName').value.trim(),
      email: document.getElementById('sEmail').value.trim(),
      enrolledCourseIds: checked
    };
    const res = editId
      ? await LMSApi.request('PUT', `/api/users/${editId}`, payload)
      : await LMSApi.request('POST', '/api/users', payload);
    if (res.ok) {
      e.target.reset();
      document.getElementById('studentModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    } else {
      LMSApi.toast(res.message, 'error');
    }
  });

  await refreshData();
    }
  });

  document.getElementById('asgForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await LMSApi.request('POST', '/api/assignments', {
      title: document.getElementById('aTitle').value.trim(),
      courseId: document.getElementById('aCourse').value,
      maxMarks: document.getElementById('aMarks').value,
      dueDate: document.getElementById('aDue').value,
      description: document.getElementById('aDesc').value.trim(),
      instructor: currentUser.name
    });
    if (res.ok) {
      e.target.reset();
      document.getElementById('asgModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      document.getElementById('studentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editStudentId').value;
    const checked = [...document.querySelectorAll('#sCourseCheckboxes input:checked')].map(i => i.value);
    const payload = {
      name: document.getElementById('sName').value.trim(),
      email: document.getElementById('sEmail').value.trim(),
      enrolledCourseIds: checked
    };
    const res = editId
      ? await LMSApi.request('PUT', `/api/users/${editId}`, payload)
      : await LMSApi.request('POST', '/api/users', payload);
    if (res.ok) {
      e.target.reset();
      document.getElementById('studentModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    } else {
      LMSApi.toast(res.message, 'error');
    }
  });

  await refreshData();
    }
  });

  document.getElementById('evalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const subId = document.getElementById('evalSubId').value;
    const res = await LMSApi.request('PUT', `/api/submissions/${subId}/evaluate`, {
      marks: document.getElementById('evalMarks').value,
      feedback: document.getElementById('evalFeedback').value.trim()
    });
    if (res.ok) {
      e.target.reset();
      document.getElementById('evalModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      document.getElementById('studentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editStudentId').value;
    const checked = [...document.querySelectorAll('#sCourseCheckboxes input:checked')].map(i => i.value);
    const payload = {
      name: document.getElementById('sName').value.trim(),
      email: document.getElementById('sEmail').value.trim(),
      enrolledCourseIds: checked
    };
    const res = editId
      ? await LMSApi.request('PUT', `/api/users/${editId}`, payload)
      : await LMSApi.request('POST', '/api/users', payload);
    if (res.ok) {
      e.target.reset();
      document.getElementById('studentModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    } else {
      LMSApi.toast(res.message, 'error');
    }
  });

  await refreshData();
    }
  });

  document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await LMSApi.request('PUT', `/api/users/${currentUser.id}/profile`, {
      name: document.getElementById('profName').value.trim(),
      email: document.getElementById('profEmail').value.trim(),
      specialization: document.getElementById('profSpec').value.trim(),
      bio: document.getElementById('profBio').value.trim()
    });
    if (res.ok) {
      LMSApi.toast(res.message, 'success');
      document.getElementById('studentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editStudentId').value;
    const checked = [...document.querySelectorAll('#sCourseCheckboxes input:checked')].map(i => i.value);
    const payload = {
      name: document.getElementById('sName').value.trim(),
      email: document.getElementById('sEmail').value.trim(),
      enrolledCourseIds: checked
    };
    const res = editId
      ? await LMSApi.request('PUT', `/api/users/${editId}`, payload)
      : await LMSApi.request('POST', '/api/users', payload);
    if (res.ok) {
      e.target.reset();
      document.getElementById('studentModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    } else {
      LMSApi.toast(res.message, 'error');
    }
  });

  await refreshData();
    }
  });

  document.getElementById('studentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editStudentId').value;
    const checked = [...document.querySelectorAll('#sCourseCheckboxes input:checked')].map(i => i.value);
    const payload = {
      name: document.getElementById('sName').value.trim(),
      email: document.getElementById('sEmail').value.trim(),
      enrolledCourseIds: checked
    };
    const res = editId
      ? await LMSApi.request('PUT', `/api/users/${editId}`, payload)
      : await LMSApi.request('POST', '/api/users', payload);
    if (res.ok) {
      e.target.reset();
      document.getElementById('studentModal').classList.remove('open');
      LMSApi.toast(res.message, 'success');
      await refreshData();
    } else {
      LMSApi.toast(res.message, 'error');
    }
  });

  await refreshData();
})();
