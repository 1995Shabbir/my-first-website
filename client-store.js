(function () {
  const STORAGE_KEY = "faizItClientRecords";
  const COLLECTION_ID_FIELDS = {
    clients: "clientId",
    bookings: "bookingId",
    submissions: "submissionId",
  };
  const EDITABLE_FIELDS = {
    clients: ["fullName", "email", "phone", "organization", "status"],
    bookings: ["service", "details", "requestedDate", "preferredTime", "preferredContact", "status"],
    submissions: {
      contact: ["name", "email", "phone", "service", "subject", "message"],
      career: ["name", "email", "phone", "track", "experience", "resume", "portfolio", "motivation"],
      internship: ["name", "email", "phone", "track", "education", "availability", "resume", "portfolio", "motivation"],
    },
  };

  function emptyStore() {
    return { version: 1, clients: [], bookings: [], submissions: [] };
  }

  function readStore() {
    let serialized;
    try {
      serialized = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      throw new Error(`Local records cannot be read in this browser: ${error.message}`);
    }

    if (!serialized) return emptyStore();

    let store;
    try {
      store = JSON.parse(serialized);
    } catch (error) {
      throw new Error(`Local records are unreadable: ${error.message}`);
    }

    if (
      !store ||
      store.version !== 1 ||
      !Array.isArray(store.clients) ||
      !Array.isArray(store.bookings) ||
      !Array.isArray(store.submissions)
    ) {
      throw new Error("Local records have an unsupported format. Export or restore a valid backup before continuing.");
    }
    return store;
  }

  function writeStore(store) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (error) {
      throw new Error(`Local records could not be saved: ${error.message}`);
    }
  }

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function createId(prefix) {
    const bytes = new Uint8Array(6);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      bytes.forEach((value, index) => {
        bytes[index] = Math.floor(Math.random() * 256);
      });
    }
    const token = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("").toUpperCase();
    return `${prefix}-${token}`;
  }

  function findClient(store, email) {
    const normalizedEmail = normalizeEmail(email);
    return store.clients.find((client) => normalizeEmail(client.email) === normalizedEmail);
  }

  function updateClientFromBooking(store, values) {
    const email = normalizeEmail(values.email);
    const now = new Date().toISOString();
    let client = findClient(store, email);

    if (!client) {
      client = {
        clientId: createId("CL"),
        registeredAt: now,
        status: "Registered",
      };
      store.clients.push(client);
    }

    Object.assign(client, {
      updatedAt: now,
      fullName: String(values.name || "").trim(),
      email,
      phone: String(values.phone || "").trim(),
      organization: String(values.organization || "").trim(),
      preferredContact: String(values.preferredContact || "").trim(),
      consentCapturedAt: now,
    });

    store.submissions.forEach((submission) => {
      if (normalizeEmail(submission.fields.email) === email) {
        submission.clientId = client.clientId;
      }
    });
    return client;
  }

  function saveBooking(values) {
    const store = readStore();
    const client = updateClientFromBooking(store, values);
    const booking = {
      bookingId: createId("BK"),
      clientId: client.clientId,
      requestedAt: new Date().toISOString(),
      service: String(values.service || "").trim(),
      details: String(values.details || "").trim(),
      requestedDate: String(values.requestedDate || ""),
      preferredTime: String(values.preferredTime || ""),
      preferredContact: String(values.preferredContact || ""),
      status: "Requested",
      updatedAt: new Date().toISOString(),
    };

    store.bookings.push(booking);
    writeStore(store);
    return { clientId: client.clientId, bookingId: booking.bookingId };
  }

  function saveSubmission(type, values) {
    const store = readStore();
    const fields = {};
    Object.keys(values).forEach((key) => {
      if (key === "consent" || key === "companyWebsite") return;
      fields[key] = String(values[key] || "").trim();
    });

    const email = normalizeEmail(fields.email);
    const client = findClient(store, email);
    const submission = {
      submissionId: createId("FR"),
      type,
      submittedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      clientId: client ? client.clientId : "",
      status: "New",
      consentCapturedAt: values.consent ? new Date().toISOString() : "",
      fields,
    };

    store.submissions.push(submission);
    writeStore(store);
    return submission.submissionId;
  }

  function getData() {
    return readStore();
  }

  function updateRecord(collection, id, changes) {
    const store = readStore();
    const idField = COLLECTION_ID_FIELDS[collection];
    if (!idField) throw new Error("Unknown record type.");

    const record = store[collection].find((item) => item[idField] === id);
    if (!record) throw new Error("Record not found. Refresh the records list and try again.");

    if (collection === "submissions") {
      const editableFields = EDITABLE_FIELDS.submissions[record.type] || [];
      editableFields.forEach((field) => {
        if (Object.prototype.hasOwnProperty.call(changes.fields || {}, field)) {
          record.fields[field] = String(changes.fields[field] || "").trim();
        }
      });
      if (Object.prototype.hasOwnProperty.call(changes, "status")) {
        record.status = String(changes.status).trim();
      }
      record.updatedAt = new Date().toISOString();
    } else {
      if (collection === "clients" && Object.prototype.hasOwnProperty.call(changes, "email")) {
        const normalizedEmail = normalizeEmail(changes.email);
        const duplicate = store.clients.some((client) =>
          client.clientId !== id && normalizeEmail(client.email) === normalizedEmail
        );
        if (duplicate) throw new Error("Another client record already uses this email address.");
      }

      EDITABLE_FIELDS[collection].forEach((field) => {
        if (Object.prototype.hasOwnProperty.call(changes, field)) {
          record[field] = String(changes[field] || "").trim();
        }
      });
      record.updatedAt = new Date().toISOString();
      if (collection === "clients" && record.email) {
        record.email = normalizeEmail(record.email);
      }
    }

    writeStore(store);
  }

  function deleteRecord(collection, id) {
    const store = readStore();
    const idField = COLLECTION_ID_FIELDS[collection];
    if (!idField) throw new Error("Unknown record type.");

    const recordIndex = store[collection].findIndex((item) => item[idField] === id);
    if (recordIndex < 0) throw new Error("Record not found. Refresh the records list and try again.");

    if (collection !== "clients") {
      store[collection].splice(recordIndex, 1);
      writeStore(store);
      return { clients: 0, bookings: collection === "bookings" ? 1 : 0, submissions: collection === "submissions" ? 1 : 0 };
    }

    const client = store.clients[recordIndex];
    store.clients.splice(recordIndex, 1);
    const bookingsBefore = store.bookings.length;
    const submissionsBefore = store.submissions.length;
    store.bookings = store.bookings.filter((booking) => booking.clientId !== client.clientId);
    store.submissions = store.submissions.filter((submission) => submission.clientId !== client.clientId);
    writeStore(store);
    return {
      clients: 1,
      bookings: bookingsBefore - store.bookings.length,
      submissions: submissionsBefore - store.submissions.length,
    };
  }

  window.FaizClientStore = Object.freeze({
    getData,
    saveBooking,
    saveSubmission,
    updateRecord,
    deleteRecord,
  });
})();
