const GRADE_POINTS = {
  "O": 10,
  "A+": 9,
  "A": 8,
  "B+": 7,
  "B": 6,
  "C": 5,
  "D": 4,
  "F": 0
};

const STORAGE_KEY = "edutrack_data_v1";

// Example data for the "Load Sample Data" button
const SAMPLE_SUBJECTS = [
  { name: "Mathematics",     total: 40, attended: 36, credits: 4, grade: "A"  },
  { name: "Physics",         total: 38, attended: 27, credits: 4, grade: "B+" },
  { name: "Programming (C)", total: 42, attended: 40, credits: 3, grade: "O"  },
  { name: "English",         total: 30, attended: 21, credits: 2, grade: "B"  },
  { name: "Electronics",     total: 36, attended: 30, credits: 3, grade: "A+" }
];

/* ---------- 2. DATA ---------- */

// "state" holds everything the app remembers.
let state = loadState();

function loadState() {
  const empty = { subjects: [], semesters: [], target: 75, theme: "light" };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.subjects)) {
      return {
        subjects: saved.subjects,
        semesters: Array.isArray(saved.semesters) ? saved.semesters : [],
        target: Number(saved.target) || 75,
        theme: saved.theme === "dark" ? "dark" : "light"
      };
    }
  } catch (error) {
    // If saved data is broken, just start fresh.
  }
  return empty;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // Storage may be blocked in private mode - the app still works, it just won't remember.
  }
}

// Makes a unique id for each subject / semester
function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- 3. CALCULATIONS ---------- */

function percent(attended, total) {
  return total === 0 ? 0 : (attended / total) * 100;
}

// Safe = comfortably above target, Borderline = within 5% of it, Low = below it
function getStatus(p, target, total) {
  if (total === 0) return { key: "warning", label: "No classes" };
  if (p >= target + 5) return { key: "safe", label: "Safe" };
  if (p >= target) return { key: "warning", label: "Borderline" };
  return { key: "danger", label: "Low" };
}

// Tells the student how many classes they can skip, or must attend
function getAdvice(subject, target) {
  const { attended, total } = subject;
  if (total === 0) return "Add your first class";

  const p = percent(attended, total);

  if (p >= target) {
    const canMiss = Math.floor((100 * attended - target * total) / target);
    if (canMiss <= 0) return "Don't miss the next class!";
    return "You can miss " + canMiss + " more class" + (canMiss === 1 ? "" : "es");
  }

  if (target >= 100) return "100% is no longer possible";

  const need = Math.ceil((target * total - 100 * attended) / (100 - target));
  return "Attend next " + need + " class" + (need === 1 ? "" : "es") + " in a row";
}

// GPA = sum(points x credits) / sum(credits), only for subjects that have a grade
function calcGPA(subjects) {
  let points = 0;
  let credits = 0;
  subjects.forEach(function (s) {
    if (s.grade && GRADE_POINTS[s.grade] !== undefined) {
      points += GRADE_POINTS[s.grade] * s.credits;
      credits += s.credits;
    }
  });
  return { gpa: credits > 0 ? points / credits : null, credits: credits };
}

// CGPA = credit-weighted average of every saved semester
function calcCGPA(semesters) {
  let points = 0;
  let credits = 0;
  semesters.forEach(function (sem) {
    points += sem.gpa * sem.credits;
    credits += sem.credits;
  });
  return credits > 0 ? points / credits : null;
}

function overallTotals() {
  return state.subjects.reduce(
    function (sum, s) {
      return { attended: sum.attended + s.attended, total: sum.total + s.total };
    },
    { attended: 0, total: 0 }
  );
}

/* ---------- 4. RENDERING ---------- */

// Shortcut for document.getElementById
function $(id) {
  return document.getElementById(id);
}

// Stops text typed by the user from being treated as HTML (safety!)
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function gradeOptions(selected) {
  let html = '<option value="">-- Not graded --</option>';
  Object.keys(GRADE_POINTS).forEach(function (g) {
    html += '<option value="' + g + '"' + (g === selected ? " selected" : "") + ">" + g + "</option>";
  });
  return html;
}

function renderDashboard() {
  const totals = overallTotals();
  $("statAttendance").textContent = totals.total ? percent(totals.attended, totals.total).toFixed(1) + "%" : "--";

  const result = calcGPA(state.subjects);
  $("statGPA").textContent = result.gpa === null ? "--" : result.gpa.toFixed(2);

  $("statSubjects").textContent = state.subjects.length;

  const atRisk = state.subjects.filter(function (s) {
    return s.total > 0 && percent(s.attended, s.total) < state.target;
  }).length;
  $("statRisk").textContent = atRisk;
}

function renderAttendance() {
  const hasSubjects = state.subjects.length > 0;
  $("emptyState").style.display = hasSubjects ? "none" : "block";
  $("attendanceTable").style.display = hasSubjects ? "" : "none";

  $("attendanceBody").innerHTML = state.subjects.map(function (s) {
    const p = percent(s.attended, s.total);
    const status = getStatus(p, state.target, s.total);
    return (
      "<tr>" +
        '<td data-label="Subject"><strong>' + escapeHtml(s.name) + "</strong></td>" +
        '<td data-label="Attended / Held">' + s.attended + " / " + s.total + "</td>" +
        '<td data-label="Attendance"><strong>' + p.toFixed(1) + "%</strong></td>" +
        '<td data-label="Status"><span class="badge ' + status.key + '">' + status.label + "</span></td>" +
        '<td data-label="What to do">' + getAdvice(s, state.target) + "</td>" +
        '<td data-label="Actions"><div class="row-actions">' +
          '<button class="mini-btn present" data-action="present" data-id="' + s.id + '">+ Present</button>' +
          '<button class="mini-btn absent" data-action="absent" data-id="' + s.id + '">+ Absent</button>' +
          '<button class="mini-btn delete" data-action="delete" data-id="' + s.id + '">Delete</button>' +
        "</div></td>" +
      "</tr>"
    );
  }).join("");

  // Bar chart
  $("chart").innerHTML = state.subjects.map(function (s) {
    const p = percent(s.attended, s.total);
    const status = getStatus(p, state.target, s.total);
    return (
      '<div class="bar-row">' +
        '<span class="bar-label" title="' + escapeHtml(s.name) + '">' + escapeHtml(s.name) + "</span>" +
        '<div class="bar-track">' +
          '<div class="bar-fill ' + status.key + '" style="width:' + Math.min(p, 100) + '%"></div>' +
          '<div class="bar-target" style="left:' + Math.min(state.target, 100) + '%"></div>' +
        "</div>" +
        '<span class="bar-value">' + p.toFixed(0) + "%</span>" +
      "</div>"
    );
  }).join("");
}

function renderGPA() {
  $("gpaBody").innerHTML = state.subjects.length === 0
    ? '<tr><td colspan="4" class="muted">Add subjects in the Attendance section first.</td></tr>'
    : state.subjects.map(function (s) {
        const pts = s.grade ? GRADE_POINTS[s.grade] : "-";
        return (
          "<tr>" +
            '<td data-label="Subject"><strong>' + escapeHtml(s.name) + "</strong></td>" +
            '<td data-label="Credits">' + s.credits + "</td>" +
            '<td data-label="Grade"><select class="grade-select" data-id="' + s.id + '">' + gradeOptions(s.grade) + "</select></td>" +
            '<td data-label="Points">' + pts + "</td>" +
          "</tr>"
        );
      }).join("");

  const result = calcGPA(state.subjects);
  if (result.gpa === null) {
    $("gpaValue").textContent = "--";
    $("gpaNote").textContent = "Pick grades to see your GPA.";
  } else {
    $("gpaValue").textContent = result.gpa.toFixed(2);
    $("gpaNote").textContent = "Based on " + result.credits + " graded credits";
  }
}

function renderSemesters() {
  const cgpa = calcCGPA(state.semesters);
  $("cgpaValue").textContent = cgpa === null ? "--" : cgpa.toFixed(2);

  $("semList").innerHTML = state.semesters.length === 0
    ? '<li class="muted">No semesters saved yet.</li>'
    : state.semesters.map(function (sem) {
        return (
          "<li>" +
            "<span><strong>" + escapeHtml(sem.name) + "</strong> &middot; " + sem.credits + " credits</span>" +
            "<span>GPA <strong>" + sem.gpa.toFixed(2) + "</strong> " +
            '<button class="mini-btn delete" data-sem-id="' + sem.id + '">Remove</button></span>' +
          "</li>"
        );
      }).join("");
}

function renderReport() {
  $("reportDate").textContent = new Date().toLocaleDateString("en-IN", {
    day: "numeric", month: "long", year: "numeric"
  });

  const totals = overallTotals();
  const result = calcGPA(state.subjects);
  const cgpa = calcCGPA(state.semesters);
  const atRisk = state.subjects.filter(function (s) {
    return s.total > 0 && percent(s.attended, s.total) < state.target;
  }).length;

  $("reportSummary").innerHTML =
    "<div><b>" + (totals.total ? percent(totals.attended, totals.total).toFixed(1) + "%" : "--") + "</b><span>Overall attendance</span></div>" +
    "<div><b>" + (result.gpa === null ? "--" : result.gpa.toFixed(2)) + "</b><span>Semester GPA</span></div>" +
    "<div><b>" + (cgpa === null ? "--" : cgpa.toFixed(2)) + "</b><span>CGPA</span></div>" +
    "<div><b>" + atRisk + "</b><span>Subjects below " + state.target + "%</span></div>";

  $("reportBody").innerHTML = state.subjects.length === 0
    ? '<tr><td colspan="6" class="muted">No data yet.</td></tr>'
    : state.subjects.map(function (s) {
        const p = percent(s.attended, s.total);
        const status = getStatus(p, state.target, s.total);
        return (
          "<tr>" +
            '<td data-label="Subject">' + escapeHtml(s.name) + "</td>" +
            '<td data-label="Credits">' + s.credits + "</td>" +
            '<td data-label="Attendance">' + p.toFixed(1) + "% (" + s.attended + "/" + s.total + ")</td>" +
            '<td data-label="Status"><span class="badge ' + status.key + '">' + status.label + "</span></td>" +
            '<td data-label="Grade">' + (s.grade || "-") + "</td>" +
            '<td data-label="Points">' + (s.grade ? GRADE_POINTS[s.grade] : "-") + "</td>" +
          "</tr>"
        );
      }).join("");
}

// Redraws everything and saves. Call this after ANY change to "state".
function render() {
  renderDashboard();
  renderAttendance();
  renderGPA();
  renderSemesters();
  renderReport();
  saveState();
}

// Small pop-up message at the bottom of the screen
let toastTimer;
function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toast.classList.remove("show");
  }, 2500);
}

/* ---------- 5. EVENTS ---------- */

// --- Add a subject ---
$("subjectForm").addEventListener("submit", function (event) {
  event.preventDefault(); // stop the page from reloading

  const name = $("subName").value.trim();
  const total = parseInt($("subTotal").value, 10);
  const attended = parseInt($("subAttended").value, 10);
  const credits = parseInt($("subCredits").value, 10);
  const grade = $("subGrade").value;

  if (!name) return showToast("Please enter a subject name.");
  if (isNaN(total) || total < 0) return showToast("Classes held must be 0 or more.");
  if (isNaN(attended) || attended < 0) return showToast("Classes attended must be 0 or more.");
  if (attended > total) return showToast("Attended classes cannot be more than classes held.");
  if (isNaN(credits) || credits < 1 || credits > 10) return showToast("Credits must be between 1 and 10.");

  state.subjects.push({ id: makeId(), name: name, total: total, attended: attended, credits: credits, grade: grade });
  event.target.reset();
  $("subCredits").value = 3;
  render();
  showToast(name + " added!");
});

// --- Present / Absent / Delete buttons (one listener for the whole table) ---
$("attendanceBody").addEventListener("click", function (event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const subject = state.subjects.find(function (s) { return s.id === id; });
  if (!subject) return;

  if (button.dataset.action === "present") {
    subject.total += 1;
    subject.attended += 1;
  } else if (button.dataset.action === "absent") {
    subject.total += 1;
  } else if (button.dataset.action === "delete") {
    if (!confirm('Delete "' + subject.name + '"?')) return;
    state.subjects = state.subjects.filter(function (s) { return s.id !== id; });
  }
  render();
});

// --- Choosing a grade ---
$("gpaBody").addEventListener("change", function (event) {
  if (!event.target.classList.contains("grade-select")) return;
  const subject = state.subjects.find(function (s) { return s.id === event.target.dataset.id; });
  if (subject) {
    subject.grade = event.target.value;
    render();
  }
});

// --- Target attendance % ---
$("targetInput").addEventListener("input", function (event) {
  let value = parseInt(event.target.value, 10);
  if (isNaN(value)) return;
  value = Math.min(100, Math.max(1, value));
  state.target = value;
  render();
});

// --- Save semester GPA for CGPA ---
$("saveSemester").addEventListener("click", function () {
  const result = calcGPA(state.subjects);
  if (result.gpa === null) return showToast("Pick at least one grade first.");

  const name = $("semName").value.trim() || "Semester " + (state.semesters.length + 1);
  state.semesters.push({ id: makeId(), name: name, gpa: result.gpa, credits: result.credits });
  $("semName").value = "";
  render();
  showToast(name + " saved!");
});

$("semList").addEventListener("click", function (event) {
  const button = event.target.closest("button[data-sem-id]");
  if (!button) return;
  state.semesters = state.semesters.filter(function (sem) { return sem.id !== button.dataset.semId; });
  render();
});

// --- Sample data ---
$("loadSample").addEventListener("click", function () {
  if (state.subjects.length > 0 && !confirm("This will replace your current subjects. Continue?")) return;
  state.subjects = SAMPLE_SUBJECTS.map(function (s) {
    return Object.assign({ id: makeId() }, s);
  });
  render();
  showToast("Sample data loaded!");
  $("attendance").scrollIntoView();
});

// --- Print the report as PDF ---
$("printReport").addEventListener("click", function () {
  document.body.classList.add("print-report");
  window.print();
});
window.addEventListener("afterprint", function () {
  document.body.classList.remove("print-report");
});

// --- Download CSV (opens in Excel / Google Sheets) ---
$("downloadCsv").addEventListener("click", function () {
  if (state.subjects.length === 0) return showToast("Nothing to download yet.");

  const rows = [["Subject", "Credits", "Classes Held", "Classes Attended", "Attendance %", "Status", "Grade", "Grade Points"]];
  state.subjects.forEach(function (s) {
    const p = percent(s.attended, s.total);
    rows.push([
      s.name, s.credits, s.total, s.attended, p.toFixed(1),
      getStatus(p, state.target, s.total).label,
      s.grade || "", s.grade ? GRADE_POINTS[s.grade] : ""
    ]);
  });

  const csv = rows.map(function (row) {
    return row.map(function (cell) {
      return '"' + String(cell).replace(/"/g, '""') + '"';
    }).join(",");
  }).join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "attendance-gpa-report.csv";
  link.click();
  URL.revokeObjectURL(link.href);
});

// --- Reset everything ---
$("resetAll").addEventListener("click", function () {
  if (!confirm("This will delete ALL subjects, grades and semesters. Are you sure?")) return;
  state.subjects = [];
  state.semesters = [];
  render();
  showToast("All data cleared.");
});

// --- Dark mode ---
function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  $("themeToggle").textContent = state.theme === "dark" ? "☀️" : "🌙";
}

$("themeToggle").addEventListener("click", function () {
  state.theme = state.theme === "dark" ? "light" : "dark";
  applyTheme();
  saveState();
});

// --- Mobile menu ---
$("menuToggle").addEventListener("click", function () {
  $("navLinks").classList.toggle("open");
});
$("navLinks").addEventListener("click", function (event) {
  if (event.target.tagName === "A") $("navLinks").classList.remove("open");
});

/* ---------- 6. START-UP ---------- */

// Fill the grade drop-down in the "Add subject" form
$("subGrade").innerHTML = gradeOptions("");

// Show the grade scale boxes
$("gradeScale").innerHTML = Object.keys(GRADE_POINTS).map(function (g) {
  return "<div><b>" + g + "</b><span>" + GRADE_POINTS[g] + " pts</span></div>";
}).join("");

$("targetInput").value = state.target;
applyTheme();
render();
