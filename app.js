import { DAY, MONTHS, WEEKDAYS, ago, cadenceLabel, dueDate, fmtDate, grouped, initials, lastCatchup, nudgesFor, progress, startOfDay, status } from "./logic.js";
import { exportJSON, importJSON, load, save, uid } from "./store.js";

const HOWS = ["Coffee", "Call", "Dinner", "Walk", "Text", "Other"];
const RATINGS = ["great", "good", "short"];
const CADENCES = [
  ["Daily", 1], ["Twice a week", 3], ["Weekly", 7], ["Every 2 weeks", 14], ["Every 3 weeks", 21], ["Monthly", 30],
  ["Every 2 months", 60], ["Quarterly", 90], ["Twice a year", 180],
];

const BUILD = "2026-12-16.2";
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
const BUCKET = { overdue: "late", soon: "soon", ok: "ok" };
const ICON = {
  cal: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`,
  snooze: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  sliders: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="17" r="2" fill="currentColor"/></svg>`,
  check: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
};
let entered = false;

function render() {
  const nowMs = now();
  const onList = !route.friendId && route.tab === "friends";
  if (route.friendId) $view.innerHTML = detailView(friendById(route.friendId), nowMs);
  else if (route.tab === "friends") $view.innerHTML = friendsView(nowMs);
  else if (route.tab === "reminders") $view.innerHTML = remindersView(nowMs);
  else $view.innerHTML = settingsView();
  // the strips grow in the first time the list is shown, not on every save
  $view.classList.toggle("enter", onList && !entered);
  if (onList) entered = true;
  document.querySelectorAll(".dock .tab").forEach((t) => t.classList.toggle("active", !route.friendId && t.dataset.tab === route.tab));
  window.scrollTo(0, 0);
}

function topRow(nowMs) {
  return `<div class="top-row"><span class="date">${fmtDate(nowMs)}</span>
    <button class="iconbtn" data-go="settings" aria-label="Settings">${ICON.sliders}</button></div>`;
}
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const first = (name) => esc(name.split(" ")[0]);

function strip(friend, s, nowMs, i) {
  const last = lastCatchup(friend);
  const how = last?.how ? last.how.toLowerCase() + " " : "";
  let meta;
  if (friend.scheduled) meta = `Scheduled ${fmtDate(friend.scheduled)}${friend.reminderNote ? " · " + friend.reminderNote : ""}`;
  else meta = last ? `Last ${how}${ago(last.date, nowMs)}` : "No catch-ups yet";
  const [val, cap] = s.bucket === "overdue" ? [plural(s.daysOver, "day"), "overdue"]
    : s.daysLeft === 0 ? ["Today", "due"] : [plural(s.daysLeft, "day"), "to go"];
  const label = s.bucket === "overdue" ? `${plural(s.daysOver, "day")} overdue` : s.daysLeft === 0 ? "due today" : `due in ${plural(s.daysLeft, "day")}`;
  return `<div class="strip" data-b="${BUCKET[s.bucket]}" style="--p:${progress(friend, nowMs).p.toFixed(3)};--i:${i}">
    <span class="fill" aria-hidden="true"></span>
    <button class="strip-main" data-open="${friend.id}" aria-label="${esc(friend.name)}, ${label}"><span class="nm">${esc(friend.name)}</span><span class="meta">${esc(meta)}</span></button>
    <span class="num" aria-hidden="true"><b>${val}</b><small>${cap}</small></span>
    <button class="act labelled" data-schedule="${friend.id}" aria-label="Schedule with ${esc(friend.name)}">${ICON.cal}<small>Plan</small></button>
  </div>`;
}

function friendsView(nowMs) {
  if (!state.friends.length) {
    return topRow(nowMs) + `<h1 class="lede">Who do you<br>want to <span class="hl ok">keep</span><br>close?</h1>
      <div class="empty"><p>Add a friend and how often you'd like to catch up. Their strip fills as the next catch-up comes due.</p>
      <button class="btn primary" data-add-friend>Add a friend</button></div>`;
  }
  const g = grouped(state.friends, nowMs);
  const parts = [];
  if (g.overdue.length) parts.push(`<span class="hl late">${g.overdue.length} waiting</span>`);
  if (g.soon.length) parts.push(`<span class="hl soon">${g.soon.length} this week</span>`);
  if (g.ok.length) parts.push(`<span class="soft">${g.ok.length} on track</span>`);
  const lede = g.overdue.length || g.soon.length
    ? parts.join("<br>")
    : `<span class="hl ok">Everyone</span><br>is on track`;
  let i = 0;
  const sec = (label, items) => items.length
    ? `<h2 class="label"><span>${label}</span><span>${items.length}</span></h2><div class="strips">${items.map(({ friend, status: s }) => strip(friend, s, nowMs, i++)).join("")}</div>`
    : "";
  return topRow(nowMs) + `<h1 class="lede">${lede}</h1>` +
    `<p class="key"><span class="key-bar" aria-hidden="true"></span>Each bar fills up as your next catch-up comes due.</p>` +
    sec("Waiting on you", g.overdue) + sec("This week", g.soon) + sec("On track", g.ok) +
    `<button class="add" data-add-friend><span class="plus" aria-hidden="true">+</span>Add a friend</button>`;
}

function remindersView(nowMs) {
  const g = grouped(state.friends, nowMs);
  const late = g.overdue;
  const coming = [...g.soon, ...g.ok.filter(({ status: s }) => s.daysLeft <= 31)];
  const days = new Map();
  for (const it of coming) { const k = startOfDay(it.status.due); if (!days.has(k)) days.set(k, []); days.get(k).push(it); }
  const whoRow = ({ friend, status: s }) => `<li class="who-row" data-b="${BUCKET[s.bucket]}">
      <button class="open" data-open="${friend.id}"><span class="nm">${esc(friend.name)}</span>
        <span class="sub">${s.daysOver ? `${plural(s.daysOver, "day")} overdue` : friend.scheduled ? "Scheduled" : `Catch up ${cadenceLabel(friend.cadenceDays)}`}</span>
        ${friend.reminderNote ? `<span class="rn">${esc(friend.reminderNote)}</span>` : ""}</button>
      <button class="act labelled" data-snooze="${friend.id}" aria-label="Snooze ${esc(friend.name)} a week">${ICON.snooze}<small>Snooze</small></button>
      <button class="act labelled" data-schedule="${friend.id}" aria-label="Schedule with ${esc(friend.name)}">${ICON.cal}<small>Plan</small></button></li>`;
  const stamp = (ms, cls = "") => { const d = new Date(ms); return `<div class="stamp ${cls}"><b>${d.getDate()}</b><span>${MONTHS[d.getMonth()]} · ${WEEKDAYS[d.getDay()]}</span></div>`; };
  const notif = state.settings.notifications && "Notification" in window && Notification.permission === "granted";
  const total = late.length + coming.length;
  return topRow(nowMs) +
    `<h1 class="lede">${late.length && coming.length ? `<span class="hl late">${late.length} waiting</span><br><span class="soft">${coming.length} more<br>this month</span>`
      : late.length ? `<span class="hl late">${plural(late.length, "friend")}</span><br><span class="soft">waiting on you</span>`
      : coming.length ? `${plural(coming.length, "friend")}<br><span class="soft">to see this month</span>`
      : `A quiet<br><span class="soft">month ahead</span>`}</h1>` +
    `<div class="note-line"><span>${notif ? `Nudges around ${state.settings.nudgeHour}:00 while the app is open` : "Notifications are off; nudges show here"}</span><button data-go="settings">Change</button></div>` +
    (late.length ? `<div class="day"><div class="stamp now"><b>Now</b><span>${late.length} waiting</span></div><ul>${late.map(whoRow).join("")}</ul></div>` : "") +
    [...days.entries()].map(([k, items]) => `<div class="day">${stamp(k)}<ul>${items.map(whoRow).join("")}</ul></div>`).join("") +
    (!total ? `<div class="empty"><p>Nothing due in the next month.</p></div>` : "");
}

function detailView(f, nowMs) {
  if (!f) { route.friendId = null; return friendsView(nowMs); }
  const s = status(f, nowMs);
  const pr = progress(f, nowMs);
  const stateLine = s.bucket === "overdue" ? `It's been ${plural(pr.elapsed, "day")}` : s.daysLeft === 0 ? "Due today" : `Due in ${plural(s.daysLeft, "day")}`;
  const gaugeLeft = s.bucket === "overdue" ? `${plural(s.daysOver, "day")} overdue` : `${plural(pr.elapsed, "day")} since`;
  const hist = [...f.catchups].sort((a, b) => b.date - a.date);
  const kicker = [f.since ? "Since " + esc(f.since) : "", f.city ? esc(f.city) : ""].filter(Boolean).join(" · ");
  const parts = esc(f.name).split(" ");
  const nameHtml = parts.length > 1 ? `${parts[0]}<br>${parts.slice(1).join(" ")}` : parts[0];
  const stamp = (ms) => { const d = new Date(ms); return `<div class="stamp"><b>${d.getDate()}</b><span>${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}</span></div>`; };
  return `<div class="field-hero" data-b="${BUCKET[s.bucket]}">
      <button class="back" data-back>← Friends</button>
      <div class="kicker">${kicker}</div>
      <h1 class="big">${nameHtml}</h1>
      <div class="gauge" role="img" aria-label="${pr.elapsed} of ${pr.span} days"><i style="--p:${pr.p.toFixed(3)}"></i></div>
      <div class="gauge-l"><span>${gaugeLeft}</span><span>${cadenceLabel(f.cadenceDays)}</span></div>
      <p class="state">${stateLine}</p>
      <div class="actions"><button class="btn primary" data-caught="${f.id}">${ICON.check} Caught up today</button><button class="btn ghost" data-schedule="${f.id}">${ICON.cal} Schedule</button></div>
    </div>
    <h2 class="label"><span>Reminder</span></h2>
    <div class="lines">
      <button class="line" data-edit-friend="${f.id}"><span>Remind me ${cadenceLabel(f.cadenceDays)}</span><span class="chev">›</span></button>
      <div class="line"><span class="muted">${s.bucket === "overdue" ? "Due since" : "Next nudge"}</span><span class="mono">${fmtDate(dueDate(f, nowMs))}</span></div>
      ${f.scheduled ? `<div class="line"><button class="rnote" style="text-align:left;flex:1;padding:0" data-schedule="${f.id}"><span>Scheduled catch-up</span>${f.reminderNote ? `<div class="notes">${esc(f.reminderNote)}</div>` : `<span class="hint">Tap to add a note</span>`}</button><button class="btn danger" style="height:44px;padding:0 14px" data-unschedule="${f.id}">Clear</button></div>` : ""}
    </div>
    <h2 class="label"><span>History</span><span>${plural(hist.length, "catch-up")}</span></h2>
    ${hist.length ? `<ul class="history">${hist.map((c) => `<li><button class="entry" data-edit-catchup="${f.id}:${c.id}">${stamp(c.date)}<div><div class="how">${c.how ? esc(c.how) : "Caught up"}${c.rating ? `<span class="chip">${esc(c.rating)}</span>` : ""}</div>${c.note ? `<div class="notes">${esc(c.note)}</div>` : `<div class="notes muted">Tap to add a note</div>`}</div></button></li>`).join("")}</ul>` : `<div class="empty"><p>No catch-ups logged yet.</p></div>`}
    <h2 class="label"><span>Next time, ask about</span></h2>
    <button class="quote" data-edit-note="${f.id}">${f.note ? esc(f.note) : '<span class="muted">Things to ask about next time. Tap to add.</span>'}</button>
    <div class="foot-actions"><button class="btn ghost wide" data-edit-friend="${f.id}">Edit friend</button><button class="btn ghost danger" data-del-friend="${f.id}">Delete</button></div>`;
}

function settingsView() {
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  return `<div class="top-row"><button class="back" data-go="friends">← Friends</button></div>
    <h1 class="lede">Settings</h1>
    <h2 class="label"><span>Reminders</span></h2>
    <div class="lines">
      <div class="line"><div>Browser notifications<span class="hint">${perm === "granted" ? "Allowed" : perm === "denied" ? "Blocked in browser settings" : perm === "unsupported" ? "Not supported here" : "Not yet allowed"}</span></div>
        <button class="switch ${state.settings.notifications ? "on" : ""}" data-toggle-notif aria-label="Browser notifications" aria-pressed="${state.settings.notifications ? "true" : "false"}"></button></div>
      <label class="line"><span>Nudge time</span><input type="time" class="time-input" data-nudge-hour value="${String(state.settings.nudgeHour).padStart(2, "0")}:00"></label>
    </div>
    <p class="hint-p">Nudges fire while the app is open or installed and running. For reminders you can count on, download the calendar file below and import it.</p>
    <h2 class="label"><span>Data</span></h2>
    <div class="lines">
      <button class="line" data-export><span>Export backup (JSON)</span><span class="chev">↓</span></button>
      <button class="line" data-import><span>Import backup</span><span class="chev">↑</span></button>
      <button class="line" data-ics><span>Download reminders as calendar (.ics)</span><span class="chev">↓</span></button>
    </div>
    <input type="file" accept="application/json" id="importfile" hidden>
    <p class="mono muted" style="font-size:12px;margin-top:28px">${plural(state.friends.length, "friend")} · ${plural(state.friends.reduce((n, f) => n + f.catchups.length, 0), "catch-up")} · stored only on this device · build ${BUILD}</p>`;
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
      ${[...state.friends].sort((a, b) => status(a, now()).daysLeft - status(b, now()).daysLeft).map((f) => `<button data-who="${f.id}" class="${f.id === sel.who ? "on" : ""}" aria-pressed="${f.id === sel.who}"><span class="dot">${f.id === sel.who ? ICON.check : esc(initials(f.name))}</span>${first(f.name)}</button>`).join("")}
      <button data-newfriend><span class="dot new">+</span>New</button></div></div>
    <div class="field"><span class="lbl">When</span><div class="seg"><button data-when="today" class="on">Today</button><button data-when="yesterday">Yesterday</button><button data-when="pick">Pick a date</button></div>
      <input type="date" data-date value="${dateStr(now())}" max="${dateStr(now())}" style="margin-top:10px;display:none"></div>
    <div class="field"><span class="lbl">How</span><div class="chips">${HOWS.map((h) => `<button data-how="${h}" class="${h === sel.how ? "on" : ""}">${h}</button>`).join("")}</div></div>
    <div class="field"><span class="lbl">How was it</span><div class="chips">${RATINGS.map((r) => `<button data-rating="${r}">${r}</button>`).join("")}</div></div>
    <div class="field"><label>Note</label><textarea data-note placeholder="What did you talk about?" data-prefill="${esc(friendById(sel.who)?.reminderNote ?? "")}">${esc(friendById(sel.who)?.reminderNote ?? "")}</textarea></div>
    <div class="toggle"><div>Reset the reminder timer<small>Restarts the interval from this date</small></div><button class="switch on" data-reset aria-label="Reset timer"></button></div>
    <button class="btn primary wide" data-save>${ICON.check} Save catch-up</button>
    <button class="link" data-sched-instead>Schedule the next one instead</button>`;
  openSheet(html, (el) => {
    const toggleGroup = (attr, key) => el.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener("click", () => {
      const v = b.getAttribute(attr);
      sel[key] = sel[key] === v && key === "rating" ? null : v;
      el.querySelectorAll(`[${attr}]`).forEach((x) => x.classList.toggle("on", x.getAttribute(attr) === sel[key]));
      if (attr === "data-when") el.querySelector("[data-date]").style.display = v === "pick" ? "" : "none";
      if (attr === "data-who") el.querySelectorAll("[data-who]").forEach((x) => { const on = x.getAttribute(attr) === sel.who; x.setAttribute("aria-pressed", on); x.querySelector(".dot").innerHTML = on ? ICON.check : esc(initials(friendById(x.dataset.who).name)); });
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
    <p class="hint-p">This moves their reminder to that day. Log the catch-up afterwards to restart the ${cadenceLabel(f.cadenceDays).replace("every ", "")} cadence.</p>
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
