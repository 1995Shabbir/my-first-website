const lookupForm = document.querySelector("#client-lookup-form");
const referenceField = document.querySelector("#record-reference");
const clientResults = document.querySelector("#client-results");
const lookupStatus = document.querySelector("#lookup-status");

function makeElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatValue(value) {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function appendDetails(container, entries) {
  const list = makeElement("dl", "client-details-list");
  entries.forEach(([label, value]) => {
    const item = makeElement("div", "client-detail-item");
    item.append(makeElement("dt", "", label), makeElement("dd", "", formatValue(value)));
    list.append(item);
  });
  container.append(list);
}

function appendSubmission(container, submission) {
  const fields = submission.fields || {};
  const title = submission.type === "contact"
    ? "Contact / quote enquiry"
    : submission.type === "career"
      ? "Career application"
      : submission.type === "internship"
        ? "Internship application"
        : "Website form";
  const card = makeElement("article", "client-detail-card submission-card");
  card.append(
    makeElement("h3", "", title),
    makeElement("p", "record-reference", `${submission.submissionId} · ${formatDate(submission.submittedAt)}`),
  );
  const entries = Object.entries(fields).map(([key, value]) => [
    key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase()),
    value,
  ]);
  entries.push(["Status", submission.status || "New"]);
  card.append(makeElement("div", "client-detail-scroll"));
  appendDetails(card.lastElementChild, entries);
  container.append(card);
}

async function renderLookup(reference) {
  const id = reference.trim().toUpperCase();
  if (!/^(CL|BK|FR)-[A-F0-9]{12}$/.test(id)) {
    clientResults.replaceChildren(makeElement("p", "records-empty", "Enter a valid client, booking, or form record ID."));
    lookupStatus.textContent = "IDs begin with CL-, BK-, or FR- followed by 12 hexadecimal characters.";
    return;
  }

  let data;
  let source;
  let fallbackMessage = "";
  try {
    data = await window.FaizApi.request(`/api/lookup?id=${encodeURIComponent(id)}`);
    source = "MySQL";
  } catch (mysqlError) {
    try {
      data = window.FaizClientStore.getData();
      source = "browser";
      fallbackMessage = `MySQL is unavailable (${mysqlError.message}); showing browser-local records only.`;
    } catch (storageError) {
      lookupStatus.textContent = `${mysqlError.message} Browser-local records also failed to load: ${storageError.message}`;
      return;
    }
  }

  const clientById = data.clients.find((client) => client.clientId.toUpperCase() === id);
  const booking = data.bookings.find((item) => item.bookingId.toUpperCase() === id);
  const submission = data.submissions.find((item) => item.submissionId.toUpperCase() === id);
  const clientId = clientById
    ? clientById.clientId
    : booking
      ? booking.clientId
      : submission
        ? submission.clientId
        : "";
  const client = clientById || data.clients.find((item) => item.clientId === clientId);

  if (!client && !booking && !submission) {
    clientResults.replaceChildren(makeElement("p", "records-empty", "No matching record was found."));
    lookupStatus.textContent = source === "MySQL"
      ? "No matching record was found in the local MySQL database."
      : `${fallbackMessage} Check the ID and make sure you are using the same browser and device where the form was submitted.`;
    return;
  }

  lookupStatus.textContent = source === "MySQL"
    ? "Record loaded from the local MySQL database."
    : fallbackMessage;
  const fragment = document.createDocumentFragment();

  if (client) {
    const profileCard = makeElement("section", "client-detail-card");
    profileCard.append(
      makeElement("span", "section-kicker", "CLIENT PROFILE"),
      makeElement("h2", "", client.fullName || "Client"),
    );
    appendDetails(profileCard, [
      ["Registration ID", client.clientId],
      ["Email", client.email],
      ["Phone", client.phone],
      ["Business / organization", client.organization],
      ["Preferred contact", client.preferredContact],
      ["Client status", client.status],
      ["Registered", formatDate(client.registeredAt)],
      ["Last updated", formatDate(client.updatedAt)],
      ["Consent recorded", formatDate(client.consentCapturedAt)],
    ]);
    fragment.append(profileCard);
  }

  const relatedBookings = data.bookings
    .filter((item) => client ? item.clientId === client.clientId : item.bookingId === id)
    .sort((left, right) => new Date(right.requestedAt) - new Date(left.requestedAt));
  if (relatedBookings.length) {
    const section = makeElement("section", "client-results-section");
    section.append(makeElement("h2", "", "Service bookings"));
    relatedBookings.forEach((item) => {
      const card = makeElement("article", "client-detail-card");
      card.append(
        makeElement("h3", "", item.service || "Service request"),
        makeElement("p", "record-reference", `Booking ID: ${item.bookingId}`),
      );
      appendDetails(card, [
        ["Status", item.status],
        ["Requested date", item.requestedDate],
        ["Preferred time", item.preferredTime],
        ["Preferred contact", item.preferredContact],
        ["Request details", item.details],
        ["Submitted", formatDate(item.requestedAt)],
        ["Last updated", formatDate(item.updatedAt)],
      ]);
      section.append(card);
    });
    fragment.append(section);
  }

  const relatedSubmissions = data.submissions
    .filter((item) => client
      ? item.clientId === client.clientId || String(item.fields.email || "").toLowerCase() === client.email.toLowerCase()
      : item.submissionId === id)
    .sort((left, right) => new Date(right.submittedAt) - new Date(left.submittedAt));
  if (relatedSubmissions.length) {
    const section = makeElement("section", "client-results-section");
    section.append(makeElement("h2", "", "Related website forms"));
    relatedSubmissions.forEach((item) => appendSubmission(section, item));
    fragment.append(section);
  }

  clientResults.replaceChildren(fragment);
}

lookupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!lookupForm.reportValidity()) return;
  void renderLookup(referenceField.value);
});

const requestedId = new URLSearchParams(window.location.search).get("id");
if (requestedId) {
  referenceField.value = requestedId;
  void renderLookup(requestedId);
}
