(async () => {
  const part = new URLSearchParams(location.search), PART = Number(part.get('part')), PARTS = Number(part.get('of'));
  const out = [];
  let bad = 0;
  const check = (ok, name, extra = '') => { if (!ok) { bad++; out.push(`  x ${name} ${extra}`); } return ok; };
  try {
    if (PART === 0) {
    // ---------- SQL ----------
    const t = { a: table(['id', 'n', 'v'], [1, 'x', 10], [2, 'y', null], [3, 'X', 5]), b: table(['id', 'w'], [1, 'one'], [3, 'three']) };
    const q = (sql, p) => { try { return JSON.stringify(sqlRun(t, sql, p).rows); } catch (e) { return e.message; } };
    for (const [sql, want, p] of [
      ['SELECT id FROM a WHERE n = \'x\'', '[[1]]'], ["select n from a where n like 'x'", '[["x"],["X"]]'],
      ['SELECT id FROM a WHERE v IS NULL', '[[2]]'], ['SELECT id FROM a WHERE v = NULL', '[]'], ['SELECT count(*), sum(v), max(v) FROM a', '[[3,15,10]]'],
      ['SELECT a.id, w FROM a LEFT JOIN b ON a.id=b.id ORDER BY a.id DESC', '[[3,"three"],[2,null],[1,"one"]]'],
      ["SELECT id FROM a WHERE n='' OR 1=1 --' AND x", '[[1],[2],[3]]'], ["SELECT id FROM a WHERE n='' OR '1'='1'", '[[1],[2],[3]]'],
      ['SELECT id, n FROM a UNION SELECT 1', 'SELECTs to the left and right of UNION do not have the same number of result columns'],
      ['SELECT id FROM a WHERE id=9 UNION SELECT w FROM b', '[["one"],["three"]]'], ['SELECT id FROM a ORDER BY 2', '1st ORDER BY term out of range - should be between 1 and 1'],
      ['SELECT nope FROM a', 'no such column: nope'], ['SELECT 1 FROM nope', 'no such table: nope'], ["SELECT 'abc", 'unrecognized token: "\'abc"'], ['SELECT', 'incomplete input'],
      ['SELECT id FROM a WHERE x y', 'near "y": syntax error'], ["SELECT 'it''s'", '[["it\'s"]]'], ['SELECT ? + ?', '[[5]]', [2, 3]], ['SELECT ?', 'the query has 1 "?" placeholder but was given 0 values'],
      ["SELECT name FROM sqlite_master WHERE type='table'", '[["a"],["b"]]'], ["SELECT sql FROM sqlite_master WHERE name='b'", '[["CREATE TABLE b (id, w)"]]'],
      ['SELECT id FROM a WHERE id IN (SELECT id FROM b)', '[[1],[3]]'], ['SELECT (SELECT w FROM b WHERE b.id=a.id) FROM a', '[["one"],[null],["three"]]'],
      ["SELECT group_concat(n,'-') FROM a", '[["x-y-X"]]'], ["SELECT id FROM a WHERE id='1'", '[[1]]'], ["SELECT 'a'||'b', length('abc'), substr('hello',2,3)", '[["ab",3,"ell"]]'],
      ["SELECT upper(n), count(*) FROM a GROUP BY upper(n) ORDER BY 2 DESC", '[["X",2],["Y",1]]'], ['SELECT id FROM a LIMIT 1 OFFSET 1', '[[2]]'], ['SELECT id FROM a; SELECT 1', 'you can only execute one statement at a time'],
      ["SELECT CASE WHEN id>1 THEN 'big' ELSE 'small' END FROM a", '[["small"],["big"],["big"]]'], ['SELECT id FROM a WHERE NOT id=1 AND id BETWEEN 1 AND 2', '[[2]]'], ['SELECT 5/2, 5%2, 1.5*2', '[[2,1,3]]'],
      ["SELECT x.n FROM a AS x, b y WHERE x.id=y.id", '[["x"],["X"]]'], ["SELECT 1/**/,2", '[[1,2]]'],
    ]) check(q(sql, p) === want, sql, `\n      got ${q(sql, p)}\n      not ${want}`);
    sqlRun(t, "INSERT INTO a (n,v) VALUES ('new',1)"); sqlRun(t, 'UPDATE a SET v = v + 1 WHERE id = 4'); sqlRun(t, 'DELETE FROM a WHERE id < 3');
    check(q('SELECT * FROM a') === '[[3,"X",5],[4,"new",2]]', 'insert, update, delete', q('SELECT * FROM a'));

    // ---------- server ----------
    }
    const host = new ServerHost(WORKER_SOURCE, 700);
    if (PART === 0) {
    check(checkSyntax('const a = 1;\nconst b = ;\n')?.line === 2, 'syntax error line', JSON.stringify(checkSyntax('const a = 1;\nconst b = ;\n')));
    check(checkSyntax('const path = 1; app.get("/", () => {})') === null, 'valid code passes');
    {
      const bank = new Bank(host, "app.get('/', (q, r) => { while (true); });\napp.get('/ok', (q, r) => r.text('fine'));\napp.get('/bad', (q, r) => {\n  nope();\n});\napp.get('/none', () => {});", {});
      await bank.boot();
      const b = new Browser(new World(bank), 'you');
      const loop = await b.request('/');
      check(/stopped responding/.test(loop.res), 'endless loop is stopped');
      check((await b.request('/ok')).res === 'fine', 'server recovers after a loop');
      const e = await b.request('/bad'); check(e.status === 500 && e.error.line === 4, 'error line', JSON.stringify(e.error));
      check((await b.request('/none')).status === 500, 'no answer is an error'); check((await b.request('/zip')).status === 404, '404');
    }

    }
    // ---------- jobs ----------
    for (const job of JOBS.filter((_, i) => i % PARTS === PART)) {
      const { server, fix } = JOB_CODE[job.id];
      const p = await new Play(host, job, server).start();
      const first = await p.you.request(job.start);
      check(first.status === 200, `${job.id} start page`, first.res);
      check(!p.done.size, `${job.id} nothing is won by opening the page`);
      await SOLVE[job.id](p);
      for (const x of ['won', 'bonus', ...(job.stages ?? []).keys()]) check(p.done.has(x), `${job.id} break-in reaches "${x}"`);
      p.stop();
      if (CONSOLE[job.id]) {
        const p2 = await new Play(host, job, server).start();
        if (job.id === '12') await p2.you.post('/signin', { username: 'tarquin', password: PASSWORDS.tarquin });
        const f = document.createElement('iframe'); document.body.append(f);
        const view = new FrameView(f, p2.you); const ready = new Promise((r) => { f.onload = r; });
        await view.navigate('/'); await ready;
        const t0 = performance.now(); const r = await view.eval(CONSOLE[job.id](job));
        check(p2.done.has('won'), `${job.id} console loop from the last hint wins`, JSON.stringify(r));
        out.push(`  ${job.id} console loop took ${Math.round(performance.now() - t0)} ms`);
        view.destroy(); p2.stop();
      }
      const names = (rs) => rs.map((r, i) => (r.ok ? null : job.visitors[i].who)).filter(Boolean);
      const orig = await runVisitors(host, job, server);
      check(orig.some((r, i) => !r.ok && job.visitors[i].rival), `${job.id} original lets a rival in`);
      const fixed = await runVisitors(host, job, fix);
      check(fixed.every((r) => r.ok), `${job.id} the fix satisfies everyone`, JSON.stringify(fixed.map((r, i) => r.ok || [job.visitors[i].who, r])));
      check(checkSyntax(server) === null && checkSyntax(fix) === null, `${job.id} syntax`);
      out.push(`${job.id} ${job.title}: before the fix, complaints from ${names(orig).join(', ')}`);
      for (const [id, name, change, who] of NAIVE) {
        if (id !== job.id) continue;
        const rs = await runVisitors(host, job, change(server));
        const got = names(rs);
        const want = who.filter((w) => !w.endsWith('?'));
        check(want.every((w) => got.includes(w)) && got.every((g) => who.includes(g) || who.includes(g + '?')), `${id} "${name}" should upset ${who.join(', ')}`, `but upset ${got.join(', ') || 'nobody'}`);
      }
    }
  } catch (e) { bad++; out.push('  x crashed: ' + e.stack); }
  out.push(bad ? `\nFAILED: ${bad}` : '\nAll passed');
  await fetch('/result/' + PART, { method: 'POST', body: out.join('\n') });
})();
