const bookingForm = document.querySelector("#booking-form");
const bookingStatus = document.querySelector("#booking-status");
const requestedDateField = document.querySelector("#requested-date");

const today = new Date();
const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
  .toISOString()
  .slice(0, 10);
requestedDateField.min = localToday;

bookingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!bookingForm.reportValidity()) return;

  const values = new FormData(bookingForm);
  if (values.get("companyWebsite")) return;

  const submitButton = bookingForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  bookingStatus.textContent = "Saving your booking securely on the server…";

  const payload = {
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

  try {
    const result = await window.FaizApi.request("/api/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    bookingStatus.textContent = `Booking saved. Client ID: ${result.clientId}; booking ID: ${result.bookingId}. Keep these references for your records.`;
    bookingForm.reset();
    requestedDateField.min = localToday;
  } catch (error) {
    bookingStatus.textContent = `The booking could not be saved to the server: ${error.message}. Please try again later or contact us directly.`;
  } finally {
    submitButton.disabled = false;
  }
});
