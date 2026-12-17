(() => {
  const learnersUrl = "/api/learners";
  const facilitatorUrl = "/api/facilitators/me";
  const queue = document.getElementById("submissionQueue");
  const count = document.getElementById("submissionCount");
  const error = document.getElementById("submissionError");
  const courseSelect = document.getElementById("submissionCourse");
  let submissions = [];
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
    return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  function gradeLabel(status) {
    if (status === "Approved") return "Competent";
    if (status === "Changes requested") return "Not yet competent";
    return status;
  }

  function renderQueue() {
    const courseSubmissions = submissions.filter((submission) =>
      submission.learner.learnershipProgram?.trim().toLowerCase() === selectedCourse.trim().toLowerCase()
    );
    count.textContent = `${courseSubmissions.filter((submission) => submission.portfolio.status === "Submitted").length} awaiting review`;

    if (!courseSubmissions.length) {
      queue.innerHTML = '<p class="empty">No submissions are available for this course.</p>';
      return;
    }

    queue.innerHTML = `<ul class="submission-list">${courseSubmissions.map(({ storageKey, portfolio, learner, evidence }) => `
      <li class="submission-item">
        <div class="submission-heading">
          <div>
            <span class="status">${escapeHtml(learner.learnershipProgram)}</span>
            <h2>${escapeHtml(learner.fullName || learner.email)}</h2>
            <small>${escapeHtml(learner.email)} · Submitted ${formatDate(portfolio.submittedAt)}</small>
          </div>
          <span class="pill ${portfolio.status === "Submitted" ? "pending" : portfolio.status === "Competent" || portfolio.status === "Approved" ? "approved" : "declined"}">${escapeHtml(gradeLabel(portfolio.status))}</span>
        </div>
        <h3>Submitted evidence (${evidence.length})</h3>
        ${evidence.length ? `<ul class="submission-evidence">${evidence.map((entry) => `
          <li>
            <div><strong>${escapeHtml(entry.title)}</strong><small>${escapeHtml(entry.category)} · ${escapeHtml(entry.fileName)} · Added ${formatDate(entry.createdAt)}</small><p>${escapeHtml(entry.notes)}</p></div>
            <button class="text-action" type="button" data-download-evidence="${escapeHtml(entry.id)}">Download</button>
          </li>
        `).join("")}</ul>` : '<p class="empty">The submitted portfolio has no available evidence items.</p>'}
        ${portfolio.review ? `<div class="learner-status-note"><strong>Assessed ${formatDate(portfolio.review.reviewedAt)} · ${escapeHtml(gradeLabel(portfolio.review.status))}</strong><p>${escapeHtml(portfolio.review.feedback || "No additional feedback.")}</p></div>` : ""}
        ${portfolio.status === "Submitted" ? `
          <form class="submission-review-form" data-storage-key="${encodeURIComponent(storageKey)}">
            <label>Assessment grade<select name="status" required><option value="">Choose a grade</option><option value="Competent">Competent</option><option value="Not yet competent">Not yet competent</option></select></label>
            <label>Feedback<textarea name="feedback" rows="3" maxlength="1500" required placeholder="Tell the learner what is complete or what needs attention."></textarea></label>
            <button class="button" type="submit">Save review</button>
          </form>
        ` : ""}
      </li>
    `).join("")}</ul>`;
  }

  async function loadQueue() {
    try {
      const [learnerResponse, facilitatorResponse] = await Promise.all([
        window.kmsAuthenticatedFetch(learnersUrl, { headers: { Accept: "application/json" } }),
        window.kmsAuthenticatedFetch(facilitatorUrl, { headers: { Accept: "application/json" } }),
      ]);
      if (!learnerResponse.ok || !facilitatorResponse.ok) throw new Error("Could not load facilitator courses and learner records.");
      const [learners, facilitator] = await Promise.all([learnerResponse.json(), facilitatorResponse.json()]);
      const assignedCourses = Array.isArray(facilitator.assignedCourses) ? facilitator.assignedCourses : [];
      if (!assignedCourses.length) {
        courseSelect.innerHTML = '<option value="">No courses assigned</option>';
        error.textContent = "No courses are assigned to this facilitator.";
        count.textContent = "0 awaiting review";
        queue.innerHTML = "";
        return;
      }

      const learnerByEmail = new Map(learners
        .filter((learner) => learner.email)
        .map((learner) => [learner.email.trim().toLowerCase(), learner]));
      const assignedCourseNames = assignedCourses.map((course) => course.trim().toLowerCase());
      submissions = window.kmsLearnerSubmissionStore.listStoredStates().flatMap((record) => {
        if (record.portfolio.status !== "Submitted" && !record.portfolio.review) return [];
        const learner = learnerByEmail.get(record.learnerEmail);
        if (!learner || !assignedCourseNames.includes(String(learner.learnershipProgram || "").trim().toLowerCase())) return [];
        const evidence = record.portfolio.evidenceIds
          .map((id) => record.state.evidence.find((entry) => entry.id === id))
          .filter(Boolean);
        return [{ storageKey: record.key, portfolio: record.portfolio, learner, evidence }];
      });

      courseSelect.innerHTML = assignedCourses.map((course) => `<option value="${escapeHtml(course)}">${escapeHtml(course)}</option>`).join("");
      courseSelect.disabled = assignedCourses.length < 2;
      selectedCourse = assignedCourses[0];
      renderQueue();
    } catch (loadError) {
      error.textContent = loadError instanceof Error ? loadError.message : "Could not load submissions.";
      count.textContent = "Unavailable";
      queue.innerHTML = '<p class="empty">The submission queue could not be loaded.</p>';
    }
  }

  function openEvidenceFile(id) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("kmsLearnerEvidence", 1);
      request.onerror = () => reject(new Error("Could not open learner evidence storage."));
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("files")) {
          database.close();
          reject(new Error("No stored evidence files were found."));
          return;
        }
        const transaction = database.transaction("files", "readonly");
        const fileRequest = transaction.objectStore("files").get(id);
        fileRequest.onsuccess = () => resolve({ database, record: fileRequest.result });
        fileRequest.onerror = () => {
          database.close();
          reject(new Error("Could not read the selected evidence file."));
        };
      };
    }).then(({ database, record }) => {
      database.close();
      if (!record?.file) throw new Error("The evidence file is missing from this browser.");
      const url = URL.createObjectURL(record.file);
      const link = document.createElement("a");
      link.href = url;
      link.download = record.file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  queue.addEventListener("submit", (event) => {
    const form = event.target.closest(".submission-review-form");
    if (!form) return;
    event.preventDefault();
    try {
      const storageKey = decodeURIComponent(form.dataset.storageKey);
      const state = JSON.parse(localStorage.getItem(storageKey));
      if (!state?.portfolio || state.portfolio.status !== "Submitted") throw new Error("This submission has already been reviewed.");
      const formData = new FormData(form);
      const status = String(formData.get("status"));
      const feedback = String(formData.get("feedback")).trim();
      if (status !== "Competent" && status !== "Not yet competent") throw new Error("Choose Competent or Not yet competent.");
      if (!feedback) throw new Error("Enter feedback for the learner.");
      state.portfolio.status = status;
      state.portfolio.review = {
        status,
        feedback,
        reviewedAt: new Date().toISOString(),
        reviewerEmail: sessionStorage.getItem("kmsDemoEmail") || "",
      };
      localStorage.setItem(storageKey, JSON.stringify(state));
      error.textContent = "";
      loadQueue();
    } catch (reviewError) {
      error.textContent = reviewError instanceof Error ? reviewError.message : "Could not save this review.";
    }
  });

  queue.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-download-evidence]");
    if (!button) return;
    try {
      await openEvidenceFile(button.dataset.downloadEvidence);
    } catch (fileError) {
      error.textContent = fileError instanceof Error ? fileError.message : "Could not download evidence.";
    }
  });

  courseSelect.addEventListener("change", () => {
    selectedCourse = courseSelect.value;
    renderQueue();
  });

  loadQueue();
})();