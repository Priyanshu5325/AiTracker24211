// Thin wrapper around fetch for the Express API.
async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the app. Is "npm run dev" still running?');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // The server always answers errors with { error }. No message means the
    // dev proxy could not reach the backend (not running, crashed, or wrong port).
    if (!data.error && res.status >= 500) {
      throw new Error('The backend server is not responding. Look for a [server] error in the terminal running "npm run dev", and test http://localhost:5000/api/health in your browser.');
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  llmStatus: () => request('/settings/llm'),
  connectLlm: (provider, apiKey, model) => request('/settings/llm', { method: 'POST', body: { provider, apiKey, model } }),
  disconnectLlm: () => request('/settings/llm', { method: 'DELETE' }),
  processVoice: (text) =>
    request('/voice/process', {
      method: 'POST',
      body: { text, now: new Date().toISOString(), tzOffset: new Date().getTimezoneOffset() },
    }),
  listExpenses: () => request('/expenses'),
  deleteExpense: (id) => request(`/expenses/${id}`, { method: 'DELETE' }),
  clearAll: () => request('/expenses', { method: 'DELETE' }),
  listReminders: () => request('/reminders'),
  dueReminders: () => request('/reminders/due'),
  updateReminder: (id, patch) => request(`/reminders/${id}`, { method: 'PATCH', body: patch }),
  deleteReminder: (id) => request(`/reminders/${id}`, { method: 'DELETE' }),
  csvUrl: '/api/expenses/export.csv',
  mailStatus: () => request('/mail/status'),
  saveMail: (settings) => request('/mail/settings', { method: 'PUT', body: settings }),
  sendTestMail: () => request('/mail/test', { method: 'POST' }),
  sendWeeklyNow: () => request('/mail/weekly/send', { method: 'POST' }),
  weeklyPreviewUrl: '/api/mail/weekly/preview',
};
