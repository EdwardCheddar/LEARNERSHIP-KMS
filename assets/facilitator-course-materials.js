(() => {
  const apiUrl = "http://localhost:9090/api/course-materials";
  const form = document.getElementById("courseMaterialForm");
  const list = document.getElementById("courseMaterialList");
  const error = document.getElementById("courseMaterialError");
  const success = document.getElementById("courseMaterialSuccess");
  const courseSelect = form.elements.courseName;

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;",
    })[character]);
  }

  list.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-download-material]");
    if (!button) return;
    try {
      await window.kmsDownloadFile(
        `${apiUrl}/${encodeURIComponent(button.dataset.downloadMaterial)}/download`,
        button.dataset.fileName
      );
    } catch (downloadError) {
      error.textContent = downloadError instanceof Error
        ? downloadError.message
        : "Could not download this course material.";
    }
  });

  function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
  }

  async function fetchApi(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === "AbortError") {
        throw new Error("The KMS backend did not respond within 10 seconds.");
      }
      throw requestError;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function loadMaterials() {
    list.innerHTML = '<p class="empty">Loading course materials…</p>';
    const [facilitatorResponse, materialsResponse] = await Promise.all([
      fetchApi("http://localhost:9090/api/facilitators/me"),
      fetchApi(apiUrl),
    ]);
    if (!facilitatorResponse.ok || !materialsResponse.ok) {
      throw new Error("Could not load facilitator courses and course materials.");
    }
    const [facilitator, materials] = await Promise.all([
      facilitatorResponse.json(),
      materialsResponse.json(),
    ]);
    const assignedCourses = Array.isArray(facilitator.assignedCourses)
      ? facilitator.assignedCourses.filter((course) => typeof course === "string" && course.trim())
      : [];
    if (courseSelect) {
    courseSelect.innerHTML = assignedCourses.length
      ? assignedCourses.map((course) => `<option value="${escapeHtml(course)}">${escapeHtml(course)}</option>`).join("")
      : '<option value="">No courses assigned</option>';
    courseSelect.disabled = assignedCourses.length === 0;
    }
    if (!Array.isArray(materials)) throw new Error("The KMS returned an invalid course-material list.");
    list.innerHTML = materials.length
      ? `<ul class="learner-record-list">${materials.map((material) => `
          <li>
            <div>
              <strong>${escapeHtml(material.title)}</strong>
              <small>${escapeHtml(material.fileName)} · ${(material.size / (1024 * 1024)).toFixed(2)} MB · Uploaded ${formatDate(material.uploadedAt)}</small>
            </div>
            <button class="button" type="button" data-download-material="${escapeHtml(material.id)}" data-file-name="${escapeHtml(material.fileName)}">Download</button>
          </li>
        `).join("")}</ul>`
      : '<p class="empty">No course materials have been uploaded yet.</p>';
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    success.textContent = "";
    const formData = new FormData(form);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      error.textContent = "Choose a course material file to upload.";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      error.textContent = "The file must be 25 MB or smaller.";
      return;
    }

    try {
      const response = await fetchApi(apiUrl, { method: "POST", body: formData });
      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "The KMS could not upload this course material.");
      }
      form.reset();
      await loadMaterials();
      success.textContent = "Course material uploaded and is now available to learners.";
    } catch (uploadError) {
      error.textContent = uploadError instanceof Error
        ? uploadError.message
        : "Could not upload this course material.";
    }
  });

  loadMaterials().catch((loadError) => {
    list.innerHTML = '<p class="empty">Course materials could not be loaded.</p>';
    error.textContent = loadError instanceof Error
      ? `${loadError.message} Make sure the backend is running.`
      : "Could not load course materials. Make sure the backend is running.";
  });
})();
