// Email bodies. Inline styles + tables only, because email clients ignore most CSS.
import { fmtShortDay, fmtWhen, inr } from './time.js';

const C = { paper: '#F2F4F3', card: '#FCFBF8', ink: '#172033', mute: '#566176', rule: '#D9D8CE', oxford: '#1E3A5F', brass: '#8A6A2F', moss: '#2F6B54', wine: '#7B2D3A' };
const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
const SANS = "'Hanken Grotesk',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function shell({ preheader, title, body }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${C.card};border:1px solid ${C.rule};">
<tr><td style="background:${C.oxford};padding:22px 28px;border-bottom:3px double ${C.brass};">
<div style="font-family:${SERIF};font-size:30px;font-weight:600;font-style:italic;color:#ffffff;line-height:1.1;">Say it. It&rsquo;s done.</div>
<div style="font-family:${SANS};font-size:13px;color:#C9D6EA;padding-top:4px;">Voice expense and reminder tracker</div>
</td></tr>
<tr><td style="padding:28px;font-family:${SANS};color:${C.ink};font-size:15px;line-height:1.55;">${body}</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid ${C.rule};font-family:${SANS};font-size:12px;color:${C.mute};">
Sent automatically by Voice AI Tracker. Change or turn off these emails in the Email panel of the app.
</td></tr></table></td></tr></table></body></html>`;
}

const h2 = (t) => `<div style="font-family:${SERIF};font-size:24px;font-weight:600;color:${C.ink};margin:28px 0 10px;padding-bottom:6px;border-bottom:1px solid ${C.rule};">${esc(t)}</div>`;

// A horizontal bar made from table cells (works in Gmail, Outlook and Apple Mail).
function bar(pct, color) {
  const w = Math.max(0, Math.min(100, Math.round(pct)));
  if (w === 0) return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="height:8px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="${w}%" style="background:${color};height:8px;font-size:0;line-height:0;">&nbsp;</td><td style="font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

export function renderWeeklyEmail(s) {
  const subject = `Your week in spending: ${inr(s.total)} (${s.rangeLabel})`;

  let delta = '';
  if (s.deltaPct !== null) {
    const up = s.deltaPct > 0;
    const flat = s.deltaPct === 0;
    delta = `<div style="font-size:14px;color:${flat ? C.mute : up ? C.wine : C.moss};padding-top:4px;">${flat ? 'Same as' : `${Math.abs(s.deltaPct)}% ${up ? 'more' : 'less'} than`} the week before (${inr(s.prevTotal)})</div>`;
  } else if (s.total > 0) {
    delta = `<div style="font-size:14px;color:${C.mute};padding-top:4px;">Nothing was logged the week before, so there is no comparison yet.</div>`;
  }

  const maxDay = Math.max(...s.perDay.map((d) => d.total), 1);
  const dayRows = s.perDay.map((d) => `<tr>
    <td style="padding:5px 0;width:78px;font-size:13px;color:${C.mute};">${esc(new Date(`${d.key}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }))}</td>
    <td style="padding:5px 10px;">${bar((d.total / maxDay) * 100, C.oxford)}</td>
    <td align="right" style="padding:5px 0;width:84px;font-size:13px;font-weight:600;">${d.total ? inr(d.total) : '<span style="color:' + C.mute + ';font-weight:400;">none</span>'}</td></tr>`).join('');

  const catRows = s.byCategory.map((c) => `<tr>
    <td style="padding:5px 0;width:96px;font-size:14px;">${esc(c.name)}</td>
    <td style="padding:5px 10px;">${bar(c.share * 100, C.brass)}</td>
    <td align="right" style="padding:5px 0;width:110px;font-size:13px;"><b>${inr(c.total)}</b> <span style="color:${C.mute};">${Math.round(c.share * 100)}%</span></td></tr>`).join('');

  const topRows = s.topExpenses.map((e) => `<tr>
    <td style="padding:6px 0;border-bottom:1px dotted ${C.rule};font-size:14px;">${esc(e.note)}<span style="color:${C.mute};font-size:12px;"> &nbsp;${esc(e.category)}, ${esc(fmtShortDay(e.day))}</span></td>
    <td align="right" style="padding:6px 0;border-bottom:1px dotted ${C.rule};font-size:14px;font-weight:600;">${inr(e.amount)}</td></tr>`).join('');

  const remLine = (r, tone) => `<tr><td style="padding:6px 0;border-bottom:1px dotted ${C.rule};font-size:14px;">${esc(r.task)}</td>
    <td align="right" style="padding:6px 0;border-bottom:1px dotted ${C.rule};font-size:13px;color:${tone};white-space:nowrap;">${esc(fmtWhen(r.due, s.timeZone))}</td></tr>`;

  const empty = s.count === 0
    ? `<p style="margin:20px 0 0;color:${C.mute};">No expenses were logged in this period. Say &ldquo;Spent 50 rupees on chai&rdquo; in the app to start the next summary.</p>` : '';

  const body = `
    <div style="font-size:13px;color:${C.mute};">${esc(s.rangeLabel)}</div>
    <div style="font-family:${SERIF};font-size:52px;font-weight:600;line-height:1.1;color:${C.ink};padding-top:2px;">${inr(s.total)}</div>
    <div style="font-size:14px;color:${C.mute};">${s.count} ${s.count === 1 ? 'expense' : 'expenses'}, about ${inr(Math.round(s.avgPerDay))} a day${s.busiest ? `, most on ${esc(fmtShortDay(s.busiest.key))} (${inr(s.busiest.total)})` : ''}</div>
    ${delta}${empty}
    ${s.count ? h2('Day by day') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dayRows}</table>` : ''}
    ${s.count ? h2('Where it went') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${catRows}</table>` : ''}
    ${s.count ? h2('Biggest expenses') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${topRows}</table>` : ''}
    ${s.overdue.length ? h2('Overdue reminders') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${s.overdue.map((r) => remLine(r, C.wine)).join('')}</table>` : ''}
    ${h2('Coming up this week')}${s.upcoming.length
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${s.upcoming.map((r) => remLine(r, C.mute)).join('')}</table>`
      : `<p style="margin:0;color:${C.mute};">No reminders are due in the next 7 days.</p>`}`;

  const lines = [
    `Your week in spending (${s.rangeLabel})`,
    `Total: ${inr(s.total)} across ${s.count} expenses, about ${inr(Math.round(s.avgPerDay))} a day.`,
    s.deltaPct === null ? '' : `${s.deltaPct === 0 ? 'Same as' : `${Math.abs(s.deltaPct)}% ${s.deltaPct > 0 ? 'more' : 'less'} than`} the week before (${inr(s.prevTotal)}).`,
    '',
    ...(s.byCategory.length ? ['Where it went:', ...s.byCategory.map((c) => `  ${c.name}: ${inr(c.total)} (${Math.round(c.share * 100)}%)`), ''] : []),
    ...(s.topExpenses.length ? ['Biggest expenses:', ...s.topExpenses.map((e) => `  ${inr(e.amount)}  ${e.note} (${e.category})`), ''] : []),
    ...(s.overdue.length ? ['Overdue reminders:', ...s.overdue.map((r) => `  ${r.task} (was due ${fmtWhen(r.due, s.timeZone)})`), ''] : []),
    'Coming up this week:',
    ...(s.upcoming.length ? s.upcoming.map((r) => `  ${r.task} (${fmtWhen(r.due, s.timeZone)})`) : ['  Nothing due in the next 7 days.']),
  ].filter((l, i, a) => !(l === '' && a[i - 1] === ''));

  return { subject, html: shell({ preheader: `${inr(s.total)} spent, ${s.rangeLabel}`, title: subject, body }), text: lines.join('\n') };
}

export function renderReminderEmail(reminder, { timeZone }) {
  const when = reminder.due ? fmtWhen(reminder.due, timeZone) : '';
  const subject = `Reminder: ${reminder.task}`;
  const body = `
    <div style="font-size:13px;color:${C.mute};">Due ${esc(when)}</div>
    <div style="font-family:${SERIF};font-size:34px;font-weight:600;line-height:1.2;color:${C.ink};padding:6px 0 14px;border-left:4px solid ${C.brass};padding-left:14px;margin-top:10px;">${esc(reminder.task)}</div>
    <p style="margin:16px 0 0;color:${C.mute};">Tick it off in the app once it is done.</p>`;
  return { subject, html: shell({ preheader: reminder.task, title: subject, body }), text: `Reminder: ${reminder.task}\nDue ${when}\n\nTick it off in the app once it is done.` };
}

export function renderTestEmail({ mode }) {
  const subject = 'Test email from Voice AI Tracker';
  const body = `<div style="font-family:${SERIF};font-size:30px;font-weight:600;margin-bottom:8px;">Email is working.</div>
    <p style="margin:0;color:${C.mute};">Reminders and your weekly spend summary will arrive at this address${mode === 'dry-run' ? ' (dry run: this message was only printed in the server console)' : ''}.</p>`;
  return { subject, html: shell({ preheader: 'Email is working', title: subject, body }), text: 'Email is working. Reminders and your weekly spend summary will arrive at this address.' };
}
