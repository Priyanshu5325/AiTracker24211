import { createApp } from './app.js';
import { config } from './config.js';
import { getLlm, PROVIDER_LABELS } from './services/llm/settings.js';
import { startMailScheduler } from './services/mail/scheduler.js';
import { mailStatus } from './services/mail/mailer.js';

// A stray error should be logged, not silently kill the API during a demo.
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));
process.on('uncaughtException', (err) => console.error('Uncaught exception:', err));

const server = createApp().listen(config.port, () => {
  const llm = getLlm();
  console.log(`Voice AI Tracker API on http://localhost:${config.port}`);
  console.log(llm
    ? `AI brain: ${PROVIDER_LABELS[llm.provider]} (${llm.model})`
    : 'AI brain: NOT connected (offline parser). Add a key to server/.env or paste one in the app.');
  const mail = mailStatus();
  console.log(mail.mode === 'smtp' ? `Email: sending through ${mail.host || 'SMTP'}`
    : mail.mode === 'dry-run' ? 'Email: DRY RUN (messages are printed here, not sent)'
    : 'Email: NOT set up. Add SMTP_HOST, SMTP_USER and SMTP_PASS to server/.env.');
  startMailScheduler();
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${config.port} is already in use (another app, or an old copy of this server).`);
    console.error(`Fix: close the other program, or set PORT=5001 in server/.env and restart.\n`);
  } else {
    console.error('Server failed to start:', err);
  }
  process.exit(1);
});
