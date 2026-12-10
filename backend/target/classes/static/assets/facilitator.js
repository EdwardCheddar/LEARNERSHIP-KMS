(() => {
  const apiUrl = "/api/facilitators/me";
  const taskList = document.getElementById("facilitatorTaskList");
  const coursesPanel = document.getElementById("facilitatorCoursesPanel");
  const courseList = document.getElementById("facilitatorCourseList");
  const activeLearnerMetric = document.getElementById("activeLearnerMetric");
  const reviewsDueMetric = document.getElementById("reviewsDueMetric");
  const attendanceRateMetric = document.getElementById("attendanceRateMetric");
  const metricsError = document.getElementById("facilitatorMetricsError");

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    })[character]);
  }

  function taskDestination(task) {
    const title = (task.title || "").toLowerCase();

    if (title.includes("submission")) return "facilitator-submissions.html";
    if (title.includes("attendance")) return "facilitator-attendance.html";
    if (title.includes("check-in")) return "learner-tasks.html?task=sessions";
    if (title.includes("support plan")) return "facilitator-support.html";
    if (title.includes("course material")) return "facilitator-course-materials.html";
    if (title.includes("progress")) return "learner-directory.html";
    if (title.includes("feedback")) return "learner-tasks.html?task=feedback";
    if (title.includes("at-risk")) return "learner-directory.html";
    return "#tasks";
  }

  function renderTaskList(tasks) {
    if (!taskList) return;

    taskList.innerHTML = tasks.map((task) => `
      <li class="task">
        <div>
          <strong>${escapeHtml(task.title)}</strong>
          <small>${escapeHtml(task.description)}</small>
        </div>
        <a class="button" href="${taskDestination(task)}">${escapeHtml(task.action)}</a>
      </li>
    `).join("");
  }

  function renderAssignedCourses(courses) {
    const assignedCourses = Array.isArray(courses)
      ? courses.filter((course) => typeof course === "string" && course.trim())
      : [];
    coursesPanel.hidden = false;
    courseList.innerHTML = assignedCourses.length
      ? assignedCourses.map((course) => `<li>${escapeHtml(course)}</li>`).join("")
      : '<li class="empty-state">No courses are assigned. Contact the Training Coordinator.</li>';
  }

  function normalize(value) {
    return String(value ?? "").trim().toLowerCase();
  }

  function countReviewsDue(learners, assignedCourses) {
    const learnersByEmail = new Map(learners
      .filter((learner) => learner.email)
      .map((learner) => [normalize(learner.email), learner]));
    const assignedCourseNames = new Set(assignedCourses.map(normalize));
    return window.kmsLearnerSubmissionStore.listStoredStates().filter((record) => {
      if (record.portfolio.status !== "Submitted") return false;
      const learner = learnersByEmail.get(record.learnerEmail);
      return learner && assignedCourseNames.has(normalize(learner.learnershipProgram));
    }).length;
  }

  function calculateAttendanceRate(learners, assignedCourses) {
    const assignedCourseNames = new Set(assignedCourses.map(normalize));
    const assignedLearnerIds = new Set(learners
      .filter((learner) => assignedCourseNames.has(normalize(learner.learnershipProgram)))
      .map((learner) => String(learner.id)));
    const rawAttendance = localStorage.getItem("kmsFacilitatorAttendance");
    if (!rawAttendance) return "—";

    const attendanceByDay = JSON.parse(rawAttendance);
    if (!attendanceByDay || typeof attendanceByDay !== "object" || Array.isArray(attendanceByDay)) {
      throw new Error("Attendance records have an invalid format.");
    }

    let presentCount = 0;
    let markedCount = 0;
    for (const dayRecord of Object.values(attendanceByDay)) {
      if (!dayRecord || typeof dayRecord !== "object" || Array.isArray(dayRecord)) {
        throw new Error("Attendance records have an invalid format.");
      }
      for (const [learnerId, status] of Object.entries(dayRecord)) {
        if (!assignedLearnerIds.has(learnerId)) continue;
        if (status === "Present") presentCount += 1;
        if (status === "Present" || status === "Absent") markedCount += 1;
      }
    }
    return markedCount ? `${Math.round((presentCount / markedCount) * 100)}%` : "—";
  }

  async function loadMetrics(facilitator) {
    const response = await window.kmsAuthenticatedFetch("/api/learners", {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("Could not load learner records for facilitator metrics.");
    const learners = await response.json();
    const assignedCourses = Array.isArray(facilitator.assignedCourses)
      ? facilitator.assignedCourses.filter((course) => typeof course === "string" && course.trim())
      : [];
    const assignedCourseNames = new Set(assignedCourses.map(normalize));
    activeLearnerMetric.textContent = learners.filter((learner) =>
      learner.status === "Approved"
      && assignedCourseNames.has(normalize(learner.learnershipProgram))
    ).length;

    const metricWarnings = [];
    try {
      reviewsDueMetric.textContent = countReviewsDue(learners, assignedCourses);
    } catch {
      reviewsDueMetric.textContent = "—";
      metricWarnings.push("Review submissions are unavailable.");
    }
    try {
      attendanceRateMetric.textContent = calculateAttendanceRate(learners, assignedCourses);
    } catch {
      attendanceRateMetric.textContent = "—";
      metricWarnings.push("Attendance records are unavailable.");
    }
    metricsError.textContent = metricWarnings.join(" ");
  }

  async function fetchFacilitator() {
    const response = await window.kmsAuthenticatedFetch(apiUrl, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Could not load the signed-in facilitator profile.");
    return response.json();
  }

  async function loadTasks() {
    try {
      const facilitator = await fetchFacilitator();
      renderAssignedCourses(facilitator.assignedCourses);
      renderTaskList(facilitator.tasks || []);
      try {
        await loadMetrics(facilitator);
      } catch (error) {
        activeLearnerMetric.textContent = "—";
        reviewsDueMetric.textContent = "—";
        attendanceRateMetric.textContent = "—";
        metricsError.textContent = error.message;
      }
    } catch (error) {
      coursesPanel.hidden = false;
      courseList.innerHTML = `<li class="empty-state">${escapeHtml(error.message)}</li>`;
      taskList.innerHTML = `<li class="empty-state">${escapeHtml(error.message)}</li>`;
      activeLearnerMetric.textContent = "—";
      reviewsDueMetric.textContent = "—";
      attendanceRateMetric.textContent = "—";
      metricsError.textContent = error.message;
    }
  }

  if (taskList) {
    loadTasks();
  }
})();
