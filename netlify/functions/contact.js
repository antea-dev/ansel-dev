import net from "node:net";
import tls from "node:tls";

const recipients = ["anteatolic37@gmail.com", "contact@ansel-dev.com"];

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return json(405, { ok: false, message: "Method not allowed." });
  }

  try {
    const payload = JSON.parse(event.body || "{}");
    const name = cleanText(payload.name, 120);
    const email = cleanEmail(payload.email);
    const service = cleanText(payload.service, 160);
    const message = cleanText(payload.message, 2000);

    if (!name || !email || !service || !message) {
      return json(400, {
        ok: false,
        message: "Molim ispunite ime, email, uslugu i poruku."
      });
    }

    await sendContactEmail({ name, email, service, message });

    return json(200, {
      ok: true,
      message: "Upit je poslan. Javit cu se uskoro."
    });
  } catch (error) {
    console.error(error);
    return json(500, { ok: false, message: getPublicErrorMessage(error) });
  }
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
  const missingConfig = [];

  if (!host) missingConfig.push("SMTP_HOST");
  if (!user) missingConfig.push("SMTP_USER");
  if (!pass || pass === "UPISI_GMAIL_APP_PASSWORD_OVDJE") missingConfig.push("SMTP_PASS");
  if (!from) missingConfig.push("MAIL_FROM");

  if (missingConfig.length) {
    throw new Error(`SMTP_CONFIG_MISSING:${missingConfig.join(",")}`);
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

function json(statusCode, payload) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(payload)
  };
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

function getPublicErrorMessage(error) {
  if (String(error?.message || "").startsWith("SMTP_CONFIG_MISSING")) {
    const missing = String(error.message).split(":")[1];
    return missing
      ? `Slanje maila jos nije podeseno. Nedostaje: ${missing}.`
      : "Slanje maila jos nije podeseno. Potrebno je dodati SMTP podatke u Netlify environment variables.";
  }

  if (String(error?.message || "").startsWith("SMTP error")) {
    return "Mail server je odbio slanje. Provjerite SMTP podatke u Netlify environment variables.";
  }

  return "Dogodila se greska. Pokusajte ponovno.";
}
