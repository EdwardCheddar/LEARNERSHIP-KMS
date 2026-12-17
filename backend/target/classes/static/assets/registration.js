const API_URL = "/api/learners";
const registrationForm = document.getElementById("registrationForm");
const formError = document.getElementById("formError");
const formSuccess = document.getElementById("formSuccess");
const idNumberInput = document.getElementById("idNumber");
const dateOfBirthInput = document.getElementById("dateOfBirth");
const citySelect = document.getElementById("city");
const documentFieldNames = ["idDocument", "matricCertificate", "proofOfAddress"];

function populateCityOptions() {
  const cities = window.KMS_LEARNER_CITIES;
  if (!Array.isArray(cities)) {
    throw new Error("The learner city list could not be loaded.");
  }
  citySelect.innerHTML = '<option value="">Select a city</option>'
    + cities.map(city => `<option value="${city}">${city}</option>`).join("");
}

function dateOfBirthFromIdNumber(idNumber) {
  if (!/^\d{13}$/.test(idNumber)) return "";

  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const shortYear = Number(idNumber.slice(0, 2));
  let year = Math.floor(currentYear / 100) * 100 + shortYear;
  const month = Number(idNumber.slice(2, 4));
  const day = Number(idNumber.slice(4, 6));
  let date = new Date(year, month - 1, day);
  if (date > new Date(currentYear, currentDate.getMonth(), currentDate.getDate())) {
    year -= 100;
    date = new Date(year, month - 1, day);
  }
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return "";
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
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

async function initializeSupabase() {
  await loadScript("../assets/supabase-config.js");
  await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");

  const config = window.KMS_SUPABASE_CONFIG;
  if (!config?.url || !config?.publishableKey || !window.supabase?.createClient) {
    throw new Error("Supabase is not configured for learner registration.");
  }

  window.kmsSupabase = window.supabase.createClient(config.url, config.publishableKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });
}

const supabaseReady = initializeSupabase();

populateCityOptions();
idNumberInput.addEventListener("input", () => {
  dateOfBirthInput.value = dateOfBirthFromIdNumber(idNumberInput.value);
});

async function authenticatedFetch(input, init = {}) {
  await supabaseReady;
  const { data, error } = await window.kmsSupabase.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in again to submit your application.");

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(input, { ...init, headers });
}

async function authenticateApplicant(email, password, registrationData) {
  await supabaseReady;

  const { data: signInData, error: signInError } = await window.kmsSupabase.auth.signInWithPassword({
    email,
    password,
  });
  if (!signInError && signInData.session) return;

  if (signInError?.message.toLowerCase().includes("email not confirmed")) {
    throw new Error("Check your email to confirm the account before submitting this application.");
  }

  const isUnknownAccount = signInError?.message.toLowerCase().includes("invalid login credentials")
    || signInError?.message.toLowerCase().includes("invalid credentials");
  if (!isUnknownAccount) {
    throw new Error(signInError?.message || "Could not authenticate the learner account.");
  }

  const { data: signUpData, error: signUpError } = await window.kmsSupabase.auth.signUp({
    email,
    password,
    options: { data: registrationData },
  });
  if (signUpError) {
    if (signUpError.status === 429 || signUpError.message.toLowerCase().includes("rate limit")) {
      throw new Error("Supabase email rate limit reached. Wait a few minutes before trying again.");
    }
    throw new Error(signUpError.message);
  }
  if (signUpData.session) return;

  throw new Error("Check your email to confirm the account, then submit this application again.");
}

registrationForm.addEventListener("submit", async event => {
  event.preventDefault();
  formError.textContent = "";
  formSuccess.textContent = "";

  const derivedDateOfBirth = dateOfBirthFromIdNumber(idNumberInput.value);
  if (!derivedDateOfBirth) {
    formError.textContent = "Enter a valid 13-digit South African ID number to derive the date of birth.";
    idNumberInput.focus();
    return;
  }
  dateOfBirthInput.value = derivedDateOfBirth;

  const formData = new FormData(registrationForm);
  const payload = Object.fromEntries(
    Array.from(formData.entries())
      .filter(([name]) => name !== "accountPassword" && !documentFieldNames.includes(name))
  );
  payload.status = "Pending";
  const application = new FormData();
  application.append("application", new Blob([JSON.stringify(payload)], { type: "application/json" }));
  let selectedDocumentCount = 0;
  for (const fieldName of documentFieldNames) {
    const file = formData.get(fieldName);
    if (file && typeof file.size === "number" && file.size > 0) {
      application.append(fieldName, file, file.name);
      selectedDocumentCount += 1;
    }
  }

  try {
    await authenticateApplicant(
      String(payload.email || "").trim(),
      String(formData.get("accountPassword") || ""),
      payload
    );
    const response = await authenticatedFetch(API_URL, {
      method: "POST",
      body: application
    });
    if (!response.ok) {
      const responseBody = await response.json().catch(() => null);
      throw new Error(responseBody?.detail || "Could not submit learner application.");
    }
    const createdApplication = await response.json();
    const attachedDocumentCount = Array.isArray(createdApplication.documents)
      ? createdApplication.documents.length
      : 0;
    if (attachedDocumentCount < selectedDocumentCount) {
      throw new Error("The application was saved, but one or more supporting documents were not attached. Please contact the coordinator.");
    }
    registrationForm.reset();
    formSuccess.textContent = "Application submitted successfully. Awaiting admin approval.";
  } catch (error) {
    formError.textContent = error instanceof Error ? error.message : "Could not submit learner application.";
  }
});
