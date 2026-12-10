(() => {
  const taskData = localStorage.getItem("kmsLearnerTaskData");
  if (!taskData) return;

  try {
    const state = JSON.parse(taskData);
    if (!Array.isArray(state.evidence)) {
      throw new Error("Saved learner task data is invalid.");
    }

    document.getElementById("evidenceItemCount").textContent = state.evidence.length;
  } catch (error) {
    document.getElementById("learnerDashboardError").textContent =
      error instanceof Error ? error.message : "Could not load learner progress.";
  }
})();
