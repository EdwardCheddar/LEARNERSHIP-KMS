const API_URL = "/api/learners";
const learnerCitySelect = document.getElementById("city");
let selectedLearnerId = null;
let loadedLearners = new Map();
let learnerFilter = "all";
let learnerSearch = "";
let programFilter = "all";

if (learnerCitySelect) {
  const cities = window.KMS_LEARNER_CITIES;
  if (!Array.isArray(cities)) {
    throw new Error("The learner city list could not be loaded.");
  }
  learnerCitySelect.innerHTML = '<option value="">Select a city</option>'
    + cities.map(city => `<option value="${city}">${city}</option>`).join("");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" })[character]);
}

function showLearnerDetails(learner) {
  const detailsContainer = document.getElementById("learnerDetails");
  if (!detailsContainer) return;

  if (learner && learner.id) {
    selectedLearnerId = Number(learner.id);
  }

  const status = learner.status || "Pending";
  const details = [
    { label: "Full name", value: learner.fullName || "—" },
    { label: "Email", value: learner.email || "—" },
    { label: "ID number", value: learner.idNumber || "—" },
    { label: "Phone number", value: learner.phoneNumber || "—" },
    { label: "Date of birth", value: learner.dateOfBirth || "—" },
    { label: "Highest qualification", value: learner.highestQualification || "—" },
    { label: "City", value: learner.city || "—" },
    { label: "Employment status", value: learner.employmentStatus || "—" },
    { label: "Employer / host company", value: learner.employerName || "—" },
    { label: "Learnership program", value: learner.learnershipProgram || "—" },
    { label: "Emergency contact", value: learner.emergencyContactName || "—" },
    { label: "Emergency contact phone", value: learner.emergencyContactPhone || "—" },
    { label: "Residential address", value: learner.address || "—" },
    { label: "Current status", value: status }
  ];
  const documents = Array.isArray(learner.documents) ? learner.documents : [];

  detailsContainer.innerHTML = `
    <div class="detail-item" style="grid-column:1 / -1;">
      <span>Application status</span>
      <strong><span class="pill ${status.toLowerCase()}">${status}</span></strong>
    </div>
    ${details.filter(item => item.label !== "Current status").map(item => `
      <div class="detail-item">
        <span>${item.label}</span>
        <strong>${escapeHtml(item.value)}</strong>
      </div>
    `).join("")}
    <div class="detail-item learner-documents" style="grid-column:1 / -1;">
      <span>Supporting documents</span>
      ${documents.length
        ? `<ul>${documents.map(document => `
            <li>
              <span>${escapeHtml(document.type)} · ${escapeHtml(document.fileName)}</span>
              <button type="button" class="text-action" data-view-document="${encodeURIComponent(document.id)}" data-view-learner="${encodeURIComponent(learner.id)}" data-file-name="${escapeHtml(document.fileName)}">View document</button>
              <button type="button" class="text-action" data-download-learner="${encodeURIComponent(learner.id)}" data-download-document="${encodeURIComponent(document.id)}" data-file-name="${escapeHtml(document.fileName)}">Download document</button>
            </li>
          `).join("")}</ul>`
        : "<strong>No documents submitted</strong>"}
    </div>
  `;
}

const documentPreview = document.getElementById("documentPreview");
const documentPreviewFrame = document.getElementById("documentPreviewFrame");
const documentPreviewTitle = document.getElementById("documentPreviewTitle");
let documentPreviewUrl = null;

function clearDocumentPreview() {
  documentPreviewFrame.src = "about:blank";
  if (documentPreviewUrl) {
    URL.revokeObjectURL(documentPreviewUrl);
    documentPreviewUrl = null;
  }
}

documentPreview.addEventListener("close", clearDocumentPreview);

async function loadLearners() {
  const rows = document.getElementById("learnerRows");
  const emptyState = document.getElementById("emptyState");
  if (!rows) return;
  try {
    const response = await window.kmsAuthenticatedFetch(API_URL);
    if (!response.ok) throw new Error("Could not load learners. Start the backend on port 9090.");
    const learners = await response.json();
    loadedLearners = new Map(learners.map(learner => [Number(learner.id), learner]));
    renderLearnerRows(learners);

    const pendingCount = learners.filter(learner => (learner.status || "Pending") === "Pending").length;
    const approvedCount = learners.filter(learner => learner.status === "Approved").length;
    const declinedCount = learners.filter(learner => learner.status === "Declined").length;

    const pendingElement = document.getElementById("pendingCount");
    const approvedElement = document.getElementById("approvedCount");
    const declinedElement = document.getElementById("declinedCount");

    if (pendingElement) pendingElement.textContent = pendingCount;
    if (approvedElement) approvedElement.textContent = approvedCount;
    if (declinedElement) declinedElement.textContent = declinedCount;

    if (learners.length > 0) {
      const selected = learners.find(learner => Number(learner.id) === Number(selectedLearnerId)) || learners[0];
      selectedLearnerId = Number(selected.id);
      showLearnerDetails(selected);
      setSelectedLearnerRow(selected.id);
    } else {
      selectedLearnerId = null;
      document.getElementById("learnerDetails").textContent = "No learners found yet. Add the first learner above.";
    }
  } catch (error) { emptyState.textContent = error.message; emptyState.hidden = false; }
}

function setSelectedLearnerRow(selectedId) {
  document.querySelectorAll(".learner-row").forEach(row => {
    const isSelected = Number(row.dataset.id) === Number(selectedId);
    row.style.background = isSelected ? "rgba(14,138,125,0.05)" : "";
    row.style.boxShadow = isSelected ? "inset 0 0 0 1px rgba(14,138,125,0.2)" : "";
  });
}

function setDetailsVisibility(isVisible) {
  const detailsPanel = document.getElementById("learnerDetailsPanel");
  if (detailsPanel) detailsPanel.hidden = !isVisible;
}

function setAddLearnerFormOpen(isOpen) {
  const formPanel = document.getElementById("learnerFormPanel");
  const toggleButton = document.getElementById("addLearnerButton");
  if (!formPanel || !toggleButton) return;

  formPanel.hidden = !isOpen;
  toggleButton.setAttribute("aria-expanded", String(isOpen));
  toggleButton.textContent = isOpen ? "- Close learner form" : "+ Add learner";
}

async function responseErrorMessage(response, fallback) {
  try {
    const body = await response.json();
    return body.detail || body.message || fallback;
  } catch {
    return fallback;
  }
}

function showActionError(message) {
  const emptyState = document.getElementById("emptyState");
  emptyState.textContent = message;
  emptyState.hidden = false;
}

function renderLearnerRows(learners) {
  const rows = document.getElementById("learnerRows");
  const emptyState = document.getElementById("emptyState");
  const searchTerm = learnerSearch.trim().toLowerCase();
  const filteredLearners = learners.filter(learner => {
    const matchesStatus = learnerFilter === "all"
      || (learner.status || "Pending").toLowerCase() === learnerFilter;
    const matchesProgram = programFilter === "all"
      || learner.learnershipProgram === programFilter;
    const matchesName = !searchTerm
      || String(learner.fullName || "").toLowerCase().includes(searchTerm);
    return matchesStatus && matchesProgram && matchesName;
  });

  rows.innerHTML = filteredLearners.map(learner => {
    const status = learner.status || "Pending";
    const isPending = status === "Pending";
    return `
      <tr data-id="${learner.id}" class="learner-row">
        <td><strong>${escapeHtml(learner.fullName)}</strong></td>
        <td>${escapeHtml(learner.email)}</td>
        <td>${escapeHtml(learner.learnershipProgram)}</td>
        <td><span class="pill ${escapeHtml(status).toLowerCase()}">${escapeHtml(status)}</span></td>
        <td>
          <div class="row-actions">
            <button class="approve" data-id="${learner.id}" data-status="Approved" ${isPending ? "" : "disabled"}>Approve</button>
            <button class="decline" data-id="${learner.id}" data-status="Declined" ${isPending ? "" : "disabled"}>Decline</button>
            <button class="delete" data-id="${learner.id}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  emptyState.textContent = searchTerm && filteredLearners.length === 0
    ? `No learners found for "${escapeHtml(learnerSearch.trim())}".`
    : programFilter !== "all" && filteredLearners.length === 0
      ? `No learners found in ${escapeHtml(programFilter)}.`
    : learnerFilter === "approved"
    ? "No successful learners yet. Approved applications will appear here."
    : learnerFilter === "pending"
      ? "No applications are waiting for review."
      : learnerFilter === "declined"
        ? "No declined applications found."
        : "No learners found yet. Add the first learner above.";
  emptyState.hidden = filteredLearners.length > 0;
  document.getElementById("learnerCount").textContent = filteredLearners.length;
}

async function submitLearner(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.getElementById("formError");
  const success = document.getElementById("formSuccess");

  error.textContent = "";
  success.textContent = "";

  const payload = Object.fromEntries(new FormData(form));
  payload.status = "Pending";

  try {
    const response = await window.kmsAuthenticatedFetch(API_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    if (!response.ok) throw new Error("Could not submit learner application.");
    form.reset();
    success.textContent = "Application submitted and sent for admin approval.";
    setAddLearnerFormOpen(false);
    await loadLearners();
  } catch (requestError) { error.textContent = requestError.message; }
}

async function deleteLearner(id, button) {
  if (!confirm("Remove this learner from the directory?")) return;
  button.disabled = true;
  try {
    const response = await window.kmsAuthenticatedFetch(`${API_URL}/${id}`, { method: "DELETE" });
    if (!response.ok) {
      throw new Error(await responseErrorMessage(response, "Could not delete this learner."));
    }
    await loadLearners();
  } catch (error) {
    showActionError(error instanceof Error ? error.message : "Could not delete this learner.");
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}

async function updateStatus(id, status, button) {
  button.disabled = true;
  try {
    const response = await window.kmsAuthenticatedFetch(`${API_URL}/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status })
    });

    if (!response.ok) {
      throw new Error(await responseErrorMessage(
        response,
        `Could not ${status.toLowerCase()} this learner. Confirm your access and try again.`
      ));
    }

    selectedLearnerId = Number(id);
    await loadLearners();
    setDetailsVisibility(false);
  } catch (error) {
    showActionError(error instanceof Error
      ? error.message
      : `Could not ${status.toLowerCase()} this learner.`);
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}

document.addEventListener("click", async event => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const viewButton = target.closest("[data-view-document]");
  if (viewButton) {
    try {
      const learnerId = encodeURIComponent(decodeURIComponent(viewButton.dataset.viewLearner));
      const documentId = encodeURIComponent(decodeURIComponent(viewButton.dataset.viewDocument));
      const response = await window.kmsAuthenticatedFetch(`${API_URL}/${learnerId}/documents/${documentId}`);
      if (!response.ok) throw new Error("Could not retrieve this learner document.");
      const contentType = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
      if (!["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp"].includes(contentType)) {
        throw new Error("This document type cannot be previewed. Download it to view.");
      }
      clearDocumentPreview();
      documentPreviewUrl = URL.createObjectURL(await response.blob());
      documentPreviewTitle.textContent = viewButton.dataset.fileName || "Learner document";
      documentPreviewFrame.title = documentPreviewTitle.textContent;
      documentPreviewFrame.src = documentPreviewUrl;
      documentPreview.showModal();
    } catch (previewError) {
      document.getElementById("emptyState").textContent = previewError instanceof Error
        ? previewError.message
        : "Could not preview this learner document.";
      document.getElementById("emptyState").hidden = false;
    }
    return;
  }

  const downloadButton = target.closest("[data-download-document]");
  if (downloadButton) {
    try {
      const learnerId = encodeURIComponent(decodeURIComponent(downloadButton.dataset.downloadLearner));
      const documentId = encodeURIComponent(decodeURIComponent(downloadButton.dataset.downloadDocument));
      const response = await window.kmsAuthenticatedFetch(`${API_URL}/${learnerId}/documents/${documentId}`);
      if (!response.ok) throw new Error("Could not retrieve this learner document.");
      const fileUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = downloadButton.dataset.fileName || "learner-document";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (downloadError) {
      document.getElementById("emptyState").textContent = downloadError instanceof Error
        ? downloadError.message
        : "Could not download this learner document.";
      document.getElementById("emptyState").hidden = false;
    }
    return;
  }

  const closePreviewButton = target.closest("[data-close-document-preview]");
  if (closePreviewButton) {
    documentPreview.close();
    return;
  }

  const filterButton = target.closest("[data-filter]");
  if (filterButton) {
    learnerFilter = filterButton.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach(button => {
      button.classList.toggle("active", button === filterButton);
    });
    renderLearnerRows(Array.from(loadedLearners.values()));
    setDetailsVisibility(false);
    if (selectedLearnerId) setSelectedLearnerRow(selectedLearnerId);
    return;
  }

  const deleteButton = target.closest(".delete");
  if (deleteButton) return deleteLearner(deleteButton.dataset.id, deleteButton);

  const approveButton = target.closest(".approve");
  if (approveButton && !approveButton.disabled) {
    return updateStatus(approveButton.dataset.id, approveButton.dataset.status, approveButton);
  }

  const declineButton = target.closest(".decline");
  if (declineButton && !declineButton.disabled) {
    return updateStatus(declineButton.dataset.id, declineButton.dataset.status, declineButton);
  }

  const row = target.closest(".learner-row");
  if (row) {
    const learnerId = row.dataset.id;
    selectedLearnerId = Number(learnerId);
    const learner = loadedLearners.get(Number(learnerId));
    if (learner) {
      showLearnerDetails(learner);
      setDetailsVisibility(true);
      setSelectedLearnerRow(learnerId);
    } else {
      const response = await window.kmsAuthenticatedFetch(`${API_URL}/${learnerId}`);
      if (response.ok) {
        const fetchedLearner = await response.json();
        loadedLearners.set(Number(learnerId), fetchedLearner);
        showLearnerDetails(fetchedLearner);
        setDetailsVisibility(true);
        setSelectedLearnerRow(learnerId);
      }
    }
  }

});
document.getElementById("addLearnerButton")?.addEventListener("click", () => {
  const formPanel = document.getElementById("learnerFormPanel");
  setAddLearnerFormOpen(formPanel?.hidden ?? true);
});
document.getElementById("learnerSearch")?.addEventListener("input", event => {
  learnerSearch = event.target.value;
  renderLearnerRows(Array.from(loadedLearners.values()));
  if (selectedLearnerId) setSelectedLearnerRow(selectedLearnerId);
});
document.getElementById("programFilter")?.addEventListener("change", event => {
  programFilter = event.target.value;
  renderLearnerRows(Array.from(loadedLearners.values()));
  setDetailsVisibility(false);
  if (selectedLearnerId) setSelectedLearnerRow(selectedLearnerId);
});
document.getElementById("learnerForm")?.addEventListener("submit", submitLearner);
loadLearners();
