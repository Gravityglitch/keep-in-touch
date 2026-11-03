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
  if (d < 14) return `${d} d ago`;
  if (d < 60) return `${Math.round(d / 7)} wk ago`;
  if (d < 365) return `${Math.round(d / 30)} mo ago`;
  return `${Math.round(d / 365)} yr ago`;
}

/** "every 3 wk", "every 2 mo" */
export function cadenceLabel(days) {
  if (days === 1) return "daily";
  if (days % 30 === 0) return `every ${days / 30} mo`;
  if (days % 7 === 0) return `every ${days / 7} wk`;
  return `every ${days} d`;
}

export function initials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function fmtDate(ms, opts = {}) {
  return new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...opts });
}

/** Friends that deserve a nudge today: overdue or due within 2 days, not already nudged today. */
export function nudgesFor(friends, now, lastNudgedDay) {
  if (lastNudgedDay === startOfDay(now)) return [];
  return friends.filter((f) => status(f, now).daysLeft <= 2);
}
