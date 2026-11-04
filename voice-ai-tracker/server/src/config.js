import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const smtpPort = Number(process.env.SMTP_PORT) || 587;

export const config = {
  port: Number(process.env.PORT) || 5000,
  dataFile: path.resolve(root, process.env.DATA_FILE || './data/db.json'),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  clientDist: path.resolve(root, '../client/dist'),
  mail: {
    host: process.env.SMTP_HOST || '',
    port: smtpPort,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'Voice AI Tracker <no-reply@localhost>',
    to: process.env.MAIL_TO || '',
    dryRun: process.env.MAIL_DRY_RUN === 'true',
    checkMs: Number(process.env.MAIL_CHECK_MS) || 30000,
  },
};
