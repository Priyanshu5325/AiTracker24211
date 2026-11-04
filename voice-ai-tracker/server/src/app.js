import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import voice from './routes/voice.js';
import expenses from './routes/expenses.js';
import reminders from './routes/reminders.js';
import settings from './routes/settings.js';
import mail from './routes/mail.js';
import { notFound, errorHandler } from './middleware/error.js';

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/voice', voice);
  app.use('/api/expenses', expenses);
  app.use('/api/reminders', reminders);
  app.use('/api/settings', settings);
  app.use('/api/mail', mail);
  app.use('/api', notFound);

  // In production, serve the built React app from the same server.
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist));
    app.get('*', (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
