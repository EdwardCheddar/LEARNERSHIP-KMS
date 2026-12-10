(() => {
  const learnersUrl = "/api/learners";
  const facilitatorUrl = "/api/facilitators/me";
  const storageKey = "kmsFacilitatorAttendance";
  const list = document.getElementById("attendanceList");
  const summary = document.getElementById("attendanceSummary");
  const error = document.getElementById("attendanceError");
  const courseSelect = document.getElementById("attendanceCourse");
  let learners = [];
  let selectedCourse = "";

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    })[character]);
  }

  function getTodayKey() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function loadAttendance() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (requestError) {
      return {};
    }
  }

  function saveAttendance(nextState) {
    localStorage.setItem(storageKey, JSON.stringify(nextState));
  }

  function updateSummary(learners, attendanceState) {
    if (!summary) return;
    const total = learners.length;
    const present = learners.filter((learner) => attendanceState[String(learner.id)] === "Present").length;
    summary.textContent = `${present} / ${total}`;
  }

  function renderAttendanceList() {
    if (!list) return;

    const courseLearners = learners.filter((learner) =>
      String(learner.learnershipProgram || "").trim().toLowerCase() === selectedCourse.trim().toLowerCase()
    );
    const attendanceState = loadAttendance();
    const todayKey = getTodayKey();
    const todayAttendance = attendanceState[todayKey] || {};
    updateSummary(courseLearners, todayAttendance);

    if (!courseLearners.length) {
      list.innerHTML = '<p class="empty">No learners are enrolled in this course.</p>';
      return;
    }

    list.innerHTML = `
      <ul class="learner-record-list">
        ${courseLearners.map((learner) => {
          const currentStatus = todayAttendance[String(learner.id)] || "Not marked";
          const isPresent = currentStatus === "Present";
          const isAbsent = currentStatus === "Absent";
          const fullName = escapeHtml(learner.fullName || "Unnamed learner");
          return `
            <li>
              <div>
                <strong>${fullName}</strong>
                <small>
                  ${escapeHtml(learner.email || "No email")} · ${escapeHtml(learner.learnershipProgram || "Program not set")}
                </small>
                <p>
                  Status: <strong>${currentStatus}</strong>
                </p>
              </div>
              <div class="row-actions" aria-label="Mark attendance for ${fullName}">
                <button
                  class="button ${isPresent ? "active" : ""}"
                  type="button"
                  data-learner-id="${learner.id}"
                  data-attendance="Present"
                  ${isPresent ? "disabled" : ""}
                >
                  Present
                </button>
                <button
                  class="button button-secondary ${isAbsent ? "active" : ""}"
                  type="button"
                  data-learner-id="${learner.id}"
                  data-attendance="Absent"
                  ${isAbsent ? "disabled" : ""}
                >
                  Absent
                </button>
              </div>
            </li>
          `;
        }).join("")}
      </ul>
    `;
  }

  async function loadAttendanceData() {
    try {
      const [learnerResponse, facilitatorResponse] = await Promise.all([
        window.kmsAuthenticatedFetch(learnersUrl, { headers: { Accept: "application/json" } }),
        window.kmsAuthenticatedFetch(facilitatorUrl, { headers: { Accept: "application/json" } }),
      ]);
      if (!learnerResponse.ok || !facilitatorResponse.ok) {
        throw new Error("Unable to load assigned courses and learners.");
      }

      const [learnerData, facilitator] = await Promise.all([
        learnerResponse.json(),
        facilitatorResponse.json(),
      ]);
      learners = Array.isArray(learnerData) ? learnerData : [];
      const assignedCourses = Array.isArray(facilitator.assignedCourses)
        ? facilitator.assignedCourses.filter((course) => typeof course === "string" && course.trim())
        : [];

      if (!assignedCourses.length) {
        courseSelect.innerHTML = '<option value="">No courses assigned</option>';
        courseSelect.disabled = true;
        error.textContent = "No courses are assigned to this facilitator.";
        list.innerHTML = "";
        updateSummary([], {});
        return;
      }

      courseSelect.innerHTML = assignedCourses.map((course) =>
        `<option value="${escapeHtml(course)}">${escapeHtml(course)}</option>`
      ).join("");
      courseSelect.disabled = assignedCourses.length < 2;
      selectedCourse = assignedCourses[0];
      renderAttendanceList();
    } catch (requestError) {
      error.textContent = requestError instanceof Error
        ? requestError.message
        : "Could not load learners for attendance.";
      list.innerHTML = '<p class="empty">Attendance cannot be loaded right now.</p>';
    }
  }

  function handleAttendanceClick(event) {
    const button = event.target.closest("[data-learner-id]");
    if (!button) return;

    const learnerId = String(button.dataset.learnerId);
    const status = button.dataset.attendance;
    const attendanceState = loadAttendance();
    const todayKey = getTodayKey();

    attendanceState[todayKey] = attendanceState[todayKey] || {};
    attendanceState[todayKey][learnerId] = status;
    saveAttendance(attendanceState);
    renderAttendanceList();
  }

  courseSelect.addEventListener("change", () => {
    selectedCourse = courseSelect.value;
    renderAttendanceList();
  });
  document.addEventListener("click", handleAttendanceClick);
  loadAttendanceData();
})();
