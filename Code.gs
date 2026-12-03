const SHEET_NAME = "Enquiries";
const HEADERS = ["Timestamp", "Name", "Email", "Phone", "Service", "Subject", "Message"];
const CLIENTS_SHEET_NAME = "Clients";
const CLIENTS_HEADERS = ["Client ID", "Registered At", "Updated At", "Full Name", "Email", "Phone", "Organization", "Preferred Contact", "Consent Captured At", "Client Status"];
const BOOKINGS_SHEET_NAME = "Bookings";
const BOOKINGS_HEADERS = ["Booking ID", "Client ID", "Requested At", "Service", "Project Details", "Preferred Date", "Preferred Time", "Preferred Contact", "Booking Status"];

function setupSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error("Open Apps Script from the Google Sheet using Extensions > Apps Script.");
  }

  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", spreadsheet.getId());
  initializeSheet(spreadsheet, SHEET_NAME, HEADERS);
  initializeSheet(spreadsheet, CLIENTS_SHEET_NAME, CLIENTS_HEADERS);
  initializeSheet(spreadsheet, BOOKINGS_SHEET_NAME, BOOKINGS_HEADERS);
}

function doPost(event) {
  try {
    if (!event || !event.postData || !event.postData.contents) {
      return jsonResponse({ ok: false, error: "Missing form data." });
    }

    const data = JSON.parse(event.postData.contents);
    if (data.companyWebsite) {
      return jsonResponse({ ok: true });
    }

    const action = cleanValue(data.action, 40);
    if (action === "clientBooking") {
      return saveClientBooking(data);
    }
    if (action) {
      return jsonResponse({ ok: false, error: "Unsupported form action." });
    }

    return saveEnquiry(data);
  } catch (error) {
    console.error("Form submission failed.", error);
    return jsonResponse({ ok: false, error: "Could not save submission." });
  }
}

function saveEnquiry(data) {
  const name = cleanValue(data.name, 120);
  const email = cleanValue(data.email, 254);
  const phone = cleanValue(data.phone, 40);
  const service = cleanValue(data.service, 120);
  const subject = cleanValue(data.subject, 180);
  const message = cleanValue(data.message, 5000);

  if (!name || !subject || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ ok: false, error: "Please provide valid required fields." });
  }

  const spreadsheet = getConfiguredSpreadsheet();
  const sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) {
    throw new Error(`Sheet "${SHEET_NAME}" is missing. Run setupSheet() first.`);
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet.appendRow([
      new Date(),
      safeCell(name),
      safeCell(email),
      safeCell(phone),
      safeCell(service),
      safeCell(subject),
      safeCell(message),
    ]);
  } finally {
    lock.releaseLock();
  }

  return jsonResponse({ ok: true });
}

function saveClientBooking(data) {
  const name = cleanValue(data.name, 120);
  const email = cleanValue(data.email, 254).toLowerCase();
  const phone = cleanValue(data.phone, 40);
  const requestedClientId = cleanValue(data.clientId, 20);
  const requestedBookingId = cleanValue(data.bookingId, 20);
  const organization = cleanValue(data.organization, 160);
  const service = cleanValue(data.service, 120);
  const requestedDate = cleanValue(data.requestedDate, 10);
  const preferredTime = cleanValue(data.preferredTime, 40);
  const preferredContact = cleanValue(data.preferredContact, 20);
  const details = cleanValue(data.details, 5000);
  const allowedServices = [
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
  ];
  const allowedTimes = [
    "9:00 AM - 11:00 AM",
    "11:00 AM - 1:00 PM",
    "1:00 PM - 3:00 PM",
    "3:00 PM - 6:00 PM",
  ];
  const allowedContactMethods = ["Email", "Phone", "Either"];

  if (
    !name ||
    !phone ||
    !details ||
    data.consent !== true ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !allowedServices.includes(service) ||
    !isValidDate(requestedDate) ||
    !allowedTimes.includes(preferredTime) ||
    !allowedContactMethods.includes(preferredContact)
  ) {
    return jsonResponse({ ok: false, error: "Please provide valid required booking details." });
  }

  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  if (requestedDate < today) {
    return jsonResponse({ ok: false, error: "The preferred date cannot be in the past." });
  }

  const spreadsheet = getConfiguredSpreadsheet();
  const clientsSheet = spreadsheet.getSheetByName(CLIENTS_SHEET_NAME);
  const bookingsSheet = spreadsheet.getSheetByName(BOOKINGS_SHEET_NAME);
  if (!clientsSheet || !bookingsSheet) {
    throw new Error("Client and booking tabs are missing. Run setupSheet() first.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const now = new Date();
    const existingClientRow = findClientRowByEmail(clientsSheet, email);
    let clientId;

    if (existingClientRow) {
      clientId = String(clientsSheet.getRange(existingClientRow, 1).getValue());
      clientsSheet.getRange(existingClientRow, 3, 1, 7).setValues([[
        now,
        safeCell(name),
        safeCell(email),
        safeCell(phone),
        safeCell(organization),
        safeCell(preferredContact),
        now,
      ]]);
    } else {
      clientId = isRecordId(requestedClientId, "CL") && !recordIdExists(clientsSheet, requestedClientId)
        ? requestedClientId
        : createRecordId("CL");
      clientsSheet.appendRow([
        clientId,
        now,
        now,
        safeCell(name),
        safeCell(email),
        safeCell(phone),
        safeCell(organization),
        safeCell(preferredContact),
        now,
        "Registered",
      ]);
    }

    const bookingId = isRecordId(requestedBookingId, "BK") && !recordIdExists(bookingsSheet, requestedBookingId)
      ? requestedBookingId
      : createRecordId("BK");
    bookingsSheet.appendRow([
      bookingId,
      clientId,
      now,
      safeCell(service),
      safeCell(details),
      requestedDate,
      safeCell(preferredTime),
      safeCell(preferredContact),
      "Requested",
    ]);

    return jsonResponse({ ok: true, clientId, bookingId });
  } finally {
    lock.releaseLock();
  }
}

function initializeSheet(spreadsheet, name, headers) {
  const sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return sheet;
}

function getConfiguredSpreadsheet() {
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!spreadsheetId) {
    throw new Error("Spreadsheet ID is not configured. Run setupSheet() first.");
  }
  return SpreadsheetApp.openById(spreadsheetId);
}

function findClientRowByEmail(sheet, email) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;

  const emails = sheet.getRange(2, 5, lastRow - 1, 1).getValues();
  for (let index = 0; index < emails.length; index += 1) {
    if (String(emails[index][0]).trim().toLowerCase() === email) {
      return index + 2;
    }
  }
  return 0;
}

function createRecordId(prefix) {
  return `${prefix}-${Utilities.getUuid().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

function isRecordId(value, prefix) {
  return new RegExp(`^${prefix}-[A-F0-9]{12}$`).test(value);
}

function recordIdExists(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  return ids.some((row) => row[0] === id);
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function cleanValue(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

function safeCell(value) {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
