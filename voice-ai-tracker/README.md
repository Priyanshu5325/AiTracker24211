# Voice AI Tracker

**Speak. Understand. Act.** A voice expense and reminder tracker built for the 6-hour Voice AI Hackathon.

> "Spent 250 rupees on lunch and remind me to submit the form on Friday."
> → logs the expense, creates the reminder, and answers out loud: *"Done. Lunch for 250 rupees saved and reminder set for Friday."*

## How it meets the brief

| Step | What happens | Where |
|---|---|---|
| Voice in | Browser Web Speech API (English India, Hindi, English US) | `client/src/hooks/useSpeechRecognition.js` |
| AI understands | An LLM (Claude, Gemini or OpenAI) extracts expenses and reminders as structured JSON. It also answers questions about your data. A rule-based parser is only a safety net | `server/src/services/llm/`, `offlineParser.js` |
| Real action | Expenses and reminders are stored in the database, shown live, and reminders fire notifications + voice when due | `server/src/services/intentService.js`, `server/src/db.js` |
| Voice out | Browser SpeechSynthesis reads the result back | `client/src/hooks/useSpeechSynthesis.js` |

## The AI brain

The LLM does the understanding. For every utterance it receives the transcript, the user's local date/time and timezone, and a small snapshot of their data, and returns structured output:

- **Messy speech:** filler words, mis-heard text, number words ("two fifty", "do sau"), "1.5k".
- **Hindi and Hinglish:** extracts the same fields and replies in Hindi (Devanagari) so text-to-speech reads it properly.
- **Relative dates:** "Friday", "tomorrow 8 am", "tonight" become exact timestamps in the user's timezone.
- **Questions:** "How much did I spend this week?" or "What reminders do I have?" are answered from the data snapshot, nothing is saved.
- **Missing details:** "I spent on lunch" with no amount gets a follow-up question instead of a guess.

Claude uses forced tool use for guaranteed structure. Gemini and OpenAI use JSON mode. All output is validated before it touches the database.

**Connect an LLM** in either way:
1. Put a key in `server/.env` (`GEMINI_API_KEY` has a free tier, or `ANTHROPIC_API_KEY`, or `OPENAI_API_KEY`).
2. Or run the app and paste a key into the yellow "Turn on the AI brain" panel. The key is tested immediately and held in server memory only.

If a provider is overloaded (HTTP 503) or out of quota (429), the server retries once, then tries backup models (for Gemini: `gemini-2.5-flash`, `gemini-2.5-flash-lite`) before giving up. If every model name is "not found" (Google retires names often), the server asks the key's ListModels endpoint which Flash models it can use, picks the newest stable one, and remembers it. You can also type a model name in the connect panel or set `GEMINI_MODEL` in `server/.env`. Connecting while the provider is busy saves the key with a warning instead of failing.

The header badge and the "What the AI understood" panel always show which brain handled each sentence, how long it took, and any error. If the LLM call fails (bad key, quota, timeout), the app falls back to the basic parser and says so on screen.

**Honest status:** nothing is mocked. The automated tests simulate provider responses because they cannot hold a real key, so do one live run with your own key before the demo. Data is stored in a local JSON file (fine for a demo, not for production).

## Email: reminders and a weekly spend summary (nodemailer)

The server sends two kinds of email on its own, with no browser open:

1. **Reminder email** when a reminder comes due.
2. **Weekly spending summary** at the day and hour you choose (default Sunday, 8:00 pm in your timezone): total for the last 7 days, change versus the week before, day-by-day and by-category bars, biggest expenses, overdue reminders and what is due in the next 7 days.

**Set it up**
1. In `server/.env` set `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` (and optionally `MAIL_FROM`, `MAIL_TO`). For Gmail use `smtp.gmail.com`, port 587, and an **App Password** (Google Account, Security, 2-step verification, App passwords). Your normal password will not work.
2. Run `npm run install:all` once so `nodemailer` is installed, then restart.
3. In the app's **Email** panel enter your address, choose what you want, press **Save changes**, then **Send a test email**.

No SMTP account yet? Set `MAIL_DRY_RUN=true`. Emails are printed in the server console instead of being sent, and the panel says "Dry run". Use **Preview summary** to see the weekly email in the browser.

**How it behaves**
- A background job runs every 30 seconds (`MAIL_CHECK_MS`) inside the server, so the server must be running at the due time.
- Each reminder is emailed once. A failed send is retried up to 3 times, 5 minutes apart. A reminder the server missed by more than 24 hours is marked skipped instead of being emailed late.
- The weekly summary is sent once per week: if the server was off at the chosen hour, it is sent when the server is next up the same day. **Send this week now** does not use up the automatic one.
- Day boundaries use the timezone your browser reports when you press Save.
- Honest status: the scheduler, summary maths and templates are covered by automated tests with a fake sender (`server/test/mail.test.js`). Real delivery needs your own SMTP login, so do one live test email before the demo.

## Project structure

```
voice-ai-tracker/
├── package.json              # root scripts (dev, build, start, test)
├── client/                   # React + Vite frontend
│   ├── index.html
│   ├── vite.config.js        # proxies /api to the server in dev
│   └── src/
│       ├── main.jsx
│       ├── App.jsx           # voice loop + state
│       ├── styles.css
│       ├── api/client.js     # fetch wrapper for the REST API
│       ├── hooks/            # useSpeechRecognition, useSpeechSynthesis, useReminderAlerts
│       ├── components/       # Header, MicButton, PipelineSteps, ExpenseTable, ReminderList, MailPanel, ...
│       └── utils/format.js
└── server/                   # Node + Express backend
    ├── .env.example
    ├── data/                 # db.json is created here
    ├── test/api.test.js      # parser + API tests (node:test)
    └── src/
        ├── index.js          # starts the server
        ├── app.js            # express app, routes, serves client/dist in production
        ├── config.js         # env config
        ├── db.js             # JSON-file store
        ├── routes/           # voice.js, expenses.js, reminders.js, settings.js, mail.js
        ├── services/
        │   ├── intentService.js   # understand -> act -> reply
        │   ├── snapshot.js        # data summary given to the LLM
        │   ├── offlineParser.js   # fallback only
        │   ├── mail/              # mailer.js (nodemailer), scheduler.js, summary.js, templates.js, prefs.js, time.js
        │   └── llm/               # prompt.js, schema.js, settings.js, providers/{anthropic,gemini,openai}.js
        ├── middleware/error.js
        └── utils/            # categories.js, dates.js (timezone-aware)
```

## Run it

Requires Node 18+ and Chrome or Edge (for speech recognition).

```bash
npm run install:all                      # installs root, server and client
cp server/.env.example server/.env       # add GEMINI_API_KEY (free) or another key
npm run dev                              # API on :5000, React on :5173
```

Open http://localhost:5173, allow the microphone, tap the mic.

Single-server production mode: `npm start` builds the client and serves everything on http://localhost:5000.

Tests: `npm test`

## API

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/voice/process` | `{ text }` → understand, act, reply |
| GET / POST / DELETE | `/api/settings/llm` | LLM status / connect (tested, in memory, localhost only) / disconnect |
| GET / POST | `/api/expenses` | list / add |
| GET | `/api/expenses/summary` | totals by category |
| GET | `/api/expenses/export.csv` | CSV download |
| DELETE | `/api/expenses/:id` | delete one (`DELETE /api/expenses` clears everything) |
| GET / POST | `/api/reminders` | list / add |
| GET | `/api/reminders/due` | due and not yet announced |
| PATCH / DELETE | `/api/reminders/:id` | mark done / delete |
| GET / PUT | `/api/mail/status`, `/api/mail/settings` | mail mode and preferences / save preferences |
| POST | `/api/mail/test` | send a test email to the saved address |
| POST | `/api/mail/weekly/send` | send this week's summary now |
| GET | `/api/mail/weekly/preview` | the weekly email as an HTML page |

## 3-minute demo script

1. Say the example sentence. Point out the four pipeline steps lighting up.
2. Show the expense and reminder appear, and hear the spoken reply.
3. Show the AI at work: say "aaj canteen mein do sau rupaye lage aur kal subah 8 baje assignment yaad dilana" (Hindi), then ask "how much have I spent today?". Open the "What the AI understood" panel.
4. Say a reminder for a time one minute away and wait for it to speak.
5. Open the Email panel, press **Send this week now**, and show the summary arriving. A reminder you set for one minute ahead also arrives by email.
6. Download the CSV. Say what is real and what is mocked (nothing mocked; the badge shows the live LLM, and the Email panel shows whether mail is real SMTP or a dry run).

## Ideas to extend

Conversation memory for corrections ("make that 300"), Whisper or Deepgram for server-side speech-to-text, Google Sheets export, per-user accounts, budget alerts, a voice command like "email me my summary".

## Troubleshooting

| Symptom | Fix |
|---|---|
| "The backend server is not responding" or "Request failed (500)" | The API is not running. Look at the terminal for a `[server]` error. Open http://localhost:5000/api/health. It should show `{"ok":true}`. |
| `Port 5000 is already in use` | Another app uses the port (macOS AirPlay Receiver does). Set `PORT=5001` in `server/.env` and restart. The client picks up the new port automatically. |
| Terminal says `AI brain: NOT connected` | `server/.env` is missing, in the wrong folder, or the key has quotes/spaces. Restart after editing it. |
| Badge says Gemini but panel says "basic parser" | The AI call failed. The red message under the result says why (key, quota, model, overload). |
| Test email says "The mail server rejected the login" | Gmail needs an App Password in `SMTP_PASS`, not your normal password. Check `SMTP_USER` too. |
| Email panel says "Mail server not set up" | `SMTP_HOST`, `SMTP_USER` or `SMTP_PASS` is empty in `server/.env`, or the server was not restarted. |
| Reminder email did not arrive | The server must be running at the due time, and "Email me when a reminder is due" must be saved with an address. Check the terminal for a `[mail] failed:` line, and your spam folder. |
| `Cannot find package 'nodemailer'` | Run `npm run install:all`. |
| `fetch is not defined` or `--watch` errors | Node is too old. Use Node 18.11 or newer (`node -v`). |
