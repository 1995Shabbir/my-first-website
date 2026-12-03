const crypto = require("node:crypto");
const dotenv = require("dotenv");
const mysql = require("mysql2/promise");

dotenv.config();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECORD_ID_PATTERN = /^([A-Z]{2})-([A-F0-9]{12})$/;
const ALLOWED_SERVICES = [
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
const ALLOWED_TIMES = [
  "9:00 AM - 11:00 AM",
  "11:00 AM - 1:00 PM",
  "1:00 PM - 3:00 PM",
  "3:00 PM - 6:00 PM",
];
const ALLOWED_CONTACT_METHODS = ["Email", "Phone", "Either"];
const ALLOWED_SUBMISSION_FIELDS = {
  contact: ["name", "email", "phone", "service", "subject", "message"],
  career: ["name", "email", "phone", "track", "experience", "resume", "portfolio", "motivation"],
  internship: ["name", "email", "phone", "track", "education", "availability", "resume", "portfolio", "motivation"],
};
const SUBMISSION_FIELD_LIMITS = {
  name: 120,
  email: 254,
  phone: 40,
  service: 120,
  subject: 180,
  message: 5000,
  track: 160,
  experience: 3000,
  education: 2000,
  availability: 500,
  resume: 500,
  portfolio: 500,
  motivation: 5000,
};
const CLIENT_STATUSES = ["Registered", "Active", "Inactive", "Archived"];
const BOOKING_STATUSES = ["Requested", "Confirmed", "In progress", "Completed", "Cancelled"];
const SUBMISSION_STATUSES = ["New", "In review", "Responded", "Closed"];
const MAX_BODY_BYTES = 1024 * 1024;
const LOOPBACK_DB_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
let pool;

function databaseIsConfigured() {
  const port = Number(process.env.DB_PORT || 3306);
  return Boolean(
    process.env.DB_HOST &&
    process.env.DB_NAME &&
    process.env.DB_USER &&
    process.env.DB_PASSWORD !== undefined &&
    Number.isInteger(port) &&
    port > 0 &&
    port < 65536,
  );
}

function getPool() {
  if (!databaseIsConfigured()) {
    throw httpError(503, "MySQL is not configured. Copy .env.example to .env and enter your local database settings.");
  }
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: "Z",
      dateStrings: true,
      charset: "utf8mb4",
      allowPublicKeyRetrieval: LOOPBACK_DB_HOSTS.has(process.env.DB_HOST.toLowerCase()),
    });
  }
  return pool;
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

function isLoopbackRequest(request) {
  const address = request.socket.remoteAddress;
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

function parseDateTime(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString();
  const normalized = String(value).replace(" ", "T");
  return /(?:Z|[+-]\d{2}:\d{2})$/.test(normalized) ? normalized : `${normalized}Z`;
}

function mapClient(row) {
  return {
    clientId: row.client_id,
    registeredAt: parseDateTime(row.registered_at),
    updatedAt: parseDateTime(row.updated_at),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    organization: row.organization,
    preferredContact: row.preferred_contact,
    consentCapturedAt: parseDateTime(row.consent_captured_at),
    status: row.client_status,
  };
}

function mapBooking(row) {
  return {
    bookingId: row.booking_id,
    clientId: row.client_id,
    requestedAt: parseDateTime(row.requested_at),
    updatedAt: parseDateTime(row.updated_at),
    service: row.service,
    details: row.details,
    requestedDate: String(row.requested_date).slice(0, 10),
    preferredTime: row.preferred_time,
    preferredContact: row.preferred_contact,
    status: row.status,
  };
}

function parseFields(value) {
  if (typeof value !== "string") return value && typeof value === "object" ? value : {};
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`A stored form record contains invalid JSON: ${error.message}`);
  }
}

function mapSubmission(row) {
  return {
    submissionId: row.submission_id,
    clientId: row.client_id || "",
    type: row.submission_type,
    submittedAt: parseDateTime(row.submitted_at),
    updatedAt: parseDateTime(row.updated_at),
    status: row.status,
    consentCapturedAt: parseDateTime(row.consent_captured_at),
    fields: parseFields(row.fields_json),
  };
}

async function getAllRecords(database) {
  const [clientRows] = await database.query(
    "SELECT client_id, registered_at, updated_at, full_name, email, phone, organization, preferred_contact, consent_captured_at, client_status FROM clients ORDER BY registered_at DESC",
  );
  const [bookingRows] = await database.query(
    "SELECT booking_id, client_id, requested_at, updated_at, service, details, requested_date, preferred_time, preferred_contact, status FROM bookings ORDER BY requested_at DESC",
  );
  const [submissionRows] = await database.query(
    "SELECT submission_id, client_id, submission_type, submitted_at, updated_at, email, status, consent_captured_at, fields_json FROM submissions ORDER BY submitted_at DESC",
  );
  return {
    clients: clientRows.map(mapClient),
    bookings: bookingRows.map(mapBooking),
    submissions: submissionRows.map(mapSubmission),
  };
}

function todayLocal() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function textValue(value, label, maxLength, required) {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (required && !normalized) throw httpError(400, `${label} is required.`);
  if (normalized.length > maxLength) throw httpError(400, `${label} is too long.`);
  return normalized;
}

function normalizeEmail(value) {
  return textValue(value, "Email", 254, true).toLowerCase();
}

function validateEmail(value) {
  if (!EMAIL_PATTERN.test(value)) throw httpError(400, "Please provide a valid email address.");
}

function isRecordId(value, prefix) {
  return typeof value === "string" && new RegExp(`^${prefix}-[A-F0-9]{12}$`).test(value);
}

function createRecordId(prefix) {
  return `${prefix}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
}

async function idExists(connection, table, column, id) {
  const [rows] = await connection.query(`SELECT 1 FROM ${table} WHERE ${column} = ? LIMIT 1`, [id]);
  return rows.length > 0;
}

async function createUniqueRecordId(connection, prefix, table, column) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = createRecordId(prefix);
    if (!(await idExists(connection, table, column, id))) return id;
  }
  throw new Error(`Could not create a unique ${prefix} record ID.`);
}

async function chooseRecordId(connection, requestedId, prefix, table, column) {
  if (isRecordId(requestedId, prefix) && !(await idExists(connection, table, column, requestedId))) {
    return requestedId;
  }
  return createUniqueRecordId(connection, prefix, table, column);
}

async function readJsonBody(request) {
  if (!String(request.headers["content-type"] || "").toLowerCase().includes("application/json")) {
    throw httpError(415, "The API expects an application/json request.");
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    request.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        reject(httpError(413, "The request is too large."));
        request.resume();
        return;
      }
      if (!settled) chunks.push(chunk);
    });
    request.on("end", () => {
      if (settled) return;
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          throw httpError(400, "The request body must be a JSON object.");
        }
        resolve(body);
      } catch (error) {
        reject(error.statusCode ? error : httpError(400, "The request body is not valid JSON."));
      }
    });
    request.on("error", (error) => {
      if (!settled) reject(error);
    });
  });
}

async function saveBooking(payload) {
  if (payload.companyWebsite) throw httpError(400, "The booking could not be accepted.");
  if (payload.consent !== true) throw httpError(400, "Consent is required to save a booking.");

  const name = textValue(payload.name, "Name", 120, true);
  const email = normalizeEmail(payload.email);
  validateEmail(email);
  const phone = textValue(payload.phone, "Phone", 40, true);
  const organization = textValue(payload.organization, "Organization", 160, false);
  const service = textValue(payload.service, "Service", 120, true);
  const requestedDate = textValue(payload.requestedDate, "Preferred date", 10, true);
  const preferredTime = textValue(payload.preferredTime, "Preferred time", 40, true);
  const preferredContact = textValue(payload.preferredContact, "Preferred contact", 20, true);
  const details = textValue(payload.details, "Request details", 5000, true);

  if (!ALLOWED_SERVICES.includes(service)) throw httpError(400, "Please select a valid service.");
  if (!isValidDate(requestedDate) || requestedDate < todayLocal()) {
    throw httpError(400, "The preferred date must be today or later.");
  }
  if (!ALLOWED_TIMES.includes(preferredTime)) throw httpError(400, "Please select a valid preferred time.");
  if (!ALLOWED_CONTACT_METHODS.includes(preferredContact)) {
    throw httpError(400, "Please select a valid contact method.");
  }

  const database = getPool();
  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    const [existingClients] = await connection.execute(
      "SELECT client_id FROM clients WHERE email = ? FOR UPDATE",
      [email],
    );
    let clientId;

    if (existingClients.length) {
      clientId = existingClients[0].client_id;
      await connection.execute(
        "UPDATE clients SET updated_at = UTC_TIMESTAMP(3), full_name = ?, phone = ?, organization = ?, preferred_contact = ?, consent_captured_at = UTC_TIMESTAMP(3) WHERE client_id = ?",
        [name, phone, organization, preferredContact, clientId],
      );
    } else {
      clientId = await chooseRecordId(connection, payload.clientId, "CL", "clients", "client_id");
      await connection.execute(
        "INSERT INTO clients (client_id, registered_at, updated_at, full_name, email, phone, organization, preferred_contact, consent_captured_at, client_status) VALUES (?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), 'Registered')",
        [clientId, name, email, phone, organization, preferredContact],
      );
    }

    await connection.execute(
      "UPDATE submissions SET client_id = ? WHERE client_id IS NULL AND email = ?",
      [clientId, email],
    );
    const bookingId = await chooseRecordId(connection, payload.bookingId, "BK", "bookings", "booking_id");
    await connection.execute(
      "INSERT INTO bookings (booking_id, client_id, requested_at, updated_at, service, details, requested_date, preferred_time, preferred_contact, status) VALUES (?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), ?, ?, ?, ?, ?, 'Requested')",
      [bookingId, clientId, service, details, requestedDate, preferredTime, preferredContact],
    );
    await connection.commit();
    return { clientId, bookingId };
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      throw httpError(409, "A matching record was added at the same time. Please submit the booking again.");
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function saveSubmission(payload) {
  if (payload.companyWebsite) throw httpError(400, "The form could not be accepted.");
  const type = textValue(payload.type, "Form type", 20, true).toLowerCase();
  const allowedFields = ALLOWED_SUBMISSION_FIELDS[type];
  if (!allowedFields) throw httpError(400, "Unsupported form type.");
  if (!payload.fields || typeof payload.fields !== "object" || Array.isArray(payload.fields)) {
    throw httpError(400, "Form fields are required.");
  }

  const fields = {};
  allowedFields.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(payload.fields, key)) {
      fields[key] = textValue(
        payload.fields[key],
        key,
        SUBMISSION_FIELD_LIMITS[key] || 500,
        ["name", "email", "subject", "message", "track", "motivation"].includes(key),
      );
    }
  });
  fields.email = normalizeEmail(fields.email);
  validateEmail(fields.email);
  if (!fields.name) throw httpError(400, "Name is required.");
  if (type === "contact" && (!fields.subject || !fields.message)) {
    throw httpError(400, "Subject and message are required.");
  }
  if (type !== "contact" && (!fields.track || !fields.motivation)) {
    throw httpError(400, "Area of interest and introduction are required.");
  }

  const database = getPool();
  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    const [clients] = await connection.execute(
      "SELECT client_id FROM clients WHERE email = ? LIMIT 1",
      [fields.email],
    );
    const clientId = clients.length ? clients[0].client_id : null;
    const submissionId = await chooseRecordId(
      connection,
      payload.submissionId,
      "FR",
      "submissions",
      "submission_id",
    );
    const hasConsent = payload.consent === true || payload.consent === "on";
    if (hasConsent) {
      await connection.execute(
        "INSERT INTO submissions (submission_id, client_id, submission_type, submitted_at, updated_at, email, status, consent_captured_at, fields_json) VALUES (?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), ?, 'New', UTC_TIMESTAMP(3), ?)",
        [submissionId, clientId, type, fields.email, JSON.stringify(fields)],
      );
    } else {
      await connection.execute(
        "INSERT INTO submissions (submission_id, client_id, submission_type, submitted_at, updated_at, email, status, consent_captured_at, fields_json) VALUES (?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), ?, 'New', NULL, ?)",
        [submissionId, clientId, type, fields.email, JSON.stringify(fields)],
      );
    }
    await connection.commit();
    return { clientId: clientId || "", submissionId };
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      throw httpError(409, "This form record already exists. Please submit the form again.");
    }
    throw error;
  } finally {
    connection.release();
  }
}

function validateRecordId(id) {
  if (!RECORD_ID_PATTERN.test(id)) throw httpError(400, "The record ID is invalid.");
}

async function updateRecord(collection, id, changes) {
  validateRecordId(id);
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    throw httpError(400, "Record changes are required.");
  }
  const database = getPool();

  if (collection === "clients") {
    const [rows] = await database.execute("SELECT client_id FROM clients WHERE client_id = ?", [id]);
    if (!rows.length) throw httpError(404, "Client record not found.");
    const columns = {
      fullName: ["full_name", (value) => textValue(value, "Name", 120, true)],
      email: ["email", (value) => normalizeEmail(value)],
      phone: ["phone", (value) => textValue(value, "Phone", 40, false)],
      organization: ["organization", (value) => textValue(value, "Organization", 160, false)],
      status: ["client_status", (value) => {
        const status = textValue(value, "Status", 30, true);
        if (!CLIENT_STATUSES.includes(status)) throw httpError(400, "Please select a valid client status.");
        return status;
      }],
    };
    const updates = [];
    const values = [];
    for (const [key, [column, normalize]] of Object.entries(columns)) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        const value = normalize(changes[key]);
        if (key === "email") {
          validateEmail(value);
          const [duplicates] = await database.execute(
            "SELECT client_id FROM clients WHERE email = ? AND client_id <> ? LIMIT 1",
            [value, id],
          );
          if (duplicates.length) throw httpError(409, "Another client record already uses this email address.");
        }
        updates.push(`${column} = ?`);
        values.push(value);
      }
    }
    if (!updates.length) throw httpError(400, "No editable client fields were provided.");
    updates.push("updated_at = UTC_TIMESTAMP(3)");
    values.push(id);
    await database.execute(`UPDATE clients SET ${updates.join(", ")} WHERE client_id = ?`, values);
    return;
  }

  if (collection === "bookings") {
    const [rows] = await database.execute("SELECT booking_id FROM bookings WHERE booking_id = ?", [id]);
    if (!rows.length) throw httpError(404, "Booking record not found.");
    const columns = {
      service: ["service", (value) => {
        const service = textValue(value, "Service", 120, true);
        if (!ALLOWED_SERVICES.includes(service)) throw httpError(400, "Please select a valid service.");
        return service;
      }],
      details: ["details", (value) => textValue(value, "Request details", 5000, true)],
      requestedDate: ["requested_date", (value) => {
        const date = textValue(value, "Preferred date", 10, true);
        if (!isValidDate(date) || date < todayLocal()) throw httpError(400, "The preferred date must be today or later.");
        return date;
      }],
      preferredTime: ["preferred_time", (value) => {
        const time = textValue(value, "Preferred time", 40, true);
        if (!ALLOWED_TIMES.includes(time)) throw httpError(400, "Please select a valid preferred time.");
        return time;
      }],
      preferredContact: ["preferred_contact", (value) => {
        const method = textValue(value, "Preferred contact", 20, true);
        if (!ALLOWED_CONTACT_METHODS.includes(method)) throw httpError(400, "Please select a valid contact method.");
        return method;
      }],
      status: ["status", (value) => {
        const status = textValue(value, "Status", 30, true);
        if (!BOOKING_STATUSES.includes(status)) throw httpError(400, "Please select a valid booking status.");
        return status;
      }],
    };
    const updates = [];
    const values = [];
    for (const [key, [column, normalize]] of Object.entries(columns)) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        updates.push(`${column} = ?`);
        values.push(normalize(changes[key]));
      }
    }
    if (!updates.length) throw httpError(400, "No editable booking fields were provided.");
    updates.push("updated_at = UTC_TIMESTAMP(3)");
    values.push(id);
    await database.execute(`UPDATE bookings SET ${updates.join(", ")} WHERE booking_id = ?`, values);
    return;
  }

  if (collection === "submissions") {
    const [rows] = await database.execute(
      "SELECT submission_type, email, fields_json FROM submissions WHERE submission_id = ?",
      [id],
    );
    if (!rows.length) throw httpError(404, "Form record not found.");
    const row = rows[0];
    const editableFields = ALLOWED_SUBMISSION_FIELDS[row.submission_type];
    const currentFields = parseFields(row.fields_json);
    const nextFields = { ...currentFields };
    if (changes.fields && typeof changes.fields === "object" && !Array.isArray(changes.fields)) {
      editableFields.forEach((field) => {
        if (Object.prototype.hasOwnProperty.call(changes.fields, field)) {
          nextFields[field] = textValue(
            changes.fields[field],
            field,
            SUBMISSION_FIELD_LIMITS[field] || 500,
            ["name", "email", "subject", "message", "track", "motivation"].includes(field),
          );
        }
      });
    }
    nextFields.email = normalizeEmail(nextFields.email);
    validateEmail(nextFields.email);
    if (!nextFields.name) throw httpError(400, "Name is required.");
    if (row.submission_type === "contact" && (!nextFields.subject || !nextFields.message)) {
      throw httpError(400, "Subject and message are required.");
    }
    if (row.submission_type !== "contact" && (!nextFields.track || !nextFields.motivation)) {
      throw httpError(400, "Area of interest and introduction are required.");
    }
    const status = Object.prototype.hasOwnProperty.call(changes, "status")
      ? textValue(changes.status, "Status", 30, true)
      : null;
    if (status && !SUBMISSION_STATUSES.includes(status)) {
      throw httpError(400, "Please select a valid form status.");
    }
    if (status) {
      await database.execute(
        "UPDATE submissions SET fields_json = ?, email = ?, status = ?, updated_at = UTC_TIMESTAMP(3) WHERE submission_id = ?",
        [JSON.stringify(nextFields), nextFields.email, status, id],
      );
    } else {
      await database.execute(
        "UPDATE submissions SET fields_json = ?, email = ?, updated_at = UTC_TIMESTAMP(3) WHERE submission_id = ?",
        [JSON.stringify(nextFields), nextFields.email, id],
      );
    }
    return;
  }

  throw httpError(404, "Unknown record type.");
}

async function deleteRecord(collection, id) {
  validateRecordId(id);
  const database = getPool();
  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    if (collection === "clients") {
      const [clients] = await connection.execute("SELECT client_id FROM clients WHERE client_id = ?", [id]);
      if (!clients.length) throw httpError(404, "Client record not found.");
      const [bookings] = await connection.execute(
        "SELECT COUNT(*) AS count FROM bookings WHERE client_id = ?",
        [id],
      );
      const [submissions] = await connection.execute(
        "SELECT COUNT(*) AS count FROM submissions WHERE client_id = ?",
        [id],
      );
      await connection.execute("DELETE FROM clients WHERE client_id = ?", [id]);
      await connection.commit();
      return {
        clients: 1,
        bookings: Number(bookings[0].count),
        submissions: Number(submissions[0].count),
      };
    }

    const targets = {
      bookings: ["bookings", "booking_id"],
      submissions: ["submissions", "submission_id"],
    };
    const target = targets[collection];
    if (!target) throw httpError(404, "Unknown record type.");
    const [rows] = await connection.execute(
      `SELECT ${target[1]} FROM ${target[0]} WHERE ${target[1]} = ?`,
      [id],
    );
    if (!rows.length) throw httpError(404, "Record not found.");
    await connection.execute(`DELETE FROM ${target[0]} WHERE ${target[1]} = ?`, [id]);
    await connection.commit();
    return { clients: 0, bookings: collection === "bookings" ? 1 : 0, submissions: collection === "submissions" ? 1 : 0 };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function handleApiRequest(request, response) {
  let url;
  try {
    url = new URL(request.url, "http://127.0.0.1");
  } catch {
    return false;
  }
  if (url.pathname !== "/api" && !url.pathname.startsWith("/api/")) return false;

  if (!isLoopbackRequest(request)) {
    sendJson(response, 403, { error: "The local database API is available only on this computer." });
    return true;
  }

  try {
    if (!databaseIsConfigured()) {
      throw httpError(503, "MySQL is not configured. Copy .env.example to .env and enter your local database settings.");
    }
    const database = getPool();

    if (url.pathname === "/api/health" && request.method === "GET") {
      await database.query("SELECT 1");
      sendJson(response, 200, { ok: true, database: "connected" });
      return true;
    }

    if (url.pathname === "/api/records" && request.method === "GET") {
      sendJson(response, 200, await getAllRecords(database));
      return true;
    }

    if (url.pathname === "/api/lookup" && request.method === "GET") {
      const id = textValue(url.searchParams.get("id") || "", "Record ID", 40, true).toUpperCase();
      validateRecordId(id);
      const data = await getAllRecords(database);
      const clientById = data.clients.find((client) => client.clientId === id);
      const booking = data.bookings.find((item) => item.bookingId === id);
      const submission = data.submissions.find((item) => item.submissionId === id);
      const clientId = clientById ? clientById.clientId : booking ? booking.clientId : submission ? submission.clientId : "";
      const client = clientById || data.clients.find((item) => item.clientId === clientId);
      sendJson(response, 200, {
        clients: client ? [client] : [],
        bookings: data.bookings.filter((item) => client ? item.clientId === client.clientId : item.bookingId === id),
        submissions: data.submissions.filter((item) => client
          ? item.clientId === client.clientId || String(item.fields.email || "").toLowerCase() === client.email.toLowerCase()
          : item.submissionId === id),
      });
      return true;
    }

    if (url.pathname === "/api/bookings" && request.method === "POST") {
      const result = await saveBooking(await readJsonBody(request));
      sendJson(response, 201, { ok: true, ...result });
      return true;
    }

    if (url.pathname === "/api/submissions" && request.method === "POST") {
      const result = await saveSubmission(await readJsonBody(request));
      sendJson(response, 201, { ok: true, ...result });
      return true;
    }

    const recordRoute = url.pathname.match(/^\/api\/records\/(clients|bookings|submissions)\/([^/]+)$/);
    if (recordRoute && request.method === "PATCH") {
      await updateRecord(recordRoute[1], decodeURIComponent(recordRoute[2]), await readJsonBody(request));
      sendJson(response, 200, { ok: true });
      return true;
    }
    if (recordRoute && request.method === "DELETE") {
      sendJson(response, 200, await deleteRecord(recordRoute[1], decodeURIComponent(recordRoute[2])));
      return true;
    }

    sendJson(response, 404, { error: "API route not found." });
    return true;
  } catch (error) {
    console.error("Local MySQL API request failed.", error);
    const databaseUnavailable = ["ECONNREFUSED", "ER_ACCESS_DENIED_ERROR", "ER_BAD_DB_ERROR", "PROTOCOL_CONNECTION_LOST"].includes(error.code);
    const code = error.statusCode || (error.code === "ER_DUP_ENTRY" ? 409 : databaseUnavailable ? 503 : 500);
    const message = error.statusCode
      ? error.message
      : error.code === "ER_ACCESS_DENIED_ERROR"
        ? "MySQL rejected DB_USER or DB_PASSWORD. Verify the faiz_app account and matching password in .env."
      : databaseUnavailable
        ? "Could not connect to local MySQL. Check the MySQL service and the settings in .env."
        : "The MySQL request failed. Check the server log for details.";
    sendJson(response, code, { error: message });
    return true;
  }
}

module.exports = { handleApiRequest };
