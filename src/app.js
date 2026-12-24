// The game: screens, tools and progress.

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s);
function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && !['list', 'form'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
const btn = (label, onclick, cls = '', props = {}) => h('button.btn' + cls, { type: 'button', onclick, ...props }, label);
const face = (who) => h('div.portrait-box', { html: portrait(who) });
const announce = (t) => { $('#say').textContent = ''; setTimeout(() => { $('#say').textContent = t; }, 30); };
// Hint text: code is set apart by blank lines and recognised by its look.
const prose = (text) => text.split('\n\n').map((part) => (/[{};=<>]|--|^\s*\//.test(part) && part.includes('\n') || /^(<|const |if |db\.|\$\{|for |1?\d?\. ?Search)/.test(part) ? h('pre', {}, part) : h('p', {}, part)));

// ---------- progress ----------
const SAVE = 'heist-school-1';
const fresh = () => ({ jobs: {}, sfx: true, name: '', open: false });
let save = fresh();
try { save = { ...fresh(), ...JSON.parse(localStorage.getItem(SAVE) ?? '{}') }; } catch {}
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch {} };
const rec = (id) => (save.jobs[id] ??= { hints: 0, patchHints: 0, won: false, bonus: false, done: false });
const jobDone = (id) => !!save.jobs[id]?.done;
const isOpen = (i) => save.open || i === 0 || jobDone(JOBS[i - 1].id) || jobDone(JOBS[i].id);
const nextJob = () => JOBS.find((j) => !jobDone(j.id));
const letter = (used, total) => (used === 0 ? 'A' : used >= total ? 'D' : used === total - 1 ? 'C' : 'B');
const better = (a, b) => (!a || b < a ? b : a);

let host = null;
const theHost = () => (host ??= new ServerHost(WORKER_SOURCE, 2500));
let leave = null; // cleans up the current screen
function screen(...kids) {
  leave?.(); leave = null;
  const app = $('#app');
  app.replaceChildren(...kids);
  scrollTo(0, 0);
  const t = $('h1', app);
  if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
function soundButtons() {
  const sfx = h('button.link', { type: 'button', onclick: () => { Sound.sfx = save.sfx = !save.sfx; store(); draw(); Sound.play('ok'); } });
  const music = h('button.link', { type: 'button', onclick: () => { Sound.setMusic(!Sound.music); draw(); } });
  const draw = () => { sfx.textContent = `Sounds: ${save.sfx ? 'on' : 'off'}`; music.textContent = `Music: ${Sound.music ? 'on' : 'off'}`; };
  draw();
  return [sfx, music];
}

// ---------- the school ----------
function showSchool() {
  const next = nextJob(), started = Object.keys(save.jobs).length > 0;
  const hero = h('div.hero', { html: nightScene() });
  hero.append(
    h('div.words', {},
      h('h1', { 'aria-label': 'Heist School' }, h('span', {}, 'HEIST'), h('span', {}, 'SCHOOL')),
      h('p', {}, 'Rob a fictional bank twelve times. Fix every hole you came in through.'),
      next ? btn(started ? `Carry on: ${next.title}` : 'Start the first lesson', () => openJob(next), '.big') : btn('See your diploma', showDiploma, '.big')),
    h('div.settings', {}, soundButtons()));

  const terms = TERMS.map((name, t) => h('section.term', {},
    h('h2', {}, h('small', {}, `Term ${t + 1}`), name),
    h('div.lessons', {}, JOBS.map((job, i) => {
      if (job.term !== t + 1) return null;
      const r = save.jobs[job.id], open = isOpen(i);
      return h('button.lesson' + (job === next && open ? '.next' : ''), { type: 'button', disabled: !open, onclick: () => openJob(job) },
        h('span.no', {}, `Job ${i + 1}`), h('b', {}, job.title), h('span.pitch', {}, job.pitch),
        open ? r?.done ? h('span.marks', {}, h('span', {}, 'Break-in', h('b', {}, r.heistGrade)), h('span', {}, 'Lock-up', h('b', {}, r.patchGrade)), r.bonus && h('span', {}, 'Extra credit', h('b', {}, '+'))) : job === next ? h('span.marks', {}, r?.won ? 'You\'re in. Now lock up.' : 'Next up') : null
          : h('span.marks', {}, `Opens after job ${i}`));
    }))));
  const count = JOBS.filter((j) => jobDone(j.id)).length;
  screen(hero, h('main.school', {}, terms,
    h('div.foot', {},
      btn(`Field guide (${count} of ${JOBS.length})`, showGuide, '.quiet'),
      count === JOBS.length && btn('Diploma', showDiploma, '.quiet'),
      !save.open && count < JOBS.length && h('button.link', { type: 'button', onclick: () => { save.open = true; store(); showSchool(); } }, 'Open every job now'),
      started && h('button.link', { type: 'button', onclick: (e) => {
        if (e.target.dataset.sure) { save = { ...fresh(), sfx: save.sfx }; store(); showSchool(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Erase all grades and saved code? Press again to confirm'; }
      } }, 'Start over'))));

  // The torch follows the pointer, and wanders by itself until there is one.
  const beam = $('#beam', hero), svg = $('.scene', hero);
  let x = 520, y = 330, tx = x, ty = y, mine = false, raf = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const aim = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); tx = p.x; ty = p.y; mine = true; if (still) beam.setAttribute('transform', `translate(${tx} ${ty})`); };
  hero.addEventListener('pointermove', aim);
  hero.addEventListener('pointerleave', () => { mine = false; });
  const tick = (now) => {
    if (!mine) { tx = 640 + Math.sin(now / 3400) * 300; ty = 330 + Math.sin(now / 2100) * 80; }
    x += (tx - x) * 0.12; y += (ty - y) * 0.12;
    beam.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.sin(now / 900) * 3).toFixed(1)})`);
    raf = requestAnimationFrame(tick);
  };
  if (!still) raf = requestAnimationFrame(tick);
  leave = () => cancelAnimationFrame(raf);
}

// ---------- conversations ----------
function showTalk(title, lines, done, doneLabel) {
  let n = 0;
  const list = h('div', {}), more = h('div.go', {});
  const add = () => {
    const [who, text] = lines[n++];
    for (const el of list.children) el.classList.add('old');
    const before = lines.slice(0, n - 1).reverse().find(([w]) => w !== who);
    const side = ['stitch', 'pinch'].includes(who) || (who === 'barnaby' && before?.[0] !== 'stitch') ? '.right' : '';
    list.append(h('div.say' + side, {}, face(who), h('div.bubble', {}, h('b', {}, CAST[who].name), text)));
    Sound.play('card'); if (n > 1) announce(`${CAST[who].name}: ${text}`);
    if (n >= lines.length) more.replaceChildren(btn(doneLabel, done, '.gold.big'));
    const b = $('button', more); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  more.append(btn('Go on', () => add()), h('button.link', { type: 'button', onclick: done }, 'Skip'));
  screen(h('div.talk', {},
    h('div.bar', {}, h('button.link', { type: 'button', onclick: showSchool }, 'Back to school'), h('div.end', {}, soundButtons())),
    h('main.lines', {}, h('h1', {}, title), list, more)));
  add();
}

function openJob(job) {
  const r = rec(job.id);
  if (r.won && !r.done) showPatch(job);
  else showTalk(job.title, job.brief, () => showHeist(job), 'Break in');
}

const topBar = (job, step) => h('div.bar', {},
  h('button.link', { type: 'button', onclick: showSchool }, 'Back to school'),
  h('h1', {}, `Job ${Number(job.id)}: ${job.title}`),
  h('ol.steps', {}, ['Break in', 'Lock up', 'Marks'].map((s, i) => h('li', { 'aria-current': i === step ? 'step' : null }, s))),
  h('div.end', {}, soundButtons()));

// Hints appear one at a time, from a nudge to the full answer.
function hintBox(hints, used, onUse) {
  let shown = 0;
  const list = h('ol', {}), more = h('button.mini', { type: 'button' });
  const box = h('div.hintbox', { hidden: true, role: 'region', 'aria-label': 'Hints from Stitch' }, face('stitch'), h('div', {}, list, more));
  const draw = () => { more.hidden = shown >= hints.length; more.textContent = shown === hints.length - 1 ? 'Just tell me the answer' : shown ? 'Another hint' : 'Give me a hint'; };
  const reveal = () => { if (shown < hints.length) { list.append(h('li', {}, prose(hints[shown]))); shown++; if (shown > used()) onUse(shown); Sound.play('card'); draw(); more.scrollIntoView({ block: 'nearest' }); } };
  more.onclick = reveal;
  while (shown < Math.min(used(), hints.length)) { list.append(h('li', {}, prose(hints[shown]))); shown++; }
  draw();
  return { el: box, toggle() { box.hidden = !box.hidden; if (!box.hidden && !shown) reveal(); return !box.hidden; } };
}

// ---------- the pretend browser ----------
function browserPane(play, on = {}) {
  const iframe = h('iframe', { title: 'The bank\'s website' });
  const address = h('input', { 'aria-label': 'Address', spellcheck: false, autocomplete: 'off' });
  const edited = h('div.edited', { hidden: true }, 'You are looking at your own edited copy. Reload to get the bank\'s version back.');
  const back = h('button', { type: 'button', 'aria-label': 'Back', disabled: true }, '←');
  const past = [];
  const el = h('div.browser', {},
    h('div.chrome', {}, back, h('button', { type: 'button', 'aria-label': 'Reload', onclick: () => pane.reload() }, '↻'),
      h('form', { onsubmit: (e) => { e.preventDefault(); go(address.value); } }, address)),
    edited, iframe);
  const popup = (text) => {
    $('.popup', el)?.remove();
    const p = h('div.popup', { role: 'alertdialog', 'aria-label': 'Message from the page' }, h('small', {}, `${new URL(view.url).hostname} says`), h('p', {}, text), h('button.mini', { type: 'button', onclick: () => p.remove() }, 'OK'));
    el.append(p); $('button', p).focus();
  };
  const view = new FrameView(iframe, play.you, {
    page(ex) {
      address.value = ex.url; edited.hidden = true; $('.popup', el)?.remove();
      const top = past.at(-1);
      if (ex.method === 'GET' && top !== ex.url) past.push(ex.url);
      pane.posted = ex.method !== 'GET';
      back.disabled = past.length < 2 && !pane.posted;
      pane.html = ex.res; on.page?.(ex);
    },
    console: (l, t) => on.console?.(l, t), alert: popup, cookies: () => on.cookies?.(),
  });
  const go = (url) => { let u; try { u = looseUrl(url, view.url ?? BANK); } catch { return popup('That isn\'t an address this browser understands.'); } return view.navigate(u.href); };
  back.onclick = () => { if (!pane.posted) past.pop(); go(past.at(-1) ?? '/'); };
  const pane = {
    el, view, go, html: '',
    reload: () => go(view.url ?? '/'),
    showEdited(html) { pane.html = html; view.show(html, view.url); edited.hidden = false; on.page?.(null); },
  };
  return pane;
}

// ---------- the tools ----------
function toolPanel(play, pane, job) {
  const names = job.tools;
  const panel = h('div.panel', { role: 'tabpanel' });
  const tabs = h('div.tabs', { role: 'tablist' }, names.map((n) => h('button', { type: 'button', role: 'tab', id: `tab-${n}`, onclick: () => pick(n) }, TOOLS[n].name, job.newTool === n && h('span.new', {}, 'new'))));
  tabs.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { pick(names[(names.indexOf(current) + d + names.length) % names.length]); $(`#tab-${current}`).focus(); } });
  let current = null, queued = false;
  const about = (n) => h('p.about', {}, n === 'drop' && job.dropHelp ? job.dropHelp : TOOLS[n].about);
  const logs = [], history = [];
  let consoleDraft = '', chosen = null, resend = null;
  const mine = () => play.world.log.filter((x) => x.who === 'you').slice(-60).reverse();

  const DRAW = {
    page() {
      const src = h('pre.out.light', { html: colourHtml(pane.html) });
      const row = h('div.row', {}, h('button.mini', { type: 'button', onclick: () => {
        const ed = makeEditor(pane.html, { colour: colourHtml, label: 'Page source' });
        ed.el.classList.add('grow');
        panel.replaceChildren(about('page'), h('div.row', {}, h('button.mini', { type: 'button', onclick: () => { pane.showEdited(ed.value); draw(); } }, 'Apply to my browser'), h('button.mini', { type: 'button', onclick: () => draw() }, 'Cancel')), ed.el);
        editing = true; ed.area.focus(); ed.area.setSelectionRange(0, 0); ed.area.scrollTop = 0;
      } }, 'Edit'));
      return [about('page'), row, src];
    },
    requests() {
      const list = mine();
      if (chosen && !list.includes(chosen)) chosen = null;
      const show = chosen ?? list[0];
      const total = play.world.log.filter((x) => x.who === 'you').length;
      const table = h('div.reqs.reqlist', {}, list.map((x) => h('button', { type: 'button', 'aria-pressed': String(x === show), onclick: () => { chosen = x; resend = null; draw(); } },
        h('span', {}, x.method), h('span', {}, x.url.replace(BANK, '')), h('span' + (x.status >= 400 ? '.bad' : ''), {}, x.status || '-'))));
      const pairs = (o) => { const e = Object.entries(o); return e.length ? e.map(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))]) : null; };
      const sec = (t, o) => pairs(o) && [h('h3', {}, t), h('dl.kv', {}, pairs(o))];
      let detail = [];
      if (resend) {
        const method = h('select', { 'aria-label': 'Method' }, ['GET', 'POST'].map((m) => h('option', { selected: m === resend.method }, m)));
        const url = h('input', { value: resend.url, 'aria-label': 'Address', style: 'flex:1' });
        const body = h('input', { value: resend.body ?? '', 'aria-label': 'Body', style: 'width:100%', placeholder: 'name=value&name=value' });
        detail = [h('form', { onsubmit: async (e) => { e.preventDefault(); chosen = null; const m = method.value; resend = null; await pane.view.navigate(url.value, { method: m, body: m === 'POST' ? body.value : null, from: BANK }).catch(() => {}); draw(); } },
          h('h3', {}, 'Edit and resend'), h('div.row', { style: 'margin:8px 0' }, method, url), h('label', {}, 'Body (what a form would send)', body),
          h('div.row', { style: 'margin-top:8px' }, h('button.mini', {}, 'Send'), h('button.mini', { type: 'button', onclick: () => { resend = null; draw(); } }, 'Cancel')))];
      } else if (show) {
        detail = [h('div.row', {}, h('button.mini', { type: 'button', onclick: () => { resend = show; draw(); } }, 'Edit and resend'), h('span', { style: 'overflow-wrap:anywhere' }, `${show.method} ${show.path}`)),
          sec('In the address', show.query), sec('Sent in the body', show.form), sec('Cookies sent', show.cookies), sec('Cookies set by the bank', Object.fromEntries(show.set.map((c) => [c.name, c.gone ? '(removed)' : c.value]))),
          h('h3', {}, `Answer: ${show.status || 'none'}`), h('pre.out.light', { html: show.resHeaders?.location ? `Go to ${htmlEsc(show.resHeaders.location)}` : colourHtml(show.res.slice(0, 5000)) })];
      }
      return [about('requests'), total > 60 && h('p.about', {}, `${total.toLocaleString('en-GB')} so far. Showing the last 60.`), table, detail];
    },
    cookies() {
      const sync = () => pane.view.tell({ type: 'cookies', value: play.you.visibleCookies() });
      const rows = [...play.you.jar].map(([name, c]) => h('div.cookie', {}, h('b', { style: 'overflow-wrap:anywhere' }, name),
        h('input', { value: c.value, 'aria-label': `Value of ${name}`, onchange: (e) => { c.value = e.target.value.trim(); sync(); announce(`${name} changed`); } }),
        h('button.mini', { type: 'button', onclick: () => { play.you.jar.delete(name); sync(); draw(); } }, 'Delete'), h('span.flag', {}, c.httpOnly ? 'HttpOnly' : '')));
      const name = h('input', { placeholder: 'name', 'aria-label': 'New cookie name' }), value = h('input', { placeholder: 'value', 'aria-label': 'New cookie value' });
      const plain = h('textarea', { 'aria-label': 'Plain text', spellcheck: false }), coded = h('textarea', { 'aria-label': 'Base64 text', spellcheck: false });
      plain.oninput = () => { try { coded.value = btoa(plain.value); } catch { coded.value = ''; } };
      coded.oninput = () => { try { plain.value = atob(coded.value.trim()); } catch { plain.value = '(this isn\'t Base64)'; } };
      return [about('cookies'), rows.length ? rows : h('p', {}, 'No cookies from the bank yet.'),
        h('form.cookie', { onsubmit: (e) => { e.preventDefault(); if (name.value.trim()) { play.you.setCookie(name.value.trim(), value.value.trim()); sync(); draw(); } } }, name, value, h('button.mini', {}, 'Add')),
        h('p.about', {}, 'Changes count from the next page you open, so reload or follow a link afterwards.'),
        h('h3', {}, 'Decoder'), h('div.decoder', {}, h('label', {}, 'Base64', coded), h('label', {}, 'Plain text', plain))];
    },
    console() {
      const log = h('div.log', { role: 'log' }, logs.map(([c, t]) => h('div.' + c, {}, t)));
      const ed = makeEditor(consoleDraft, { label: 'Console input', rows: 9, onInput: (v) => { consoleDraft = v; } });
      const run = async () => {
        const code = ed.value; if (!code.trim()) return;
        history.push(code); say('in', code); go.disabled = true; go.textContent = 'Running...';
        const r = await pane.view.eval(code);
        go.disabled = false; go.textContent = 'Run';
        if (r.gone) say('warn', 'The page changed, so the script stopped.'); else if (!r.empty) say(r.error ? 'error' : 'out', r.text);
      };
      const go = h('button.mini', { type: 'button', onclick: run }, 'Run');
      ed.area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
      setTimeout(() => { log.scrollTop = log.scrollHeight; });
      return [about('console'), log, ed.el, h('div.row', {}, go, h('span.about', {}, 'or Ctrl + Enter'), job.snippet && h('button.mini', { type: 'button', onclick: () => { ed.value = job.snippet; ed.area.focus(); } }, 'Use the starter snippet'), h('button.mini', { type: 'button', onclick: () => { if (history.length) ed.value = history.at(-1); } }, 'Last one again'))];
    },
    drop() {
      const all = play.world.drops.slice().reverse();
      return [about('drop'), all.length ? all.slice(0, 40).map((d) => {
        const u = new URL(d.url), q = [...u.searchParams];
        const body = d.body && (/<\w/.test(d.body) ? new DOMParser().parseFromString(d.body, 'text/html').body.textContent.replace(/\n\s*\n+/g, '\n').trim() : d.body);
        return h('div.dropped', {}, h('p', {}, h('b', {}, d.from === 'pinch' ? 'From Mr Pinch\'s browser' : 'From your own browser'), ` ${d.method} ${u.hostname}${u.pathname}`),
          q.length > 0 && h('dl.kv', {}, q.map(([k, v]) => [h('dt', {}, k || '(no name)'), h('dd', {}, v || '(empty)')])), body && h('pre.out', {}, body.slice(0, 3000)));
      }) : h('p', {}, 'Nothing yet.')];
    },
    mypage() {
      const path = job.myPage.path;
      const ed = makeEditor(play.world.pages[path], { colour: colourHtml, label: 'Your page', onInput: (v) => { play.world.pages[path] = v; } });
      ed.el.classList.add('grow');
      return [about('mypage'), h('div.row', {}, h('b', {}, `crew.example${path}`), h('button.mini', { type: 'button', onclick: () => pane.go(CREW + path) }, 'Open it in my browser'), h('span.about', {}, 'Saved as you type.')), ed.el];
    },
  };
  let editing = false;
  const draw = () => { editing = false; const top = panel.scrollTop; panel.replaceChildren(...DRAW[current]().flat(Infinity).filter(Boolean)); panel.scrollTop = top; };
  const pick = (n) => {
    current = n;
    for (const t of tabs.children) { const on = t.id === `tab-${n}`; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on) $('.new', t)?.remove(); }
    panel.setAttribute('aria-labelledby', `tab-${n}`); panel.scrollTop = 0; draw();
  };
  const say = (cls, text) => {
    logs.push([cls, text]); if (logs.length > 400) logs.shift();
    const log = current === 'console' && $('.log', panel);
    if (log) { log.append(h('div.' + cls, {}, text)); if (log.children.length > 400) log.firstChild.remove(); log.scrollTop = log.scrollHeight; }
  };
  return {
    els: [tabs, panel], pick, say,
    // Redraw at most once a frame: a guessing loop makes thousands of requests.
    changed(what) {
      if (editing || !what.includes(current) || (current === 'requests' && resend) || queued) return;
      queued = true; setTimeout(() => { queued = false; if (!editing && what.includes(current)) draw(); }, 120);
    },
  };
}

// ---------- breaking in ----------
async function showHeist(job) {
  const r = rec(job.id); store();
  const attempt = { hints: 0, start: r.hints };
  const play = new Play(theHost(), job, JOB_CODE[job.id].server);
  screen(h('main.job', {}, topBar(job, 0), h('p', { style: 'padding:18px' }, 'Opening the bank...')));
  let gone = false; leave = () => { gone = true; play.stop(); };
  try { await play.start(); } catch (e) { screen(h('main.page', {}, h('h1', {}, 'The bank didn\'t open'), h('p', {}, e.message), btn('Try again', () => showHeist(job)))); return; }
  if (gone) return;
  leave = null; // the bank stays open for the next screen

  const pane = browserPane(play, {
    page: () => tools.changed(['page', 'cookies', 'requests']),
    console: (l, t) => tools.say(l === 'error' ? 'error' : l === 'warn' ? 'warn' : 'out', t),
    cookies: () => tools.changed(['cookies']),
  });
  const tools = toolPanel(play, pane, job);
  play.world.listeners.add((ex) => tools.changed(ex.drop ? ['requests', 'drop'] : ['requests', 'cookies']));

  const goals = [];
  const goalList = h('ul', {});
  const addGoal = (key, text) => { const li = h('li', {}, text); goals.push([key, li]); goalList.append(li); };
  if (job.stages) job.stages.forEach((s, i) => addGoal(i, s.text));
  addGoal('bonus', `Extra credit: ${job.bonus.text}`);
  const hints = hintBox(job.hints, () => r.hints, (n) => { r.hints = n; attempt.hints = n; store(); });
  const lock = btn('Lock up behind you', () => showTalk('House rule', job.patchBrief, () => showPatch(job), 'Lock up'), '.gold', { hidden: !r.won });
  const ask = btn('Ask Stitch', () => ask.setAttribute('aria-expanded', hints.toggle()), '.quiet', { 'aria-expanded': 'false' });

  const left = h('section', {}, pane.el);
  if (job.victim) left.append(victimPane(play, job));
  screen(h('main.job', {}, topBar(job, 0),
    h('div.task', {}, face('crumb'), h('div', {}, h('h2', {}, job.goal), goalList), h('div.acts', {}, h('button.link', { type: 'button', style: 'font-size:15px', title: 'A clean copy of the bank, as if you had never been here', onclick: () => showHeist(job) }, 'Reset the bank'), ask, lock)),
    h('div.desk', {}, left, h('section.tools', {}, tools.els, hints.el))));
  leave = () => { pane.view.destroy(); play.stop(); $('.caught')?.remove(); };

  play.on.mark = (what, ex) => {
    goals.find(([k]) => k === what)?.[1].classList.add('done');
    if (what === 'bonus') { r.bonus = true; store(); Sound.play('ok'); announce('Extra credit earned.'); }
    if (typeof what === 'number') { Sound.play('ok'); announce(`Done: ${job.stages[what].text}`); }
    if (what === 'won') {
      r.won = true; r.heistGrade = better(r.heistGrade, letter(r.hints, job.hints.length)); store();
      lock.hidden = false; Sound.play('win');
      setTimeout(() => showCaught(play, job, ex, lock), 900);
    }
  };
  tools.pick(job.newTool ?? 'page');
  pane.go(job.start);
}

// Mr Pinch opens a page in his own browser, and we watch on the security camera.
function victimPane(play, job) {
  const box = h('div', {}), ring = btn(job.victim.label, () => watch(), '.quiet');
  const el = h('div.victim', {}, ring, h('span', { style: 'font-size:15px;color:var(--sky)' }, 'You can watch on the camera in his office.'));
  let last = null;
  async function watch() {
    last?.destroy(); ring.disabled = true; Sound.play('bell');
    const iframe = h('iframe', { title: 'Mr Pinch\'s screen', tabIndex: -1 });
    const feed = h('div.feed', {}, h('p', {}, `${job.victim.seen}...`));
    box.replaceChildren(h('div.cctv', {}, h('div.tube', {}, iframe, h('span', {}, 'CAM 4  MANAGER\'S DESK')), feed));
    el.append(box); box.style.width = '100%';
    const note = (t) => { if (feed.children.length < 14) feed.append(h('p', { style: 'margin:0 0 4px' }, h('code', {}, t))); };
    const spy = (ex) => { if (ex.who === 'pinch') note(`${ex.method} ${ex.url.replace(BANK, '').slice(0, 140)}  ${ex.status || 'no answer'}`); };
    play.world.listeners.add(spy);
    const view = last = new FrameView(iframe, play.pinch, { console: (l, t) => { if (l === 'error') note(`Script error: ${t}`); }, alert: (t) => note(`A box popped up saying "${t}". He pressed OK.`) });
    view.navigate(job.victim.url);
    await new Promise((r) => setTimeout(r, 3500));
    play.world.listeners.delete(spy);
    if (feed.isConnected) feed.append(h('p', {}, h('b', {}, 'Mr Pinch has gone for a biscuit.')));
    ring.disabled = false;
  }
  return el;
}

// "Got it": what the winning request was, and why it worked.
function showCaught(play, job, ex, lock) {
  if (!$('.job') || $('.caught')) return;
  const sql = ex.events.filter((e) => e.kind === 'sql').at(-1), file = ex.events.find((e) => e.kind === 'file'), fetched = ex.events.filter((e) => e.kind === 'fetch').at(-1);
  const proof = [];
  proof.push(`${ex.who === 'pinch' ? 'Mr Pinch\'s browser' : 'You'} asked:\n${ex.method} ${decodeSafe(ex.url)}${ex.body ? `\n\n${decodeSafe(ex.body).slice(0, 600)}` : ''}`);
  if (['04', '07'].includes(job.id) && sql) proof.push(`\n\nThe database was told:\n${sql.sql}`);
  if (file) proof.push(`\n\nThe file it opened:\n${file.path}`);
  if (fetched) proof.push(`\n\nThe bank's server fetched:\n${fetched.url}`);
  if (job.id === '05') proof.push(`\n\nWith this cookie:\npass=${ex.cookies.pass}\nwhich says ${(() => { try { return atob(ex.cookies.pass); } catch { return 'something'; } })()}`);
  const close = () => { box.remove(); lock.focus(); };
  const box = h('div.caught', { role: 'dialog', 'aria-label': 'You did it' }, h('div.in', {},
    h('div', {}, h('h2', { tabIndex: -1 }, ['GOT IT.', 'EASY.', 'LOVELY.', 'BRAVO.'][Number(job.id) % 4]),
      h('p', { style: 'font-size:19px;margin-top:14px' }, `${job.goal}: done.`),
      h('div.row', { style: 'margin-top:18px' }, btn('Lock up behind you', () => { box.remove(); lock.click(); }), h('button.link', { type: 'button', onclick: close }, play.done.has('bonus') ? 'Stay and look around' : 'Stay for the extra credit'))),
    h('div', {}, h('h3', {}, 'What just happened'), h('pre.proof', {}, proof.join('')), job.how.map((p) => h('p', {}, p)))));
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.body.append(box); $('h2', box).focus();
}
const decodeSafe = (s) => { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch { return String(s); } };

// ---------- locking up ----------
function showPatch(job) {
  const r = rec(job.id);
  const original = JOB_CODE[job.id].server;
  const ed = makeEditor(r.code ?? original, { label: 'The bank\'s code', onInput: (v) => { r.code = v; clearTimeout(ed.t); ed.t = setTimeout(store, 400); problem.hidden = true; } });
  ed.el.classList.add('grow', 'tall');
  const problem = h('div.problem', { hidden: true, role: 'alert' });
  const hints = hintBox(job.patchHints, () => r.patchHints, (n) => { r.patchHints = n; store(); });
  const ask = btn('Ask Stitch', () => ask.setAttribute('aria-expanded', hints.toggle()), '.quiet', { 'aria-expanded': 'false' });
  const open = btn('Open the doors', () => doors(), '.gold');
  const finish = btn('Collect your marks', () => showMarks(job), '', { hidden: !r.done });

  // Right side: the queue, or a browser to try the new code by hand
  const queue = h('div.panel.door', {}), site = h('div', { hidden: true, style: 'flex:1 1 0;min-height:0;display:flex;flex-direction:column' });
  const tabs = h('div.tabs', { role: 'tablist' }, h('button', { type: 'button', role: 'tab', 'aria-selected': 'true', onclick: () => tab(0) }, 'The queue'), h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', onclick: () => tab(1) }, 'Try it yourself'));
  let pane = null, play = null, dead = false, running = false;
  const tab = async (n) => {
    [...tabs.children].forEach((t, i) => t.setAttribute('aria-selected', i === n));
    queue.hidden = n === 1; site.hidden = n === 0;
    if (n === 1) await tryIt();
  };
  const complain = (e, prefix) => {
    problem.replaceChildren(h('p', {}, `${prefix}${e.line ? ` on line ${e.line}` : ''}: ${e.message}`)); problem.hidden = false; ed.mark(e.line ?? null);
  };
  const tryIt = async () => {
    pane?.view.destroy(); play?.stop(); pane = null;
    const bad = checkSyntax(ed.value);
    if (bad) { complain(bad, 'The code has a mistake'); site.replaceChildren(h('div.panel', {}, h('p', {}, 'The bank can\'t open until the code reads properly.'))); return; }
    play = new Play(theHost(), job, ed.value);
    try { await play.start(); } catch (e) { site.replaceChildren(h('div.panel', {}, h('p', {}, `The bank couldn't open: ${e.message}`))); return; }
    if (dead) { play.stop(); return; }
    play.world.listeners.add((ex) => { if (ex.error) complain(ex.error, 'The server hit an error'); });
    pane = browserPane(play);
    site.replaceChildren(h('div.row', { style: 'background:var(--paper);color:var(--ink);padding:8px 12px' }, h('button.mini', { type: 'button', onclick: tryIt }, 'Restart with my latest code'), h('span.about', { style: 'font-size:14px' }, 'A private copy of the bank, running your code.')), pane.el);
    pane.go(job.start);
  };

  const guests = job.visitors.map((v) => {
    const verdict = h('p.verdict', {}, '');
    return { v, verdict, el: h('div.guest', {}, face(v.who), h('div', {}, h('p.who', {}, h('b', {}, CAST[v.who].name), CAST[v.who].role), h('p', {}, `"${v.says}"`), verdict)) };
  });
  const head = h('div.head', {}, h('p', { style: 'margin:0' }, `${job.visitors.length} people are waiting outside. Serve the customers, and send the Nightjars home with nothing.`));
  queue.append(head, ...guests.map((g) => g.el));

  async function doors() {
    if (running) return;
    const code = ed.value;
    const bad = checkSyntax(code);
    if (bad) { complain(bad, 'The code has a mistake'); Sound.play('bad'); return; }
    problem.hidden = true; ed.mark(null);
    running = true; open.disabled = true; open.textContent = 'Doors open...'; tab(0);
    for (const g of guests) { g.el.className = 'guest'; g.verdict.textContent = ''; }
    const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let firstError = null;
    const results = [];
    for (const [i, g] of guests.entries()) {
      if (dead) return;
      g.el.classList.add('now'); g.verdict.textContent = 'At the door...'; g.el.scrollIntoView({ block: 'nearest', behavior: quick ? 'auto' : 'smooth' });
      const [[res]] = await Promise.all([runVisitors(theHost(), { ...job, visitors: [g.v] }, code), new Promise((ok) => setTimeout(ok, quick ? 0 : 380))]);
      if (dead) return;
      results.push(res);
      g.el.className = `guest ${res.ok ? 'yes' : 'no'}`;
      g.verdict.replaceChildren(res.ok ? (g.v.rival ? 'Left with nothing.' : 'Served.') : res.message);
      if (res.error) { g.verdict.append(h('code', {}, `Server error${res.error.line ? ` on line ${res.error.line}` : ''}: ${res.error.message}`)); firstError ??= res.error; }
      Sound.play(res.ok ? 'ok' : 'bad');
    }
    running = false; open.disabled = false; open.textContent = 'Open the doors';
    r.runs = (r.runs ?? 0) + 1;
    const lost = results.filter((x, i) => !x.ok && !job.visitors[i].rival).length, robbed = results.filter((x, i) => !x.ok && job.visitors[i].rival).length;
    if (!lost && !robbed) {
      r.done = true; r.patchGrade = better(r.patchGrade, letter(r.patchHints, job.patchHints.length)); r.heistGrade ??= 'A'; store();
      head.replaceChildren(h('p', { style: 'margin:0' }, h('b', {}, 'Everyone served, nobody robbed.')));
      finish.hidden = false; Sound.play('win'); finish.focus(); announce('Everyone served, nobody robbed.');
    } else {
      store();
      const bits = [lost && `${lost} customer${lost > 1 ? 's' : ''} let down`, robbed && `${robbed} Nightjar${robbed > 1 ? 's' : ''} got through`].filter(Boolean).join(', ');
      head.replaceChildren(h('p', { style: 'margin:0' }, h('b', {}, `${bits}.`), ' Their complaints are below. Change the code and open the doors again.'));
      queue.scrollTop = 0; announce(`${bits}.`);
      if (firstError?.line) complain(firstError, 'The server hit an error');
    }
  }

  screen(h('main.job', {}, topBar(job, 1),
    h('div.task', {}, face('stitch'), h('div', {}, h('h2', {}, job.patchTask), h('p', { style: 'margin:4px 0 0;font-size:15px;color:var(--sky)' }, 'There is no single right answer. If everyone at the door is treated properly, it counts.')), h('div.acts', {}, h('button.link', { type: 'button', style: 'font-size:15px', onclick: () => showHeist(job) }, 'Break in again'), ask, open, finish)),
    h('div.desk', {}, h('section', {},
      h('div.row', {}, h('b', {}, 'server.js'), h('button.link', { type: 'button', onclick: () => { ed.value = original; r.code = undefined; store(); } }, 'Put the original back'),
        h('details', { style: 'margin-left:auto;font-size:14px;position:relative' }, h('summary', {}, 'Helpers you can use'), helpers())),
      problem, ed.el, hints.el),
    h('section.tools', {}, tabs, queue, site))));
  leave = () => { dead = true; pane?.view.destroy(); play?.stop(); store(); };
}
const helpers = () => h('div', { style: 'position:absolute;right:0;top:28px;z-index:5;width:min(480px,86vw);background:var(--paper);color:var(--ink);padding:14px 16px;box-shadow:0 10px 34px rgb(28 21 20 / .4)' }, h('dl.kv', {}, [
  ['req.query / req.body', 'values from the address / from a form'], ['req.cookies, req.ip', 'cookies sent, visitor\'s network address'], ['db.query(sql, [values])', 'all matching rows'], ['db.get(sql, [values])', 'the first row, or undefined'], ['db.run(sql, [values])', 'insert, update or delete'],
  ['esc(text)', 'make text safe to show in a page'], ['currentUser(req)', 'the signed-in user\'s row, or null'], ['currentSession(req)', 'their session: you can store things on it'], ['sessions.create(username)', 'start a session, returns its id'], ['sign(text), unsign(text)', 'seal a value; unsign gives null if it was changed'], ['token()', 'a long random string'], ['hash(text)', 'a password hash'],
  ['path.resolve(folder, name)', 'where a path really ends up'], ['files.read / exists / list', 'the bank\'s files'], ['http.get(url)', 'fetch from another computer'], ['res.status(403).html(...)', 'answer with an error'], ['page(title, html)', 'a page in the bank\'s style'],
].map(([a, b]) => [h('dt', { style: 'color:var(--ink)' }, a), h('dd', { style: 'font-family:var(--text);color:var(--soft)' }, b)])));

// ---------- marks ----------
const cardView = (c) => h('article.card', {}, h('h2', {}, c.name), h('p.formal', {}, c.formal), h('dl', {},
  h('dt', {}, 'What it is'), h('dd', {}, c.what), h('dt', {}, 'How to spot it'), h('dd', {}, c.spot),
  h('dt', {}, 'How to fix it'), h('dd', {}, h('ul', {}, c.fix.map((f) => h('li', {}, f)))), h('dt', {}, 'In the wild'), h('dd', {}, c.real)));

function showMarks(job) {
  const r = rec(job.id), i = JOBS.indexOf(job), next = JOBS[i + 1];
  const meaning = { A: 'with no help', B: 'with a nudge', C: 'with plenty of help', D: 'with the answer read out' };
  const compare = h('div', {});
  const finale = job.id === '12';
  screen(topBar(job, 2), h('main.page', {}, h('h1', { style: 'margin-bottom:20px' }, finale ? 'School\'s out' : 'Marks'),
    h('div.grades', {},
      h('div.grade', {}, h('b', {}, r.heistGrade), h('span', {}, `Breaking in, ${meaning[r.heistGrade]}`)),
      h('div.grade', {}, h('b', {}, r.patchGrade), h('span', {}, `Locking up, ${meaning[r.patchGrade]}`)),
      h('div.grade' + (r.bonus ? '' : '.no'), {}, h('b', {}, r.bonus ? '+' : '-'), h('span', {}, r.bonus ? 'Extra credit' : `Extra credit missed: ${job.bonus.text}`))),
    h('div.row', { style: 'margin-bottom:26px' },
      finale ? btn('Finish the story', () => showTalk('The envelope', ENDING, showDiploma, 'Collect your diploma'), '.gold.big') : next ? btn(`Next: ${next.title}`, () => openJob(next), '.gold.big') : null,
      btn('Back to school', showSchool, '.quiet'),
      btn('Do this job again', () => { delete r.code; r.hints = 0; r.patchHints = 0; store(); showHeist(job); }, '.quiet')),
    h('p', { style: 'color:var(--sky)' }, 'This page is now in your field guide.'),
    cardView(job.card),
    h('button.link', { type: 'button', onclick: (e) => {
      e.target.remove();
      const mk = (code, title) => { const x = makeEditor(code, { label: title }); x.area.readOnly = true; x.el.classList.add('compare'); return h('div', { style: 'min-width:0' }, h('h3', {}, title), x.el); };
      compare.append(h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:16px;margin-top:12px' }, mk(r.code ?? JOB_CODE[job.id].server, 'Yours'), mk(JOB_CODE[job.id].fix, 'Stitch\'s')));
    } }, 'Compare your code with Stitch\'s'), compare));
}

function showGuide() {
  const n = JOBS.filter((j) => jobDone(j.id)).length;
  screen(h('div.bar', {}, h('button.link', { type: 'button', onclick: showSchool }, 'Back to school')), h('main.page', {}, h('h1', {}, 'Field guide'),
    h('p.lead', {}, n ? 'What each job was really about, for when you meet it in real code.' : 'Finish a job and its page appears here: what the weakness is, how to spot it in real code, and how to fix it.'),
    JOBS.map((j, i) => (jobDone(j.id) ? cardView(j.card) : h('div.card.locked', {}, `Job ${i + 1}, ${j.title}: not finished yet`)))));
}

function showDiploma() {
  const name = h('input.to', { value: save.name, placeholder: 'Your name here', 'aria-label': 'Your name', maxLength: 40, oninput: () => { save.name = name.value; store(); } });
  screen(h('div.bar', {}, h('button.link', { type: 'button', onclick: showSchool }, 'Back to school')), h('main.page', {}, h('h1', { className: 'sr' }, 'Diploma'), h('div.diploma', {},
    h('h2', {}, 'HEIST SCHOOL'), h('p', {}, 'is proud, and slightly nervous, to certify that'), name,
    h('p', { style: 'max-width:52ch;margin:0 auto 1em' }, 'broke into a bank twelve times, locked up after every visit, and had written permission throughout.'),
    h('table', {}, h('tr', {}, ['Job', 'Break-in', 'Lock-up', 'Extra credit'].map((t) => h('th', {}, t))), JOBS.map((j) => { const r = save.jobs[j.id] ?? {}; return h('tr', {}, h('td', {}, j.title), h('td', {}, h('b', {}, r.heistGrade ?? '-')), h('td', {}, h('b', {}, r.patchGrade ?? '-')), h('td', {}, h('b', {}, r.bonus ? '+' : '-'))); })),
    h('div.faces', {}, ['crumb', 'stitch', 'barnaby', 'ohara'].map(face)), h('p', { style: 'margin-top:12px' }, 'Little Harrow, 9 Baths Lane')),
  h('div.foot', {}, btn('Print it', () => print(), '.gold'), btn('Field guide', showGuide, '.quiet'))));
}

Sound.sfx = save.sfx;
showSchool();
