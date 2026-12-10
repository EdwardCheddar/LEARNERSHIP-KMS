(() => {
  const learnersUrl = "/api/approved-learners";
  const cohortsUrl = "/api/cohorts";
  const learnerRows = document.getElementById("approvedLearnerRows");
  const cohortRows = document.getElementById("cohortRows");
  const error = document.getElementById("cohortListError");
  const empty = document.getElementById("cohortListEmpty");

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;"
    })[character]);
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
  }

  async function loadCohorts() {
    error.textContent = "";
    try {
      const [learnerResponse, cohortResponse] = await Promise.all([
        window.kmsAuthenticatedFetch(learnersUrl, { headers: { Accept: "application/json" } }),
        window.kmsAuthenticatedFetch(cohortsUrl, { headers: { Accept: "application/json" } })
      ]);
      if (!learnerResponse.ok || !cohortResponse.ok) {
        throw new Error("Could not load approved learners and cohort records.");
      }

      const [allLearners, cohorts] = await Promise.all([learnerResponse.json(), cohortResponse.json()]);
      if (!Array.isArray(allLearners) || !Array.isArray(cohorts)) {
        throw new Error("The backend returned an invalid learner or cohort list.");
      }

      const approved = allLearners.filter(learner => learner.status === "Approved");
      const learnersById = new Map(approved.map(learner => [Number(learner.id), learner]));
      const cohortByLearner = new Map();
      for (const cohort of cohorts) {
        for (const learnerId of cohort.learnerIds || []) {
          cohortByLearner.set(Number(learnerId), cohort.name);
        }
      }

      learnerRows.innerHTML = approved.length
        ? approved.map(learner => {
          const cohortName = cohortByLearner.get(Number(learner.id));
          return `<tr>
            <td>${escapeHtml(learner.fullName)}<small class="cohort-secondary">${escapeHtml(learner.email)}</small></td>
            <td>${escapeHtml(learner.city || "—")}</td>
            <td>${escapeHtml(learner.learnershipProgram || "—")}</td>
            <td>${cohortName ? "Enrolled" : "Not enrolled"}</td>
            <td>${escapeHtml(cohortName || "—")}</td>
          </tr>`;
        }).join("")
        : '<tr><td colspan="5">There are no approved learners yet.</td></tr>';

      cohortRows.innerHTML = cohorts.map(cohort => {
        const members = (cohort.learnerIds || [])
          .map(id => learnersById.get(Number(id)))
          .filter(Boolean);
        return `<tr>
          <td>${escapeHtml(cohort.name)}</td>
          <td>${members.length ? members.map(learner => escapeHtml(learner.fullName)).join(", ") : "No active learners"}</td>
          <td>${formatDate(cohort.createdAt)}</td>
        </tr>`;
      }).join("");
      empty.hidden = cohorts.length > 0;
      if (!cohorts.length) cohortRows.innerHTML = "";
    } catch (loadError) {
      learnerRows.innerHTML = '<tr><td colspan="5">Approved learners could not be loaded.</td></tr>';
      cohortRows.innerHTML = "";
      error.textContent = loadError instanceof Error
        ? `${loadError.message} Make sure the backend is running.`
        : "Could not load cohort data.";
    }
  }

  loadCohorts();
})();
