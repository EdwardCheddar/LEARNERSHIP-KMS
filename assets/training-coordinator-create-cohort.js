(() => {
  const learnersUrl = "/api/approved-learners";
  const cohortsUrl = "/api/cohorts";
  const form = document.getElementById("createCohortForm");
  const cityFilter = document.getElementById("cityFilter");
  const rows = document.getElementById("cohortCandidateRows");
  const error = document.getElementById("createCohortError");
  const selectionCount = document.getElementById("selectedLearnerCount");
  let approvedLearners = [];
  let assignedLearnerIds = new Set();
  let selectedLearnerIds = new Set();

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;"
    })[character]);
  }

  function renderCityFilter() {
    const knownCities = window.KMS_LEARNER_CITIES;
    if (!Array.isArray(knownCities)) {
      throw new Error("The learner city list could not be loaded.");
    }
    const citiesByNormalizedName = new Map(knownCities.map(city => [city.toLowerCase(), city]));
    approvedLearners.forEach(learner => {
      const city = String(learner.city || "").trim();
      const normalizedCity = city.toLowerCase();
      if (city && !citiesByNormalizedName.has(normalizedCity)) {
        citiesByNormalizedName.set(normalizedCity, city);
      }
    });
    const cities = [...citiesByNormalizedName.values()]
      .sort((left, right) => left.localeCompare(right));
    cityFilter.innerHTML = '<option value="all">All cities</option>'
      + cities.map(city => `<option value="${escapeHtml(city)}">${escapeHtml(city)}</option>`).join("");
  }

  function updateSelectionCount() {
    const count = selectedLearnerIds.size;
    selectionCount.textContent = `${count} ${count === 1 ? "learner" : "learners"} selected`;
  }

  function renderLearners() {
    const selectedCity = cityFilter.value;
    const filtered = approvedLearners.filter(learner => {
      return selectedCity === "all"
        || String(learner.city || "").trim().toLowerCase() === selectedCity.toLowerCase();
    });

    rows.innerHTML = filtered.length
      ? filtered.map(learner => {
        const learnerId = Number(learner.id);
        const assigned = assignedLearnerIds.has(learnerId);
        const checked = selectedLearnerIds.has(learnerId);
        return `<tr>
          <td><input class="cohort-learner-checkbox" type="checkbox" value="${learnerId}" aria-label="Select ${escapeHtml(learner.fullName)}" ${checked ? "checked" : ""} ${assigned ? "disabled" : ""}></td>
          <td>${escapeHtml(learner.fullName)}<small class="cohort-secondary">${escapeHtml(learner.email)}</small></td>
          <td>${escapeHtml(learner.city || "—")}</td>
          <td>${escapeHtml(learner.learnershipProgram || "—")}</td>
          <td>${assigned ? "Already enrolled" : "Available"}</td>
        </tr>`;
      }).join("")
      : '<tr><td colspan="5">No approved learners found for this city.</td></tr>';

    rows.querySelectorAll(".cohort-learner-checkbox").forEach(checkbox => {
      checkbox.addEventListener("change", () => {
        const learnerId = Number(checkbox.value);
        if (checkbox.checked) selectedLearnerIds.add(learnerId);
        else selectedLearnerIds.delete(learnerId);
        updateSelectionCount();
      });
    });
  }

  async function loadCandidates() {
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

      approvedLearners = allLearners.filter(learner => learner.status === "Approved");
      assignedLearnerIds = new Set(cohorts.flatMap(cohort => cohort.learnerIds || []).map(Number));
      renderCityFilter();
      renderLearners();
      updateSelectionCount();
    } catch (loadError) {
      rows.innerHTML = '<tr><td colspan="5">Approved learners could not be loaded.</td></tr>';
      error.textContent = loadError instanceof Error
        ? `${loadError.message} Make sure the backend is running.`
        : "Could not load approved learners.";
      form.querySelector('button[type="submit"]').disabled = true;
    }
  }

  cityFilter.addEventListener("change", renderLearners);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    error.textContent = "";
    if (selectedLearnerIds.size === 0) {
      error.textContent = "Select at least one approved learner.";
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      const response = await window.kmsAuthenticatedFetch(cohortsUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: document.getElementById("cohortName").value.trim(),
          learnerIds: [...selectedLearnerIds]
        })
      });
      if (!response.ok) {
        const responseBody = await response.json().catch(() => null);
        throw new Error(responseBody?.detail || responseBody?.message || "Could not create this cohort.");
      }
      window.location.href = "training-coordinator-cohorts.html";
    } catch (saveError) {
      error.textContent = saveError instanceof Error ? saveError.message : "Could not create this cohort.";
      submitButton.disabled = false;
    }
  });

  loadCandidates();
})();
