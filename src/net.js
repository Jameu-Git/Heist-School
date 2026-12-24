// The simulated internet: a server host (one Web Worker), and browsers that talk to it.
// Nothing here touches the real network.

const BANK = 'https://pelican.example';
const CREW = 'https://crew.example';

// ---------- the worker that runs the bank's code ----------
class ServerHost {
  constructor(workerSource, timeout = 1500) {
    this.url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    this.timeout = timeout;
    this.n = 0;
    this.waiting = new Map();
    this.start();
  }
  start() {
    this.worker = new Worker(this.url);
    this.generation = (this.generation ?? 0) + 1;
    this.worker.onmessage = ({ data }) => {
      const w = this.waiting.get(data.n);
      if (!w) return;
      this.waiting.delete(data.n);
      clearTimeout(w.timer);
      w.resolve(data);
    };
  }
  send(msg) {
    return new Promise((resolve) => {
      const n = ++this.n;
      const timer = setTimeout(() => {
        // The code is stuck. Kill the worker and tell everyone who was waiting.
        this.worker.terminate();
        const all = [...this.waiting.values()];
        this.waiting.clear();
        this.start();
        for (const w of all) { clearTimeout(w.timer); w.resolve({ hung: true }); }
      }, this.timeout);
      this.waiting.set(n, { resolve, timer });
      this.worker.postMessage({ n, ...msg });
    });
  }
}

// ---------- one running copy of the bank ----------
let bankCount = 0;
class Bank {
  constructor(host, source, state) {
    this.host = host; this.source = source; this.id = ++bankCount;
    this.saved = JSON.stringify({ tables: {}, sessions: {}, files: {}, hosts: {}, secret: 'pelican-' + Math.random().toString(36).slice(2), clock: Date.UTC(2026, 9, 5, 9, 0), ...state });
  }
  async boot() {
    this.generation = this.host.generation;
    const r = await this.host.send({ op: 'boot', id: this.id, source: this.source, state: JSON.parse(this.saved) });
    return r.hung ? { error: { message: 'The server code never finished starting. Is there a loop that never ends?' } } : r;
  }
  async state() {
    const r = await this.host.send({ op: 'snapshot', id: this.id });
    if (r.state) this.saved = JSON.stringify(r.state);
    return JSON.parse(this.saved);
  }
  // Swap in new code but keep the data.
  async replace(source) {
    await this.state();
    this.source = source;
    return this.boot();
  }
  drop() { this.host.send({ op: 'drop', id: this.id }); }
  async handle(req) {
    if (this.generation !== this.host.generation) await this.boot();
    const r = await this.host.send({ op: 'request', id: this.id, req });
    if (r.lost) { await this.boot(); return this.handle(req); }
    if (r.hung) return oops('The server stopped responding. Is there a loop that never ends?');
    if (r.error) return oops(r.error.message);
    return r.res;
  }
}
const oops = (message) => ({ status: 500, headers: { 'content-type': 'text/html' }, cookies: [], body: simplePage('Server error', message), events: [], error: { message } });
const simplePage = (title, text) => `<!doctype html><html><head><title>${title}</title></head><body class="plain"><main><h1>${title}</h1><p>${text}</p></main></body></html>`;

// ---------- everything outside the bank: the crew's site, dead ends ----------
class World {
  constructor(bank) {
    this.bank = bank;
    this.drops = [];        // whatever arrives at an address outside the bank
    this.pages = {};        // crew.example pages the player wrote
    this.log = [];
    this.listeners = new Set();
    this.count = 0;
  }
  emit(ex) { this.log.push(ex); if (this.log.length > 15000) this.log.splice(0, 3000); for (const f of this.listeners) f(ex); }
  async route(url, req) {
    if (url.hostname === 'pelican.example' || url.hostname === 'www.pelican.example') return this.bank.handle(req);
    if (/(^|\.)internal$/.test(url.hostname) || /^10\./.test(url.hostname)) {
      return { status: 0, headers: {}, cookies: [], events: [], body: simplePage("Can't reach this address", `${url.hostname} only answers machines inside the bank. You are outside.`) };
    }
    if (url.origin === CREW && Object.hasOwn(this.pages, url.pathname) && req.method === 'GET' && !url.search) {
      return { status: 200, headers: { 'content-type': 'text/html' }, cookies: [], events: [], body: this.pages[url.pathname] };
    }
    if (url.hostname.endsWith('.example')) {
      this.drops.push({ url: url.href, method: req.method, body: req.body, from: req.who, at: this.drops.length + 1 });
      return { status: 200, headers: { 'content-type': 'text/html' }, cookies: [], events: [], drop: true, body: simplePage('Drop box', 'Got it. Whatever you sent is in the crew\'s drop box.') };
    }
    return { status: 0, headers: {}, cookies: [], events: [], body: simplePage("Can't find that site", 'This browser only goes as far as pelican.example and the crew\'s own site, crew.example.') };
  }
}

const looseUrl = (raw, base) => {
  raw = String(raw).trim();
  if (/^[a-z][a-z0-9.-]*\.(example|internal)([:/?#]|$)/i.test(raw)) raw = 'https://' + raw;
  return new URL(raw, base);
};

const formBody = (o) => (o === null || o === undefined ? '' : typeof o === 'string' ? o : new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString());

// ---------- a browser with a cookie jar ----------
class Browser {
  constructor(world, who, opts = {}) {
    this.world = world; this.who = who; this.ip = opts.ip ?? '81.2.69.' + (10 + (who.length * 37) % 200);
    this.jar = new Map(); // cookies for the bank only: name -> {value, httpOnly, sameSite}
    this.url = BANK + '/'; this.last = null;
  }
  setCookie(name, value, o = {}) { this.jar.set(name, { value: String(value), httpOnly: false, sameSite: '', ...o }); }
  // What page scripts can see.
  visibleCookies() { return [...this.jar].filter(([, c]) => !c.httpOnly).map(([k, c]) => `${k}=${c.value}`).join('; '); }
  setFromScript(str) {
    const [pair, ...attrs] = String(str).split(';');
    const i = pair.indexOf('=');
    const name = pair.slice(0, i).trim(), value = pair.slice(i + 1).trim();
    if (i < 1 || this.jar.get(name)?.httpOnly) return;
    if (attrs.some((a) => /max-age\s*=\s*(0|-)/i.test(a) || /expires=.*1970/i.test(a))) this.jar.delete(name);
    else this.jar.set(name, { value, httpOnly: false, sameSite: (attrs.map((a) => /samesite\s*=\s*(\w+)/i.exec(a)?.[1]).find(Boolean) ?? '').toLowerCase() });
  }

  // opts: method, body, headers, from (origin of the page that caused it), via 'nav' | 'fetch', credentials
  async request(target, opts = {}) {
    let url = looseUrl(target, opts.base ?? this.url);
    let method = (opts.method ?? 'GET').toUpperCase();
    let body = method === 'GET' ? null : typeof opts.body === 'string' ? opts.body : formBody(opts.body);
    const via = opts.via ?? 'nav';
    const from = opts.from ?? null; // null: typed into the address bar
    let hops = 0, ex;
    for (;;) {
      const toBank = url.hostname.endsWith('pelican.example');
      const cross = from !== null && from !== url.origin;
      const cookies = {};
      if (toBank && opts.credentials !== 'omit' && !(cross && via === 'fetch' && opts.credentials !== 'include')) {
        for (const [k, c] of this.jar) {
          if (cross && c.sameSite === 'strict') continue;
          if (cross && c.sameSite !== 'none' && !(via === 'nav' && method === 'GET')) continue; // unset means Lax, as in current browsers
          cookies[k] = c.value;
        }
      }
      const headers = { host: url.host, 'user-agent': 'Mozilla/5.0 (Pelican)', ...Object.fromEntries(Object.entries(opts.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)])) };
      if (method !== 'GET') { headers['content-type'] ??= 'application/x-www-form-urlencoded'; if (from) headers.origin = from; }
      if (from) { headers.referer = from + '/'; headers['sec-fetch-site'] = cross ? 'cross-site' : 'same-origin'; } else headers['sec-fetch-site'] = 'none';
      const req = { method, url: url.href, body, headers, cookies, ip: opts.ip ?? this.ip, who: this.who };
      const r = await this.world.route(url, req);
      const cookieChanges = r.cookies ?? [];
      if (toBank) for (const c of cookieChanges) { if (c.gone) this.jar.delete(c.name); else this.jar.set(c.name, { value: c.value, httpOnly: c.httpOnly, sameSite: c.sameSite }); }
      ex = { id: ++this.world.count, who: this.who, via, from, cross, method, url: url.href, path: url.pathname, query: Object.fromEntries(url.searchParams), body, form: safeForm(body, headers), cookies, headers, status: r.status, resHeaders: r.headers, set: cookieChanges, res: r.body, events: r.events ?? [], error: r.error ?? null, drop: !!r.drop };
      this.world.emit(ex);
      const loc = r.headers?.location;
      if (r.status >= 300 && r.status < 400 && loc && hops++ < 6) {
        let next;
        try { next = new URL(loc, url); } catch { break; }
        url = next; if (r.status !== 307 && r.status !== 308) { method = 'GET'; body = null; }
        continue;
      }
      break;
    }
    if (via === 'nav') { this.url = ex.url; this.last = ex; }
    return ex;
  }
  get(url, opts) { return this.request(url, { from: BANK, ...opts }); }
  post(url, body, opts) { return this.request(url, { method: 'POST', body, from: BANK, ...opts }); }
}

function safeForm(body, headers) {
  if (!body) return {};
  if (String(headers['content-type']).includes('json')) { try { return JSON.parse(body) ?? {}; } catch { return {}; } }
  return Object.fromEntries(new URLSearchParams(body));
}
