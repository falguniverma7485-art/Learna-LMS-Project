/* ==========================================================================
   MEMBER 3 — API Endpoints Registry (api/endpoints.js)
   Full CRUD REST-style endpoint definitions for Learna LMS
   ========================================================================== */

window.LMS_ENDPOINTS = Object.freeze({
  AUTH: {
    LOGIN:   { method: 'POST', path: '/api/auth/login',   description: 'Authenticate user or admin and start temporary session' },
    SIGNUP:  { method: 'POST', path: '/api/auth/signup',  description: 'Register a new user or admin account' },
    SESSION: { method: 'GET',  path: '/api/auth/session', description: 'Get currently logged-in user session' },
    LOGOUT:  { method: 'POST', path: '/api/auth/logout',  description: 'Clear active session' }
  },
  STUDENTS_AND_USERS: {
    LIST:    { method: 'GET',    path: '/api/users',              description: 'Read all students and instructors' },
    CREATE:  { method: 'POST',   path: '/api/users',              description: 'Create a new student with enrollments (Admin)' },
    UPDATE:  { method: 'PUT',    path: '/api/users/:id',          description: 'Update student details, enrollments, or profile' },
    DELETE:  { method: 'DELETE', path: '/api/users/:id',          description: 'Delete a student record (Admin)' },
    ENROLL:  { method: 'POST',   path: '/api/users/:id/enroll',   description: 'Toggle course enrollment for a student' },
    LESSON:  { method: 'POST',   path: '/api/users/:id/progress', description: 'Toggle lesson completion for a student' },
    PROFILE: { method: 'PUT',    path: '/api/users/:id/profile',  description: 'Update logged-in instructor/user profile' }
  },
  COURSES: {
    LIST:       { method: 'GET',    path: '/api/courses',             description: 'Read all courses and lessons' },
    CREATE:     { method: 'POST',   path: '/api/courses',             description: 'Create a new course (Admin)' },
    UPDATE:     { method: 'PUT',    path: '/api/courses/:id',         description: 'Update course details (Admin)' },
    DELETE:     { method: 'DELETE', path: '/api/courses/:id',         description: 'Delete a course (Admin)' },
    ADD_LESSON: { method: 'POST',   path: '/api/courses/:id/lessons', description: 'Add a lesson to a course (Admin)' }
  },
  ASSIGNMENTS: {
    LIST:   { method: 'GET',    path: '/api/assignments',     description: 'Read all assignments' },
    CREATE: { method: 'POST',   path: '/api/assignments',     description: 'Create a new assignment (Admin)' },
    UPDATE: { method: 'PUT',    path: '/api/assignments/:id', description: 'Update an assignment (Admin)' },
    DELETE: { method: 'DELETE', path: '/api/assignments/:id', description: 'Delete an assignment (Admin)' }
  },
  SUBMISSIONS_AND_MARKS: {
    LIST:     { method: 'GET',    path: '/api/submissions',              description: 'Read student submissions and marks' },
    SUBMIT:   { method: 'POST',   path: '/api/submissions',              description: 'Create a submission (User) or record marks (Admin)' },
    EVALUATE: { method: 'PUT',    path: '/api/submissions/:id/evaluate', description: 'Update marks and feedback for a submission (Admin)' },
    DELETE:   { method: 'DELETE', path: '/api/submissions/:id',          description: 'Delete a submission / marks record (Admin)' }
  },
  PAYMENTS: {
    LIST:   { method: 'GET',    path: '/api/payments',     description: 'Read all course payment receipts (latest on top)' },
    CREATE: { method: 'POST',   path: '/api/payments',     description: 'Process simulated course checkout & auto-enroll student' },
    DELETE: { method: 'DELETE', path: '/api/payments/:id', description: 'Refund/delete a payment record (Admin)' }
  },
  JSON_STORE: {
    EXPORT: { method: 'GET',  path: '/api/json/export', description: 'Export live temporary JSON database snapshot' },
    RESET:  { method: 'POST', path: '/api/json/reset',  description: 'Reset temporary store back to Member 4 JSON seed files' }
  }
});
