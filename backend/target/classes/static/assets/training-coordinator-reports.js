(() => {
  const learnersUrl = "/api/approved-learners";
  const cohortsUrl = "/api/cohorts";
  const attendanceKey = "kmsFacilitatorAttendance";
  const knownPrograms = [
    "Software Development",
    "Business Administration",
    "Project Management",
    "Data Analytics",
  ];
  const error = document.getElementById("reportError");
  const rows = document.getElementById("reportRows");
  const programFilter = document.getElementById("reportProgramFilter");
  const search = document.getElementById("reportSearch");
  const learnerTotal = document.getElementById("reportLearnerTotal");
  const attendanceRate = document.getElementById("reportAttendanceRate");
  const evidenceTotal = document.getElementById("reportEvidenceTotal");
  let learners = [];
  let cohorts = [];
  let statesByEmail = new Map();
  let attendanceByDay = {};
  let cohortByLearner = new Map();

  function normalize(value) {
    return String(value ?? "").trim().toLowerCase();
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    })[character]);
  }

  function todayKey() {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  }

  function readAttendance() {
    const raw = localStorage.getItem(attendanceKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Attendance records have an invalid format.");
    }
    return parsed;
  }

  function attendanceFor(learnerId) {
    let present = 0;
    let marked = 0;
    for (const dayRecord of Object.values(attendanceByDay)) {
      const status = dayRecord[String(learnerId)];
      if (status === "Present") present += 1;
      if (status === "Present" || status === "Absent") marked += 1;
    }
    const today = attendanceByDay[todayKey()] || {};
    return {
      today: today[String(learnerId)] || "Not marked",
      rate: marked ? `${Math.round((present / marked) * 100)}%` : "—",
      present,
      marked,
    };
  }

  function learnerState(learner) {
    return statesByEmail.get(normalize(learner.email));
  }

  function reportRows() {
    const selectedProgram = normalize(programFilter.value);
    const query = normalize(search.value);
    return learners
      .filter((learner) => {
        const matchesProgram = selectedProgram === "all"
          || normalize(learner.learnershipProgram) === selectedProgram;
        const matchesSearch = !query
          || normalize(learner.fullName).includes(query)
          || normalize(learner.email).includes(query);
        return matchesProgram && matchesSearch;
      })
      .map((learner) => {
        const state = learnerState(learner);
        const evidenceCount = Array.isArray(state?.state.evidence) ? state.state.evidence.length : 0;
        return {
          id: learner.id,
          learner: learner.fullName || "Unnamed learner",
          email: learner.email || "No email",
          program: learner.learnershipProgram || "Not assigned",
          cohort: cohortByLearner.get(Number(learner.id)) || "Not enrolled",
          application: learner.status || "Unknown",
          today: attendanceFor(learner.id).today,
          attendanceRate: attendanceFor(learner.id).rate,
          evidenceCount,
          portfolio: state?.portfolio.status === "Approved"
            ? "Competent"
            : state?.portfolio.status === "Changes requested"
              ? "Not yet competent"
              : state?.portfolio.status || "Not started",
        };
      });
  }

  function render() {
    const data = reportRows();
    let present = 0;
    let marked = 0;
    let evidence = 0;
    for (const learner of data) {
      const attendance = attendanceFor(learner.id);
      present += attendance.present;
      marked += attendance.marked;
      evidence += learner.evidenceCount;
    }
    learnerTotal.textContent = String(data.length);
    attendanceRate.textContent = marked ? `${Math.round((present / marked) * 100)}%` : "—";
    evidenceTotal.textContent = String(evidence);

    rows.innerHTML = data.length
      ? data.map((record) => `
        <tr>
          <td><strong>${escapeHtml(record.learner)}</strong><small>${escapeHtml(record.email)}</small></td>
          <td>${escapeHtml(record.program)}</td>
          <td>${escapeHtml(record.cohort)}</td>
          <td>${escapeHtml(record.application)}</td>
          <td>${escapeHtml(record.today)}</td>
          <td>${escapeHtml(record.attendanceRate)}</td>
          <td>${record.evidenceCount}</td>
          <td><span class="report-status">${escapeHtml(record.portfolio)}</span></td>
        </tr>
      `).join("")
      : '<tr><td colspan="8">No learners match these filters.</td></tr>';
  }

  function populateProgramFilter() {
    const programs = [...new Set([
      ...knownPrograms,
      ...learners.map((learner) => String(learner.learnershipProgram || "").trim()).filter(Boolean),
    ])]
      .sort((a, b) => a.localeCompare(b));
    programFilter.innerHTML = '<option value="all">All programs</option>'
      + programs.map((program) => `<option value="${escapeHtml(program)}">${escapeHtml(program)}</option>`).join("");
  }

  function csvCell(value) {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function downloadCsv() {
    const data = reportRows();
    const headers = [
      "Learner", "Email", "Program", "Cohort", "Application", "Today",
      "Attendance rate", "Evidence count", "Portfolio",
    ];
    const lines = [headers.map(csvCell).join(",")];
    for (const record of data) {
      lines.push([
        record.learner,
        record.email,
        record.program,
        record.cohort,
        record.application,
        record.today,
        record.attendanceRate,
        record.evidenceCount,
        record.portfolio,
      ].map(csvCell).join(","));
    }
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `program-report-${todayKey()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function loadReport() {
    error.textContent = "";
    rows.innerHTML = '<tr><td colspan="8">Loading program report…</td></tr>';
    try {
      const [learnerResponse, cohortResponse] = await Promise.all([
        window.kmsAuthenticatedFetch(learnersUrl, { headers: { Accept: "application/json" } }),
        window.kmsAuthenticatedFetch(cohortsUrl, { headers: { Accept: "application/json" } }),
      ]);
      if (!learnerResponse.ok || !cohortResponse.ok) {
        throw new Error("Could not load learner and cohort records.");
      }
      const [learnerData, cohortData] = await Promise.all([
        learnerResponse.json(),
        cohortResponse.json(),
      ]);
      if (!Array.isArray(learnerData) || !Array.isArray(cohortData)) {
        throw new Error("The report service returned an invalid response.");
      }
      learners = learnerData.filter((learner) => learner.status === "Approved");
      cohorts = cohortData;
      cohortByLearner = new Map();
      for (const cohort of cohorts) {
        for (const learnerId of cohort.learnerIds || []) {
          cohortByLearner.set(Number(learnerId), cohort.name);
        }
      }
      statesByEmail = new Map(window.kmsLearnerSubmissionStore.listStoredStates()
        .filter((record) => record.learnerEmail)
        .map((record) => [normalize(record.learnerEmail), record]));
      try {
        attendanceByDay = readAttendance();
      } catch (attendanceError) {
        attendanceByDay = {};
        error.textContent = attendanceError instanceof Error
          ? `${attendanceError.message} Attendance values are unavailable.`
          : "Attendance records are unavailable.";
      }
      populateProgramFilter();
      render();
    } catch (loadError) {
      learnerTotal.textContent = "—";
      attendanceRate.textContent = "—";
      evidenceTotal.textContent = "—";
      rows.innerHTML = '<tr><td colspan="8">Program report could not be loaded.</td></tr>';
      error.textContent = loadError instanceof Error
        ? `${loadError.message} Make sure the backend is running.`
        : "Could not load the program report.";
    }
  }

  programFilter.addEventListener("change", render);
  search.addEventListener("input", render);
  document.getElementById("downloadReport").addEventListener("click", downloadCsv);
  document.getElementById("printReport").addEventListener("click", () => window.print());
  loadReport();
})();
