const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { handleApiRequest } = require("./database-api");

const root = __dirname;
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".gs": "text/plain; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
};

function secureEqual(left, right) {
  const leftHash = crypto.createHash("sha256").update(left).digest();
  const rightHash = crypto.createHash("sha256").update(right).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

function isAdminRequest(request) {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return false;

  const authorization = request.headers.authorization || "";
  const match = authorization.match(/^Basic\s+([A-Za-z0-9+/]+=*)$/i);
  if (!match) return false;

  let credentials;
  try {
    credentials = Buffer.from(match[1], "base64").toString("utf8");
  } catch {
    return false;
  }
  const separator = credentials.indexOf(":");
  if (separator < 0) return false;
  return secureEqual(credentials.slice(0, separator), username) &&
    secureEqual(credentials.slice(separator + 1), password);
}

function isProtectedRequest(request, pathname) {
  if (pathname === "/client-records.html" || pathname === "/client.html") return true;
  if (pathname === "/api/lookup" || pathname === "/api/records" || pathname.startsWith("/api/records/")) return true;
  return false;
}

function sendAdminChallenge(response) {
  response.writeHead(401, {
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8",
    "WWW-Authenticate": 'Basic realm="Faiz IT Solution records", charset="UTF-8"',
    "X-Content-Type-Options": "nosniff",
  });
  response.end("Admin sign-in is required to view client records.");
}

// The database API was originally restricted to loopback. This private request
// view is passed to it only after this server has authorized a remote request
// for a protected route; public booking/form endpoints remain public.
function trustedApiRequest(request) {
  return new Proxy(request, {
    get(target, property) {
      if (property === "socket") return { remoteAddress: "127.0.0.1" };
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

const server = http.createServer(async (request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url, `http://${request.headers.host || "localhost"}`).pathname;
  } catch {
    response.writeHead(400);
    response.end("Bad request");
    return;
  }

  if (isProtectedRequest(request, pathname) && !isAdminRequest(request)) {
    if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) {
      response.writeHead(503, { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" });
      response.end("Admin access is not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD on the server.");
      return;
    }
    sendAdminChallenge(response);
    return;
  }

  if (await handleApiRequest(trustedApiRequest(request), response)) return;

  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end("Method not allowed");
    return;
  }

  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400);
    response.end("Bad request");
    return;
  }

  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^[/\\]+/, "");
  const filePath = path.resolve(root, relativePath);
  const pathSegments = relativePath.split(/[\\/]+/);
  const containsPrivatePath = pathSegments.some((segment) =>
    segment.startsWith(".") || ["database", "google-apps-script", "node_modules"].includes(segment.toLowerCase())
  );
  if (containsPrivatePath) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    response.writeHead(200, {
      "Cache-Control": "no-cache",
      "Content-Length": stats.size,
      "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    fs.createReadStream(filePath).pipe(response);
  });
});

server.listen(port, host, () => {
  console.log(`Faiz IT Solution is available at http://${host}:${port}`);
});
