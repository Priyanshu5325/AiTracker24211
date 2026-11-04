import { useEffect, useRef } from 'react';
import { api } from '../api/client.js';

// Polls the server for due reminders, announces them (notification + voice), marks them notified.
export function useReminderAlerts({ onFire, intervalMs = 15000 }) {
  const fireRef = useRef(onFire);
  fireRef.current = onFire;

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const due = await api.dueReminders();
        for (const r of due) {
          if (stopped) return;
          await api.updateReminder(r.id, { notified: true });
          if ('Notification' in window && Notification.permission === 'granted') new Notification(`Reminder: ${r.task}`);
          fireRef.current(r);
        }
      } catch { /* server offline: try again next tick */ }
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => { stopped = true; clearInterval(id); };
  }, [intervalMs]);
}
