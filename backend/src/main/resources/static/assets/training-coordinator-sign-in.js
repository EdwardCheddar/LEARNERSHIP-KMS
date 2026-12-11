(() => {
  const form = document.getElementById("coordinatorSignInForm");
  const emailInput = document.getElementById("coordinatorEmail");
  const passwordInput = document.getElementById("coordinatorPassword");
  const error = document.getElementById("coordinatorSignInError");
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;

  async function clearSavedSession() {
    window.sessionStorage.removeItem("kmsCoordinatorSignedIn");
    await window.kmsSupabaseReady;
    const { error: signOutError } = await window.kmsSupabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
  }

  clearSavedSession()
    .then(() => {
      submitButton.disabled = false;
    })
    .catch((initializationError) => {
      error.textContent = initializationError instanceof Error
        ? initializationError.message
        : "Could not prepare coordinator sign in.";
    });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    submitButton.disabled = true;
    submitButton.textContent = "Signing in...";

    let signedIn = false;
    try {
      await window.kmsSupabaseReady;
      const { data: signInData, error: signInError } = await window.kmsSupabase.auth.signInWithPassword({
        email: emailInput.value.trim().toLowerCase(),
        password: passwordInput.value,
      });
      if (signInError) throw signInError;
      if (!signInData.session) throw new Error("Supabase did not create a session. Sign in again.");
      signedIn = true;

      const { data: profile, error: profileError } = await window.kmsSupabase
        .from("user_profiles")
        .select("role")
        .eq("id", signInData.session.user.id)
        .maybeSingle();
      if (profileError) throw new Error(`Could not load account role: ${profileError.message}`);
      if (!profile) throw new Error("Your account profile is missing. Ask an administrator to restore it.");
      if (profile.role !== "training_coordinator") {
        throw new Error("This account does not have access to the Training Coordinator workspace.");
      }

      window.sessionStorage.setItem("kmsCoordinatorSignedIn", "true");
      window.location.assign("training-coordinator.html");
    } catch (signInError) {
      if (signedIn) {
        try {
          const { error: signOutError } = await window.kmsSupabase.auth.signOut({ scope: "local" });
          if (signOutError) throw signOutError;
        } catch (signOutError) {
          const signInMessage = signInError instanceof Error ? signInError.message : "Could not sign in.";
          const signOutMessage = signOutError instanceof Error ? signOutError.message : "Could not clear the session.";
          error.textContent = `${signInMessage} Also, the session could not be cleared: ${signOutMessage}`;
          return;
        }
      }
      error.textContent = signInError instanceof Error
        ? signInError.message
        : "Could not sign in to the Training Coordinator workspace.";
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Sign in";
    }
  });
})();
