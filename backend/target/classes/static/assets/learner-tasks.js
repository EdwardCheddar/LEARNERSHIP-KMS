(() => {
  const legacyStateKey = "kmsLearnerTaskData";
  const stateKeyPrefix = "kmsLearnerTaskData:";
  const apiUrl = "/api/learners";
  const courseMaterialsUrl = "/api/course-materials";
  const taskContent = document.getElementById("taskContent");
  const taskTitle = document.getElementById("taskTitle");
  const taskDescription = document.getElementById("taskDescription");
  const taskError = document.getElementById("taskError");
  const taskSuccess = document.getElementById("taskSuccess");

  function currentLearnerEmail() {
    return (sessionStorage.getItem("kmsDemoEmail") || "").trim().toLowerCase();
  }

  function currentStateKey() {
    const email = currentLearnerEmail();
    return email ? `${stateKeyPrefix}${encodeURIComponent(email)}` : legacyStateKey;
  }

  const taskDefinitions = {
    materials: {
      title: "Course material",
      description: "Download course resources uploaded by your facilitator.",
      render: renderCourseMaterials,
    },
    evidence: {
      title: "Workplace evidence",
      description: "Add a document or image with notes about the skill it demonstrates.",
      render: renderEvidence,
    },
    feedback: {
      title: "Facilitator feedback",
      description: "Review feedback and next steps recorded for your submissions.",
      render: renderFeedback,
    },
    portfolio: {
      title: "Assessment portfolio",
      description: "Select your workplace evidence and submit it to the facilitator for assessment.",
      render: renderPortfolio,
    },
    outcomes: {
      title: "Assessment outcomes",
      render: renderOutcomes,
    },
    sessions: {
      title: "Scheduled sessions",
      description: "View upcoming sessions and record whether you plan to attend.",
      render: renderSessions,
    },
    profile: {
      title: "Personal profile",
      render: renderProfile,
    },
    support: {
      title: "Learner support",
      render: renderSupport,
    },
  };

  const requestedTask = new URLSearchParams(window.location.search).get("task");
  const activeTask = taskDefinitions[requestedTask] ? requestedTask : "evidence";
  const task = taskDefinitions[activeTask];
  taskTitle.textContent = task.title;
  taskDescription.textContent = task.description || "";
  taskDescription.hidden = !task.description;

  function defaultState() {
    return {
      evidence: [],
      portfolio: { status: "Not submitted", submittedAt: null, evidenceIds: [] },
      sessionResponses: {},
      profile: {},
      supportRequests: [],
    };
  }

  function loadState() {
    const stateKey = currentStateKey();
    let stored = localStorage.getItem(stateKey);
    if (!stored && stateKey !== legacyStateKey) {
      stored = localStorage.getItem(legacyStateKey);
      if (stored) {
        const legacyState = JSON.parse(stored);
        legacyState.learnerEmail ||= currentLearnerEmail();
        if (legacyState.portfolio && !legacyState.portfolio.learnerEmail) {
          legacyState.portfolio.learnerEmail = legacyState.learnerEmail;
        }
        stored = JSON.stringify(legacyState);
        localStorage.setItem(stateKey, stored);
      }
    }
    if (!stored) return defaultState();

    const state = JSON.parse(stored);
    if (!state || typeof state !== "object" || !Array.isArray(state.evidence)
      || !Array.isArray(state.supportRequests)) {
      throw new Error("Saved learner task data is invalid. Clear this site's browser data and try again.");
    }
    return { ...defaultState(), ...state };
  }

  function saveState(state) {
    const email = currentLearnerEmail();
    if (email) state.learnerEmail = email;
    localStorage.setItem(currentStateKey(), JSON.stringify(state));
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;",
    })[character]);
  }

  function showError(message) {
    taskError.textContent = message;
    taskSuccess.textContent = "";
  }

  function showSuccess(message) {
    taskError.textContent = "";
    taskSuccess.textContent = message;
  }

  function setDateOffset(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date;
  }

  function formatDate(date) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
  }

  async function fetchCourseMaterials() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      return await window.kmsAuthenticatedFetch(courseMaterialsUrl, { signal: controller.signal });
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === "AbortError") {
        throw new Error("The KMS backend did not respond within 10 seconds.");
      }
      throw requestError;
    } finally {
      clearTimeout(timeout);
    }
  }

  function renderCourseMaterials() {
    return `
      <p class="learner-material-note">Course resources uploaded by your facilitator will appear here.</p>
      <div id="learnerCourseMaterialList" aria-live="polite"><p class="empty">Loading course materials…</p></div>
    `;
  }

  async function loadCourseMaterials() {
    const list = document.getElementById("learnerCourseMaterialList");
    if (!list) return;

    try {
      const response = await fetchCourseMaterials();
      if (!response.ok) throw new Error("The KMS could not load course materials.");
      const materials = await response.json();
      if (!Array.isArray(materials)) throw new Error("The KMS returned an invalid course-material list.");
      list.innerHTML = materials.length
        ? `<ul class="learner-record-list">${materials.map((material) => `
            <li>
              <div>
                <strong>${escapeHtml(material.title)}</strong>
                <small>${escapeHtml(material.fileName)} · ${(material.size / (1024 * 1024)).toFixed(2)} MB · Uploaded ${formatDate(new Date(material.uploadedAt))}</small>
              </div>
              <button class="button" type="button" data-download-material="${escapeHtml(material.id)}" data-file-name="${escapeHtml(material.fileName)}">Download</button>
            </li>
          `).join("")}</ul>`
        : '<p class="empty">Your facilitator has not uploaded any course materials yet.</p>';
    } catch (error) {
      list.innerHTML = '<p class="empty">Course materials could not be loaded.</p>';
      showError(error instanceof Error
        ? `${error.message} Make sure the KMS backend is running.`
        : "Could not load course materials.");
    }
  }

  function renderEvidence(state) {
    return `
      <form id="evidenceForm" class="learner-form">
        <label>Evidence title<input name="title" maxlength="100" required placeholder="e.g. Customer service practical"></label>
        <label>Evidence type<select name="category" required>
          <option value="">Choose a type</option><option>Workplace task</option><option>Project</option><option>Knowledge assessment</option><option>Supervisor confirmation</option><option>Other</option>
        </select></label>
        <label>What does this demonstrate?<textarea name="notes" rows="4" maxlength="1000" required placeholder="Describe the activity and skills shown."></textarea></label>
        <label>Attach evidence (PDF or image, up to 10 MB)<input name="file" type="file" accept=".pdf,image/*" required></label>
        <button class="button" type="submit">Save evidence</button>
      </form>
      <h2 class="learner-subheading">Saved evidence (${state.evidence.length})</h2>
      ${state.evidence.length ? `<ul class="learner-record-list">${state.evidence.map((entry) => `
        <li><div><strong>${escapeHtml(entry.title)}</strong><small>${escapeHtml(entry.category)} · ${formatDate(new Date(entry.createdAt))} · ${escapeHtml(entry.fileName)}</small><p>${escapeHtml(entry.notes)}</p></div><button class="text-action" type="button" data-download="${escapeHtml(entry.id)}">Download</button></li>
      `).join("")}</ul>` : `<p class="empty">No evidence has been saved yet.</p>`}
    `;
  }

  function renderFeedback(state) {
    const review = state.portfolio.review;
    if (!review) {
      return `<div class="learner-empty-state"><h2>No facilitator feedback yet</h2><p>Feedback will appear here after a facilitator reviews your portfolio submission.</p><a class="button" href="?task=evidence">Add evidence</a></div>`;
    }
    const grade = review.status === "Approved" ? "Competent" : review.status === "Changes requested" ? "Not yet competent" : review.status;
    return `<div class="learner-outcome-card"><span class="status">Assessment result · ${escapeHtml(grade)}</span><strong>${escapeHtml(grade)}</strong><small>Assessed ${formatDate(new Date(review.reviewedAt))}</small><p>${escapeHtml(review.feedback || "No additional feedback was provided.")}</p></div><a class="button" href="?task=portfolio">View portfolio</a>`;
  }

  function renderPortfolio(state) {
    const availableEvidence = state.evidence;
    return `
      <div class="learner-status-note"><strong>Status:</strong> ${escapeHtml(state.portfolio.status)}${state.portfolio.submittedAt ? ` · Submitted ${formatDate(new Date(state.portfolio.submittedAt))}` : ""}</div>
      ${state.portfolio.status === "Submitted"
        ? `<p>Your portfolio is waiting for facilitator review.</p>`
        : state.portfolio.status === "Competent" || state.portfolio.status === "Approved"
          ? `<p>Your assessment is graded Competent. ${state.portfolio.review?.feedback ? escapeHtml(state.portfolio.review.feedback) : ""}</p>`
        : availableEvidence.length
          ? `${state.portfolio.status === "Not yet competent" || state.portfolio.status === "Changes requested" ? `<div class="learner-status-note"><strong>Not yet competent:</strong> ${escapeHtml(state.portfolio.review?.feedback || "Review the facilitator feedback and submit again.")}</div>` : ""}<form id="portfolioForm"><fieldset class="learner-fieldset"><legend>Select evidence to include</legend>${availableEvidence.map((entry) => `<label class="learner-check-option"><input type="checkbox" name="evidence" value="${escapeHtml(entry.id)}" ${state.portfolio.evidenceIds.includes(entry.id) ? "checked" : ""}><span><strong>${escapeHtml(entry.title)}</strong><small>${escapeHtml(entry.category)} · ${escapeHtml(entry.fileName)}</small></span></label>`).join("")}</fieldset><button class="button" type="submit">${state.portfolio.status === "Not yet competent" || state.portfolio.status === "Changes requested" ? "Resubmit portfolio" : "Submit portfolio for review"}</button></form>`
          : `<div class="learner-empty-state"><h2>Add evidence before submitting</h2><p>Your portfolio needs at least one evidence item.</p><a class="button" href="?task=evidence">Add evidence</a></div>`}
    `;
  }

  function renderOutcomes(state) {
    const portfolioStatus = state.portfolio.status === "Submitted"
      ? "Awaiting facilitator review"
      : state.portfolio.status === "Approved"
        ? "Competent"
      : state.portfolio.status === "Changes requested"
        ? "Not yet competent"
      : state.portfolio.status === "Competent" || state.portfolio.status === "Not yet competent"
        ? state.portfolio.status
        : "Not submitted";
    return `
      <div class="learner-outcome-card"><span class="status">Portfolio</span><strong>${portfolioStatus}</strong><small>${state.portfolio.submittedAt ? `Submitted ${formatDate(new Date(state.portfolio.submittedAt))} · ${state.portfolio.evidenceIds.length} evidence item(s)` : "Submit your portfolio when your evidence is ready."}</small></div>
      <div class="learner-outcome-card"><span class="status">Evidence</span><strong>${state.evidence.length} item(s) saved</strong><small>Evidence stored in this browser is available for your portfolio.</small></div>
      ${state.portfolio.review ? `<div class="learner-outcome-card"><span class="status">Assessment feedback</span><strong>${escapeHtml(state.portfolio.review.status === "Approved" ? "Competent" : state.portfolio.review.status === "Changes requested" ? "Not yet competent" : state.portfolio.review.status)}</strong><small>${escapeHtml(state.portfolio.review.feedback || "No additional feedback was provided.")}</small></div>` : ""}
    `;
  }

  function renderSessions(state) {
    const sessions = [
      { id: "workshop", title: "Learnership workshop", location: "Training room / online", days: 2 },
      { id: "check-in", title: "Learner progress check-in", location: "Facilitator meeting", days: 5 },
      { id: "practical", title: "Workplace practical session", location: "Placement site", days: 9 },
    ];
    return `<ul class="learner-record-list">${sessions.map((session) => {
      const attending = state.sessionResponses[session.id] === "attending";
      const declined = state.sessionResponses[session.id] === "not-attending";
      return `<li><div><strong>${session.title}</strong><small>${formatDate(setDateOffset(session.days))} · ${session.location}</small></div><button class="button session-response" type="button" data-session="${session.id}" data-response="${attending ? "not-attending" : "attending"}">${attending ? "Cancel RSVP" : declined ? "RSVP again" : "I’ll attend"}</button></li>`;
    }).join("")}</ul><p class="empty">Session dates are sample dates for this demo. RSVP selections are saved in this browser.</p>`;
  }

  function renderProfile(state) {
    const profile = state.profile;
    return `
      <form id="profileForm" class="learner-form">
        <label>Full name<input name="fullName" autocomplete="name" maxlength="120" required value="${escapeHtml(profile.fullName)}"></label>
        <label>Email address<input name="email" type="email" autocomplete="email" required value="${escapeHtml(profile.email)}"></label>
        <label>Phone number<input name="phoneNumber" type="tel" autocomplete="tel" value="${escapeHtml(profile.phoneNumber)}"></label>
        <label>Employer or host organisation<input name="employerName" autocomplete="organization" value="${escapeHtml(profile.employerName)}"></label>
        <label>Learnership program<select name="learnershipProgram"><option value="">Choose a program</option>${["Software Development", "Business Administration", "Project Management", "Data Analytics"].map((program) => `<option ${profile.learnershipProgram === program ? "selected" : ""}>${program}</option>`).join("")}</select></label>
        <button class="button" type="submit">Save profile</button>
      </form>
      <p class="empty">Profile changes are saved in this browser only; they do not update your submitted application.</p>
    `;
  }

  function renderSupport(state) {
    return `
      <form id="supportForm" class="learner-form">
        <label>Topic<select name="topic" required><option value="">Choose a topic</option><option>Course material</option><option>Workplace placement</option><option>Assessment or evidence</option><option>Attendance or sessions</option><option>Other</option></select></label>
        <label>How can we help?<textarea name="message" rows="5" maxlength="1500" required placeholder="Describe the support you need."></textarea></label>
        <button class="button" type="submit">Save support request</button>
      </form>
      <h2 class="learner-subheading">Your requests (${state.supportRequests.length})</h2>
      ${state.supportRequests.length ? `<ul class="learner-record-list">${state.supportRequests.map((request) => `
        <li><div><strong>${escapeHtml(request.topic)}</strong><small>${formatDate(new Date(request.createdAt))} · ${escapeHtml(request.status || "Open")}</small><p>${escapeHtml(request.message)}</p>
          ${request.plan ? `<div class="support-plan-response"><strong>Facilitator plan</strong><p>${escapeHtml(request.plan.intervention)}</p><small>Status: ${escapeHtml(request.plan.status)}${request.plan.followUpDate ? ` · Follow-up ${formatDate(new Date(`${request.plan.followUpDate}T00:00:00`))}` : ""}</small><p>${escapeHtml(request.plan.response)}</p></div>` : `<p class="empty">Waiting for facilitator follow-up.</p>`}
        </div><span class="pill">${escapeHtml(request.plan?.status || "Open")}</span></li>
      `).join("")}</ul>` : `<p class="empty">You haven’t saved a support request yet.</p>`}
      <p class="empty">Support requests and facilitator plans are saved in this browser.</p>
    `;
  }

  function render() {
    taskError.textContent = "";
    taskSuccess.textContent = "";
    taskContent.innerHTML = task.render(loadState());
  }

  function openEvidenceDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("This browser does not support local document storage."));
        return;
      }
      const request = indexedDB.open("kmsLearnerEvidence", 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("files")) {
          database.createObjectStore("files", { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("Could not open local evidence storage."));
    });
  }

  async function saveEvidenceFile(id, file) {
    const database = await openEvidenceDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("files", "readwrite");
      transaction.objectStore("files").put({ id, file });
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => { database.close(); reject(new Error("Could not save this evidence file.")); };
      transaction.onabort = () => { database.close(); reject(new Error("Evidence file storage was interrupted.")); };
    });
  }

  async function downloadEvidence(id) {
    const database = await openEvidenceDatabase();
    const record = await new Promise((resolve, reject) => {
      const request = database.transaction("files", "readonly").objectStore("files").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("Could not read the saved evidence file."));
    });
    database.close();
    if (!record?.file) throw new Error("The saved evidence file could not be found in this browser.");
    const url = URL.createObjectURL(record.file);
    const link = document.createElement("a");
    link.href = url;
    link.download = record.file.name;
    link.click();
    URL.revokeObjectURL(url);
  }

  taskContent.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    try {
      const state = loadState();
      if (form.id === "evidenceForm") {
        const formData = new FormData(form);
        const file = formData.get("file");
        if (!(file instanceof File) || file.size === 0) throw new Error("Choose a PDF or image to attach.");
        if (file.size > 10 * 1024 * 1024) throw new Error("The evidence file must be 10 MB or smaller.");
        if (!file.type.startsWith("image/") && file.type !== "application/pdf") throw new Error("Choose a PDF or image file.");
        const id = crypto.randomUUID();
        await saveEvidenceFile(id, file);
        state.evidence.unshift({
          id,
          learnerEmail: currentLearnerEmail() || state.profile.email || "",
          title: String(formData.get("title")).trim(),
          category: String(formData.get("category")),
          notes: String(formData.get("notes")).trim(),
          fileName: file.name,
          createdAt: new Date().toISOString(),
        });
        saveState(state);
        render();
        showSuccess("Evidence and its file were saved in this browser.");
      } else if (form.id === "portfolioForm") {
        const evidenceIds = new FormData(form).getAll("evidence");
        if (evidenceIds.length === 0) throw new Error("Select at least one evidence item for your portfolio.");
        const learnerEmail = currentLearnerEmail() || state.profile.email || "";
        state.learnerEmail = learnerEmail;
        state.portfolio = {
          status: "Submitted",
          submittedAt: new Date().toISOString(),
          evidenceIds,
          learnerEmail,
          review: null,
        };
        saveState(state);
        window.location.href = "learner-portfolio-confirmation.html";
      } else if (form.id === "profileForm") {
        state.profile = Object.fromEntries(new FormData(form).entries());
        saveState(state);
        showSuccess("Profile saved in this browser.");
      } else if (form.id === "supportForm") {
        const formData = new FormData(form);
        state.supportRequests.unshift({
          id: crypto.randomUUID(),
          learnerEmail: currentLearnerEmail() || state.profile.email || "",
          topic: String(formData.get("topic")),
          message: String(formData.get("message")).trim(),
          createdAt: new Date().toISOString(),
          status: "Open",
          plan: null,
        });
        saveState(state);
        render();
        showSuccess("Support request saved in this browser. It has not been sent to a support team.");
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : "Could not save this task.");
    }
  });

  taskContent.addEventListener("click", async (event) => {
    const downloadButton = event.target.closest("[data-download]");
    const materialButton = event.target.closest("[data-download-material]");
    const sessionButton = event.target.closest("[data-session]");
    try {
      if (downloadButton) {
        await downloadEvidence(downloadButton.dataset.download);
      } else if (materialButton) {
        await window.kmsDownloadFile(
          `${courseMaterialsUrl}/${encodeURIComponent(materialButton.dataset.downloadMaterial)}/download`,
          materialButton.dataset.fileName
        );
      } else if (sessionButton) {
        const state = loadState();
        state.sessionResponses[sessionButton.dataset.session] = sessionButton.dataset.response;
        saveState(state);
        render();
        showSuccess("Your session response was saved in this browser.");
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : "Could not complete this action.");
    }
  });

  try {
    render();
    if (activeTask === "materials") {
      loadCourseMaterials();
      return;
    }
    if (activeTask !== "profile") return;
    window.kmsAuthenticatedFetch(apiUrl)
      .then((response) => {
        if (!response.ok) throw new Error("Learner profile API is unavailable.");
        return response.json();
      })
      .then((learners) => {
        const state = loadState();
        if (Object.keys(state.profile).length || !Array.isArray(learners)) return;
        const email = sessionStorage.getItem("kmsDemoEmail");
        const learner = learners.find((entry) => entry.email?.toLowerCase() === email?.toLowerCase());
        if (!learner) return;
        state.profile = {
          fullName: learner.fullName ?? "",
          email: learner.email ?? "",
          phoneNumber: learner.phoneNumber ?? "",
          employerName: learner.employerName ?? "",
          learnershipProgram: learner.learnershipProgram ?? "",
        };
        saveState(state);
        if (activeTask === "profile") render();
      })
      .catch(() => {
        if (activeTask === "profile") {
          taskError.textContent = "Could not load a registered learner profile. You can still enter profile details manually.";
        }
      });
  } catch (error) {
    showError(error instanceof Error ? error.message : "Could not load learner tasks.");
  }
})();
