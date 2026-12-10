const API_URL = "http://localhost:9090/api/learners";
const registrationForm = document.getElementById("registrationForm");
const formError = document.getElementById("formError");
const formSuccess = document.getElementById("formSuccess");

async function authenticateApplicant(email, password, fullName) {
  await window.kmsSupabaseReady;
  const { data: signUpData, error: signUpError } = await window.kmsSupabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (signUpError) throw new Error(signUpError.message);
  if (signUpData.session) return;

  const { error: signInError } = await window.kmsSupabase.auth.signInWithPassword({ email, password });
  if (!signInError) return;
  if (signInError.message.toLowerCase().includes("email not confirmed")) {
    throw new Error("Check your email to confirm the account, then submit this application again.");
  }
  throw new Error("Confirm your email if requested, then sign in and submit the application again.");
}

registrationForm.addEventListener("submit", async event => {
  event.preventDefault();
  formError.textContent = "";
  formSuccess.textContent = "";

  const formData = new FormData(registrationForm);
  const payload = Object.fromEntries(
    Array.from(formData.entries())
      .filter(([name, value]) => name !== "accountPassword" && !(value instanceof File))
  );
  payload.status = "Pending";
  const application = new FormData();
  application.append("application", new Blob([JSON.stringify(payload)], { type: "application/json" }));
  for (const fieldName of ["idDocument", "matricCertificate", "proofOfAddress"]) {
    const file = formData.get(fieldName);
    if (file instanceof File && file.size > 0) application.append(fieldName, file);
  }

  try {
    await authenticateApplicant(
      String(payload.email || "").trim(),
      String(formData.get("accountPassword") || ""),
      String(payload.fullName || "").trim()
    );
    const response = await fetch(API_URL, {
      method: "POST",
      body: application
    });
    if (!response.ok) {
      const responseBody = await response.json().catch(() => null);
      throw new Error(responseBody?.detail || "Could not submit learner application.");
    }
    registrationForm.reset();
    formSuccess.textContent = "Application submitted successfully. Awaiting admin approval.";
  } catch (error) {
    formError.textContent = error instanceof Error ? error.message : "Could not submit learner application.";
  }
});
