const bookingForm = document.querySelector("#booking-form");
const bookingStatus = document.querySelector("#booking-status");
const requestedDateField = document.querySelector("#requested-date");

const today = new Date();
const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
  .toISOString()
  .slice(0, 10);
requestedDateField.min = localToday;

bookingForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!bookingForm.reportValidity()) return;

  const values = new FormData(bookingForm);
  if (values.get("companyWebsite")) return;

  const submitButton = bookingForm.querySelector('button[type="submit"]');
  const payload = {
    action: "clientBooking",
    name: values.get("name"),
    email: values.get("email"),
    phone: values.get("phone"),
    organization: values.get("organization"),
    service: values.get("service"),
    requestedDate: values.get("requestedDate"),
    preferredTime: values.get("preferredTime"),
    preferredContact: values.get("preferredContact"),
    details: values.get("details"),
    consent: values.get("consent") === "on",
    companyWebsite: values.get("companyWebsite"),
  };

  let localRecord;
  let localStorageError = "";
  try {
    localRecord = window.FaizClientStore.saveBooking(payload);
  } catch (error) {
    console.error("Could not save client booking in local browser storage.", error);
    localStorageError = error.message;
  }

  const localMessage = localRecord
    ? `Client ID ${localRecord.clientId}; booking ID ${localRecord.bookingId}`
    : `Browser-local save failed: ${localStorageError.replace(/[.!?]+$/, "")}`;
  const endpoint = window.FAIZ_SHEETS_ENDPOINT;
  submitButton.disabled = true;
  if (localRecord) {
    payload.clientId = localRecord.clientId;
    payload.bookingId = localRecord.bookingId;
  }
  bookingStatus.textContent = `${localRecord ? "Saved in this browser. " : ""}${localMessage}. Saving to local MySQL...`;

  const mysqlRequest = window.FaizApi.request("/api/bookings", {
    method: "POST",
    body: JSON.stringify(payload),
  }).then((result) => ({ result })).catch((error) => {
    console.error("Could not save client booking to local MySQL.", error);
    return { error };
  });

  const sheetsRequest = mysqlRequest.then(({ result }) => {
    if (!endpoint) return "Google Sheets is not connected.";
    const sheetsPayload = {
      ...payload,
      clientId: result ? result.clientId : localRecord ? localRecord.clientId : undefined,
      bookingId: result ? result.bookingId : localRecord ? localRecord.bookingId : undefined,
    };
    return fetch(endpoint, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(sheetsPayload),
    }).then(() => {
      return "The Google Sheets request was sent, but its response cannot be confirmed here; verify the Sheet.";
    }).catch((error) => {
      console.error("Could not send client booking request to Google Sheets.", error);
      return "The Google Sheets request failed.";
    });
  }).catch((error) => {
    console.error("Could not process the Google Sheets booking request.", error);
    return "The Google Sheets request failed.";
  });

  Promise.all([mysqlRequest, sheetsRequest]).then(([mysqlOutcome, sheetsMessage]) => {
    const mysqlMessage = mysqlOutcome.result
      ? `MySQL client ID ${mysqlOutcome.result.clientId}; booking ID ${mysqlOutcome.result.bookingId}.`
      : `MySQL save failed: ${mysqlOutcome.error.message.replace(/[.!?]+$/, "")}${localRecord ? ". The browser-local copy is still available." : ""}`;
    bookingStatus.textContent = `${localRecord ? `Browser-local copy: ${localMessage}. ` : `${localMessage} `}${mysqlMessage} ${sheetsMessage}`;
  }).finally(() => {
    submitButton.disabled = false;
  });
});
