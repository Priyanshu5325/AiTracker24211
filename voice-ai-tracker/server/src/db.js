// Tiny JSON-file database. No native modules, so it installs anywhere.
// Writes are queued and atomic (write temp file, then rename).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

let state = null;
let writeQueue = Promise.resolve();

async function load() {
  if (state) return state;
  try {
    state = JSON.parse(await fs.readFile(config.dataFile, 'utf8'));
  } catch {
    state = {};
  }
  state.expenses ||= [];
  state.reminders ||= [];
  state.settings ||= {};
  return state;
}

function persist() {
  writeQueue = writeQueue
    .then(async () => {
      await fs.mkdir(path.dirname(config.dataFile), { recursive: true });
      const tmp = `${config.dataFile}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(state, null, 2));
      await fs.rename(tmp, config.dataFile);
    })
    .catch((err) => console.error('DB write failed:', err));
  return writeQueue;
}

export const db = {
  async all(collection) {
    const s = await load();
    return [...s[collection]];
  },
  async insert(collection, item) {
    const s = await load();
    const row = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...item };
    s[collection].push(row);
    await persist();
    return row;
  },
  async update(collection, id, patch) {
    const s = await load();
    const row = s[collection].find((r) => r.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    await persist();
    return row;
  },
  async remove(collection, id) {
    const s = await load();
    const before = s[collection].length;
    s[collection] = s[collection].filter((r) => r.id !== id);
    await persist();
    return s[collection].length < before;
  },
  // Small key-value store for app settings (email preferences). Not touched by clear().
  async getSetting(name, fallback = null) {
    const s = await load();
    return s.settings[name] ?? fallback;
  },
  async setSetting(name, value) {
    const s = await load();
    s.settings[name] = value;
    await persist();
    return value;
  },
  async clear() {
    const s = await load();
    s.expenses = [];
    s.reminders = [];
    await persist();
  },
};
