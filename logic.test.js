import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY, status, grouped, ago, cadenceLabel, fmtDate, initials, nudgesFor, startOfDay, lastCatchup, progress } from "./logic.js";

const now = new Date("2026-11-04T15:00:00").getTime();
const friend = (over = {}) => ({ id: "x", name: "Priya Natarajan", cadenceDays: 21, catchups: [], createdAt: now, scheduled: null, ...over });

test("new friend with no catch-ups is due one cadence after creation", () => {
  const s = status(friend(), now);
  assert.equal(s.bucket, "ok");
  assert.equal(s.daysLeft, 21);
});

test("overdue when last catch-up is older than the cadence", () => {
  const f = friend({ catchups: [{ id: "c", date: now - 44 * DAY, how: "coffee" }] });
  const s = status(f, now);
  assert.equal(s.bucket, "overdue");
  assert.equal(s.daysOver, 23);
});

test("due within a week is 'soon'", () => {
  const f = friend({ catchups: [{ id: "c", date: now - 18 * DAY }] });
  assert.equal(status(f, now).bucket, "soon");
  assert.equal(status(f, now).daysLeft, 3);
});

test("a scheduled date overrides the cadence", () => {
  const f = friend({ catchups: [{ id: "c", date: now - 60 * DAY }], scheduled: now + 5 * DAY });
  assert.equal(status(f, now).bucket, "soon");
});

test("grouped sorts overdue by most overdue first", () => {
  const a = friend({ id: "a", catchups: [{ id: "1", date: now - 30 * DAY }] });
  const b = friend({ id: "b", catchups: [{ id: "2", date: now - 60 * DAY }] });
  const g = grouped([a, b], now);
  assert.deepEqual(g.overdue.map((x) => x.friend.id), ["b", "a"]);
});

test("lastCatchup picks the newest", () => {
  const f = friend({ catchups: [{ id: "1", date: 5 }, { id: "2", date: 9 }, { id: "3", date: 7 }] });
  assert.equal(lastCatchup(f).id, "2");
});

test("ago formatting", () => {
  assert.equal(ago(now, now), "today");
  assert.equal(ago(now - DAY, now), "yesterday");
  assert.equal(ago(now - 4 * DAY, now), "4 days ago");
  assert.equal(ago(now - 21 * DAY, now), "3 weeks ago");
  assert.equal(ago(now - 90 * DAY, now), "3 months ago");
});

test("cadence labels", () => {
  assert.equal(cadenceLabel(21), "every 3 weeks");
  assert.equal(cadenceLabel(60), "every 2 months");
  assert.equal(cadenceLabel(30), "every month");
  assert.equal(cadenceLabel(7), "every week");
  assert.equal(cadenceLabel(10), "every 10 days");
  assert.equal(cadenceLabel(1), "every day");
  assert.equal(cadenceLabel(3), "every 3 days");
});

test("initials", () => {
  assert.equal(initials("Priya Natarajan"), "PN");
  assert.equal(initials("  dev "), "D");
});

test("nudges only once per day and only for due-soon or overdue", () => {
  const due = friend({ id: "d", catchups: [{ id: "1", date: now - 20 * DAY }] });
  const fine = friend({ id: "f" });
  assert.deepEqual(nudgesFor([due, fine], now, 0).map((f) => f.id), ["d"]);
  assert.deepEqual(nudgesFor([due, fine], now, startOfDay(now)), []);
});

test("progress fills from the last catch-up toward the due date", () => {
  const f = friend({ catchups: [{ id: "c", date: now - 7 * DAY }] });
  const p = progress(f, now);
  assert.equal(p.elapsed, 7);
  assert.equal(p.span, 21);
  assert.ok(Math.abs(p.p - 1 / 3) < 1e-9);
});

test("progress is capped at 1 when overdue and 0 for a fresh friend", () => {
  assert.equal(progress(friend({ catchups: [{ id: "c", date: now - 40 * DAY }] }), now).p, 1);
  assert.equal(progress(friend(), now).p, 0);
});

test("fmtDate uses three-letter months", () => {
  assert.equal(fmtDate(new Date(2026, 8, 12).getTime()), "Sat 12 Sep");
  assert.equal(fmtDate(new Date(2026, 11, 16).getTime()), "Wed 16 Dec");
});
