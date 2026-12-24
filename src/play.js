// One attempt at a job: the bank, your browser, Mr Pinch's browser, and the rules for winning.

class Play {
  constructor(host, job, source) {
    this.host = host; this.job = job; this.source = source;
    this.done = new Set(); // 'won', 'bonus', and stage numbers
    this.on = {};
  }
  async start() {
    this.bank = new Bank(this.host, this.source, this.job.state());
    const r = await this.bank.boot();
    if (r.error) throw new Error(r.error.message);
    this.world = new World(this.bank);
    this.you = new Browser(this.world, 'you');
    this.pinch = new Browser(this.world, 'pinch');
    if (this.job.as) this.you.setCookie('session', SID[this.job.as], { httpOnly: true, sameSite: 'lax' });
    this.job.player?.(this.you);
    await this.job.setup?.(this);
    if (this.job.myPage) this.world.pages[this.job.myPage.path] = this.job.myPage.html;
    this.world.listeners.add((ex) => this.judge(ex));
    return this;
  }
  judge(ex) {
    const { job, done } = this;
    const mark = (what) => { if (!done.has(what)) { done.add(what); this.on.mark?.(what, ex); } };
    job.stages?.forEach((s, i) => { if (!done.has(i) && s.test(ex, this)) mark(i); });
    if (job.bonus && !done.has('bonus') && job.bonus.test(ex, this)) mark('bonus');
    if (!done.has('won')) {
      const won = job.won ? job.won(ex, this)
        : (ex.who === 'you' && !ex.drop && ex.res.includes(job.loot)) || (ex.drop && dropText([this.world.drops.at(-1)]).includes(job.loot));
      if (won) { this.winner = ex; mark('won'); }
    }
  }
  stop() { this.world?.listeners.clear(); this.bank?.drop(); }
}

// Is it valid JavaScript, and if not, on which line? The code is parsed here but never run here.
function checkSyntax(source) {
  let found = null;
  const catcher = (e) => { found = { message: e.message.replace(/^Uncaught (SyntaxError: )?/, ''), line: e.lineno }; e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('error', catcher, true);
  const s = document.createElement('script');
  s.textContent = `void function(){'use strict';{${source}\n}}`;
  document.head.append(s); s.remove();
  removeEventListener('error', catcher, true);
  if (found) found.line = Math.min(found.line, source.split('\n').length);
  return found;
}

// Everything a visitor needs to have a go at the bank.
async function visitorKit(host, job, source) {
  const bank = new Bank(host, source, job.state());
  const booted = await bank.boot();
  if (booted.error) throw Object.assign(new Error(booted.error.message), { boot: booted.error });
  const world = new World(bank);
  const views = [];
  return {
    world,
    browser: (who, opts) => new Browser(world, who, opts),
    as(username) { const b = new Browser(world, username); b.setCookie('session', SID[username], { httpOnly: true, sameSite: 'lax' }); return b; },
    async pinch() { const b = new Browser(world, 'pinch'); b.setCookie('session', SID.pinch, { httpOnly: true, sameSite: 'lax' }); return b; },
    async table(name) { const t = (await bank.state()).tables[name]; return t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]]))); },
    async open(browser, url) {
      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:800px;height:600px;border:0;visibility:hidden';
      iframe.tabIndex = -1; iframe.setAttribute('aria-hidden', 'true');
      document.body.append(iframe);
      const view = new FrameView(iframe, browser);
      views.push(view);
      const loaded = new Promise((r) => { iframe.onload = r; });
      await view.navigate(url);
      await Promise.race([loaded, new Promise((r) => setTimeout(r, 1000))]);
      return {
        eval: (code) => Promise.race([view.eval(code), new Promise((r) => setTimeout(r, 1000))]),
        async settle(test) { for (let i = 0; i < 25 && !test(); i++) await new Promise((r) => setTimeout(r, 30)); },
      };
    },
    close() { views.forEach((x) => x.destroy()); bank.drop(); },
  };
}

// Send every visitor through the door, each to a fresh copy of the bank.
async function runVisitors(host, job, source, onEach) {
  const results = [];
  for (const [i, visitor] of job.visitors.entries()) {
    onEach?.(i, null);
    let result = { ok: true }, kit, serverError = null;
    try {
      kit = await visitorKit(host, job, source);
      kit.world.listeners.add((ex) => { if (ex.error) serverError = ex.error; });
      await visitor.run(kit);
    } catch (e) {
      if (e instanceof Complaint) result = { ok: false, message: e.message, error: serverError };
      else if (e.boot) result = { ok: false, message: 'The bank didn\'t open today.', error: e.boot };
      else { console.warn(e); result = { ok: false, message: visitor.rival ? 'Something broke in a way nobody expected.' : 'The page wasn\'t what I expected, and I got stuck.', error: serverError }; }
    }
    kit?.close();
    results.push(result);
    onEach?.(i, result);
  }
  return results;
}
