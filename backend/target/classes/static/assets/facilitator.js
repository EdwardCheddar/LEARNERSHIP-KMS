(() => {
  const apiUrl = "/api/facilitators/me";
  const taskList = document.getElementById("facilitatorTaskList");
  const coursesPanel = document.getElementById("facilitatorCoursesPanel");
  const courseList = document.getElementById("facilitatorCourseList");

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
    if (title.includes("support plan")) return "facilitator-support.html";
    if (title.includes("course material")) return "facilitator-course-materials.html";
    if (title.includes("progress")) return "learner-directory.html";
    if (title.includes("feedback")) return "learner-tasks.html?task=feedback";
    if (title.includes("at-risk")) return "learner-directory.html";
    return "#tasks";
  }

  function renderTaskList(tasks) {
    if (!taskList) return;

    const visibleTasks = tasks.filter((task) => task.title !== "Schedule learner check-ins");
    taskList.innerHTML = visibleTasks.map((task) => `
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
    } catch (error) {
      coursesPanel.hidden = false;
      courseList.innerHTML = `<li class="empty-state">${escapeHtml(error.message)}</li>`;
      taskList.innerHTML = `<li class="empty-state">${escapeHtml(error.message)}</li>`;
    }
  }

  if (taskList) {
    loadTasks();
  }
})();
