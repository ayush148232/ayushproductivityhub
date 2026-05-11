/* ============================================================
   Ayush Productivity Hub – Student Task & Study Planner
   script.js  |  Vanilla JS with DOM, localStorage, Fetch API
   ============================================================ */

'use strict';

/* ============================================================
   STATE
   ============================================================ */
let tasks        = JSON.parse(localStorage.getItem('sf_tasks'))        || [];
let currentFilter= 'all';
let searchQuery  = '';
let dragSrcIndex = null;
let pomodoroInterval  = null;
let pomodoroSecondsLeft = 25 * 60;
let pomodoroTotalSecs   = 25 * 60;
let pomodoroRunning  = false;
let sessionCount = parseInt(localStorage.getItem('sf_sessions_today')) || 0;
let calendarInstance = null;

/* ============================================================
   UTILITY
   ============================================================ */
const $ = id => document.getElementById(id);
const uid = () => '_' + Math.random().toString(36).slice(2,11);
const today = () => new Date().toISOString().split('T')[0];

function saveTasks() {
  localStorage.setItem('sf_tasks', JSON.stringify(tasks));
}

function showToast(msg, color = '#7c6ff7') {
  const t = $('toast');
  t.textContent = msg;
  t.style.background = color;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
}

function isOverdue(dueDate, completed) {
  if (!dueDate || completed) return false;
  return dueDate < today();
}

/* ============================================================
   NAVIGATION
   ============================================================ */
document.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', e => {
    e.preventDefault();
    const sec = link.dataset.section;
    showSection(sec);
  });
});

function showSection(sec) {
  // Hide all sections
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));

  // Show target section & activate nav link
  const section = $(`section-${sec}`);
  const navLink  = $(`nav-${sec}`);
  if (section) section.classList.add('active');
  if (navLink)  navLink.classList.add('active');

  // Close sidebar on mobile
  if (window.innerWidth <= 900) $('sidebar').classList.remove('open');

  // Init calendar on first visit
  if (sec === 'calendar' && !calendarInstance) initCalendar();
  if (sec === 'calendar' && calendarInstance) { calendarInstance.refetchEvents(); }
}

/* Mobile hamburger */
$('hamburger').addEventListener('click', () => $('sidebar').classList.toggle('open'));

/* ============================================================
   DARK / LIGHT MODE
   ============================================================ */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === 'dark';
  const icon   = isDark ? 'fa-moon'  : 'fa-sun';
  const label  = isDark ? 'Dark Mode': 'Light Mode';
  $('themeIcon').className       = `fas ${icon}`;
  $('themeIconMobile').className = `fas ${icon}`;
  $('themeLabel').textContent    = label;
  localStorage.setItem('sf_theme', theme);
}

const savedTheme = localStorage.getItem('sf_theme') || 'dark';
applyTheme(savedTheme);

$('themeToggle').addEventListener('click', () => {
  const cur = document.documentElement.dataset.theme;
  applyTheme(cur === 'dark' ? 'light' : 'dark');
});
$('themeToggleMobile').addEventListener('click', () => {
  const cur = document.documentElement.dataset.theme;
  applyTheme(cur === 'dark' ? 'light' : 'dark');
});

/* ============================================================
   TASK MANAGEMENT – CRUD
   ============================================================ */

/* ---------- ADD ---------- */
$('addTaskBtn').addEventListener('click', addTask);
$('taskTitle').addEventListener('keydown', e => { if(e.key==='Enter') addTask(); });

function addTask() {
  const title   = $('taskTitle').value.trim();
  const subject = $('taskSubject').value.trim();
  const priority= $('taskPriority').value;
  const dueDate = $('taskDueDate').value;
  const desc    = $('taskDesc').value.trim();

  if (!title) { showToast('⚠️ Please enter a task title', '#f87171'); return; }

  const task = { id: uid(), title, subject, priority, dueDate, desc, completed: false, createdAt: Date.now() };
  tasks.unshift(task);
  saveTasks();
  renderTasks();
  updateStats();
  updateCalendarEvents();

  // Clear form
  $('taskTitle').value = $('taskSubject').value = $('taskDueDate').value = $('taskDesc').value = '';
  $('taskPriority').value = 'medium';

  showToast('✅ Task added!');
  updateStudyStreak();
}

/* ---------- DELETE ---------- */
function deleteTask(id) {
  if (!confirm('Delete this task?')) return;
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  renderTasks();
  updateStats();
  updateCalendarEvents();
  showToast('🗑️ Task deleted', '#f87171');
}

/* ---------- TOGGLE COMPLETE ---------- */
function toggleComplete(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  saveTasks();
  renderTasks();
  updateStats();
  updateCalendarEvents();
  showToast(task.completed ? '🎉 Task completed!' : '↩️ Marked as pending');
}

/* ---------- OPEN EDIT MODAL ---------- */
function openEditModal(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  $('editTaskId').value   = id;
  $('editTitle').value    = task.title;
  $('editSubject').value  = task.subject || '';
  $('editPriority').value = task.priority;
  $('editDueDate').value  = task.dueDate || '';
  $('editDesc').value     = task.desc || '';
  $('editModal').classList.remove('hidden');
}

$('closeModal').addEventListener('click', closeModal);
$('cancelEdit').addEventListener('click', closeModal);
$('editModal').addEventListener('click', e => { if(e.target === $('editModal')) closeModal(); });

function closeModal() { $('editModal').classList.add('hidden'); }

/* ---------- SAVE EDIT ---------- */
$('saveEdit').addEventListener('click', () => {
  const id = $('editTaskId').value;
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  const newTitle = $('editTitle').value.trim();
  if (!newTitle) { showToast('⚠️ Title cannot be empty', '#f87171'); return; }

  task.title    = newTitle;
  task.subject  = $('editSubject').value.trim();
  task.priority = $('editPriority').value;
  task.dueDate  = $('editDueDate').value;
  task.desc     = $('editDesc').value.trim();

  saveTasks();
  closeModal();
  renderTasks();
  updateStats();
  updateCalendarEvents();
  showToast('✏️ Task updated!');
});

/* ============================================================
   RENDER TASKS
   ============================================================ */
function getFilteredTasks() {
  return tasks.filter(t => {
    // Filter
    if (currentFilter === 'completed' && !t.completed) return false;
    if (currentFilter === 'pending'   &&  t.completed) return false;
    if (currentFilter === 'high'      && t.priority !== 'high') return false;

    // Search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return t.title.toLowerCase().includes(q)    ||
             (t.subject && t.subject.toLowerCase().includes(q)) ||
             (t.desc    && t.desc.toLowerCase().includes(q));
    }
    return true;
  });
}

function renderTasks() {
  const list = $('tasksList');
  const filtered = getFilteredTasks();

  list.innerHTML = '';

  if (filtered.length === 0) {
    $('emptyState').classList.remove('hidden');
  } else {
    $('emptyState').classList.add('hidden');
    filtered.forEach((task, idx) => {
      list.appendChild(createTaskCard(task, idx));
    });
  }
}

function createTaskCard(task, idx) {
  const overdue = isOverdue(task.dueDate, task.completed);
  const card = document.createElement('div');
  card.className = `task-card priority-${task.priority}${task.completed ? ' completed' : ''}`;
  card.dataset.id  = task.id;
  card.dataset.idx = idx;
  card.draggable = true;

  card.innerHTML = `
    <button class="task-check" onclick="toggleComplete('${task.id}')" title="Toggle Complete">
      ${task.completed ? '<i class="fas fa-check"></i>' : ''}
    </button>
    <div class="task-body">
      <div class="task-top">
        <span class="task-title">${escHtml(task.title)}</span>
        <span class="badge badge-${task.priority}">${priorityLabel(task.priority)}</span>
        ${task.subject ? `<span class="badge badge-subject"><i class="fas fa-book"></i> ${escHtml(task.subject)}</span>` : ''}
        ${overdue ? '<span class="badge badge-overdue"><i class="fas fa-triangle-exclamation"></i> Overdue</span>' : ''}
      </div>
      ${task.desc ? `<p class="task-desc">${escHtml(task.desc)}</p>` : ''}
      <div class="task-meta">
        ${task.dueDate
          ? `<span class="task-date ${overdue ? 'overdue' : ''}">
              <i class="fas fa-calendar-day"></i> ${formatDate(task.dueDate)}
             </span>`
          : ''}
        <span><i class="fas fa-clock"></i> ${new Date(task.createdAt).toLocaleDateString()}</span>
      </div>
    </div>
    <div class="task-actions">
      <button class="btn-icon" onclick="openEditModal('${task.id}')" title="Edit">
        <i class="fas fa-pen"></i>
      </button>
      <button class="btn-icon" onclick="deleteTask('${task.id}')" title="Delete" style="color:var(--danger)">
        <i class="fas fa-trash"></i>
      </button>
    </div>
  `;

  // Drag events
  card.addEventListener('dragstart', onDragStart);
  card.addEventListener('dragover',  onDragOver);
  card.addEventListener('drop',      onDrop);
  card.addEventListener('dragend',   onDragEnd);

  return card;
}

function priorityLabel(p) {
  return p === 'high' ? '🔴 High' : p === 'medium' ? '🟡 Medium' : '🟢 Low';
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ============================================================
   SEARCH & FILTER
   ============================================================ */
$('searchInput').addEventListener('input', e => {
  searchQuery = e.target.value;
  renderTasks();
});

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTasks();
  });
});

/* ============================================================
   DRAG & DROP
   ============================================================ */
function onDragStart(e) {
  dragSrcIndex = parseInt(this.dataset.idx);
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.task-card').forEach(c => c.classList.remove('drag-over'));
  this.classList.add('drag-over');
}

function onDrop(e) {
  e.preventDefault();
  const destIndex = parseInt(this.dataset.idx);
  if (dragSrcIndex === null || dragSrcIndex === destIndex) return;

  // Reorder tasks array based on filtered indices
  const filtered = getFilteredTasks();
  const srcId  = filtered[dragSrcIndex]?.id;
  const destId = filtered[destIndex]?.id;

  const srcGlobal  = tasks.findIndex(t => t.id === srcId);
  const destGlobal = tasks.findIndex(t => t.id === destId);

  if (srcGlobal === -1 || destGlobal === -1) return;

  const [removed] = tasks.splice(srcGlobal, 1);
  tasks.splice(destGlobal, 0, removed);

  saveTasks();
  renderTasks();
}

function onDragEnd() {
  this.classList.remove('dragging');
  document.querySelectorAll('.task-card').forEach(c => c.classList.remove('drag-over'));
  dragSrcIndex = null;
}

/* ============================================================
   STATS & PROGRESS
   ============================================================ */
function updateStats() {
  const total     = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending   = total - completed;
  const pct       = total ? Math.round((completed / total) * 100) : 0;

  $('totalTasks').textContent    = total;
  $('completedTasks').textContent= completed;
  $('pendingTasks').textContent  = pending;
  $('progressPct').textContent   = `${pct}% Completed`;
  $('progressBar').style.width   = `${pct}%`;
}

/* ============================================================
   STUDY STREAK
   ============================================================ */
function updateStudyStreak() {
  const lastDate  = localStorage.getItem('sf_streak_date');
  let   streak    = parseInt(localStorage.getItem('sf_streak')) || 0;
  const todayStr  = today();

  if (lastDate === todayStr) {
    /* already incremented today */
  } else if (lastDate === getPrevDay(todayStr)) {
    streak++;
  } else if (!lastDate) {
    streak = 1;
  } else {
    streak = 1;
  }

  localStorage.setItem('sf_streak', streak);
  localStorage.setItem('sf_streak_date', todayStr);
  $('studyStreak').textContent = `${streak} 🔥`;
}

function getPrevDay(d) {
  const dt = new Date(d);
  dt.setDate(dt.getDate() - 1);
  return dt.toISOString().split('T')[0];
}

/* Load streak on start */
(function loadStreak() {
  const streak = parseInt(localStorage.getItem('sf_streak')) || 0;
  $('studyStreak').textContent = `${streak} 🔥`;
})();

/* ============================================================
   STUDY NOTES
   ============================================================ */
const notesArea = $('notesArea');
let notesTimer  = null;

// Load from localStorage
notesArea.value = localStorage.getItem('sf_notes') || '';
updateCharCount();

notesArea.addEventListener('input', () => {
  updateCharCount();
  $('notesStatus').innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
  clearTimeout(notesTimer);
  notesTimer = setTimeout(() => {
    localStorage.setItem('sf_notes', notesArea.value);
    $('notesStatus').innerHTML = '<i class="fas fa-cloud-check"></i> Auto-saved';
  }, 800);
});

$('clearNotes').addEventListener('click', () => {
  if (!confirm('Clear all notes?')) return;
  notesArea.value = '';
  localStorage.removeItem('sf_notes');
  updateCharCount();
  showToast('📝 Notes cleared');
});

function updateCharCount() {
  $('notesCharCount').textContent = `${notesArea.value.length} characters`;
}

/* ============================================================
   POMODORO TIMER
   ============================================================ */
// SVG gradient for ring
const svgDefs = document.createElementNS('http://www.w3.org/2000/svg','defs');
svgDefs.innerHTML = `<linearGradient id="timerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
  <stop offset="0%" stop-color="#7c6ff7"/>
  <stop offset="100%" stop-color="#38b2f5"/>
</linearGradient>`;
document.querySelector('.timer-ring').prepend(svgDefs);

/* Mode buttons */
document.querySelectorAll('.timer-mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (pomodoroRunning) return;
    document.querySelectorAll('.timer-mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const mins = parseInt(btn.dataset.minutes);
    pomodoroSecondsLeft = mins * 60;
    pomodoroTotalSecs   = mins * 60;
    updateTimerDisplay();
    updateRing();
  });
});

$('startTimer').addEventListener('click', startPomodoro);
$('pauseTimer').addEventListener('click', pausePomodoro);
$('resetTimer').addEventListener('click', resetPomodoro);

function startPomodoro() {
  if (pomodoroRunning) return;
  pomodoroRunning = true;
  pomodoroInterval = setInterval(() => {
    if (pomodoroSecondsLeft <= 0) {
      clearInterval(pomodoroInterval);
      pomodoroRunning = false;
      sessionCount++;
      localStorage.setItem('sf_sessions_today', sessionCount);
      $('sessionCount').textContent = sessionCount;
      showToast('🎉 Session complete! Take a break.', '#34d399');
      // Browser notification if allowed
      if (Notification.permission === 'granted') {
        new Notification('Ayush Productivity Hub', { body: '✅ Pomodoro session complete! Time to rest.' });
      }
      resetPomodoro();
      return;
    }
    pomodoroSecondsLeft--;
    updateTimerDisplay();
    updateRing();
  }, 1000);
}

function pausePomodoro() {
  clearInterval(pomodoroInterval);
  pomodoroRunning = false;
}

function resetPomodoro() {
  clearInterval(pomodoroInterval);
  pomodoroRunning = false;
  const active = document.querySelector('.timer-mode-btn.active');
  const mins   = active ? parseInt(active.dataset.minutes) : 25;
  pomodoroSecondsLeft = mins * 60;
  pomodoroTotalSecs   = mins * 60;
  updateTimerDisplay();
  updateRing();
}

function updateTimerDisplay() {
  const m = Math.floor(pomodoroSecondsLeft / 60);
  const s = pomodoroSecondsLeft % 60;
  $('timerMinutes').textContent = String(m).padStart(2,'0');
  $('timerSeconds').textContent = String(s).padStart(2,'0');
}

function updateRing() {
  const circumference = 2 * Math.PI * 100; // r=100
  const fraction = pomodoroSecondsLeft / pomodoroTotalSecs;
  const offset   = circumference * (1 - fraction);
  $('ringProgress').style.strokeDasharray  = circumference;
  $('ringProgress').style.strokeDashoffset = offset;
}

$('sessionCount').textContent = sessionCount;
updateTimerDisplay();
updateRing();

// Request notification permission on load
if (Notification && Notification.permission === 'default') {
  Notification.requestPermission();
}

/* ============================================================
   FULLCALENDAR
   ============================================================ */
function getCalendarEvents() {
  return tasks
    .filter(t => t.dueDate)
    .map(t => ({
      id:    t.id,
      title: t.title,
      date:  t.dueDate,
      backgroundColor: t.priority === 'high' ? '#f87171' : t.priority === 'medium' ? '#fbbf24' : '#34d399',
      borderColor: 'transparent',
      textColor: '#fff'
    }));
}

function initCalendar() {
  const el = $('fullCalendar');
  calendarInstance = new FullCalendar.Calendar(el, {
    initialView: 'dayGridMonth',
    height: 'auto',
    events: getCalendarEvents(),
    headerToolbar: {
      left:   'prev,next today',
      center: 'title',
      right:  'dayGridMonth,listWeek'
    },
    eventClick(info) {
      const task = tasks.find(t => t.id === info.event.id);
      if (task) showToast(`📌 ${task.title} — ${priorityLabel(task.priority)}`);
    }
  });
  calendarInstance.render();
}

function updateCalendarEvents() {
  if (!calendarInstance) return;
  calendarInstance.getEvents().forEach(e => e.remove());
  getCalendarEvents().forEach(ev => calendarInstance.addEvent(ev));
}

/* ============================================================
   MOTIVATIONAL QUOTES (Fetch API)
   ============================================================ */
async function fetchQuote() {
  $('quoteText').textContent   = 'Loading...';
  $('quoteAuthor').textContent = '';
  try {
    // Using an alternative free API since quotable might be down
    const res  = await fetch('https://api.quotable.io/random?tags=inspirational|education|success&maxLength=180');
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    $('quoteText').textContent   = `"${data.content}"`;
    $('quoteAuthor').textContent = `— ${data.author}`;
  } catch {
    // Fallback quotes
    const fallback = [
      { q: "The secret of getting ahead is getting started.", a: "Mark Twain" },
      { q: "It always seems impossible until it's done.", a: "Nelson Mandela" },
      { q: "Don't watch the clock; do what it does. Keep going.", a: "Sam Levenson" },
      { q: "Education is the most powerful weapon which you can use to change the world.", a: "Nelson Mandela" },
      { q: "Success is the sum of small efforts, repeated day in and day out.", a: "Robert Collier" }
    ];
    const pick = fallback[Math.floor(Math.random() * fallback.length)];
    $('quoteText').textContent   = `"${pick.q}"`;
    $('quoteAuthor').textContent = `— ${pick.a}`;
  }
}

$('refreshQuote').addEventListener('click', fetchQuote);
fetchQuote();

/* ============================================================
   EXPORT TASKS AS JSON
   ============================================================ */
$('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `ayush-tasks-${today()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📦 Tasks exported as JSON!');
});

/* ============================================================
   INIT
   ============================================================ */
renderTasks();
updateStats();
