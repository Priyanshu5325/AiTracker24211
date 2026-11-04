// Fallback "brain" used when no ANTHROPIC_API_KEY is set (or the API call fails).
// Handles simple English phrases: amounts + "remind me ...".
import { guessCategory } from '../utils/categories.js';
import { parseWhen } from '../utils/dates.js';
import { wordsToDigits } from '../utils/numberWords.js';

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const MONEY = /(?:₹|rs\.?|rupees?|rupaye|rupay|rupiya|inr)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?|rupaye|rupay|rupiya|inr|bucks)/i;
const REMIND = /\bremind|\breminder|\bdon'?t forget|\byaad\b|\bset (?:an? )?alarm/i;

export function offlineParse(text, { now, tzOffset = 0 } = {}) {
  const out = { expenses: [], reminders: [], reply: '' };
  // "Spent 120 on X and 60 on Y": the verb applies to every clause
  const hasSpendVerb = /\b(?:spent|paid|bought|cost|gave)\b/i.test(text);
  const parts = text
    // keep "one hundred and fifty" in one piece before we split on "and"
    .replace(/\b(hundred|thousand)\s+and\b/gi, '$1')
    .split(/\b(?:and then|and also|and|then|also|aur)\b|[.;]/i)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const rawPart of parts) {
    // Number words only matter for amounts; leave a reminder's wording alone.
    const part = REMIND.test(rawPart) ? rawPart : wordsToDigits(rawPart);
    if (REMIND.test(part)) {
      const task = part
        .replace(/\b(?:please\s+)?(?:remind me|set (?:a )?reminder|reminder)\s*(?:to|about|for)?\s*/i, '')
        .replace(/\b(?:on|by|at|this|next)?\s*(?:day after tomorrow|tomorrow|today|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, '')
        .replace(/\b(?:at\s*)?\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (task) out.reminders.push({ task: cap(task), due: parseWhen(part, now, tzOffset) });
      continue;
    }

    const m = part.match(MONEY) || (hasSpendVerb ? part.match(/(\d[\d,]*(?:\.\d+)?)/) : null);
    if (!m) continue;
    const amount = parseFloat((m[1] || m[2] || m[0]).replace(/,/g, ''));
    if (!(amount > 0)) continue;
    const note = part
      .replace(/\b(?:i\s+)?(?:spent|paid|bought|gave|cost)\b/gi, '')
      .replace(MONEY, '')
      .replace(/\d[\d,]*(?:\.\d+)?/g, '')
      .replace(/\b(?:on|for|at|in|to|a|an|the|my|me)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    out.expenses.push({ amount, category: guessCategory(part), note: cap(note) || 'Expense' });
  }
  return out;
}
