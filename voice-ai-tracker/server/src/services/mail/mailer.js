// Thin nodemailer wrapper. Three modes:
//   smtp     SMTP_HOST + SMTP_USER + SMTP_PASS are set: real email.
//   dry-run  MAIL_DRY_RUN=true: the email is printed in the server console (nothing leaves your machine).
//   off      nothing configured: sending fails with a message that says how to fix it.
import { config } from '../../config.js';

let override = null; // tests inject a fake transport here
let cached = null;
let cachedKey = '';

export function _setTransport(t) { override = t; cached = null; }

export function mailStatus() {
  const m = config.mail;
  const smtp = Boolean(m.host && m.user && m.pass);
  const mode = override || smtp ? 'smtp' : m.dryRun ? 'dry-run' : 'off';
  return { mode, ready: mode !== 'off', from: m.from, host: smtp ? m.host : null };
}

async function getTransport() {
  if (override) return override;
  const m = config.mail;
  const smtp = Boolean(m.host && m.user && m.pass);
  const key = JSON.stringify([smtp, m.host, m.port, m.secure, m.user, m.pass]);
  if (cached && key === cachedKey) return cached;

  let nodemailer;
  try {
    nodemailer = (await import('nodemailer')).default;
  } catch {
    throw new Error('The "nodemailer" package is not installed. Run: npm install --prefix server');
  }
  cached = smtp
    ? nodemailer.createTransport({
        host: m.host, port: m.port, secure: m.secure,
        auth: { user: m.user, pass: m.pass },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
      })
    : nodemailer.createTransport({ jsonTransport: true });
  cachedKey = key;
  return cached;
}

function friendly(err) {
  const msg = err?.message || String(err);
  if (err?.code === 'EAUTH') return 'The mail server rejected the login. For Gmail, use an App Password in SMTP_PASS, not your normal password.';
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ENOTFOUND', 'ECONNREFUSED'].includes(err?.code)) return `Could not reach the mail server (${err.code}). Check SMTP_HOST, SMTP_PORT and your internet connection.`;
  if (err?.code === 'EENVELOPE') return 'The recipient address was refused by the mail server.';
  return msg;
}

export async function sendMail({ to, subject, html, text }) {
  const status = mailStatus();
  if (!status.ready) throw new Error('Email is not set up. Add SMTP_HOST, SMTP_USER and SMTP_PASS to server/.env (or set MAIL_DRY_RUN=true to try it without an account), then restart the server.');
  const transport = await getTransport();
  try {
    const info = await transport.sendMail({ from: config.mail.from, to, subject, html, text });
    if (status.mode === 'dry-run') console.log(`[mail dry-run] to=${to} subject="${subject}"\n${text}\n`);
    return { messageId: info?.messageId || null, mode: status.mode };
  } catch (err) {
    throw new Error(friendly(err));
  }
}
