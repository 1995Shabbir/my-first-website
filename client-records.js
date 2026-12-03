const recordsBody = document.querySelector("#records-table-body");
const recordsStatus = document.querySelector("#records-status");
const recordsEmpty = document.querySelector("#records-empty");
const recordSearch = document.querySelector("#record-search");
const recordTypeFilter = document.querySelector("#record-type-filter");
const editorPanel = document.querySelector("#record-editor-panel");
const editorForm = document.querySelector("#record-editor-form");
const editorFields = document.querySelector("#record-editor-fields");

let editingRecord;
let recordData;
let recordSource = "browser";
let recordLoadNotice = "";

const typeLabels = {
  clients: "Client registration",
  bookings: "Service booking",
  contact: "Contact / quote",
  career: "Career application",
  internship: "Internship application",
};

const fieldLabels = {
  fullName: "Full name",
  name: "Full name",
  email: "Email address",
  phone: "Phone number",
  organization: "Business / organization",
  service: "Service",
  subject: "Subject",
  message: "Message",
  track: "Area of interest",
  experience: "Relevant experience",
  education: "Education",
  availability: "Availability",
  resume: "CV / resume link",
  portfolio: "Portfolio / LinkedIn",
  motivation: "Introduction",
  details: "Project details",
  requestedDate: "Preferred date",
  preferredTime: "Preferred time",
  preferredContact: "Preferred contact",
  status: "Status",
};

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function getRows(data) {
  const clients = new Map(data.clients.map((client) => [client.clientId, client]));
  const rows = [];

  data.clients.forEach((record) => {
    rows.push({
      collection: "clients",
      id: record.clientId,
      record,
      type: typeLabels.clients,
      name: record.fullName,
      email: record.email,
      service: record.organization || "—",
      date: record.updatedAt || record.registeredAt,
      status: record.status,
    });
  });

  data.bookings.forEach((record) => {
    const client = clients.get(record.clientId);
    rows.push({
      collection: "bookings",
      id: record.bookingId,
      record,
      type: typeLabels.bookings,
      name: client ? client.fullName : "Client not found",
      email: client ? client.email : "",
      service: record.service,
      date: record.requestedAt,
      status: record.status,
    });
  });

  data.submissions.forEach((record) => {
    const fields = record.fields || {};
    rows.push({
      collection: "submissions",
      id: record.submissionId,
      record,
      type: typeLabels[record.type] || "Website form",
      name: fields.name,
      email: fields.email,
      service: fields.service || fields.track || fields.subject || "—",
      date: record.updatedAt || record.submittedAt,
      status: record.status,
    });
  });

  return rows.sort((left, right) => new Date(right.date) - new Date(left.date));
}

async function loadRecords() {
  try {
    const data = await window.FaizApi.request("/api/records");
    if (!Array.isArray(data.clients) || !Array.isArray(data.bookings) || !Array.isArray(data.submissions)) {
      throw new Error("The MySQL server returned records in an unsupported format.");
    }
    recordSource = "mysql";
    recordLoadNotice = "";
    return data;
  } catch (mysqlError) {
    try {
      recordSource = "browser";
      recordLoadNotice = `MySQL is unavailable (${mysqlError.message}); showing browser-local records only.`;
      return window.FaizClientStore.getData();
    } catch (storageError) {
      throw new Error(`${recordLoadNotice} Browser-local records also failed to load: ${storageError.message}`);
    }
  }
}

async function renderRecords(refreshData = true) {
  let data;
  try {
    data = !refreshData && recordData ? recordData : await loadRecords();
  } catch (error) {
    recordsStatus.textContent = error.message;
    recordsBody.replaceChildren();
    recordsEmpty.hidden = false;
    return;
  }

  recordData = data;
  document.querySelector("#client-count").textContent = String(data.clients.length);
  document.querySelector("#booking-count").textContent = String(data.bookings.length);
  document.querySelector("#submission-count").textContent = String(data.submissions.length);

  const search = recordSearch.value.trim().toLowerCase();
  const selectedType = recordTypeFilter.value;
  const rows = getRows(data).filter((row) => {
    if (selectedType !== "all" && row.collection !== selectedType) return false;
    return !search || JSON.stringify(row).toLowerCase().includes(search);
  });

  recordsBody.replaceChildren();
  recordsEmpty.hidden = rows.length > 0;
  rows.forEach((row) => {
    const tableRow = createElement("tr", "record-row");
    const referenceCell = createElement("td");
    referenceCell.append(createElement("strong", "record-id", row.id));
    const viewLink = createElement("a", "record-view-link", "View");
    viewLink.href = `client.html?id=${encodeURIComponent(row.id)}`;
    referenceCell.append(viewLink);

    const typeCell = createElement("td", "", row.type);
    const clientCell = createElement("td");
    clientCell.append(createElement("strong", "", row.name || "—"), createElement("span", "record-email", row.email || ""));
    const serviceCell = createElement("td", "", row.service || "—");
    const dateCell = createElement("td", "", formatDate(row.date));
    const statusCell = createElement("td");
    statusCell.append(createElement("span", "record-status", row.status || "—"));

    const actions = createElement("td");
    const actionGroup = createElement("div", "record-row-actions");
    const editButton = createElement("button", "records-action-button", "Edit");
    editButton.type = "button";
    editButton.dataset.action = "edit";
    editButton.dataset.collection = row.collection;
    editButton.dataset.id = row.id;
    const deleteButton = createElement("button", "records-action-button danger", "Delete");
    deleteButton.type = "button";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.collection = row.collection;
    deleteButton.dataset.id = row.id;
    actionGroup.append(editButton, deleteButton);
    actions.append(actionGroup);

    tableRow.append(referenceCell, typeCell, clientCell, serviceCell, dateCell, statusCell, actions);
    recordsBody.append(tableRow);
  });
  const source = recordSource === "mysql" ? "local MySQL database" : "this browser";
  recordsStatus.textContent = `${rows.length} record${rows.length === 1 ? "" : "s"} shown from ${source}.${recordLoadNotice ? ` ${recordLoadNotice}` : ""}`;
}

function editorSpecs(row) {
  if (row.collection === "clients") {
    return [
      { key: "fullName", value: row.record.fullName, type: "text", required: true },
      { key: "email", value: row.record.email, type: "email", required: true },
      { key: "phone", value: row.record.phone, type: "tel" },
      { key: "organization", value: row.record.organization, type: "text" },
      { key: "status", value: row.record.status, options: ["Registered", "Active", "Inactive", "Archived"] },
    ];
  }

  if (row.collection === "bookings") {
    return [
      {
        key: "service",
        value: row.record.service,
        options: [
          "Web & App Development",
          "Cloud & IT Infrastructure",
          "Business Automation",
          "Cybersecurity & Backup",
          "UI/UX & Digital Design",
          "IT Consulting & Support",
          "Network & Wi-Fi Setup",
          "Data Backup & Recovery Planning",
          "E-commerce Solutions",
          "SEO & Digital Presence",
          "Software & API Integration",
          "Database & Reporting",
          "Other / Not sure yet",
        ],
        required: true,
      },
      { key: "requestedDate", value: row.record.requestedDate, type: "date", required: true },
      { key: "preferredTime", value: row.record.preferredTime, options: ["9:00 AM - 11:00 AM", "11:00 AM - 1:00 PM", "1:00 PM - 3:00 PM", "3:00 PM - 6:00 PM"] },
      { key: "preferredContact", value: row.record.preferredContact, options: ["Email", "Phone", "Either"] },
      { key: "details", value: row.record.details, type: "textarea", required: true },
      { key: "status", value: row.record.status, options: ["Requested", "Confirmed", "In progress", "Completed", "Cancelled"] },
    ];
  }

  const fields = row.record.fields || {};
  const specs = Object.entries(fields).map(([key, value]) => ({
    key,
    value,
    type: key === "email" ? "email" : key === "phone" ? "tel" : ["message", "motivation"].includes(key) ? "textarea" : key === "resume" || key === "portfolio" ? "url" : "text",
    required: ["name", "email"].includes(key),
  }));
  specs.push({ key: "status", value: row.record.status, options: ["New", "In review", "Responded", "Closed"] });
  return specs;
}

function makeEditorField(spec, index) {
  const wrapper = createElement("div", "record-editor-field");
  if (spec.type === "textarea") wrapper.classList.add("record-editor-field-wide");
  const id = `record-field-${index}`;
  const label = createElement("label", "", fieldLabels[spec.key] || spec.key);
  label.htmlFor = id;

  let input;
  if (spec.options) {
    input = document.createElement("select");
    spec.options.forEach((optionValue) => {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = optionValue;
      input.append(option);
    });
  } else if (spec.type === "textarea") {
    input = document.createElement("textarea");
    input.rows = 4;
  } else {
    input = document.createElement("input");
    input.type = spec.type || "text";
  }

  input.id = id;
  input.name = spec.key;
  input.value = spec.value === undefined || spec.value === null ? "" : String(spec.value);
  if (spec.required) input.required = true;
  if (spec.type === "url") input.maxLength = 500;
  wrapper.append(label, input);
  return wrapper;
}

function openEditor(row) {
  editingRecord = row;
  document.querySelector("#editor-title").textContent = `Edit ${row.type}: ${row.id}`;
  editorFields.replaceChildren(...editorSpecs(row).map(makeEditorField));
  editorPanel.hidden = false;
  editorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeEditor() {
  editorPanel.hidden = true;
  editorFields.replaceChildren();
  editorForm.reset();
  editingRecord = null;
}

async function deleteSelectedRecord(collection, id) {
  const data = recordData || await loadRecords();
  const row = getRows(data).find((item) => item.collection === collection && item.id === id);
  if (!row) {
    await renderRecords();
    recordsStatus.textContent = "Record was not found. The list has been refreshed.";
    return;
  }

  const source = recordSource === "mysql" ? "the local MySQL database" : "this browser";
  let message = `Delete ${row.type} ${id} from ${source}? This cannot be undone.`;
  if (collection === "clients") {
    const bookings = data.bookings.filter((item) => item.clientId === id).length;
    const submissions = data.submissions.filter((item) => item.clientId === id).length;
    message += ` Related records will also be deleted: ${bookings} booking(s) and ${submissions} form submission(s).`;
  }
  if (!window.confirm(message)) return;

  const removed = recordSource === "mysql"
    ? await window.FaizApi.request(`/api/records/${collection}/${encodeURIComponent(id)}`, { method: "DELETE" })
    : window.FaizClientStore.deleteRecord(collection, id);
  if (editingRecord && editingRecord.id === id) closeEditor();
  await renderRecords();
  recordsStatus.textContent = `Deleted ${removed.clients} client, ${removed.bookings} booking(s), and ${removed.submissions} form submission(s) from ${source}.`;
}

recordsBody.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  try {
    const data = recordData || await loadRecords();
    const row = getRows(data).find((item) => item.collection === button.dataset.collection && item.id === button.dataset.id);
    if (button.dataset.action === "edit" && row) openEditor(row);
    if (button.dataset.action === "delete") await deleteSelectedRecord(button.dataset.collection, button.dataset.id);
  } catch (error) {
    recordsStatus.textContent = error.message;
  }
});

editorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!editingRecord || !editorForm.reportValidity()) return;

  const formValues = new FormData(editorForm);
  const changes = {};
  if (editingRecord.collection === "submissions") {
    changes.fields = {};
    formValues.forEach((value, key) => {
      if (key !== "status") changes.fields[key] = value;
      else changes.status = value;
    });
  } else {
    formValues.forEach((value, key) => {
      changes[key] = value;
    });
  }

  try {
    if (recordSource === "mysql") {
      await window.FaizApi.request(
        `/api/records/${editingRecord.collection}/${encodeURIComponent(editingRecord.id)}`,
        { method: "PATCH", body: JSON.stringify(changes) },
      );
    } else {
      window.FaizClientStore.updateRecord(editingRecord.collection, editingRecord.id, changes);
    }
    closeEditor();
    await renderRecords();
    recordsStatus.textContent = recordSource === "mysql"
      ? "Changes saved to the local MySQL database."
      : "Changes saved to this browser.";
  } catch (error) {
    recordsStatus.textContent = error.message;
  }
});

async function exportLocalBackup() {
  const data = recordData || await loadRecords();
  const backup = {
    exportedAt: new Date().toISOString(),
    warning: "This backup contains personal data. Store it securely.",
    source: recordSource === "mysql" ? "local MySQL database" : "this browser",
    ...data,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `faiz-client-records-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(objectUrl);
  recordsStatus.textContent = "A local JSON backup was downloaded. Store it securely.";
}

recordSearch.addEventListener("input", () => { void renderRecords(false); });
recordTypeFilter.addEventListener("change", () => { void renderRecords(false); });
document.querySelector("#export-records").addEventListener("click", async () => {
  try {
    await exportLocalBackup();
  } catch (error) {
    recordsStatus.textContent = error.message;
  }
});
document.querySelector("#cancel-edit").addEventListener("click", closeEditor);
document.querySelector("#cancel-edit-secondary").addEventListener("click", closeEditor);

void renderRecords();
