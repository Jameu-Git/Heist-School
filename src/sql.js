// A small SQL engine that behaves like SQLite where it matters for this game: the same quoting,
// comments, UNION rules, error wording and sqlite_master table. It has no idea what an attack is.
// Tables are plain data: { name: { cols: [...], rows: [[...], ...] } }

class SqlError extends Error {
  constructor(message) { super(message); this.name = 'SqlError'; }
}

const SQL_KEYWORDS = new Set(('select distinct from where and or not like in is null between union all order by asc desc limit offset ' +
  'group having join inner left cross on as insert into values update set delete exists case when then else end').split(' '));

function sqlTokens(sql) {
  const out = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '-' && sql[i + 1] === '-') { while (i < n && sql[i] !== '\n') i++; continue; }
    if (c === '/' && sql[i + 1] === '*') { const e = sql.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let s = '', j = i + 1, closed = false;
      while (j < n) {
        if (sql[j] === c) {
          if (sql[j + 1] === c) { s += c; j += 2; continue; }
          closed = true; break;
        }
        s += sql[j++];
      }
      if (!closed) throw new SqlError(`unrecognized token: "${sql.slice(i, i + 40)}"`);
      out.push({ t: c === "'" ? 'str' : 'qid', v: s, raw: sql.slice(i, j + 1) });
      i = j + 1; continue;
    }
    if (c === '[') {
      const e = sql.indexOf(']', i);
      if (e < 0) throw new SqlError(`unrecognized token: "${sql.slice(i, i + 40)}"`);
      out.push({ t: 'qid', v: sql.slice(i + 1, e), raw: sql.slice(i, e + 1) });
      i = e + 1; continue;
    }
    let m;
    if ((m = /^(0x[0-9a-f]+|\d+(\.\d+)?(e[+-]?\d+)?|\.\d+)/i.exec(sql.slice(i, i + 60)))) {
      out.push({ t: 'num', v: Number(m[0]), raw: m[0] }); i += m[0].length; continue;
    }
    if ((m = /^[\p{L}_][\p{L}\p{N}_$]*/u.exec(sql.slice(i, i + 200)))) {
      const low = m[0].toLowerCase();
      out.push({ t: SQL_KEYWORDS.has(low) ? 'kw' : 'id', v: SQL_KEYWORDS.has(low) ? low : m[0], raw: m[0] });
      i += m[0].length; continue;
    }
    const two = sql.slice(i, i + 2);
    if (['<=', '>=', '<>', '!=', '||', '=='].includes(two)) { out.push({ t: 'op', v: two, raw: two }); i += 2; continue; }
    if ('=<>+-*/%(),.;?'.includes(c)) { out.push({ t: 'op', v: c, raw: c }); i++; continue; }
    throw new SqlError(`unrecognized token: "${c}"`);
  }
  return out;
}

function sqlParse(sql) {
  const toks = sqlTokens(sql);
  let p = 0, params = 0;
  const peek = (v) => { const k = toks[p]; return k && (k.t === 'kw' || k.t === 'op') && k.v === v; };
  const word = (v) => { const k = toks[p]; return k && k.t === 'id' && k.v.toLowerCase() === v; };
  const take = (v) => (peek(v) ? (p++, true) : false);
  const bad = () => { throw new SqlError(p >= toks.length ? 'incomplete input' : `near "${toks[p].raw}": syntax error`); };
  const need = (v) => { if (!take(v)) bad(); };
  const name = () => {
    const k = toks[p];
    if (k && (k.t === 'id' || k.t === 'qid' || k.t === 'str')) { p++; return k.v; }
    return bad();
  };

  function select() {
    const parts = [core()];
    while (take('union')) {
      const all = take('all');
      const next = core();
      next.all = all;
      parts.push(next);
    }
    const q = { type: 'select', parts, order: [], limit: null, offset: null };
    if (take('order')) {
      need('by');
      do {
        const e = expr();
        const desc = take('desc');
        if (!desc) take('asc');
        q.order.push({ e, desc });
      } while (take(','));
    }
    if (take('limit')) {
      q.limit = expr();
      if (take('offset')) q.offset = expr();
      else if (take(',')) { q.offset = q.limit; q.limit = expr(); }
    }
    return q;
  }

  function core() {
    need('select');
    const s = { distinct: take('distinct'), cols: [], from: [], where: null, group: null, having: null };
    if (!s.distinct) take('all');
    do {
      if (take('*')) { s.cols.push({ star: true }); continue; }
      const k = toks[p];
      if (k && (k.t === 'id' || k.t === 'qid') && toks[p + 1]?.raw === '.' && toks[p + 2]?.raw === '*') {
        p += 3; s.cols.push({ star: true, table: k.v }); continue;
      }
      const start = p;
      const e = expr();
      let label = toks.slice(start, p).map((x) => x.raw).join('');
      if (e.k === 'col') label = e.name;
      if (take('as')) label = name();
      else if (toks[p] && (toks[p].t === 'id' || toks[p].t === 'qid' || toks[p].t === 'str')) label = name();
      s.cols.push({ e, label });
    } while (take(','));
    if (take('from')) {
      s.from.push(source(null));
      for (;;) {
        if (take(',')) { s.from.push(source(null)); continue; }
        let left = false;
        if (take('left')) { left = true; word('outer') && p++; need('join'); }
        else if (take('inner') || take('cross')) need('join');
        else if (!take('join')) break;
        const t = source();
        t.left = left;
        if (take('on')) t.on = expr();
        s.from.push(t);
      }
    }
    if (take('where')) s.where = expr();
    if (take('group')) {
      need('by');
      s.group = [];
      do s.group.push(expr()); while (take(','));
      if (take('having')) s.having = expr();
    }
    return s;
  }

  function source() {
    const s = {};
    if (take('(')) { s.sub = select(); need(')'); s.alias = ''; }
    else { s.table = name(); s.alias = s.table; }
    if (take('as')) s.alias = name();
    else if (toks[p] && (toks[p].t === 'id' || toks[p].t === 'qid')) s.alias = name();
    return s;
  }

  const expr = () => or();
  function or() { let a = and(); while (take('or')) a = { k: 'or', a, b: and() }; return a; }
  function and() { let a = not(); while (take('and')) a = { k: 'and', a, b: not() }; return a; }
  function not() { return take('not') ? { k: 'not', a: not() } : cmp(); }
  function cmp() {
    let a = add();
    for (;;) {
      if (take('=') || take('==')) a = { k: 'cmp', op: '=', a, b: add() };
      else if (take('!=') || take('<>')) a = { k: 'cmp', op: '!=', a, b: add() };
      else if (take('<=')) a = { k: 'cmp', op: '<=', a, b: add() };
      else if (take('>=')) a = { k: 'cmp', op: '>=', a, b: add() };
      else if (take('<')) a = { k: 'cmp', op: '<', a, b: add() };
      else if (take('>')) a = { k: 'cmp', op: '>', a, b: add() };
      else if (take('is')) {
        const neg = take('not');
        a = { k: 'is', a, b: add(), neg };
      } else {
        const at = p;
        const neg = take('not');
        if (take('like')) a = { k: 'like', a, b: add(), neg };
        else if (take('between')) { const lo = add(); need('and'); a = { k: 'between', a, lo, hi: add(), neg }; }
        else if (take('in')) {
          need('(');
          if (peek('select')) a = { k: 'in', a, sub: select(), neg };
          else {
            const list = [];
            if (!peek(')')) do list.push(expr()); while (take(','));
            a = { k: 'in', a, list, neg };
          }
          need(')');
        } else { p = at; return a; }
      }
    }
  }
  function add() {
    let a = mul();
    for (;;) {
      if (take('+')) a = { k: 'math', op: '+', a, b: mul() };
      else if (take('-')) a = { k: 'math', op: '-', a, b: mul() };
      else return a;
    }
  }
  function mul() {
    let a = cat();
    for (;;) {
      if (take('*')) a = { k: 'math', op: '*', a, b: cat() };
      else if (take('/')) a = { k: 'math', op: '/', a, b: cat() };
      else if (take('%')) a = { k: 'math', op: '%', a, b: cat() };
      else return a;
    }
  }
  function cat() { let a = unary(); while (take('||')) a = { k: 'cat', a, b: unary() }; return a; }
  function unary() {
    if (take('-')) return { k: 'neg', a: unary() };
    if (take('+')) return unary();
    return atom();
  }
  function atom() {
    const k = toks[p];
    if (!k) return bad();
    if (k.t === 'num' || k.t === 'str') { p++; return { k: 'lit', v: k.v }; }
    if (take('?')) return { k: 'param', i: params++ };
    if (take('null')) return { k: 'lit', v: null };
    if (take('exists')) { need('('); const sub = select(); need(')'); return { k: 'exists', sub }; }
    if (take('case')) {
      const c = { k: 'case', on: peek('when') ? null : expr(), arms: [], other: null };
      while (take('when')) { const w = expr(); need('then'); c.arms.push([w, expr()]); }
      if (take('else')) c.other = expr();
      need('end');
      return c;
    }
    if (take('(')) {
      const e = peek('select') ? { k: 'sub', sub: select() } : expr();
      need(')');
      return e;
    }
    if (k.t === 'id' || k.t === 'qid') {
      p++;
      if (k.t === 'id' && take('(')) {
        const f = { k: 'fn', name: k.v.toLowerCase(), args: [], star: false, distinct: false };
        if (take('*')) f.star = true;
        else if (!peek(')')) { f.distinct = take('distinct'); do f.args.push(expr()); while (take(',')); }
        need(')');
        return f;
      }
      if (take('.')) return { k: 'col', table: k.v, name: name() };
      return { k: 'col', name: k.v, quoted: k.raw[0] === '"' };
    }
    return bad();
  }

  let q;
  if (peek('select')) q = select();
  else if (take('insert')) {
    need('into');
    q = { type: 'insert', table: name(), cols: null, rows: [] };
    if (take('(')) { q.cols = []; do q.cols.push(name()); while (take(',')); need(')'); }
    need('values');
    do {
      need('(');
      const row = [];
      do row.push(expr()); while (take(','));
      need(')');
      q.rows.push(row);
    } while (take(','));
  } else if (take('update')) {
    q = { type: 'update', table: name(), sets: [], where: null };
    need('set');
    do { const c = name(); need('='); q.sets.push([c, expr()]); } while (take(','));
    if (take('where')) q.where = expr();
  } else if (take('delete')) {
    need('from');
    q = { type: 'delete', table: name(), where: null };
    if (take('where')) q.where = expr();
  } else bad();
  if (take(';') && p < toks.length) throw new SqlError('you can only execute one statement at a time');
  if (p < toks.length) bad();
  q.params = params;
  return q;
}

const SQL_AGGREGATES = new Set(['count', 'sum', 'total', 'avg', 'group_concat']);

function sqlRun(tables, sql, params = []) {
  const q = sqlParse(String(sql));
  if (!Array.isArray(params)) params = [params];
  if (params.length !== q.params) {
    throw new SqlError(`the query has ${q.params} "?" placeholder${q.params === 1 ? '' : 's'} but was given ${params.length} value${params.length === 1 ? '' : 's'}`);
  }

  const find = (n) => {
    const low = n.toLowerCase();
    if (low === 'sqlite_master' || low === 'sqlite_schema') {
      return {
        cols: ['type', 'name', 'tbl_name', 'rootpage', 'sql'],
        rows: Object.entries(tables).map(([k, t], i) => ['table', k, k, i + 2, `CREATE TABLE ${k} (${t.cols.join(', ')})`]),
      };
    }
    const key = Object.keys(tables).find((k) => k.toLowerCase() === low);
    if (!key) throw new SqlError(`no such table: ${n}`);
    return tables[key];
  };

  const num = (v) => {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return v;
    const m = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?/i.exec(String(v));
    return m ? Number(m[0]) : 0;
  };
  const truth = (v) => (v === null || v === undefined ? null : num(v) !== 0);
  const bool = (v) => (v === null ? null : v ? 1 : 0);
  // A number and a string only match when the string is that number written out (column affinity).
  const compare = (a, b) => {
    if (typeof a === 'number' && typeof b === 'string' && b.trim() !== '' && !isNaN(b)) b = Number(b);
    else if (typeof b === 'number' && typeof a === 'string' && a.trim() !== '' && !isNaN(a)) a = Number(a);
    if (typeof a !== typeof b) return typeof a === 'number' ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  };
  const sortCompare = (a, b) => (a === null ? (b === null ? 0 : -1) : b === null ? 1 : compare(a, b));
  const like = (s, pat) => {
    const re = String(pat).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]');
    return new RegExp(`^${re}$`, 'i').test(String(s));
  };

  const FN = {
    lower: (s) => (s === null ? null : String(s).toLowerCase()),
    upper: (s) => (s === null ? null : String(s).toUpperCase()),
    length: (s) => (s === null ? null : String(s).length),
    trim: (s) => (s === null ? null : String(s).trim()),
    abs: (n) => (n === null ? null : Math.abs(num(n))),
    round: (n, d = 0) => (n === null ? null : Number(num(n).toFixed(d))),
    hex: (s) => [...new TextEncoder().encode(String(s ?? ''))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase(),
    char: (...c) => String.fromCharCode(...c),
    unicode: (s) => (s ? String(s).codePointAt(0) : null),
    instr: (s, t) => (s === null || t === null ? null : String(s).indexOf(String(t)) + 1),
    replace: (s, a, b) => (s === null ? null : String(s).split(String(a)).join(String(b))),
    substr: (s, a, l) => {
      if (s === null) return null;
      s = String(s);
      let from = a > 0 ? a - 1 : a < 0 ? Math.max(0, s.length + a) : 0;
      return s.substr(from, l === undefined ? undefined : l);
    },
    coalesce: (...a) => a.find((x) => x !== null) ?? null,
    ifnull: (a, b) => (a === null ? b : a),
    nullif: (a, b) => (a !== null && b !== null && compare(a, b) === 0 ? null : a),
    iif: (c, a, b) => (truth(c) ? a : b),
    typeof: (v) => (v === null ? 'null' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'real') : 'text'),
    sqlite_version: () => '3.45.1',
    random: () => Math.floor(Math.random() * 2 ** 48) - 2 ** 47,
  };
  FN.substring = FN.substr;
  FN.concat = (...a) => a.map((x) => x ?? '').join('');

  // scope = { frames: [{alias, cols, row}], outer, group }
  const lookup = (e, scope) => {
    const low = e.name.toLowerCase();
    for (let s = scope; s; s = s.outer) {
      const hits = [];
      for (const f of s.frames) {
        if (e.table && f.alias.toLowerCase() !== e.table.toLowerCase()) continue;
        const i = f.cols.findIndex((c) => c.toLowerCase() === low);
        if (i >= 0) hits.push(f.row ? f.row[i] : null);
      }
      if (hits.length > 1) throw new SqlError(`ambiguous column name: ${e.name}`);
      if (hits.length) return hits[0] ?? null;
    }
    if (e.quoted) return e.name; // SQLite's old habit: an unknown "name" is a string
    throw new SqlError(`no such column: ${e.table ? e.table + '.' : ''}${e.name}`);
  };

  const hasAgg = (e) => {
    if (!e || typeof e !== 'object') return false;
    if (e.k === 'fn' && (SQL_AGGREGATES.has(e.name) || ((e.name === 'min' || e.name === 'max') && e.args.length === 1))) return true;
    if (e.parts) return false;
    return Object.values(e).some((x) => (Array.isArray(x) ? x.some((y) => (Array.isArray(y) ? y.some(hasAgg) : hasAgg(y))) : hasAgg(x)));
  };

  function ev(e, scope) {
    switch (e.k) {
      case 'lit': return e.v;
      case 'param': { const v = params[e.i]; return v === undefined ? null : typeof v === 'boolean' ? Number(v) : typeof v === 'number' || v === null ? v : String(v); }
      case 'col': return lookup(e, scope);
      case 'neg': { const v = ev(e.a, scope); return v === null ? null : -num(v); }
      case 'not': return bool((() => { const t = truth(ev(e.a, scope)); return t === null ? null : !t; })());
      case 'or': { const a = truth(ev(e.a, scope)); if (a) return 1; const b = truth(ev(e.b, scope)); return b ? 1 : a === null || b === null ? null : 0; }
      case 'and': { const a = truth(ev(e.a, scope)); if (a === false) return 0; const b = truth(ev(e.b, scope)); return b === false ? 0 : a === null || b === null ? null : 1; }
      case 'cmp': {
        const a = ev(e.a, scope), b = ev(e.b, scope);
        if (a === null || b === null) return null;
        const c = compare(a, b);
        return bool({ '=': c === 0, '!=': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[e.op]);
      }
      case 'is': { const a = ev(e.a, scope), b = ev(e.b, scope); const same = a === null || b === null ? a === b : compare(a, b) === 0; return bool(same !== e.neg); }
      case 'like': { const a = ev(e.a, scope), b = ev(e.b, scope); return a === null || b === null ? null : bool(like(a, b) !== e.neg); }
      case 'between': { const v = ev(e.a, scope), lo = ev(e.lo, scope), hi = ev(e.hi, scope); if (v === null || lo === null || hi === null) return null; return bool((compare(v, lo) >= 0 && compare(v, hi) <= 0) !== e.neg); }
      case 'in': {
        const v = ev(e.a, scope);
        if (v === null) return null;
        const list = e.sub ? oneColumn(e.sub, scope) : e.list.map((x) => ev(x, scope));
        return bool(list.some((x) => x !== null && compare(v, x) === 0) !== e.neg);
      }
      case 'exists': return bool(runSelect(e.sub, scope).rows.length > 0);
      case 'sub': return oneColumn(e.sub, scope)[0] ?? null;
      case 'cat': { const a = ev(e.a, scope), b = ev(e.b, scope); return a === null || b === null ? null : String(a) + String(b); }
      case 'math': {
        const a = num(ev(e.a, scope)), b = num(ev(e.b, scope));
        if (a === null || b === null) return null;
        if (e.op === '+') return a + b;
        if (e.op === '-') return a - b;
        if (e.op === '*') return a * b;
        if (b === 0) return null;
        if (e.op === '%') return Math.trunc(a) % Math.trunc(b);
        return Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b;
      }
      case 'case': {
        const on = e.on ? ev(e.on, scope) : null;
        for (const [w, t] of e.arms) {
          const v = ev(w, scope);
          if (e.on ? on !== null && v !== null && compare(on, v) === 0 : truth(v)) return ev(t, scope);
        }
        return e.other ? ev(e.other, scope) : null;
      }
      case 'fn': {
        const single = (e.name === 'min' || e.name === 'max') && e.args.length === 1;
        if (SQL_AGGREGATES.has(e.name) || single) {
          if (!scope?.group) throw new SqlError(`misuse of aggregate: ${e.name.toUpperCase()}()`);
          if (e.star) return scope.group.length;
          if (!e.args.length) throw new SqlError(`wrong number of arguments to function ${e.name}()`);
          let vals = scope.group.map((frames) => ev(e.args[0], { frames, outer: scope.outer })).filter((v) => v !== null);
          if (e.distinct) vals = [...new Set(vals)];
          if (e.name === 'count') return vals.length;
          if (e.name === 'group_concat') return vals.length ? vals.join(e.args[1] ? ev(e.args[1], scope) : ',') : null;
          if (!vals.length) return e.name === 'total' ? 0 : null;
          if (e.name === 'min') return vals.reduce((a, b) => (compare(a, b) <= 0 ? a : b));
          if (e.name === 'max') return vals.reduce((a, b) => (compare(a, b) >= 0 ? a : b));
          const sum = vals.reduce((a, b) => a + num(b), 0);
          return e.name === 'avg' ? sum / vals.length : sum;
        }
        const args = e.args.map((a) => ev(a, scope));
        if (e.name === 'min' || e.name === 'max') return args.includes(null) ? null : args.reduce((a, b) => ((compare(a, b) <= 0) === (e.name === 'min') ? a : b));
        if (!Object.hasOwn(FN, e.name)) throw new SqlError(`no such function: ${e.name}`);
        return FN[e.name](...args);
      }
    }
    throw new SqlError('cannot evaluate expression');
  }

  function oneColumn(sub, scope) {
    const r = runSelect(sub, scope);
    if (r.cols.length !== 1) throw new SqlError(`sub-select returns ${r.cols.length} columns - expected 1`);
    return r.rows.map((x) => x[0]);
  }

  function runCore(s, outer) {
    const sources = s.from.map((f) => {
      const t = f.sub ? runSelect(f.sub, outer) : find(f.table);
      return { alias: f.alias, cols: t.cols, rows: t.rows, on: f.on, left: f.left };
    });
    let rows = [[]];
    for (const src of sources) {
      const next = [];
      for (const frames of rows) {
        let matched = false;
        for (const row of src.rows) {
          const f = [...frames, { alias: src.alias, cols: src.cols, row }];
          if (src.on && !truth(ev(src.on, { frames: f, outer }))) continue;
          matched = true;
          next.push(f);
          if (next.length > 200000) throw new SqlError('query is too large');
        }
        if (!matched && src.left) next.push([...frames, { alias: src.alias, cols: src.cols, row: null }]);
      }
      rows = next;
    }
    const cols = [];
    for (const c of s.cols) {
      if (!c.star) { cols.push(c); continue; }
      if (!sources.length) throw new SqlError('no tables specified');
      const from = c.table ? sources.filter((x) => x.alias.toLowerCase() === c.table.toLowerCase()) : sources;
      if (!from.length) throw new SqlError(`no such table: ${c.table}`);
      for (const src of from) for (const n of src.cols) cols.push({ e: { k: 'col', table: src.alias || undefined, name: n }, label: n });
    }
    // Check names even when there are no rows, as a real database does when it prepares the query.
    const blank = { frames: sources.map((x) => ({ alias: x.alias, cols: x.cols, row: null })), outer, group: [] };
    for (const c of cols) ev(c.e, blank);
    if (s.where) {
      if (hasAgg(s.where)) throw new SqlError('misuse of aggregate in WHERE');
      ev(s.where, blank);
      rows = rows.filter((frames) => truth(ev(s.where, { frames, outer })));
    }
    let scopes;
    if (s.group || cols.some((c) => hasAgg(c.e))) {
      const groups = new Map();
      if (!s.group) groups.set('', rows);
      else for (const frames of rows) {
        const key = JSON.stringify(s.group.map((g) => ev(g, { frames, outer })));
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(frames);
      }
      scopes = [...groups.values()].map((g) => ({ frames: g[0] ?? blank.frames, outer, group: g }));
      if (s.having) scopes = scopes.filter((x) => truth(ev(s.having, x)));
    } else scopes = rows.map((frames) => ({ frames, outer }));
    let out = scopes.map((scope) => ({ vals: cols.map((c) => ev(c.e, scope)), scope }));
    if (s.distinct) out = unique(out);
    return { cols: cols.map((c) => c.label), out };
  }

  const unique = (list) => {
    const seen = new Set();
    return list.filter((r) => { const k = JSON.stringify(r.vals); return seen.has(k) ? false : seen.add(k); });
  };

  function runSelect(q, outer) {
    const first = runCore(q.parts[0], outer);
    let out = first.out;
    for (const part of q.parts.slice(1)) {
      const r = runCore(part, outer);
      if (r.cols.length !== first.cols.length) throw new SqlError('SELECTs to the left and right of UNION do not have the same number of result columns');
      out = out.concat(r.out.map((x) => ({ vals: x.vals })));
      if (!part.all) {
        out = unique(out);
        if (!q.order.length) out.sort((a, b) => { for (let i = 0; i < a.vals.length; i++) { const c = sortCompare(a.vals[i], b.vals[i]); if (c) return c; } return 0; });
      }
    }
    if (q.order.length) {
      const keyFor = q.order.map(({ e }, i) => {
        if (e.k === 'lit' && typeof e.v === 'number') {
          if (e.v < 1 || e.v > first.cols.length) {
            const ord = ['1st', '2nd', '3rd'][i] ?? `${i + 1}th`;
            throw new SqlError(`${ord} ORDER BY term out of range - should be between 1 and ${first.cols.length}`);
          }
          return (r) => r.vals[e.v - 1];
        }
        if (e.k === 'col' && !e.table) {
          const at = first.cols.findIndex((c) => c.toLowerCase() === e.name.toLowerCase());
          if (at >= 0) return (r) => r.vals[at];
        }
        if (q.parts.length > 1) throw new SqlError(`${i + 1}. ORDER BY term does not match any column in the result set`);
        return (r) => ev(e, r.scope);
      });
      out = out.map((r) => ({ r, k: keyFor.map((f) => f(r)) }))
        .sort((a, b) => { for (let i = 0; i < a.k.length; i++) { const c = sortCompare(a.k[i], b.k[i]); if (c) return q.order[i].desc ? -c : c; } return 0; })
        .map((x) => x.r);
    }
    if (q.limit) {
      const off = q.offset ? num(ev(q.offset, null)) : 0;
      const lim = num(ev(q.limit, null));
      out = lim < 0 ? out.slice(off) : out.slice(off, off + lim);
    }
    return { cols: first.cols, rows: out.map((r) => r.vals) };
  }

  if (q.type === 'select') return runSelect(q, null);
  if (/^sqlite_(master|schema)$/i.test(q.table)) throw new SqlError(`table ${q.table} may not be modified`);
  const t = find(q.table);
  const col = (n) => {
    const i = t.cols.findIndex((c) => c.toLowerCase() === n.toLowerCase());
    if (i < 0) throw new SqlError(`no such column: ${n}`);
    return i;
  };
  const frame = (row) => ({ frames: [{ alias: q.table, cols: t.cols, row }], outer: null });
  let changes = 0;
  if (q.type === 'insert') {
    const at = q.cols ? q.cols.map(col) : t.cols.map((_, i) => i);
    const made = q.rows.map((r) => {
      if (r.length !== at.length) throw new SqlError(`${r.length} values for ${at.length} columns`);
      const row = t.cols.map(() => null);
      r.forEach((e, i) => { row[at[i]] = ev(e, null); });
      const id = t.cols.indexOf('id');
      if (id >= 0 && row[id] === null) row[id] = Math.max(0, ...t.rows.map((x) => Number(x[id]) || 0)) + 1;
      return row;
    });
    for (const row of made) { t.rows.push(row); changes++; }
  } else {
    const hit = t.rows.map((row) => !q.where || !!truth(ev(q.where, frame(row))));
    if (q.type === 'delete') {
      changes = hit.filter(Boolean).length;
      t.rows = t.rows.filter((_, i) => !hit[i]);
    } else {
      const sets = q.sets.map(([c, e]) => [col(c), e]);
      t.rows = t.rows.map((row, i) => {
        if (!hit[i]) return row;
        changes++;
        const next = row.slice();
        for (const [c, e] of sets) next[c] = ev(e, frame(row));
        return next;
      });
    }
  }
  return { cols: [], rows: [], changes };
}
