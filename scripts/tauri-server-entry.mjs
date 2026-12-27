import crypto from "node:crypto";
import http from "node:http";
import { Readable } from "node:stream";
import serverModule from "./dist/server/server.js";

const expectedToken = process.env.EASEIFY_SERVER_TOKEN ?? "";
if (!expectedToken) {
  console.error("EASEIFY_SERVER_TOKEN is required");
  process.exit(1);
}

const serverHandler = serverModule?.default ?? serverModule;
if (!serverHandler || typeof serverHandler.fetch !== "function") {
  console.error("Invalid TanStack Start server module: missing fetch()");
  process.exit(1);
}

const EXPOSED_HEADERS = [
  "Content-Type",
  "Content-Length",
  "X-Easeify-Format",
  "X-Easeify-Level",
  "X-Easeify-Trial",
  "x-tss-serialized",
  "x-tss-raw-response",
].join(", ");

const ALLOWED_HEADERS = [
  "Content-Type",
  "Accept",
  "x-easeify-token",
  "x-tsr-serverfn",
  "x-tss-serialized",
  "x-tss-context",
].join(", ");

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  res.setHeader("Access-Control-Allow-Origin", origin || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", ALLOWED_HEADERS);
  res.setHeader("Access-Control-Expose-Headers", EXPOSED_HEADERS);
}

function isTokenValid(provided) {
  if (typeof provided !== "string" || provided.length !== expectedToken.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expectedToken));
}

let listeningPort = 0;

const httpServer = http.createServer(async (req, res) => {
  applyCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const providedToken = Array.isArray(req.headers["x-easeify-token"])
    ? req.headers["x-easeify-token"][0]
    : req.headers["x-easeify-token"];

  if (!isTokenValid(providedToken)) {
    res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Forbidden" }));
    return;
  }

  try {
    const baseOrigin = `http://127.0.0.1:${listeningPort}`;
    const url = new URL(req.url || "/", baseOrigin);
    const headers = new Headers();

    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      const lower = key.toLowerCase();
      if (lower === "host" || lower === "origin" || lower === "x-easeify-token") continue;
      if (Array.isArray(value)) {
        for (const entry of value) headers.append(key, entry);
      } else {
        headers.set(key, value);
      }
    }
    // After token validation, let Start check the local origin instead of the WebView's site.
    headers.delete("sec-fetch-site");
    headers.set("host", `127.0.0.1:${listeningPort}`);
    headers.set("origin", baseOrigin);

    const method = req.method || "GET";
    const hasBody = method !== "GET" && method !== "HEAD";
    const webRequest = new Request(url, {
      method,
      headers,
      ...(hasBody
        ? {
            body: Readable.toWeb(req),
            duplex: "half",
          }
        : {}),
    });

    const webResponse = await serverHandler.fetch(webRequest);

    const responseHeaders = {};
    const setCookies = [];
    webResponse.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower === "set-cookie") {
        setCookies.push(value);
      } else if (lower !== "transfer-encoding") {
        responseHeaders[key] = value;
      }
    });

    for (const [key, value] of Object.entries(responseHeaders)) {
      res.setHeader(key, value);
    }
    if (setCookies.length > 0) {
      res.setHeader("set-cookie", setCookies);
    }
    applyCorsHeaders(req, res);
    res.statusCode = webResponse.status;

    if (!webResponse.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(webResponse.body);
    nodeStream.on("error", () => {
      if (!res.headersSent) {
        res.statusCode = 502;
      }
      res.end();
    });
    nodeStream.pipe(res);
  } catch (error) {
    console.error("[easeify-server] request error:", error);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    }
    res.end(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Internal Server Error",
      }),
    );
  }
});

httpServer.listen(0, "127.0.0.1", () => {
  const address = httpServer.address();
  if (!address || typeof address === "string") {
    console.error("Failed to determine listening port");
    process.exit(1);
  }
  listeningPort = address.port;
  process.stdout.write(`EASEIFY_SERVER_PORT=${listeningPort}\n`);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
// Exit cleanly if the parent Tauri process closes stdin (including crashes / force kills).
process.stdin.resume();
process.stdin.on("end", shutdown);
process.stdin.on("close", shutdown);
