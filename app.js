import { DAY, ago, cadenceLabel, dueDate, fmtDate, grouped, initials, lastCatchup, nudgesFor, startOfDay, status } from "./logic.js";
import { exportJSON, importJSON, load, save, uid } from "./store.js";

const HOWS = ["Coffee", "Call", "Dinner", "Walk", "Text", "Other"];
const RATINGS = ["great", "good", "short"];
const CADENCES = [
  ["Daily", 1], ["Twice a week", 3], ["Weekly", 7], ["Every 2 weeks", 14], ["Every 3 weeks", 21], ["Monthly", 30],
  ["Every 2 months", 60], ["Quarterly", 90], ["Twice a year", 180],
];

const BUILD = "2026-11-04.3";
let state = load();
let route = { tab: "friends", friendId: null };
const $view = document.getElementById("view");
const $sheet = document.getElementById("sheet-root");
const $fab = document.getElementById("fab");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const commit = () => { save(state); render(); };
const friendById = (id) => state.friends.find((f) => f.id === id);
const now = () => Date.now();

// ---------- rendering ----------
function render() {
  const nowMs = now();
  if (route.friendId) $view.innerHTML = detailView(friendById(route.friendId), nowMs);
  else if (route.tab === "friends") $view.innerHTML = friendsView(nowMs);
  else if (route.tab === "reminders") $view.innerHTML = remindersView(nowMs);
  else $view.innerHTML = settingsView();
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === route.tab));
  $fab.style.display = route.tab === "settings" ? "none" : "";
  window.scrollTo(0, 0);
}

function header(title, nowMs) {
  return `<header class="header"><div><div class="date">${fmtDate(nowMs)}</div><h1>${title}</h1></div>
    <button class="iconbtn" data-go="settings" aria-label="Settings"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#faf7f2"/><circle cx="15" cy="12" r="2" fill="#faf7f2"/><circle cx="8" cy="17" r="2" fill="#faf7f2"/></svg></button></header>`;
}

function row(friend, s, nowMs) {
  const last = lastCatchup(friend);
  let sub;
  if (friend.scheduled) sub = `Scheduled ${fmtDate(friend.scheduled)}${friend.reminderNote ? " · " + friend.reminderNote : ""}`;
  else if (s.bucket === "soon") sub = `Due in ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"}${last?.how ? " · " + last.how.toLowerCase() : ""}`;
  else sub = last ? `${ago(last.date, nowMs)}${last.how ? " · " + last.how.toLowerCase() : ""}` : "No catch-ups yet";
  const right = s.bucket === "overdue" ? `<span class="right over">+${s.daysOver}d</span>`
    : s.bucket === "soon" ? `<span class="right">${s.daysLeft}d</span>`
    : `<span class="right">${cadenceLabel(friend.cadenceDays)}</span>`;
  return `<div class="row">
    <button class="avatar ${s.bucket === "overdue" ? "hot" : ""}" data-open="${friend.id}">${esc(initials(friend.name))}</button>
    <button class="body" data-open="${friend.id}" style="text-align:left"><div class="name">${esc(friend.name)}</div><div class="sub">${esc(sub)}</div></button>
    ${right}
    <button class="act" data-schedule="${friend.id}" aria-label="Schedule"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></button>
  </div>`;
}

function friendsView(nowMs) {
  const g = grouped(state.friends, nowMs);
  if (!state.friends.length) {
    return header("Keep in touch", nowMs) + `<div class="empty"><p>No friends yet.</p><p>Add someone you want to stay close to and how often you'd like to catch up.</p>
      <button class="btn primary" data-add-friend>Add a friend</button></div>`;
  }
  const sec = (label, items) => items.length ? `<div class="section"><span>${label}</span><span>${items.length}</span></div>` + items.map(({ friend, status: s }) => row(friend, s, nowMs)).join("") : "";
  return header("Keep in touch", nowMs) +
    `<div class="summary"><b>${g.overdue.length} overdue</b> · ${g.soon.length} due this week · ${g.ok.length} on track</div>` +
    sec("Overdue", g.overdue) + sec("Coming up", g.soon) + sec("On track", g.ok) +
    `<p style="margin-top:28px"><button class="btn ghost wide" data-add-friend>+ Add a friend</button></p>`;
}

function remindersView(nowMs) {
  const g = grouped(state.friends, nowMs);
  const week = [...g.overdue, ...g.soon];
  const later = g.ok.filter(({ status: s }) => s.daysLeft <= 31);
  const rrow = ({ friend, status: s }) => `<div class="row">
      <button class="avatar" data-open="${friend.id}">${esc(initials(friend.name))}</button>
      <button class="body" data-open="${friend.id}" style="text-align:left"><div class="name">${esc(friend.name)}</div><div class="sub mono">Due ${fmtDate(s.due)}${friend.scheduled ? " · scheduled" : ""}</div>${friend.reminderNote ? `<div class="sub">${esc(friend.reminderNote)}</div>` : ""}</button>
      ${s.daysOver ? `<span class="right over">+${s.daysOver}d</span>` : ""}
      <button class="act" data-snooze="${friend.id}" aria-label="Snooze a week"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button>
      <button class="act" data-schedule="${friend.id}" aria-label="Schedule"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></button></div>`;
  const notif = state.settings.notifications && "Notification" in window && Notification.permission === "granted";
  return header("Reminders", nowMs) +
    `<div class="banner"><span>${notif ? `Nudges arrive around ${state.settings.nudgeHour}:00 when the app is open` : "Notifications are off; you'll see nudges here"}</span><button data-go="settings">Change</button></div>` +
    (week.length ? `<div class="section"><span>This week</span><span>${week.length} pending</span></div>` + week.map(rrow).join("") : "") +
    (later.length ? `<div class="section"><span>Later this month</span><span>${later.length} upcoming</span></div>` + later.map(rrow).join("") : "") +
    (!week.length && !later.length ? `<div class="empty">Nothing due in the next month. Nice.</div>` : "");
}

function detailView(f, nowMs) {
  if (!f) { route.friendId = null; return friendsView(nowMs); }
  const s = status(f, nowMs);
  const line = s.bucket === "overdue" ? `<span class="accent">● Overdue by ${s.daysOver} days</span>` : s.daysLeft === 0 ? `<span class="accent">● Due today</span>` : `<span class="stone">● Due in ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"}</span>`;
  const hist = [...f.catchups].sort((a, b) => b.date - a.date);
  return `<button class="back" data-back>‹ Friends</button>
    <div class="hero"><div class="avatar ${s.bucket === "overdue" ? "hot" : ""}">${esc(initials(f.name))}</div><div><h1>${esc(f.name)}</h1>
      <div class="stone">${f.since ? "Friend since " + esc(f.since) : ""}${f.city ? (f.since ? " · " : "") + esc(f.city) : ""}</div></div></div>
    <div class="statusline"><span>${line}</span><span class="stone">Cadence: ${cadenceLabel(f.cadenceDays)}</span></div>
    <div class="actions"><button class="btn primary" data-caught="${f.id}">✓ Caught up today</button><button class="btn ghost" data-schedule="${f.id}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg> Schedule</button></div>
    <div class="section">Reminder</div>
    <div class="card"><button class="line" style="width:100%" data-edit-friend="${f.id}"><span>Remind me ${cadenceLabel(f.cadenceDays).replace("every", "every")}</span><span class="stone">›</span></button>
      <div class="line mono stone" style="font-size:13px"><span>${s.bucket === "overdue" ? "Overdue since" : "Next nudge"}</span><span>${fmtDate(dueDate(f, nowMs))}${f.scheduled ? " (scheduled)" : ""}</span></div>
      ${f.scheduled ? `<div class="line"><button class="rnote" data-schedule="${f.id}"><span class="stone" style="font-size:14px">Scheduled catch-up</span>${f.reminderNote ? `<div class="notes">${esc(f.reminderNote)}</div>` : `<div class="stone" style="font-size:14px">Tap to add a note</div>`}</button><button class="btn danger" style="height:36px;padding:0" data-unschedule="${f.id}">Clear</button></div>` : ""}</div>
    <div class="section"><span>History</span><span>${hist.length} catch-up${hist.length === 1 ? "" : "s"}</span></div>
    ${hist.length ? `<ul class="timeline">${hist.map((c) => `<li><button class="entry" data-edit-catchup="${f.id}:${c.id}"><div class="d"><span>${fmtDate(c.date, { weekday: undefined })}${c.how ? " · " + esc(c.how) : ""}</span>${c.rating ? `<span class="chip">${esc(c.rating)}</span>` : ""}</div>${c.note ? `<div class="notes">${esc(c.note)}</div>` : `<div class="stone" style="font-size:14px">Tap to add a note</div>`}</button></li>`).join("")}</ul>` : `<div class="empty">No catch-ups logged yet.</div>`}
    <div class="section">Notes</div>
    <div class="card"><button class="line notes" style="display:block;width:100%;text-align:left" data-edit-note="${f.id}">${f.note ? esc(f.note) : '<span class="stone">Things to ask about next time. Tap to add.</span>'}</button></div>
    <p style="margin-top:28px;display:flex;gap:12px"><button class="btn ghost wide" data-edit-friend="${f.id}">Edit friend</button><button class="btn ghost danger" data-del-friend="${f.id}">Delete</button></p>`;
}

function settingsView() {
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  return `<header class="header"><div><h1>Settings</h1></div></header>
    <div class="section">Reminders</div>
    <div class="card">
      <div class="line"><div>Browser notifications<small class="stone mono" style="display:block;font-size:12px">${perm === "granted" ? "Allowed" : perm === "denied" ? "Blocked in browser settings" : perm === "unsupported" ? "Not supported here" : "Not yet allowed"}</small></div>
        <button class="switch ${state.settings.notifications ? "on" : ""}" data-toggle-notif aria-label="Toggle notifications"></button></div>
      <div class="line"><span>Nudge time</span><input type="time" data-nudge-hour value="${String(state.settings.nudgeHour).padStart(2, "0")}:00" style="border:1px solid var(--line);border-radius:10px;padding:6px 10px;background:var(--canvas)"></div>
    </div>
    <p class="stone" style="font-size:14px">Nudges fire when the app is open or installed and running. For reliable background reminders, add the app to your home screen and open it daily, or export and use your calendar.</p>
    <div class="section">Data</div>
    <div class="card">
      <button class="line" style="width:100%" data-export><span>Export backup (JSON)</span><span class="stone">↓</span></button>
      <button class="line" style="width:100%" data-import><span>Import backup</span><span class="stone">↑</span></button>
      <button class="line" style="width:100%" data-ics><span>Download reminders as calendar (.ics)</span><span class="stone">↓</span></button>
    </div>
    <input type="file" accept="application/json" id="importfile" hidden>
    <p class="stone mono" style="font-size:12px;margin-top:28px">${state.friends.length} friends · ${state.friends.reduce((n, f) => n + f.catchups.length, 0)} catch-ups · stored only on this device · build ${BUILD}</p>`;
}

// ---------- sheets ----------
// History entries so the Android back gesture / browser back closes a sheet or
// returns to the list instead of leaving the app.
history.replaceState({}, "");
function openDetail(id) {
  route.friendId = id;
  history.pushState({ detail: id }, "");
  render();
}
function goBack() {
  if (history.state?.detail) history.back();
  else { route.friendId = null; render(); }
}
window.addEventListener("popstate", () => {
  const s = history.state ?? {};
  if (!s.sheet) $sheet.innerHTML = "";
  const id = s.detail ?? null;
  if (id !== route.friendId) { route.friendId = id; render(); }
});

function openSheet(html, onMount) {
  if (!history.state?.sheet) history.pushState({ ...(history.state ?? {}), sheet: true }, "");
  $sheet.innerHTML = `<div class="scrim"><div class="sheet"><div class="handle"></div>${html}</div></div>`;
  $sheet.querySelector(".scrim").addEventListener("click", (e) => { if (e.target.classList.contains("scrim")) closeSheet(); });
  onMount?.($sheet.querySelector(".sheet"));
}
const closeSheet = () => { $sheet.innerHTML = ""; if (history.state?.sheet) history.back(); };

function logSheet(preId) {
  const sel = { who: preId ?? state.friends[0]?.id ?? null, when: "today", how: "Coffee", rating: null, reset: true };
  const dateStr = (ms) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const html = `<h2>Log a catch-up <button data-close aria-label="Close">×</button></h2>
    <div class="field"><span class="lbl">Who</span><div class="who">
      ${state.friends.map((f) => `<button data-who="${f.id}" class="${f.id === sel.who ? "on" : ""}"><span class="avatar">${esc(initials(f.name))}</span>${esc(f.name.split(" ")[0])}</button>`).join("")}
      <button data-newfriend><span class="avatar" style="background:none;border:1px dashed var(--stone)">+</span>New</button></div></div>
    <div class="field"><span class="lbl">When</span><div class="seg"><button data-when="today" class="on">Today</button><button data-when="yesterday">Yesterday</button><button data-when="pick">Pick a date</button></div>
      <input type="date" data-date value="${dateStr(now())}" max="${dateStr(now())}" style="margin-top:10px;display:none"></div>
    <div class="field"><span class="lbl">How</span><div class="chips">${HOWS.map((h) => `<button data-how="${h}" class="${h === sel.how ? "on" : ""}">${h}</button>`).join("")}</div></div>
    <div class="field"><span class="lbl">How was it</span><div class="chips">${RATINGS.map((r) => `<button data-rating="${r}">${r}</button>`).join("")}</div></div>
    <div class="field"><label>Note</label><textarea data-note placeholder="What did you talk about?" data-prefill="${esc(friendById(sel.who)?.reminderNote ?? "")}">${esc(friendById(sel.who)?.reminderNote ?? "")}</textarea></div>
    <div class="toggle"><div>Reset the reminder timer<small>Restarts the interval from this date</small></div><button class="switch on" data-reset aria-label="Reset timer"></button></div>
    <button class="btn primary wide" data-save>✓ Save catch-up</button>
    <button class="link" data-sched-instead>Schedule the next one instead</button>`;
  openSheet(html, (el) => {
    const toggleGroup = (attr, key) => el.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener("click", () => {
      const v = b.getAttribute(attr);
      sel[key] = sel[key] === v && key === "rating" ? null : v;
      el.querySelectorAll(`[${attr}]`).forEach((x) => x.classList.toggle("on", x.getAttribute(attr) === sel[key]));
      if (attr === "data-when") el.querySelector("[data-date]").style.display = v === "pick" ? "" : "none";
      if (attr === "data-who") { const ta = el.querySelector("[data-note]"); const prev = ta.dataset.prefill ?? ""; if (ta.value.trim() === prev.trim()) { ta.value = friendById(v)?.reminderNote ?? ""; ta.dataset.prefill = ta.value; } }
    }));
    toggleGroup("data-who", "who"); toggleGroup("data-when", "when"); toggleGroup("data-how", "how"); toggleGroup("data-rating", "rating");
    el.querySelector("[data-reset]").addEventListener("click", (e) => { sel.reset = !sel.reset; e.currentTarget.classList.toggle("on", sel.reset); });
    el.querySelector("[data-close]").addEventListener("click", closeSheet);
    el.querySelector("[data-newfriend]").addEventListener("click", () => friendSheet(null, (id) => logSheet(id)));
    el.querySelector("[data-sched-instead]").addEventListener("click", () => sel.who ? scheduleSheet(sel.who) : toast("Pick a friend first"));
    el.querySelector("[data-save]").addEventListener("click", () => {
      const f = friendById(sel.who);
      if (!f) return toast("Pick a friend first");
      let date = startOfDay(now());
      if (sel.when === "yesterday") date -= DAY;
      if (sel.when === "pick") date = startOfDay(new Date(el.querySelector("[data-date]").value + "T12:00"));
      f.catchups.push({ id: uid(), date, how: sel.how, note: el.querySelector("[data-note]").value.trim(), rating: sel.rating });
      if (sel.reset) { f.scheduled = null; f.reminderNote = ""; }
      closeSheet(); commit(); toast(`Logged catch-up with ${f.name.split(" ")[0]}`);
    });
  });
}

function catchupSheet(f, c) {
  const dateStr = (ms) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const sel = { how: c.how || "", rating: c.rating || null };
  openSheet(`<h2>Edit catch-up <button data-close aria-label="Close">×</button></h2>
    <div class="field"><label>Date</label><input type="date" data-date value="${dateStr(c.date)}" max="${dateStr(now())}"></div>
    <div class="field"><span class="lbl">How</span><div class="chips">${HOWS.map((h) => `<button data-how="${h}" class="${h === sel.how ? "on" : ""}">${h}</button>`).join("")}</div></div>
    <div class="field"><span class="lbl">How was it</span><div class="chips">${RATINGS.map((r) => `<button data-rating="${r}" class="${r === sel.rating ? "on" : ""}">${r}</button>`).join("")}</div></div>
    <div class="field"><label>Note</label><textarea data-note placeholder="What did you talk about?">${esc(c.note || "")}</textarea></div>
    <button class="btn primary wide" data-save>Save</button>
    <button class="link danger" data-delete>Delete this catch-up</button>`, (el) => {
    el.querySelector("[data-close]").addEventListener("click", closeSheet);
    el.querySelectorAll("[data-how]").forEach((b) => b.addEventListener("click", () => { sel.how = b.dataset.how; el.querySelectorAll("[data-how]").forEach((x) => x.classList.toggle("on", x === b)); }));
    el.querySelectorAll("[data-rating]").forEach((b) => b.addEventListener("click", () => { sel.rating = sel.rating === b.dataset.rating ? null : b.dataset.rating; el.querySelectorAll("[data-rating]").forEach((x) => x.classList.toggle("on", x.dataset.rating === sel.rating)); }));
    el.querySelector("[data-save]").addEventListener("click", () => {
      c.date = startOfDay(new Date(el.querySelector("[data-date]").value + "T12:00"));
      c.how = sel.how; c.rating = sel.rating; c.note = el.querySelector("[data-note]").value.trim();
      closeSheet(); commit(); toast("Catch-up updated");
    });
    el.querySelector("[data-delete]").addEventListener("click", () => {
      if (!confirm("Delete this catch-up from the history?")) return;
      f.catchups = f.catchups.filter((x) => x.id !== c.id); closeSheet(); commit(); toast("Removed");
    });
  });
}

function noteSheet(f) {
  openSheet(`<h2>Notes for ${esc(f.name.split(" ")[0])} <button data-close aria-label="Close">×</button></h2>
    <div class="field"><label>Things to ask about next time</label><textarea data-note style="min-height:160px">${esc(f.note || "")}</textarea></div>
    <button class="btn primary wide" data-save>Save notes</button>`, (el) => {
    el.querySelector("[data-close]").addEventListener("click", closeSheet);
    const ta = el.querySelector("[data-note]"); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    el.querySelector("[data-save]").addEventListener("click", () => { f.note = ta.value.trim(); closeSheet(); commit(); toast("Notes saved"); });
  });
}

function friendSheet(existing, after) {
  const f = existing ?? { name: "", cadenceDays: 21, note: "", city: "", since: "" };
  const html = `<h2>${existing ? "Edit friend" : "New friend"} <button data-close aria-label="Close">×</button></h2>
    <div class="field"><label>Name</label><input type="text" data-name value="${esc(f.name)}" placeholder="Full name" autocomplete="off"></div>
    <div class="field"><label>Catch up</label><select data-cad>${CADENCES.map(([l, d]) => `<option value="${d}" ${d === f.cadenceDays ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <div class="field" style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div><label>City</label><input type="text" data-city value="${esc(f.city ?? "")}"></div><div><label>Friends since</label><input type="text" data-since value="${esc(f.since ?? "")}" placeholder="2016"></div></div>
    <div class="field"><label>Notes</label><textarea data-note placeholder="Things to ask about next time">${esc(f.note ?? "")}</textarea></div>
    <button class="btn primary wide" data-save>${existing ? "Save" : "Add friend"}</button>`;
  openSheet(html, (el) => {
    el.querySelector("[data-close]").addEventListener("click", closeSheet);
    el.querySelector("[data-name]").focus();
    el.querySelector("[data-save]").addEventListener("click", () => {
      const name = el.querySelector("[data-name]").value.trim();
      if (!name) return toast("Give them a name");
      const patch = { name, cadenceDays: Number(el.querySelector("[data-cad]").value), city: el.querySelector("[data-city]").value.trim(), since: el.querySelector("[data-since]").value.trim(), note: el.querySelector("[data-note]").value.trim() };
      let id = existing?.id;
      if (existing) Object.assign(existing, patch);
      else { id = uid(); state.friends.push({ id, createdAt: startOfDay(now()), scheduled: null, catchups: [], ...patch }); }
      closeSheet(); commit(); after ? after(id) : toast(existing ? "Saved" : `Added ${name}`);
    });
  });
}

function scheduleSheet(id) {
  const f = friendById(id);
  const dateStr = (ms) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const quick = [["Tomorrow", 1], ["This weekend", (6 - new Date().getDay() + 7) % 7 || 7], ["Next week", 7], ["In 2 weeks", 14]];
  openSheet(`<h2>Schedule with ${esc(f.name.split(" ")[0])} <button data-close aria-label="Close">×</button></h2>
    <div class="field"><span class="lbl">When</span><div class="chips">${quick.map(([l, d]) => `<button data-q="${d}">${l}</button>`).join("")}</div></div>
    <div class="field"><label>Or pick a date</label><input type="date" data-date value="${f.scheduled ? dateStr(f.scheduled) : dateStr(now() + DAY)}" min="${dateStr(now())}"></div>
    <div class="field"><label>Reminder note</label><textarea data-rnote placeholder="Plan, place, or what to bring up">${esc(f.reminderNote ?? "")}</textarea></div>
    <p class="stone" style="font-size:14px">This moves their reminder to that day. Log the catch-up afterwards to restart the ${cadenceLabel(f.cadenceDays).replace("every ", "")} cadence.</p>
    <button class="btn primary wide" data-save><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg> Set reminder</button>
    <button class="link" data-ics-one>Add to calendar (.ics)</button>`, (el) => {
    el.querySelector("[data-close]").addEventListener("click", closeSheet);
    el.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => { el.querySelector("[data-date]").value = dateStr(now() + Number(b.dataset.q) * DAY); el.querySelectorAll("[data-q]").forEach((x) => x.classList.toggle("on", x === b)); }));
    const pick = () => startOfDay(new Date(el.querySelector("[data-date]").value + "T12:00"));
    el.querySelector("[data-save]").addEventListener("click", () => { f.scheduled = pick(); f.reminderNote = el.querySelector("[data-rnote]").value.trim(); closeSheet(); commit(); toast(`Reminder set for ${fmtDate(f.scheduled)}`); });
    el.querySelector("[data-ics-one]").addEventListener("click", () => { downloadICS([{ f, when: pick() }]); toast("Calendar file downloaded"); });
  });
}

// ---------- notifications / nudges ----------
function checkNudges() {
  const n = now();
  if (new Date(n).getHours() < state.settings.nudgeHour) return;
  const due = nudgesFor(state.friends, n, state.lastNudgedDay);
  if (!due.length) return;
  state.lastNudgedDay = startOfDay(n); save(state);
  const names = due.map((f) => f.name.split(" ")[0]).join(", ");
  const body = due.length === 1 ? `Time to reach out to ${names}.${due[0].reminderNote ? " " + due[0].reminderNote : ""}` : `${due.length} friends to reach out to: ${names}.`;
  if (state.settings.notifications && "Notification" in window && Notification.permission === "granted") {
    new Notification("Keep in touch", { body, icon: "icon.svg" });
  } else toast(body, 5000);
}

async function toggleNotifications() {
  if (!("Notification" in window)) return toast("Notifications aren't supported in this browser");
  if (!state.settings.notifications) {
    const p = await Notification.requestPermission();
    if (p !== "granted") return toast("Notifications were not allowed");
    state.settings.notifications = true;
  } else state.settings.notifications = false;
  commit();
}

// ---------- calendar export ----------
function downloadICS(items) {
  const pad = (n) => String(n).padStart(2, "0");
  const d8 = (ms) => { const d = new Date(ms); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
  const ev = ({ f, when }) => `BEGIN:VEVENT\nUID:${f.id}-${d8(when)}@keep-in-touch\nDTSTAMP:${d8(now())}T000000Z\nDTSTART;VALUE=DATE:${d8(when)}\nSUMMARY:Catch up with ${f.name}\nDESCRIPTION:${(f.note || "").replace(/\n/g, "\\n")}\nBEGIN:VALARM\nTRIGGER:PT${state.settings.nudgeHour}H\nACTION:DISPLAY\nDESCRIPTION:Catch up with ${f.name}\nEND:VALARM\nEND:VEVENT`;
  const ics = `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Keep in Touch//EN\n${items.map(ev).join("\n")}\nEND:VCALENDAR`;
  downloadBlob(ics, "keep-in-touch.ics", "text/calendar");
}
function downloadBlob(text, name, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

let toastTimer;
function toast(msg, ms = 2200) {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), ms);
}

// ---------- events ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const d = t.dataset;
  if (d.tab) { route = { tab: d.tab, friendId: null }; render(); }
  else if (d.go) { route = { tab: d.go, friendId: null }; render(); }
  else if (d.open) openDetail(d.open);
  else if ("back" in d) goBack();
  else if ("addFriend" in d) friendSheet(null);
  else if (d.editFriend) friendSheet(friendById(d.editFriend));
  else if (d.schedule) scheduleSheet(d.schedule);
  else if (d.unschedule) { friendById(d.unschedule).scheduled = null; commit(); toast("Scheduled reminder cleared"); }
  else if (d.snooze) { const f = friendById(d.snooze); f.scheduled = Math.max(startOfDay(now()), dueDate(f, now())) + 7 * DAY; commit(); toast("Snoozed a week"); }
  else if (d.caught) { const f = friendById(d.caught); f.catchups.push({ id: uid(), date: startOfDay(now()), how: "", note: "", rating: null }); f.scheduled = null; f.reminderNote = ""; commit(); toast("Nice. Timer reset."); }
  else if (d.editCatchup) { const [fid, cid] = d.editCatchup.split(":"); const f = friendById(fid); catchupSheet(f, f.catchups.find((c) => c.id === cid)); }
  else if (d.editNote) noteSheet(friendById(d.editNote));
  else if (d.delFriend) { const f = friendById(d.delFriend); if (confirm(`Remove ${f.name} and their history?`)) { state.friends = state.friends.filter((x) => x.id !== f.id); commit(); goBack(); } }
  else if ("toggleNotif" in d) toggleNotifications();
  else if ("export" in d) { downloadBlob(exportJSON(state), "keep-in-touch-backup.json", "application/json"); toast("Backup downloaded"); }
  else if ("import" in d) document.getElementById("importfile").click();
  else if ("ics" in d) { downloadICS(state.friends.map((f) => ({ f, when: dueDate(f, now()) }))); toast("Calendar file downloaded"); }
});
document.addEventListener("change", async (e) => {
  if (e.target.matches("[data-nudge-hour]")) { state.settings.nudgeHour = Number(e.target.value.split(":")[0]); save(state); }
  if (e.target.id === "importfile" && e.target.files[0]) {
    try { state = importJSON(await e.target.files[0].text()); commit(); toast("Backup imported"); } catch (err) { toast(err.message); }
  }
});
$fab.addEventListener("click", () => (state.friends.length ? logSheet(route.friendId) : friendSheet(null)));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); checkNudges(); } });

render();
checkNudges();
setInterval(checkNudges, 15 * 60 * 1000);
// Service worker: register, re-check for updates whenever the app comes back to
// the foreground, and reload once when a new version takes control.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").then((reg) => {
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) location.reload(); hadController = true; });
}
