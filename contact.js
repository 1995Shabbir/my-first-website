const contactForm = document.querySelector("#contact-form");
const formStatus = document.querySelector("#form-status");

const requestedService = new URLSearchParams(window.location.search).get("service");
const courseField = contactForm.querySelector("#course");
if (requestedService && [...courseField.options].some((option) => option.value === requestedService)) {
  courseField.value = requestedService;
}

contactForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!contactForm.reportValidity()) return;

  const submitButton = contactForm.querySelector('button[type="submit"]');
  const formData = new FormData(contactForm);
  if (formData.get("companyWebsite")) return;

  const selectedCourse = courseField.selectedOptions[0];
  const payload = {
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    service: selectedCourse ? selectedCourse.textContent.trim() : "",
    subject: formData.get("subject"),
    message: formData.get("message"),
    companyWebsite: formData.get("companyWebsite"),
  };

  let localRecordId = "";
  let localStorageError = "";
  try {
    localRecordId = window.FaizClientStore.saveSubmission("contact", {
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      service: payload.service,
      subject: payload.subject,
      message: payload.message,
      consent: true,
    });
  } catch (error) {
    console.error("Could not save contact enquiry in local browser storage.", error);
    localStorageError = error.message;
  }

  const endpoint = window.FAIZ_SHEETS_ENDPOINT;
  submitButton.disabled = true;
  submitButton.textContent = "Sending...";
  formStatus.textContent = localRecordId
    ? `Saved in this browser as ${localRecordId}. Saving to local MySQL...`
    : "Browser-local save failed. Saving the enquiry to local MySQL...";

  const mysqlRequest = window.FaizApi.request("/api/submissions", {
    method: "POST",
    body: JSON.stringify({
      type: "contact",
      submissionId: localRecordId || undefined,
      consent: true,
      fields: {
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        service: payload.service,
        subject: payload.subject,
        message: payload.message,
      },
    }),
  }).then((result) => {
    return `MySQL record ${result.submissionId} saved on this computer.`;
  }).catch((error) => {
    console.error("Could not save contact enquiry to local MySQL.", error);
    return `MySQL save failed: ${error.message.replace(/[.!?]+$/, "")}. The browser-local copy is still available.`;
  });

  const sheetsRequest = endpoint
    ? fetch(endpoint, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    }).then(() => {
      return "The Google Sheets request was sent, but its response cannot be confirmed here; verify the Sheet.";
    }).catch((error) => {
      console.error("Could not send enquiry to Google Sheets.", error);
      return "The Google Sheets request failed.";
    })
    : Promise.resolve("Google Sheets is not connected.");

  Promise.all([mysqlRequest, sheetsRequest]).then((messages) => {
    const localMessage = localRecordId
      ? `Browser-local copy: ${localRecordId}.`
      : `Browser-local save failed: ${localStorageError.replace(/[.!?]+$/, "")}.`;
    formStatus.textContent = `${localMessage} ${messages.join(" ")}`;
  }).finally(() => {
    submitButton.disabled = false;
    submitButton.innerHTML = 'Send enquiry <span aria-hidden="true">→</span>';
  });
});
