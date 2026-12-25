// Parent/teacher "view as student". This tab shows the student's portal and saves nothing.
// It can only be started by the button in the parent portal (a one-minute handoff in localStorage).
const KEY = 'vedanta_view';
const READS = ['list', 'papers', 'completed', 'draftGet', 'listQuizDays', 'getUnattemptedDays', 'todayHub'];
let realRemove = null;

function guard() {
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const method = String(init.method || (input && input.method) || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD') return realFetch(input, init);
    let action;
    try { action = JSON.parse(init.body).action; } catch {}
    if (READS.includes(action)) return realFetch(input, init);
    const message = 'View only: nothing is saved.';
    return Promise.resolve(new Response(JSON.stringify({ ok: false, error: message, message }), { status: 403, headers: { 'Content-Type': 'application/json' } }));
  };
  navigator.sendBeacon = () => true;
  // Weekly Scheduler would sign in to Team Meet as the student, so it stays closed here.
  const realOpen = window.open.bind(window);
  window.open = (url, ...rest) => (String(url).includes('teammeet-sso') ? (window.alert('Weekly Scheduler is not available in student view.'), null) : realOpen(url, ...rest));
  // Keep this browser's real student sign-in and progress untouched.
  realRemove = Storage.prototype.removeItem;
  Storage.prototype.setItem = () => {};
  Storage.prototype.removeItem = () => {};
}

function start() {
  if (typeof window === 'undefined') return null;
  try {
    if (new URLSearchParams(window.location.search).has('asStudent')) {
      const handoff = JSON.parse(localStorage.getItem(KEY));
      localStorage.removeItem(KEY);
      if (handoff && handoff.id && Date.now() - handoff.at < 60000) sessionStorage.setItem(KEY, JSON.stringify(handoff));
    }
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (!saved) return null;
    guard();
    return { id: saved.id, name: saved.name, classLevel: saved.classLevel };
  } catch { return null; }
}

export const studentView = start();

export function exitView() {
  if (realRemove) realRemove.call(window.sessionStorage, KEY);
  window.close();
  window.location.assign('/parent-portal');
}
