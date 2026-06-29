import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";
import tls from "node:tls";

const rootDir = fileURLToPath(new URL(".", import.meta.url));
const recipients = ["anteatolic37@gmail.com", "contact@ansel-dev.com"];

await loadEnv();

const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8"
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://${request.headers.host}`);

    if (request.method === "POST" && url.pathname === "/api/contact") {
      await handleContact(request, response);
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      sendJson(response, 405, { ok: false, message: "Method not allowed." });
      return;
    }

    if (url.pathname === "/index.html" || url.pathname === "/pocetna.html") {
      response.writeHead(301, { Location: "/" });
      response.end();
      return;
    }

    await serveStatic(url.pathname, response, request.method === "HEAD");
  } catch (error) {
    console.error(error);
    sendJson(response, 500, { ok: false, message: getPublicErrorMessage(error) });
  }
});

server.listen(port, host, () => {
  console.log(`Ansel site running on http://${host}:${port}`);
  if (!hasSmtpConfig()) {
    console.warn("SMTP nije podešen. Napravite .env prema .env.example za stvarno slanje maila.");
  }
});

async function handleContact(request, response) {
  const payload = await readJson(request);
  const name = cleanText(payload.name, 120);
  const email = cleanEmail(payload.email);
  const service = cleanText(payload.service, 160);
  const message = cleanText(payload.message, 2000);

  if (!name || !email || !service || !message) {
    sendJson(response, 400, {
      ok: false,
      message: "Molim ispunite ime, email, uslugu i poruku."
    });
    return;
  }

  await sendContactEmail({ name, email, service, message });
  sendJson(response, 200, {
    ok: true,
    message: "Upit je poslan. Javit ću se uskoro."
  });
}

async function serveStatic(pathname, response, headOnly) {
  const safePath = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const requestedPath = safePath === "/" ? "/index.html" : safePath;
  const filePath = join(rootDir, requestedPath);
  const extension = extname(filePath).toLowerCase();
  const blockedFiles = new Set(["/server.js", "/package.json", "/.env", "/.env.example"]);

  if (blockedFiles.has(requestedPath) || !filePath.startsWith(rootDir) || !mimeTypes[extension] || !existsSync(filePath)) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  const headers = {
    "Content-Type": mimeTypes[extension],
    "X-Content-Type-Options": "nosniff"
  };

  if (![".html", ".xml", ".txt"].includes(extension)) {
    headers["Cache-Control"] = "public, max-age=86400";
  }

  response.writeHead(200, headers);

  if (headOnly) {
    response.end();
    return;
  }

  createReadStream(filePath).pipe(response);
}

async function sendContactEmail({ name, email, service, message }) {
  const subject = `Novi upit preko Ansel stranice: ${service}`;
  const body = [
    "Stigao je novi upit preko Ansel kontakt forme.",
    "",
    `Ime i obrt/firma: ${name}`,
    `Email: ${email}`,
    `Odabrana usluga: ${service}`,
    "",
    "Poruka:",
    message
  ].join("\n");

  const mail = [
    `From: ${process.env.MAIL_FROM || "Ansel <contact@ansel-dev.com>"}`,
    "To: Ansel",
    `Reply-To: ${email}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    body
  ].join("\r\n");

  if (process.env.CONTACT_DRY_RUN === "true") {
    console.log("Dry-run contact email:", { recipients, subject, body });
    return;
  }

  await sendSmtpMail({
    from: extractEmail(process.env.MAIL_FROM || process.env.SMTP_USER || ""),
    to: recipients,
    data: mail
  });
}

async function sendSmtpMail({ from, to, data }) {
  const host = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || smtpPort === 465;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass || !from || pass === "UPISI_GMAIL_APP_PASSWORD_OVDJE") {
    throw new Error("SMTP_CONFIG_MISSING");
  }

  const client = new SmtpClient({ host, port: smtpPort, secure });
  await client.connect();

  try {
    await client.command(`EHLO ${client.hostname}`, 250);

    if (!secure) {
      await client.command("STARTTLS", 220);
      client.upgradeToTls();
      await client.command(`EHLO ${client.hostname}`, 250);
    }

    await client.command("AUTH LOGIN", 334);
    await client.command(Buffer.from(user).toString("base64"), 334);
    await client.command(Buffer.from(pass).toString("base64"), 235);
    await client.command(`MAIL FROM:<${from}>`, 250);

    for (const recipient of to) {
      await client.command(`RCPT TO:<${recipient}>`, [250, 251]);
    }

    await client.command("DATA", 354);
    await client.command(`${data.replace(/\r?\n\./g, "\r\n..")}\r\n.`, 250);
    await client.command("QUIT", 221).catch(() => {});
  } finally {
    client.close();
  }
}

class SmtpClient {
  constructor({ host, port, secure }) {
    this.host = host;
    this.port = port;
    this.secure = secure;
    this.hostname = "ansel-dev.com";
    this.buffer = "";
    this.waiters = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = this.secure
        ? tls.connect(this.port, this.host, { servername: this.host })
        : net.connect(this.port, this.host);

      this.socket.setEncoding("utf8");
      this.socket.on("data", (chunk) => this.handleData(chunk));
      this.socket.on("error", reject);
      this.waitFor([220]).then(resolve, reject);
    });
  }

  upgradeToTls() {
    this.socket.removeAllListeners("data");
    this.socket = tls.connect({ socket: this.socket, servername: this.host });
    this.socket.setEncoding("utf8");
    this.socket.on("data", (chunk) => this.handleData(chunk));
  }

  command(line, expected) {
    this.socket.write(`${line}\r\n`);
    return this.waitFor(Array.isArray(expected) ? expected : [expected]);
  }

  waitFor(expectedCodes) {
    return new Promise((resolve, reject) => {
      this.waiters.push({ expectedCodes, resolve, reject });
      this.flushWaiters();
    });
  }

  handleData(chunk) {
    this.buffer += chunk;
    this.flushWaiters();
  }

  flushWaiters() {
    if (!this.waiters.length) return;
    const lines = this.buffer.split(/\r?\n/).filter(Boolean);
    if (!lines.length) return;

    const lastLine = lines[lines.length - 1];
    if (!/^\d{3} /.test(lastLine)) return;

    const response = this.buffer;
    this.buffer = "";
    const code = Number(lastLine.slice(0, 3));
    const waiter = this.waiters.shift();

    if (waiter.expectedCodes.includes(code)) {
      waiter.resolve(response);
    } else {
      waiter.reject(new Error(`SMTP error ${code}: ${response}`));
    }
  }

  close() {
    this.socket?.end();
  }
}

async function readJson(request) {
  let body = "";

  for await (const chunk of request) {
    body += chunk;
    if (body.length > 16_384) {
      throw new Error("Request body too large.");
    }
  }

  return JSON.parse(body || "{}");
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function cleanText(value, maxLength) {
  const text = String(value || "")
    .replace(/\r/g, "")
    .trim()
    .slice(0, maxLength);

  return maxLength < 500 ? text.replace(/\n/g, " ") : text;
}

function cleanEmail(value) {
  const email = cleanText(value, 180);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function extractEmail(value) {
  const match = String(value).match(/<([^>]+)>/);
  return match ? match[1] : cleanEmail(value);
}

function encodeHeader(value) {
  return `=?UTF-8?B?${Buffer.from(value).toString("base64")}?=`;
}

function hasSmtpConfig() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS !== "UPISI_GMAIL_APP_PASSWORD_OVDJE"
  );
}

function getPublicErrorMessage(error) {
  if (error?.message === "SMTP_CONFIG_MISSING") {
    return "Slanje maila još nije podešeno. Potrebno je dodati SMTP podatke u .env datoteku.";
  }

  if (String(error?.message || "").startsWith("SMTP error")) {
    return "Mail server je odbio slanje. Provjerite SMTP podatke u .env datoteci.";
  }

  return "Dogodila se greška. Pokušajte ponovno.";
}

async function loadEnv() {
  const envPath = join(rootDir, ".env");
  if (!existsSync(envPath)) return;

  const content = await readFile(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^["']|["']$/g, "");

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}
