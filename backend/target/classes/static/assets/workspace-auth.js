(() => {
  const protectedPages = new Set([
    "pages/learner.html",
    "pages/learner-tasks.html",
    "pages/learner-portfolio-confirmation.html",
    "pages/facilitator.html",
    "pages/facilitator-attendance.html",
    "pages/facilitator-support.html",
    "pages/facilitator-submissions.html",
    "pages/facilitator-course-materials.html",
    "pages/facilitator-onboarding.html",
    "pages/training-coordinator-progress.html",
    "pages/training-coordinator-cohorts.html",
    "pages/training-coordinator-create-cohort.html",
    "pages/moderator.html",
    "pages/assessor.html",
    "pages/training-coordinator.html",
    "pages/learner-directory.html",
  ]);
  const workspaceNames = {
    "pages/learner.html": "Learner",
    "pages/learner-tasks.html": "Learner",
    "pages/facilitator.html": "Facilitator",
    "pages/facilitator-attendance.html": "Facilitator",
    "pages/facilitator-support.html": "Facilitator",
    "pages/facilitator-submissions.html": "Facilitator",
    "pages/facilitator-course-materials.html": "Facilitator",
    "pages/facilitator-onboarding.html": "Facilitator Onboarding",
    "pages/moderator.html": "Moderator",
    "pages/assessor.html": "Assessor",
    "pages/training-coordinator.html": "Training Coordinator",
    "pages/training-coordinator-cohorts.html": "Training Coordinator",
    "pages/training-coordinator-create-cohort.html": "Training Coordinator",
    "pages/learner-directory.html": "Learner Directory",
  };
  const pageRoles = {
    "pages/learner-tasks.html": "pages/learner.html",
    "pages/learner-portfolio-confirmation.html": "pages/learner.html",
    "pages/facilitator-attendance.html": "pages/facilitator.html",
    "pages/facilitator-support.html": "pages/facilitator.html",
    "pages/facilitator-submissions.html": "pages/facilitator.html",
    "pages/facilitator-course-materials.html": "pages/facilitator.html",
    "pages/facilitator-onboarding.html": "pages/training-coordinator.html",
    "pages/training-coordinator-progress.html": "pages/training-coordinator.html",
    "pages/training-coordinator-cohorts.html": "pages/training-coordinator.html",
    "pages/training-coordinator-create-cohort.html": "pages/training-coordinator.html",
    "pages/learner-directory.html": "pages/training-coordinator.html",
  };
  const databaseRoles = {
    "pages/learner.html": "learner",
    "pages/facilitator.html": "facilitator",
    "pages/training-coordinator.html": "training_coordinator",
    "pages/moderator.html": "moderator",
    "pages/assessor.html": "assessor",
  };
  const coordinatorSignInKey = "kmsCoordinatorSignedIn";
  const facilitatorWorkspaceSessionKey = "kmsFacilitatorWorkspaceSignedIn";
  const backendOrigin = window.location.origin;
  const nativeFetch = window.fetch.bind(window);
  const currentPage = pageKey(window.location.pathname);
  const isProtectedPage = protectedPages.has(currentPage) || Boolean(pageRoles[currentPage]);
  if (isProtectedPage) {
    document.documentElement.hidden = true;
  }
  let supabaseClient;

  function pageKey(pathname) {
    const marker = pathname.toLowerCase().lastIndexOf("/pages/");
    return marker === -1 ? "" : pathname.slice(marker + 1).toLowerCase();
  }

  function workspaceGroup(page) {
    return pageRoles[page] ?? page;
  }

  function hasCoordinatorSignIn() {
    return window.sessionStorage.getItem(coordinatorSignInKey) === "true";
  }

  function hasFacilitatorWorkspaceSession() {
    return window.sessionStorage.getItem(facilitatorWorkspaceSessionKey) === "true";
  }

  async function signOutLocally() {
    window.sessionStorage.removeItem(coordinatorSignInKey);
    window.sessionStorage.removeItem(facilitatorWorkspaceSessionKey);
    if (supabaseClient) {
      const { error } = await supabaseClient.auth.signOut({ scope: "local" });
      if (error) throw error;
    }
  }

  function loadScript(source) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = source;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${source}.`));
      document.head.append(script);
    });
  }

  async function loadSupabaseClient() {
    const inPagesDirectory = window.location.pathname.toLowerCase().includes("/pages/");
    const assetPrefix = inPagesDirectory ? "../assets/" : "assets/";
    await loadScript(`${assetPrefix}supabase-config.js`);
    await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");

    const config = window.KMS_SUPABASE_CONFIG;
    if (!config?.url || !config?.publishableKey || !window.supabase?.createClient) {
      throw new Error("Supabase URL and publishable key must be configured.");
    }

    supabaseClient = window.supabase.createClient(config.url, config.publishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
    window.kmsSupabase = supabaseClient;
  }

  const supabaseReady = loadSupabaseClient();
  window.kmsSupabaseReady = supabaseReady;

  document.querySelectorAll("[data-sign-out]").forEach((link) => {
    link.addEventListener("click", async (event) => {
      event.preventDefault();
      if (link.getAttribute("aria-disabled") === "true") return;
      link.setAttribute("aria-disabled", "true");
      try {
        await supabaseReady;
        await signOutLocally();
        window.location.assign(link.href);
      } catch (signOutError) {
        link.removeAttribute("aria-disabled");
        window.alert(signOutError instanceof Error ? signOutError.message : "Could not sign out.");
      }
    });
  });

  window.kmsAuthenticatedFetch = async (input, init = {}) => {
    const requestUrl = input instanceof Request ? input.url : String(input);
    if (!requestUrl.startsWith("/api/") && !requestUrl.startsWith(`${backendOrigin}/api/`)) {
      throw new Error("Authenticated requests must target the KMS API.");
    }

    await supabaseReady;
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;

    let session = data.session;
    const expiresAt = session?.expires_at ?? 0;
    const refreshWindowSeconds = 60;
    if (session && expiresAt <= Math.floor(Date.now() / 1000) + refreshWindowSeconds) {
      const refreshed = await supabaseClient.auth.refreshSession();
      if (refreshed.error) throw refreshed.error;
      session = refreshed.data.session;
    }
    if (!session) {
      throw new Error("Sign in again to access this workspace.");
    }

    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    headers.set("Authorization", `Bearer ${session.access_token}`);
    return nativeFetch(input, { ...init, headers });
  };

  window.fetch = async (input, init = {}) => {
    const requestUrl = input instanceof Request ? input.url : String(input);
    if (requestUrl.startsWith("/api/") || requestUrl.startsWith(`${backendOrigin}/api/`)) {
      return window.kmsAuthenticatedFetch(input, init);
    }
    return nativeFetch(input, init);
  };

  window.kmsDownloadFile = async (url, fileName) => {
    const response = await window.kmsAuthenticatedFetch(url);
    if (!response.ok) throw new Error("Could not retrieve the requested file.");
    const fileUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = fileUrl;
    link.download = fileName || "download";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
  };

  async function getProfileRole() {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) return null;

    const { data, error } = await supabaseClient
      .from("user_profiles")
      .select("role")
      .eq("id", sessionData.session.user.id)
      .maybeSingle();
    if (error) throw new Error(`Could not load account role: ${error.message}`);
    if (!data) {
      throw new Error("Your account profile is missing. Ask an administrator to restore it, then sign in again.");
    }
    return data.role;
  }

  async function isApprovedLearner() {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) return false;

    const { data, error } = await supabaseClient
      .from("learners")
      .select("status")
      .eq("user_id", sessionData.session.user.id)
      .maybeSingle();
    if (error) throw new Error(`Could not load learner approval status: ${error.message}`);
    return data?.status === "Approved";
  }

  async function requireWorkspaceRole(page) {
    if (!protectedPages.has(page) && !pageRoles[page]) return;

    const group = workspaceGroup(page);
    const requiredRole = databaseRoles[group];
    if (requiredRole === "training_coordinator" && !hasCoordinatorSignIn()) {
      window.location.replace("training-coordinator-sign-in.html");
      return;
    }
    if (group === "pages/facilitator.html" && !hasFacilitatorWorkspaceSession()) {
      await signOutLocally();
      window.location.replace(`../index.html?workspace=${encodeURIComponent(page)}`);
      return;
    }

    const role = await getProfileRole();
    if (!role || role !== requiredRole) {
      if (group === "pages/facilitator.html") await signOutLocally();
      window.location.replace(`../index.html?workspace=${encodeURIComponent(page)}`);
      return;
    }
    if (requiredRole === "learner" && !(await isApprovedLearner())) {
      await supabaseClient.auth.signOut({ scope: "local" });
      window.location.replace("../index.html?workspace=pages%2Flearner.html");
    }
  }

  async function initializePageAuth() {
    try {
      await supabaseReady;
      await requireWorkspaceRole(currentPage);
    } catch (error) {
      if (protectedPages.has(currentPage) || pageRoles[currentPage]) {
        window.location.replace(`../index.html?workspace=${encodeURIComponent(currentPage)}`);
        return;
      }
      const signInError = document.getElementById("workspaceSignInError");
      if (signInError) {
        signInError.textContent = error instanceof Error ? error.message : "Could not initialize Supabase Auth.";
      }
    }
  }

  let facilitatorWorkspaceNavigation = false;
  if (workspaceGroup(currentPage) === "pages/facilitator.html") {
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const link = target?.closest("a[href]");
      if (!link) return;
      const destination = pageKey(new URL(link.href, window.location.href).pathname);
      facilitatorWorkspaceNavigation = workspaceGroup(destination) === "pages/facilitator.html";
    }, true);

    window.addEventListener("pagehide", () => {
      if (!facilitatorWorkspaceNavigation) {
        window.sessionStorage.removeItem(facilitatorWorkspaceSessionKey);
      }
    });

    window.addEventListener("pageshow", (event) => {
      facilitatorWorkspaceNavigation = false;
      if (!event.persisted || hasFacilitatorWorkspaceSession()) return;
      void signOutLocally()
        .catch((signOutError) => {
          window.alert(signOutError instanceof Error
            ? signOutError.message
            : "Could not end the previous facilitator session.");
        })
        .finally(() => {
          window.location.replace(`../index.html?workspace=${encodeURIComponent(currentPage)}`);
        });
    });
  }

  void initializePageAuth();

  supabaseReady.then(async () => {
    if (!isProtectedPage) return;
    const role = await getProfileRole();
    const requiredRole = databaseRoles[workspaceGroup(currentPage)];
    if (role === requiredRole
      && (requiredRole !== "training_coordinator" || hasCoordinatorSignIn())
      && (requiredRole !== "facilitator" || hasFacilitatorWorkspaceSession())) {
      document.documentElement.hidden = false;
    }
  }).catch(() => {});

  const modal = document.getElementById("workspaceSignInModal");
  if (!modal) return;

  const form = document.getElementById("workspaceSignInForm");
  const emailInput = document.getElementById("workspaceEmail");
  const passwordInput = document.getElementById("workspacePassword");
  const error = document.getElementById("workspaceSignInError");
  const title = document.getElementById("workspaceSignInTitle");
  const note = document.getElementById("workspaceSignInNote");
  const closeButton = document.getElementById("closeWorkspaceSignIn");
  let pendingWorkspace = "";
  let facilitatorSessionReset = Promise.resolve();

  const requestedWorkspace = new URLSearchParams(window.location.search).get("workspace");
  if (requestedWorkspace && protectedPages.has(requestedWorkspace)) {
    openModal(requestedWorkspace);
  }

  function closeModal() {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    error.textContent = "";
    pendingWorkspace = "";
    window.history.replaceState(null, "", window.location.pathname);
  }

  function openModal(workspace) {
    pendingWorkspace = workspace;
    title.textContent = `Sign in to ${workspaceNames[workspace]}`;
    note.textContent = "Sign in with the account provisioned for this KMS workspace.";
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    window.requestAnimationFrame(() => emailInput.focus());
  }

  document.querySelectorAll(".role-card[href], [data-workspace]").forEach((link) => {
    const workspace = link.dataset.workspace?.toLowerCase()
      ?? pageKey(new URL(link.href, window.location.href).pathname);
    if (!protectedPages.has(workspace)) return;

    link.addEventListener("click", async (event) => {
      event.preventDefault();
      if (workspaceGroup(workspace) === "pages/facilitator.html") {
        openModal(workspace);
        facilitatorSessionReset = (async () => {
          await supabaseReady;
          await signOutLocally();
        })();
        try {
          await facilitatorSessionReset;
        } catch (signOutError) {
          error.textContent = signOutError instanceof Error
            ? signOutError.message
            : "Could not end the previous facilitator session.";
        }
        return;
      }
      try {
        await supabaseReady;
        const role = await getProfileRole();
        if (role && role === databaseRoles[workspaceGroup(workspace)]) {
          if (link instanceof HTMLAnchorElement) {
            window.location.assign(link.href);
          } else {
            window.location.assign(new URL(workspace, window.location.href));
          }
          return;
        }
      } catch {
        // The sign-in form reports initialization or account errors.
      }
      openModal(workspace);
    });
  });

  closeButton.addEventListener("click", closeModal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal.classList.contains("open")) closeModal();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || !password.trim()) {
      error.textContent = "Enter your email address and password to continue.";
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Signing in...";
    try {
      await supabaseReady;
      if (workspaceGroup(pendingWorkspace) === "pages/facilitator.html") {
        await facilitatorSessionReset;
      }
      const { error: signInError } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;

      const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        throw new Error("Supabase did not create a session. Sign in again.");
      }

      const role = await getProfileRole();
      const workspaceRole = workspaceGroup(pendingWorkspace);
      const requiredRole = databaseRoles[workspaceRole];
      if (!requiredRole) {
        await signOutLocally();
        throw new Error("The selected workspace is not configured for sign in.");
      }
      if (!role || role !== requiredRole) {
        await signOutLocally();
        throw new Error("This account does not have access to the selected workspace.");
      }
      if (workspaceRole === "pages/learner.html" && !(await isApprovedLearner())) {
        await supabaseClient.auth.signOut({ scope: "local" });
        throw new Error("Your application is pending approval. Use your registration email and password after approval.");
      }
      if (workspaceRole === "pages/facilitator.html") {
        window.sessionStorage.setItem(facilitatorWorkspaceSessionKey, "true");
      }
      window.location.assign(new URL(pendingWorkspace, window.location.href));
    } catch (signInError) {
      error.textContent = signInError instanceof Error
        ? signInError.message
        : "Could not sign in to this workspace.";
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Continue to workspace";
    }
  });

  document.addEventListener("click", async (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!link || link.target === "_blank") return;

    const targetUrl = new URL(link.href, window.location.href);
    if (targetUrl.origin !== window.location.origin) {
      event.preventDefault();
      await signOutLocally();
      window.location.assign(targetUrl);
      return;
    }

    const currentPage = pageKey(window.location.pathname);
    const targetPage = pageKey(targetUrl.pathname);
    if (!protectedPages.has(currentPage) || workspaceGroup(currentPage) === workspaceGroup(targetPage)) {
      return;
    }

    event.preventDefault();
    await signOutLocally();
    window.location.assign(targetUrl);
  });

})();
