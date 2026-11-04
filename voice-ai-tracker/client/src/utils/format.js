export const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');

export const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

export function formatDate(iso, withTime = true) {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return withTime ? `${day}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : day;
}
