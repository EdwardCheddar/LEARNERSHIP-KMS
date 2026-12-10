(() => {
  const statePrefix = "kmsLearnerTaskData:";
  const legacyStateKey = "kmsLearnerTaskData";

  function listStoredStates() {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(statePrefix));
    if (localStorage.getItem(legacyStateKey)) keys.push(legacyStateKey);
    const records = keys.map((key) => {
      try {
        const state = JSON.parse(localStorage.getItem(key));
        if (!state || typeof state !== "object" || !Array.isArray(state.evidence)) return null;
        const portfolio = state.portfolio;
        if (!portfolio || !Array.isArray(portfolio.evidenceIds)) return null;
        const learnerEmail = String(portfolio.learnerEmail || state.learnerEmail || state.profile?.email || "").trim().toLowerCase();
        const keyEmail = key.startsWith(statePrefix) ? decodeURIComponent(key.slice(statePrefix.length)) : "";
        return { key, state, portfolio, learnerEmail: learnerEmail || keyEmail };
      } catch {
        return null;
      }
    }).filter(Boolean);
    const accountEmails = new Set(records
      .filter((record) => record.key !== legacyStateKey)
      .map((record) => record.learnerEmail)
      .filter(Boolean));
    return records.filter((record) => !(record.key === legacyStateKey && accountEmails.has(record.learnerEmail)));
  }

  window.kmsLearnerSubmissionStore = Object.freeze({ listStoredStates });
})();
