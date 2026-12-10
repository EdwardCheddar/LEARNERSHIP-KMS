(() => {
  const learnersMetric = document.getElementById("totalLearnersMetric");
  const message = document.getElementById("coordinatorMetricsMessage");

  async function loadMetrics() {
    message.textContent = "";
    try {
      const response = await window.kmsAuthenticatedFetch("/api/approved-learners", {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Could not load learner records from the backend.");
      const learners = await response.json();
      if (!Array.isArray(learners)) throw new Error("The learner service returned an invalid response.");
      learnersMetric.textContent = String(learners.length);
    } catch (error) {
      learnersMetric.textContent = "—";
      message.textContent = error instanceof Error ? error.message : "Could not load learner metrics.";
    }
  }

  loadMetrics();
})();
