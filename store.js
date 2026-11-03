// localStorage-backed state. Shape:
// { friends: [{id, name, cadenceDays, note, createdAt, scheduled|null, catchups:[{id,date,how,note,rating}]}],
//   settings: { nudgeHour, notifications }, lastNudgedDay }

const KEY = "keep-in-touch.v1";

export const defaultState = () => ({
  friends: [],
  settings: { nudgeHour: 9, notifications: false },
  lastNudgedDay: 0,
});

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable; keep in memory */
  }
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function exportJSON(state) {
  return JSON.stringify(state, null, 2);
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed.friends)) throw new Error("Not a Keep in Touch backup");
  return { ...defaultState(), ...parsed };
}
