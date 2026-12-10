(() => {
  const learnersUrl = "/api/approved-learners";
  const attendanceKey = "kmsFacilitatorAttendance";
  const error = document.getElementById("progressError");
  const rows = document.getElementById("progressRows");
  const courseFilter = document.getElementById("courseFilter");
  const learnerSearch = document.getElementById("learnerSearch");
  const learnerTotal = document.getElementById("learnerTotal");
  const presentToday = document.getElementById("presentToday");
  const attendanceRate = document.getElementById("attendanceRate");
  const reviewsDue = document.getElementById("reviewsDue");
  let learners = [];
  let statesByEmail = new Map();
  let attendanceByDay = {};

  function normalize(value) {
    return String(value ?? "").trim().toLowerCase();
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    })[character]);
  }

  function todayKey() {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  }

  function readAttendance() {
    const raw = localStorage.getItem(attendanceKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Attendance records have an invalid format.");
    }
    for (const dayRecord of Object.values(parsed)) {
      if (!dayRecord || typeof dayRecord !== "object" || Array.isArray(dayRecord)) {
        throw new Error("Attendance records have an invalid format.");
      }
    }
    return parsed;
  }

  function attendanceFor(learnerId) {
    let present = 0;
    let marked = 0;
    for (const dayRecord of Object.values(attendanceByDay)) {
      const status = dayRecord[String(learnerId)];
      if (status === "Present") present += 1;
      if (status === "Present" || status === "Absent") marked += 1;
    }
    const today = attendanceByDay[todayKey()] || {};
    return {
      today: today[String(learnerId)] || "Not marked",
      rate: marked ? `${Math.round((present / marked) * 100)}%` : "—",
      present,
      marked,
    };
  }

  function learnerState(learner) {
    return statesByEmail.get(normalize(learner.email));
  }

  function renderSummary() {
    const presentCount = learners.filter((learner) => attendanceFor(learner.id).today === "Present").length;
    let presentMarks = 0;
    let totalMarks = 0;
    for (const learner of learners) {
      const counts = attendanceFor(learner.id);
      presentMarks += counts.present;
      totalMarks += counts.marked;
    }
    const portfoliosAwaitingReview = learners.filter((learner) =>
      learnerState(learner)?.portfolio.status === "Submitted"
    ).length;

    learnerTotal.textContent = String(learners.length);
    presentToday.textContent = String(presentCount);
    attendanceRate.textContent = totalMarks ? `${Math.round((presentMarks / totalMarks) * 100)}%` : "—";
    reviewsDue.textContent = String(portfoliosAwaitingReview);
  }

  function renderRows() {
    const selectedCourse = normalize(courseFilter.value);
    const query = normalize(learnerSearch.value);
    const filteredLearners = learners.filter((learner) => {
      const matchesCourse = selectedCourse === "all" || normalize(learner.learnershipProgram) === selectedCourse;
      const matchesQuery = !query
        || normalize(learner.fullName).includes(query)
        || normalize(learner.email).includes(query);
      return matchesCourse && matchesQuery;
    });

    if (!filteredLearners.length) {
      rows.innerHTML = '<tr><td colspan="7">No learners match these filters.</td></tr>';
      return;
    }

    rows.innerHTML = filteredLearners.map((learner) => {
      const state = learnerState(learner);
      const attendance = attendanceFor(learner.id);
      const evidenceCount = Array.isArray(state?.state.evidence) ? state.state.evidence.length : 0;
      const portfolioStatus = state?.portfolio.status || "Not started";
      return `
        <tr>
          <td><strong>${escapeHtml(learner.fullName || "Unnamed learner")}</strong><small>${escapeHtml(learner.email || "No email")}</small></td>
          <td>${escapeHtml(learner.learnershipProgram || "Not assigned")}</td>
          <td>${escapeHtml(learner.status || "Unknown")}</td>
          <td>${escapeHtml(attendance.today)}</td>
          <td>${attendance.rate}</td>
          <td>${evidenceCount}</td>
          <td>${escapeHtml(portfolioStatus)}</td>
        </tr>
      `;
    }).join("");
  }

  function populateCourseFilter() {
    const courses = [...new Set(learners
      .map((learner) => String(learner.learnershipProgram || "").trim())
      .filter(Boolean))].sort((a, b) => a.localeCompare(b));
    courseFilter.innerHTML = '<option value="all">All programs</option>'
      + courses.map((course) => `<option value="${escapeHtml(course)}">${escapeHtml(course)}</option>`).join("");
  }

  async function loadProgress() {
    error.textContent = "";
    rows.innerHTML = '<tr><td colspan="7">Loading learner progress…</td></tr>';
    try {
      const response = await window.kmsAuthenticatedFetch(learnersUrl, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Could not load learner records from the backend.");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("The learner service returned an invalid response.");
      learners = data;
      statesByEmail = new Map(window.kmsLearnerSubmissionStore.listStoredStates()
        .filter((record) => record.learnerEmail)
        .map((record) => [normalize(record.learnerEmail), record]));
      try {
        attendanceByDay = readAttendance();
      } catch (attendanceError) {
        attendanceByDay = {};
        error.textContent = attendanceError instanceof Error
          ? `${attendanceError.message} Attendance values are unavailable.`
          : "Attendance records are unavailable.";
      }
      populateCourseFilter();
      renderSummary();
      renderRows();
    } catch (loadError) {
      learnerTotal.textContent = "—";
      presentToday.textContent = "—";
      attendanceRate.textContent = "—";
      reviewsDue.textContent = "—";
      rows.innerHTML = '<tr><td colspan="7">Learner progress could not be loaded.</td></tr>';
      error.textContent = loadError instanceof Error ? loadError.message : "Could not load learner progress.";
    }
  }

  courseFilter.addEventListener("change", renderRows);
  learnerSearch.addEventListener("input", renderRows);
  document.getElementById("refreshProgress").addEventListener("click", loadProgress);
  loadProgress();
})();
