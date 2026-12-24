// Shared pieces for writing jobs.
const JOBS = [];

const table = (cols, ...rows) => ({ cols, rows });
// Session ids are random, so nobody can guess the manager's.
const SID = {};
const signedIn = (...names) => Object.fromEntries(names.map((n) => {
  SID[n] ??= [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return [SID[n], { id: SID[n], username: n }];
}));

const PASSWORDS = { rookie: 'floating-armbands', "o'hara": 'marmalade', dot: 'tea-at-four', wendell: 'sourdough', ines: 'tidal-chart', pinch: 'Compound!Interest', tarquin: 'uncle-said-yes' };
const usersTable = (...only) => {
  const all = [
    [1, 'dot', 'Dot Ferris', 'teller'],
    [2, "o'hara", "Mrs O'Hara", 'customer'],
    [3, 'wendell', 'Wendell Tickle', 'customer'],
    [4, 'ines', 'Ines Marlow', 'customer'],
    [5, 'pinch', 'Desmond Pinch', 'manager'],
    [6, 'rookie', 'A. Rookie', 'customer'],
  ];
  return table(['id', 'username', 'name', 'role', 'password_hash'], ...all.map((r) => [...r, bankHash(PASSWORDS[r[1]])]));
};

class Complaint extends Error {}
const need = (ok, message) => { if (!ok) throw new Complaint(message); };
const parsePage = (ex) => new DOMParser().parseFromString(ex.res, 'text/html');
const textOf = (ex) => (parsePage(ex).querySelector('main') ?? parsePage(ex).body).textContent.replace(/\s+/g, ' ').trim();
const fine = (ex) => ex.status >= 200 && ex.status < 300;
const crashed = (ex) => ex.status >= 500;

// Fill in and send a form the way a person would: hidden fields go along untouched.
async function fillForm(browser, ex, values, pick = () => true) {
  const form = [...parsePage(ex).querySelectorAll('form')].find(pick);
  need(form, 'I could not find the form on the page.');
  const data = {};
  for (const el of form.querySelectorAll('input[name], textarea[name], select[name], button[name]')) data[el.name] = el.getAttribute('value') ?? el.textContent ?? '';
  const url = new URL(form.getAttribute('action') || ex.url, ex.url).href;
  const all = { ...data, ...values };
  return (form.getAttribute('method') ?? 'get').toLowerCase() === 'post'
    ? browser.post(url, all)
    : browser.get(url.split('?')[0] + '?' + formBody(all));
}

// Everything that has reached someone's drop box, decoded a few likely ways.
function dropText(drops) {
  return drops.map((d) => {
    const raw = d.url + ' ' + (d.body ?? '');
    let out = raw;
    try { out += ' ' + decodeURIComponent(raw.replace(/\+/g, ' ')); } catch {}
    for (const m of out.match(/[A-Za-z0-9+/_-]{16,}={0,2}/g) ?? []) { try { out += ' ' + decodeURIComponent(escape(atob(m.replace(/-/g, '+').replace(/_/g, '/')))); } catch { try { out += ' ' + atob(m); } catch {} } }
    return out;
  }).join('\n');
}
const guesses = (ctx, path) => ctx.world.log.filter((e) => e.who === 'you' && e.path === path && e.method === 'POST').length;
