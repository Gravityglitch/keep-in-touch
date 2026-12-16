// Pure date/status logic. No DOM, no storage. Tested in logic.test.js.

export const DAY = 86_400_000;

/** Days from a (ms or ISO) to b, ignoring time of day. */
export function daysBetween(a, b) {
  const da = startOfDay(a);
  const db = startOfDay(b);
  return Math.round((db - da) / DAY);
}

export function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

/** Most recent catch-up for a friend, or null. */
export function lastCatchup(friend) {
  if (!friend.catchups?.length) return null;
  return friend.catchups.reduce((best, c) => (c.date > best.date ? c : best));
}

/** Date the friend is next due, in ms. Scheduled dates win over the cadence. */
export function dueDate(friend, now) {
  if (friend.scheduled) return startOfDay(friend.scheduled);
  const last = lastCatchup(friend);
  const from = last ? startOfDay(last.date) : startOfDay(friend.createdAt ?? now);
  return from + friend.cadenceDays * DAY;
}

/**
 * Status for the list view.
 * bucket: "overdue" | "soon" | "ok" ; daysOver: positive when overdue ; daysLeft: until due.
 */
export function status(friend, now) {
  const due = dueDate(friend, now);
  const daysLeft = daysBetween(now, due);
  if (daysLeft < 0) return { bucket: "overdue", daysOver: -daysLeft, daysLeft, due };
  if (daysLeft <= 7) return { bucket: "soon", daysOver: 0, daysLeft, due };
  return { bucket: "ok", daysOver: 0, daysLeft, due };
}

export function grouped(friends, now) {
  const g = { overdue: [], soon: [], ok: [] };
  for (const f of friends) {
    const s = status(f, now);
    g[s.bucket].push({ friend: f, status: s });
  }
  g.overdue.sort((a, b) => b.status.daysOver - a.status.daysOver);
  g.soon.sort((a, b) => a.status.daysLeft - b.status.daysLeft);
  g.ok.sort((a, b) => a.status.daysLeft - b.status.daysLeft);
  return g;
}

/** "4 d ago", "1 wk ago", "2 mo ago" */
export function ago(dateMs, now) {
  const d = daysBetween(dateMs, now);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  const n = (v, unit) => `${v} ${unit}${v === 1 ? "" : "s"} ago`;
  if (d < 14) return n(d, "day");
  if (d < 60) return n(Math.round(d / 7), "week");
  if (d < 365) return n(Math.round(d / 30), "month");
  return n(Math.round(d / 365), "year");
}

/** "weekly", "every 3 wk", "monthly", "every 2 mo" */
export function cadenceLabel(days) {
  if (days === 1) return "every day";
  if (days === 7) return "every week";
  if (days === 30) return "every month";
  if (days % 30 === 0) return `every ${days / 30} months`;
  if (days % 7 === 0) return `every ${days / 7} weeks`;
  return `every ${days} days`;
}

export function initials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Wed 16 Dec". Built by hand so every month is three letters (en-GB writes "Sept"). */
export function fmtDate(ms) {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Friends that deserve a nudge today: overdue or due within 2 days, not already nudged today. */
export function nudgesFor(friends, now, lastNudgedDay) {
  if (lastNudgedDay === startOfDay(now)) return [];
  return friends.filter((f) => status(f, now).daysLeft <= 2);
}

/**
 * How far a friend is through their wait, for the heat strips.
 * elapsed: days since the last catch-up (or since they were added); span: days from then to due;
 * p: elapsed / span, clamped to 0..1.
 */
export function progress(friend, now) {
  const last = lastCatchup(friend);
  const from = last ? startOfDay(last.date) : startOfDay(friend.createdAt ?? now);
  const span = Math.max(1, daysBetween(from, dueDate(friend, now)));
  const elapsed = Math.max(0, daysBetween(from, now));
  return { elapsed, span, p: Math.min(1, elapsed / span) };
}
