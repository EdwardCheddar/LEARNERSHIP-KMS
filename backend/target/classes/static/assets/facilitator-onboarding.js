(() => {
  const apiUrl = "/api/facilitators";
  const form = document.getElementById("facilitatorForm");
  const list = document.getElementById("facilitatorList");
  const error = document.getElementById("facilitatorFormError");
  const success = document.getElementById("facilitatorFormSuccess");

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function renderFacilitators(facilitators) {
    list.innerHTML = facilitators.length
      ? facilitators.map(facilitator => `
          <article class="facilitator-card">
            <div><strong>${escapeHtml(facilitator.fullName)}</strong><span>${escapeHtml(facilitator.email)}</span></div>
            <div><span class="facilitator-course-label">Assigned courses</span><strong>${facilitator.assignedCourses.map(escapeHtml).join(", ")}</strong></div>
          </article>
        `).join("")
      : '<p class="empty-state">No facilitators have been onboarded yet.</p>';
  }

  async function loadFacilitators() {
    const response = await window.kmsAuthenticatedFetch(apiUrl, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Could not load facilitators.");
    renderFacilitators(await response.json());
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    error.textContent = "";
    success.textContent = "";

    const formData = new FormData(form);
    const assignedCourses = formData.getAll("assignedCourses");
    if (assignedCourses.length === 0) {
      error.textContent = "Assign at least one course to the facilitator.";
      return;
    }

    const payload = {
      fullName: formData.get("fullName").trim(),
      email: formData.get("email").trim(),
      password: formData.get("password"),
      role: "Facilitator",
      assignedCourses
    };

    try {
      const response = await window.kmsAuthenticatedFetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.detail || "Could not onboard facilitator.");
      }
      form.reset();
      success.textContent = "Facilitator onboarded and assigned to the selected courses.";
      await loadFacilitators();
    } catch (requestError) {
      error.textContent = requestError instanceof Error ? requestError.message : "Could not onboard facilitator.";
    }
  });

  loadFacilitators().catch(loadError => {
    list.innerHTML = `<p class="error">${escapeHtml(loadError.message)}</p>`;
  });
})();
