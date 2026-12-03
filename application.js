document.querySelectorAll("[data-application-form]").forEach((form) => {
  const status = form.querySelector(".application-status");
  const submitButton = form.querySelector('button[type="submit"]');

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!form.reportValidity()) return;

    const values = new FormData(form);
    if (values.get("companyWebsite")) return;

    const formFields = {};
    values.forEach((value, key) => {
      formFields[key] = String(value);
    });
    const applicationType = form.dataset.applicationType || "Application";
    let localRecordId = "";
    let localStorageError = "";
    try {
      localRecordId = window.FaizClientStore.saveSubmission(applicationType.toLowerCase(), formFields);
    } catch (error) {
      console.error("Could not save application in local browser storage.", error);
      localStorageError = error.message;
    }

    const track = String(values.get("track") || "");
    const details = [
      `Application type: ${applicationType}`,
      `Area of interest: ${track}`,
      values.get("education") && `Education: ${values.get("education")}`,
      values.get("experience") && `Relevant experience: ${values.get("experience")}`,
      values.get("availability") && `Availability: ${values.get("availability")}`,
      values.get("resume") && `CV / resume: ${values.get("resume")}`,
      values.get("portfolio") && `Portfolio / LinkedIn: ${values.get("portfolio")}`,
      `Introduction: ${values.get("motivation")}`,
    ].filter(Boolean);

    const payload = {
      name: values.get("name"),
      email: values.get("email"),
      phone: values.get("phone"),
      service: `${applicationType} application`,
      subject: `${applicationType} application: ${track}`,
      message: details.join("\n"),
      companyWebsite: values.get("companyWebsite"),
    };
    const endpoint = window.FAIZ_SHEETS_ENDPOINT;
    const consent = values.get("consent") === "on";

    submitButton.disabled = true;
    status.textContent = localRecordId
      ? `Saved in this browser as ${localRecordId}. Saving to local MySQL...`
      : "Browser-local save failed. Saving the application to local MySQL...";

    const mysqlRequest = window.FaizApi.request("/api/submissions", {
      method: "POST",
      body: JSON.stringify({
        type: applicationType.toLowerCase(),
        submissionId: localRecordId || undefined,
        consent,
        fields: formFields,
      }),
    }).then((result) => {
      return `MySQL record ${result.submissionId} saved on this computer.`;
    }).catch((error) => {
      console.error("Could not save application to local MySQL.", error);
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
        console.error("Could not send application to Google Sheets.", error);
        return "The Google Sheets request failed.";
      })
      : Promise.resolve("Google Sheets is not connected.");

    Promise.all([mysqlRequest, sheetsRequest]).then((messages) => {
      const localMessage = localRecordId
        ? `Browser-local copy: ${localRecordId}.`
        : `Browser-local save failed: ${localStorageError.replace(/[.!?]+$/, "")}.`;
      status.textContent = `${localMessage} ${messages.join(" ")}`;
    }).finally(() => {
      submitButton.disabled = false;
    });
  });
});
