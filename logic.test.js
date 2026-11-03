import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY, status, grouped, ago, cadenceLabel, initials, nudgesFor, startOfDay, lastCatchup } from "./logic.js";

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
  assert.equal(ago(now - 4 * DAY, now), "4 d ago");
  assert.equal(ago(now - 21 * DAY, now), "3 wk ago");
  assert.equal(ago(now - 90 * DAY, now), "3 mo ago");
});

test("cadence labels", () => {
  assert.equal(cadenceLabel(21), "every 3 wk");
  assert.equal(cadenceLabel(60), "every 2 mo");
  assert.equal(cadenceLabel(30), "every 1 mo");
  assert.equal(cadenceLabel(10), "every 10 d");
  assert.equal(cadenceLabel(1), "daily");
  assert.equal(cadenceLabel(3), "every 3 d");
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
