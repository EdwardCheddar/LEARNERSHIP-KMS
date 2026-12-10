(() => {
  const statePrefix = "kmsLearnerTaskData:";
  const legacyStateKey = "kmsLearnerTaskData";
  const learnersUrl = "/api/learners";
  const facilitatorUrl = "/api/facilitators/me";
  const queue = document.getElementById("supportQueue");
  const summary = document.getElementById("supportSummary");
  const error = document.getElementById("supportError");
  const courseSelect = document.getElementById("supportCourse");
  let supportCases = [];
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

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
  }

  function storedLearnerStates() {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(statePrefix));
    if (localStorage.getItem(legacyStateKey)) keys.push(legacyStateKey);

    const states = keys.map((storageKey) => {
      try {
        const state = JSON.parse(localStorage.getItem(storageKey));
        if (!state || !Array.isArray(state.supportRequests)) return null;
        const decodedKeyEmail = storageKey.startsWith(statePrefix)
          ? decodeURIComponent(storageKey.slice(statePrefix.length))
          : "";
        const learnerEmail = String(state.learnerEmail || state.profile?.email || decodedKeyEmail).trim().toLowerCase();
        if (!learnerEmail) return null;
        return { storageKey, state, learnerEmail };
      } catch (parseError) {
        return null;
      }
    }).filter(Boolean);

    const accountEmails = new Set(states
      .filter((record) => record.storageKey !== legacyStateKey)
      .map((record) => record.learnerEmail));
    return states.filter((record) => !(record.storageKey === legacyStateKey && accountEmails.has(record.learnerEmail)));
  }

  function renderQueue() {
    const visibleCases = supportCases.filter((supportCase) =>
      String(supportCase.learner.learnershipProgram || "").trim().toLowerCase() === selectedCourse.trim().toLowerCase()
    );
    const openCount = visibleCases.filter(({ request }) => request.status !== "Resolved").length;
    summary.textContent = `${openCount} open · ${visibleCases.length} total`;

    if (!visibleCases.length) {
      queue.innerHTML = '<p class="empty">No support requests have been saved for this course.</p>';
      return;
    }

    queue.innerHTML = `<ul class="support-case-list">${visibleCases.map(({ storageKey, request, requestIndex, learner }) => `
      <li class="support-case">
        <div class="support-case-heading">
          <div>
            <span class="status">${escapeHtml(learner.learnershipProgram)}</span>
            <h2>${escapeHtml(learner.fullName || learner.email)}</h2>
            <small>${escapeHtml(learner.email)} · ${escapeHtml(request.topic)} · Requested ${formatDate(request.createdAt)}</small>
          </div>
          <span class="pill ${request.status === "Resolved" ? "approved" : "pending"}">${escapeHtml(request.status || "Open")}</span>
        </div>
        <p class="support-request-message">${escapeHtml(request.message)}</p>
        ${request.plan ? `<div class="support-plan-response"><strong>Current plan</strong><p>${escapeHtml(request.plan.intervention)}</p><small>${escapeHtml(request.plan.status)}${request.plan.followUpDate ? ` · Follow-up ${formatDate(`${request.plan.followUpDate}T00:00:00`)}` : ""}</small><p>${escapeHtml(request.plan.response)}</p></div>` : ""}
        <form class="support-plan-form" data-storage-key="${encodeURIComponent(storageKey)}" data-request-index="${requestIndex}">
          <label>Plan status<select name="status" required><option value="Open" ${request.status === "Open" || !request.status ? "selected" : ""}>Open</option><option value="In progress" ${request.status === "In progress" ? "selected" : ""}>In progress</option><option value="Resolved" ${request.status === "Resolved" ? "selected" : ""}>Resolved</option></select></label>
          <label>Intervention or action<textarea name="intervention" rows="3" maxlength="1500" required placeholder="Record the support action, referral or accommodation.">${escapeHtml(request.plan?.intervention || "")}</textarea></label>
          <label>Follow-up date<input name="followUpDate" type="date" value="${escapeHtml(request.plan?.followUpDate || "")}"></label>
          <label>Update for learner<textarea name="response" rows="3" maxlength="1500" required placeholder="Write what the learner should know or do next.">${escapeHtml(request.plan?.response || "")}</textarea></label>
          <button class="button" type="submit">Save support plan</button>
        </form>
      </li>
    `).join("")}</ul>`;
  }

  async function loadSupportCases() {
    try {
      const [learnerResponse, facilitatorResponse] = await Promise.all([
        window.kmsAuthenticatedFetch(learnersUrl, { headers: { Accept: "application/json" } }),
        window.kmsAuthenticatedFetch(facilitatorUrl, { headers: { Accept: "application/json" } }),
      ]);
      if (!learnerResponse.ok || !facilitatorResponse.ok) throw new Error("Could not load assigned courses and learner records.");
      const [learners, facilitator] = await Promise.all([learnerResponse.json(), facilitatorResponse.json()]);
      const assignedCourses = Array.isArray(facilitator.assignedCourses) ? facilitator.assignedCourses : [];
      if (!assignedCourses.length) {
        courseSelect.innerHTML = '<option value="">No courses assigned</option>';
        error.textContent = "No courses are assigned to this facilitator.";
        summary.textContent = "0 open · 0 total";
        queue.innerHTML = "";
        return;
      }

      const learnerByEmail = new Map(learners
        .filter((learner) => learner.email)
        .map((learner) => [learner.email.trim().toLowerCase(), learner]));
      const assignedCourseNames = assignedCourses.map((course) => course.trim().toLowerCase());
      supportCases = storedLearnerStates().flatMap(({ storageKey, state, learnerEmail }) => {
        const learner = learnerByEmail.get(learnerEmail);
        if (!learner || !assignedCourseNames.includes(String(learner.learnershipProgram || "").trim().toLowerCase())) return [];
        return state.supportRequests.map((request, requestIndex) => ({ storageKey, request, requestIndex, learner }));
      });

      courseSelect.innerHTML = assignedCourses.map((course) => `<option value="${escapeHtml(course)}">${escapeHtml(course)}</option>`).join("");
      courseSelect.disabled = assignedCourses.length < 2;
      selectedCourse = assignedCourses[0];
      renderQueue();
    } catch (loadError) {
      error.textContent = loadError instanceof Error ? loadError.message : "Could not load support requests.";
      summary.textContent = "Unavailable";
      queue.innerHTML = '<p class="empty">Support requests could not be loaded.</p>';
    }
  }

  queue.addEventListener("submit", (event) => {
    const form = event.target.closest(".support-plan-form");
    if (!form) return;
    event.preventDefault();
    try {
      const storageKey = decodeURIComponent(form.dataset.storageKey);
      const requestIndex = Number(form.dataset.requestIndex);
      const state = JSON.parse(localStorage.getItem(storageKey));
      const request = state?.supportRequests?.[requestIndex];
      if (!request) throw new Error("This support request is no longer available.");
      const formData = new FormData(form);
      const intervention = String(formData.get("intervention")).trim();
      const response = String(formData.get("response")).trim();
      if (!intervention || !response) throw new Error("Record an intervention and an update for the learner.");
      request.status = String(formData.get("status"));
      request.plan = {
        status: request.status,
        intervention,
        followUpDate: String(formData.get("followUpDate") || ""),
        response,
        updatedAt: new Date().toISOString(),
        facilitatorEmail: sessionStorage.getItem("kmsDemoEmail") || "",
      };
      localStorage.setItem(storageKey, JSON.stringify(state));
      error.textContent = "";
      loadSupportCases();
    } catch (saveError) {
      error.textContent = saveError instanceof Error ? saveError.message : "Could not save this support plan.";
    }
  });

  courseSelect.addEventListener("change", () => {
    selectedCourse = courseSelect.value;
    renderQueue();
  });

  loadSupportCases();
})();