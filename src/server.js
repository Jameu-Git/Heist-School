// Runs inside a Web Worker, after sql.js. Hosts the fake bank's web server: the code the player reads
// and edits really runs here, so an endless loop only costs a restart of this worker.

(() => {
  const instances = new Map();

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (p) => (p < 0 ? '-' : '') + '£' + (Math.abs(p) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const randomId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

  function normalize(p) {
    const abs = String(p).startsWith('/');
    const out = [];
    for (const part of String(p).split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') { if (out.length && out[out.length - 1] !== '..') out.pop(); else if (!abs) out.push('..'); } else out.push(part);
    }
    return (abs ? '/' : '') + out.join('/') || (abs ? '/' : '.');
  }
  const path = {
    normalize,
    join: (...a) => normalize(a.filter(Boolean).join('/')),
    resolve: (...a) => normalize(a.reduce((acc, p) => (String(p).startsWith('/') ? String(p) : acc + '/' + p), '/bank/app')),
    basename: (p) => String(p).split('/').filter(Boolean).pop() ?? '',
    dirname: (p) => normalize(String(p).split('/').slice(0, -1).join('/') || '/'),
    sep: '/',
  };

  function page(title, body, opts = {}) {
    const brand = opts.brand ?? 'Pelican Mutual';
    const who = opts.user ? `<p class="who">Signed in as <b>${esc(opts.user.name ?? opts.user)}</b></p>` : '';
    return `<!doctype html>
<html lang="en">
<head>
  <title>${esc(title)} - ${esc(brand)}</title>
  <link rel="stylesheet" href="/pelican.css">
</head>
<body${opts.theme ? ` class="${opts.theme}"` : ''}>
<header>
  <a class="brand" href="/">${esc(brand)}</a>
  ${who}
</header>
<main>
<h1>${esc(title)}</h1>
${body}
</main>
</body>
</html>`;
  }

  const plain = (title, text) => page(title, `<p>${esc(text)}</p>`);

  function boot(source, state) {
    const routes = [];
    const add = (method) => (route, ...fns) => { for (const fn of fns) routes.push({ method, route, fn }); };
    const app = {
      get: add('GET'), post: add('POST'), all: add('*'),
      use: (a, b) => routes.push(typeof a === 'function' ? { method: '*', route: null, fn: a, mid: true } : { method: '*', route: a, fn: b, mid: true, prefix: true }),
    };
    const inst = { routes, state, source, events: [] };
    const note = (kind, data) => { if (inst.events.length < 200) inst.events.push({ kind, ...data }); };

    const db = {
      query(sql, params = []) {
        note('sql', { sql: String(sql), params: [...(Array.isArray(params) ? params : [params])] });
        const r = sqlRun(state.tables, sql, params);
        return r.rows.map((row) => Object.fromEntries(r.cols.map((c, i) => [c, row[i]])));
      },
      get(sql, params) { return db.query(sql, params)[0]; },
      run(sql, params = []) {
        note('sql', { sql: String(sql), params: [...(Array.isArray(params) ? params : [params])] });
        return { changes: sqlRun(state.tables, sql, params).changes ?? 0 };
      },
    };

    const files = {
      read(p) {
        const full = path.resolve(p);
        note('file', { path: full });
        if (full === '/bank/app/server.js') return inst.source;
        if (!Object.hasOwn(state.files, full)) throw new Error(`No such file: ${full}`);
        return state.files[full];
      },
      exists: (p) => { const full = path.resolve(p); return full === '/bank/app/server.js' || Object.hasOwn(state.files, full); },
      list(dir) {
        const base = path.resolve(dir).replace(/\/?$/, '/');
        return Object.keys(state.files).filter((f) => f.startsWith(base)).map((f) => f.slice(base.length));
      },
    };

    const http = {
      get(raw) {
        let url = new URL(raw);
        for (let hop = 0; hop < 4; hop++) {
          if (!/^https?:$/.test(url.protocol)) throw new Error(`Cannot fetch ${url.protocol} addresses`);
          note('fetch', { url: url.href });
          const host = state.dns?.[url.hostname] ?? url.hostname;
          const site = state.hosts?.[host];
          if (!site) throw new Error(`Could not find the server ${url.hostname}`);
          const hit = site[url.pathname + url.search] ?? site[url.pathname];
          if (hit === undefined) return { status: 404, body: `${host}: nothing here`, url: url.href };
          if (typeof hit === 'object' && hit.redirect) { url = new URL(hit.redirect, url); continue; }
          return { status: 200, body: hit, url: url.href };
        }
        throw new Error('Too many redirects');
      },
    };

    const sessions = {
      create(username, extra = {}) { const id = randomId(); state.sessions[id] = { id, username, ...extra }; return id; },
      get: (id) => (Object.hasOwn(state.sessions, String(id)) ? state.sessions[id] : null),
      destroy(id) { delete state.sessions[id]; },
    };
    const currentSession = (req) => sessions.get(req.cookies.session);
    const currentUser = (req) => {
      const s = currentSession(req);
      if (!s) return null;
      const t = state.tables.users;
      const row = t.rows.find((r) => r[t.cols.indexOf('username')] === s.username);
      return row ? Object.fromEntries(t.cols.map((c, i) => [c, row[i]])) : null;
    };

    const sign = (value) => `${value}.${bankDigest(state.secret + '|' + value)}`;
    const unsign = (signed) => {
      const s = String(signed ?? ''), i = s.lastIndexOf('.');
      return i >= 0 && sign(s.slice(0, i)) === s ? s.slice(0, i) : null;
    };

    class BankDate extends Date {
      constructor(...a) { if (a.length) super(...a); else super(state.clock); }
      static now() { return state.clock; }
    }

    const show = (a) => a.map((x) => (typeof x === 'string' ? x : x instanceof Error ? String(x) : JSON.stringify(x))).join(' ');
    const con = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug'].map((k) => [k, (...a) => note('log', { text: show(a) })]));

    const scope = {
      app, db, files, path, http, sessions, currentSession, currentUser, page, esc, money, sign, unsign,
      hash: bankHash, token: randomId, console: con, Date: BankDate,
      fetch: undefined, self: undefined, globalThis: undefined, postMessage: undefined, importScripts: undefined, XMLHttpRequest: undefined, indexedDB: undefined,
    };
    const run = new Function(...Object.keys(scope), `'use strict';{${source}\n}\n//# sourceURL=server.js`);
    run(...Object.values(scope));
    if (!routes.length) throw new Error('No pages are set up. The file needs at least one app.get(...) or app.post(...).');
    return inst;
  }

  // Which line of the player's file an error came from. new Function() adds two lines at the top.
  function lineOf(err) {
    const m = /server\.js:(\d+)/.exec(err?.stack ?? '');
    return m ? Number(m[1]) - 2 : null;
  }

  function parseBody(req) {
    const type = (req.headers['content-type'] ?? '').toLowerCase();
    if (!req.body) return {};
    if (type.includes('json')) { try { const j = JSON.parse(req.body); return j && typeof j === 'object' ? j : {}; } catch { return {}; } }
    return Object.fromEntries(new URLSearchParams(req.body));
  }

  const safeDecode = (p) => { try { return decodeURIComponent(p); } catch { return p; } };

  async function handle(inst, raw) {
    inst.events = [];
    inst.state.clock += 1000;
    const url = new URL(raw.url);
    const req = {
      method: raw.method, path: safeDecode(url.pathname), url: url.pathname + url.search, ip: raw.ip,
      headers: raw.headers, cookies: { ...raw.cookies }, query: Object.fromEntries(url.searchParams), body: null,
      get: (h) => raw.headers[h.toLowerCase()],
    };
    req.body = parseBody(raw);
    const out = { status: 200, headers: {}, cookies: [], body: '', done: false };
    const finish = (body, type) => {
      if (out.done) return res;
      out.done = true; out.body = String(body ?? '');
      if (type) out.headers['content-type'] = type;
      return res;
    };
    const res = {
      status(n) { if (!out.done) out.status = Number(n) || 500; return res; },
      html: (s) => finish(s, 'text/html'),
      text: (s) => finish(s, 'text/plain'),
      json: (o) => finish(JSON.stringify(o), 'application/json'),
      send: (s) => (typeof s === 'object' && s !== null ? res.json(s) : finish(s, 'text/html')),
      end: (s = '') => finish(s, 'text/plain'),
      sendStatus: (n) => { res.status(n); return finish(String(n), 'text/plain'); },
      redirect(a, b) { if (!out.done) { out.status = typeof a === 'number' ? a : 302; out.headers.location = String(b ?? a); } return finish(''); },
      set(k, v) { if (!out.done) out.headers[String(k).toLowerCase()] = String(v); return res; },
      cookie(name, value, o = {}) { if (!out.done) out.cookies.push({ name, value: String(value), httpOnly: !!o.httpOnly, sameSite: o.sameSite ? String(o.sameSite).toLowerCase() : '', secure: !!o.secure }); return res; },
      clearCookie(name) { if (!out.done) out.cookies.push({ name, value: '', gone: true }); return res; },
    };
    let error = null;
    try {
      let i = 0;
      const list = inst.routes.filter((r) => (r.method === '*' || r.method === req.method) &&
        (r.route === null || r.route === '*' || r.route === req.path || (r.prefix && req.path.startsWith(r.route))));
      const next = async () => {
        const r = list[i++];
        if (!r) { if (!out.done) { res.status(404).html(plain('Page not found', `There is nothing at ${req.path}.`)); } return; }
        await r.fn(req, res, next);
      };
      await next();
      if (!out.done) throw new Error('The page finished without sending anything back (no res.html, res.redirect or similar was called).');
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      error = { message: err.message, name: err.name, line: lineOf(err) };
      out.done = true; out.status = 500; out.headers = { 'content-type': 'text/html' };
      const what = err.name === 'SqlError' ? 'Database error' : 'Server error';
      out.body = page('Something went wrong', `<p>Please try again later, or during opening hours.</p>\n<pre class="error">${esc(what)}: ${esc(err.message)}</pre>`);
    }
    return { status: out.status, headers: out.headers, cookies: out.cookies, body: out.body, events: inst.events, error };
  }

  onmessage = async ({ data: m }) => {
    const reply = (x) => postMessage({ n: m.n, ...x });
    try {
      if (m.op === 'boot') { instances.set(m.id, boot(m.source, m.state)); reply({ ok: true }); }
      else if (m.op === 'request') {
        const inst = instances.get(m.id);
        if (!inst) return reply({ lost: true });
        reply({ res: await handle(inst, m.req) });
      } else if (m.op === 'snapshot') reply({ state: instances.get(m.id)?.state ?? null });
      else if (m.op === 'drop') { instances.delete(m.id); reply({ ok: true }); }
    } catch (e) {
      reply({ error: { message: e?.message ?? String(e), name: e?.name, line: lineOf(e) } });
    }
  };
})();
