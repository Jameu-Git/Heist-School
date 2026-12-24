// Shows bank pages in a sandboxed iframe. Page scripts really run in there, including the ones the
// player injects, but the frame has no access to this game, to storage, or to the real network.
// Links, forms, cookies and fetch are wired to the simulated internet instead.

function frameShim(init) {
  const post = (m) => parent.postMessage({ key: init.key, ...m }, '*');
  const waiting = new Map();
  let n = 0, cookies = init.cookies;
  document.currentScript?.remove();

  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => cookies,
    set: (v) => {
      post({ type: 'cookie', value: String(v) });
      const [pair] = String(v).split(';'); const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim(), value = pair.slice(i + 1).trim();
      const all = cookies ? cookies.split('; ').filter((c) => !c.startsWith(name + '=')) : [];
      if (!/max-age\s*=\s*(0|-)|1970/i.test(v)) all.push(`${name}=${value}`);
      cookies = all.join('; ');
    },
  });
  try { Object.defineProperty(document, 'URL', { get: () => init.url }); Object.defineProperty(document, 'referrer', { get: () => '' }); } catch {}

  const go = (url, method = 'GET', body = null, extra = {}) => post({ type: 'nav', url: String(url), method, body, ...extra });
  const here = new URL(init.url);
  const loc = {
    assign: (u) => go(u), replace: (u) => go(u), reload: () => go(init.url), toString: () => init.url,
    get href() { return init.url; }, set href(u) { go(u); },
  };
  for (const k of ['origin', 'host', 'hostname', 'pathname', 'search', 'hash', 'protocol', 'port']) Object.defineProperty(loc, k, { get: () => here[k], set() {} });
  Object.defineProperty(window, '__loc', { get: () => loc, set: (u) => go(u) });
  window.open = (u) => { if (u) go(u); return null; };
  window.alert = (m) => post({ type: 'alert', text: String(m) });
  window.confirm = () => true;
  window.prompt = () => null;

  const encode = (body) => {
    if (body === null || body === undefined) return null;
    if (body instanceof FormData || body instanceof URLSearchParams) return new URLSearchParams([...body].map(([k, v]) => [k, String(v)])).toString();
    return String(body);
  };
  const ask = (type, m) => new Promise((resolve) => { const id = ++n; waiting.set(id, resolve); post({ type, id, ...m }); });
  window.fetch = async (input, o = {}) => {
    const url = typeof input === 'string' || input instanceof URL ? String(input) : input.url;
    const headers = Object.fromEntries(new Headers(o.headers ?? {}));
    if (o.body instanceof FormData || o.body instanceof URLSearchParams) headers['content-type'] ??= 'application/x-www-form-urlencoded';
    else if (typeof o.body === 'string' && !headers['content-type']) headers['content-type'] = /^\s*[{[]/.test(o.body) ? 'application/json' : /^[^\s=]+=/.test(o.body) ? 'application/x-www-form-urlencoded' : 'text/plain';
    const r = await ask('fetch', { url, method: o.method ?? 'GET', body: encode(o.body), headers, credentials: o.credentials ?? 'same-origin' });
    cookies = r.cookies ?? cookies;
    if (r.failed) throw new TypeError(r.failed);
    const res = new Response([204, 304].includes(r.status) ? null : r.body, { status: Math.max(200, r.status), headers: r.headers });
    Object.defineProperty(res, 'url', { value: r.url });
    Object.defineProperty(res, 'redirected', { value: !!r.redirected });
    return res;
  };
  window.XMLHttpRequest = class {
    constructor() { this.headers = {}; this.readyState = 0; this.on = {}; }
    open(m, u) { this.m = m; this.u = u; this.readyState = 1; }
    setRequestHeader(k, v) { this.headers[k] = v; }
    addEventListener(t, f) { this.on[t] = f; }
    getResponseHeader() { return null; }
    send(body) {
      fetch(this.u, { method: this.m, body, headers: this.headers, credentials: this.withCredentials ? 'include' : 'same-origin' }).then(async (r) => {
        this.status = r.status; this.responseText = this.response = await r.text(); this.readyState = 4;
        this.onreadystatechange?.(); this.onload?.(); this.on.load?.();
      }).catch((e) => { this.onerror?.(e); this.on.error?.(e); });
    }
  };
  navigator.sendBeacon = (u, b) => { post({ type: 'beacon', url: String(u), method: 'POST', body: encode(b) }); return true; };

  // Images, frames and outside scripts all send a request when they load.
  const sent = new WeakMap();
  const beacon = (el, u) => {
    if (!u || /^(data|blob|about|javascript):/i.test(u) || sent.get(el) === u) return;
    sent.set(el, u); post({ type: 'beacon', url: String(u), method: 'GET', body: null });
  };
  const img = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...img, set(v) { beacon(this, String(v)); img.set.call(this, v); } });
  new MutationObserver((list) => {
    for (const m of list) for (const el of m.addedNodes) {
      if (el.nodeType !== 1) continue;
      for (const x of [el, ...el.querySelectorAll('[src]')]) if (/^(IMG|IFRAME|SCRIPT|EMBED|VIDEO|AUDIO)$/i.test(x.tagName)) beacon(x, x.getAttribute('src'));
    }
  }).observe(document, { childList: true, subtree: true });

  function submit(form, submitter) {
    const data = new URLSearchParams([...new FormData(form, submitter ?? undefined)].map(([k, v]) => [k, String(v)]));
    const method = (submitter?.getAttribute('formmethod') ?? form.getAttribute('method') ?? 'GET').toUpperCase();
    let url = submitter?.getAttribute('formaction') || form.getAttribute('action') || init.url;
    const target = form.getAttribute('target');
    const extra = { quiet: !!target && !/^_(self|top|parent|blank)$/i.test(target) };
    if (method === 'GET') { const u = new URL(url, init.url); u.search = data; go(u.href, 'GET', null, extra); } else go(url, method, data.toString(), extra);
  }
  HTMLFormElement.prototype.submit = function () { submit(this); };
  addEventListener('submit', (e) => { if (e.defaultPrevented) return; e.preventDefault(); submit(e.target, e.submitter); });
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || e.defaultPrevented) return;
    e.preventDefault();
    const href = a.getAttribute('href');
    if (href.startsWith('#')) return;
    if (/^\s*javascript:/i.test(href)) (0, eval)(decodeURIComponent(href.replace(/^\s*javascript:/i, '')));
    else go(href);
  });

  const inspect = (v, depth = 0) => {
    if (typeof v === 'string') return depth ? JSON.stringify(v) : v;
    if (v === undefined || v === null || typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (typeof v === 'function') return `function ${v.name || ''}()`.trim();
    if (v instanceof Error) return `${v.name}: ${v.message}`;
    if (v instanceof Element) return v.outerHTML.slice(0, 2000);
    if (v instanceof NodeList || v instanceof HTMLCollection) return `[${[...v].map((x) => inspect(x, 1)).join(', ')}]`;
    if (v instanceof Response) return `Response ${v.status} from ${v.url}  (use await r.text() to read it)`;
    if (v instanceof Promise) return 'Promise (put await in front to see the value)';
    try { return JSON.stringify(v, null, 1).replace(/\n\s*/g, ' '); } catch { return String(v); }
  };
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const real = console[level].bind(console);
    console[level] = (...a) => { real(...a); post({ type: 'console', level, text: a.map((x) => inspect(x)).join(' ') }); };
  }
  addEventListener('error', (e) => { if (e.message) post({ type: 'console', level: 'error', text: e.message }); });
  addEventListener('unhandledrejection', (e) => post({ type: 'console', level: 'error', text: `Uncaught ${inspect(e.reason)}` }));

  async function run(code) {
    if (!/\bawait\b/.test(code)) return (0, eval)(code);
    const AsyncFunction = (async () => {}).constructor;
    let f;
    try { f = new AsyncFunction(`return (${code.trim().replace(/;+$/, '')}\n)`); } catch { f = new AsyncFunction(code); }
    return f();
  }
  addEventListener('message', async (e) => {
    const m = e.data;
    if (e.source !== parent || !m || m.key !== init.key) return;
    if (m.type === 'reply') { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    if (m.type === 'cookies') cookies = m.value;
    if (m.type === 'eval') {
      try { const v = await run(m.code); post({ type: 'result', id: m.id, text: inspect(v, 1), empty: v === undefined }); }
      catch (err) { post({ type: 'result', id: m.id, error: true, text: inspect(err) }); }
    }
  });
  post({ type: 'ready' });
}

// Browsers do not let a page redefine `location`, so scripts are pointed at a stand-in before they run.
const patchLocation = (code) => code
  .replace(/(?<![\w$.])(?:window|document|self|top|parent|globalThis)\s*\.\s*location\b/g, '__loc')
  .replace(/(?<![\w$.'"-])location(?=\s*(=(?!=)|\.\s*(href|search|hash|pathname|origin|host|hostname|protocol|assign|replace|reload|toString)\b))/g, '__loc');
const patchPage = (html) => html
  .replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script|$)/gi, (_, a, code, z) => a + patchLocation(code) + z)
  .replace(/<[a-z](?:"[^"]*"|'[^']*'|[^>"'])*>/gi, (tag) => (/\bon\w+\s*=|javascript:/i.test(tag) ? patchLocation(tag) : tag))
  .replace(/<meta[^>]+http-equiv\s*=\s*["']?refresh[^>]*>/gi, (tag) => {
    const m = /url\s*=\s*([^"'>\s]+)/i.exec(tag);
    return m ? `<script>setTimeout(() => { __loc.href = ${JSON.stringify(m[1]).replace(/</g, '\\u003c')} }, 50)<\/script>` : '';
  });

class FrameView {
  // on: { page(ex), console(level, text), alert(text), busy(bool) }
  constructor(iframe, browser, on = {}) {
    this.iframe = iframe; this.browser = browser; this.on = on;
    this.evals = new Map(); this.evalCount = 0; this.autoNavs = [];
    iframe.setAttribute('sandbox', 'allow-scripts allow-forms');
    this.listener = (e) => { if (e.source === iframe.contentWindow && e.data?.key === this.key) this.message(e.data); };
    addEventListener('message', this.listener);
  }
  destroy() { removeEventListener('message', this.listener); this.dead = true; this.iframe.remove(); }
  tell(m) { this.iframe.contentWindow?.postMessage({ key: this.key, ...m }, '*'); }

  show(html, url) {
    this.html = html; this.url = url;
    this.key = Math.random().toString(36).slice(2);
    for (const r of this.evals.values()) r({ gone: true });
    this.evals.clear();
    const init = JSON.stringify({ key: this.key, url, cookies: new URL(url).hostname.endsWith('pelican.example') ? this.browser.visibleCookies() : '' }).replace(/</g, '\\u003c');
    const csp = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; form-action 'none'";
    this.iframe.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}"><script>(${frameShim})(${init})<\/script>` +
      `<style>${PELICAN_CSS}</style>${patchPage(html)}`;
  }
  showExchange(ex) {
    const type = ex.resHeaders?.['content-type'] ?? 'text/html';
    const html = type.includes('html') ? ex.res : `<body class="plain"><pre>${ex.res.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre></body>`;
    this.show(html, ex.url);
    this.on.page?.(ex);
  }
  async navigate(url, opts = {}) {
    this.on.busy?.(true);
    let ex;
    try { ex = await this.browser.request(url, opts); }
    catch { this.on.busy?.(false); return null; }
    if (this.dead) return ex;
    this.on.busy?.(false);
    this.showExchange(ex);
    return ex;
  }
  eval(code) {
    return new Promise((resolve) => {
      const id = ++this.evalCount;
      this.evals.set(id, resolve);
      this.tell({ type: 'eval', id, code: patchLocation(code) });
    });
  }
  async message(m) {
    if (this.dead) return;
    const from = new URL(this.url).origin;
    if (m.type === 'nav') {
      const now = Date.now();
      this.autoNavs = this.autoNavs.filter((t) => now - t < 4000);
      if (this.autoNavs.push(now) > 12) { this.on.console?.('warn', 'This page keeps reloading itself, so the browser stopped it.'); return; }
      if (m.quiet) { this.browser.request(m.url, { method: m.method, body: m.body, base: this.url, from, via: 'fetch', credentials: 'include' }).catch(() => {}); return; }
      this.navigate(m.url, { method: m.method, body: m.body, base: this.url, from });
    } else if (m.type === 'fetch') {
      const key = this.key;
      const send = (r) => { if (key === this.key) this.tell({ type: 'reply', id: m.id, ...r }); };
      try {
        const target = looseUrl(m.url, this.url);
        const cross = target.origin !== from, toBank = target.hostname.endsWith('pelican.example');
        const simple = Object.entries(m.headers).every(([k, v]) => /^(accept|accept-language|content-language)$/i.test(k) || (/^content-type$/i.test(k) && /urlencoded|multipart|text\/plain/i.test(v)));
        if (cross && toBank && (!simple || !/^(GET|POST|HEAD)$/i.test(m.method))) return send({ failed: 'Blocked: another site may not send this kind of request to the bank' });
        const ex = await this.browser.request(m.url, { method: m.method, body: m.body, headers: m.headers, base: this.url, from, via: 'fetch', credentials: m.credentials });
        if (!ex.status) return send({ failed: 'Failed to fetch' });
        const blind = cross && toBank; // the request goes through, but the answer is hidden from other sites
        send({ status: blind ? 200 : ex.status, body: blind ? '' : ex.res, url: ex.url, redirected: ex.url !== target.href, headers: { 'content-type': ex.resHeaders?.['content-type'] ?? 'text/html' }, cookies: from === BANK ? this.browser.visibleCookies() : '' });
      } catch (e) { send({ failed: `Failed to fetch: ${e.message}` }); }
    } else if (m.type === 'beacon') this.browser.request(m.url, { method: m.method, body: m.body, base: this.url, from, via: 'fetch', credentials: 'include' }).catch(() => {});
    else if (m.type === 'cookie') { if (from === BANK) this.browser.setFromScript(m.value); this.on.cookies?.(); }
    else if (m.type === 'console') this.on.console?.(m.level, m.text);
    else if (m.type === 'alert') this.on.alert?.(m.text);
    else if (m.type === 'result') { this.evals.get(m.id)?.(m); this.evals.delete(m.id); }
  }
}

// Open a page in a real but invisible browser for a moment: used for visitors whose scripts must run.
async function openHidden(browser, url, opts = {}, ms = 350, until = () => false) {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:800px;height:600px;border:0;visibility:hidden';
  iframe.tabIndex = -1; iframe.setAttribute('aria-hidden', 'true');
  document.body.append(iframe);
  const view = new FrameView(iframe, browser);
  const loaded = new Promise((r) => { iframe.onload = r; setTimeout(r, 4000); });
  const ex = await view.navigate(url, opts);
  await loaded;
  for (let t = 0; t < ms && !until(); t += 25) await new Promise((r) => setTimeout(r, 25));
  view.destroy();
  return ex;
}
