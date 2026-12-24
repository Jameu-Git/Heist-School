// A small code editor: a real textarea on top of a coloured copy of the same text.
const htmlEsc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const JS_WORDS = new Set('const let var function return if else for while do of in new typeof instanceof throw try catch finally async await class extends null undefined true false break continue switch case default this delete void'.split(' '));

function colourJs(src) {
  let out = '', i = 0;
  const put = (cls, s) => { out += cls ? `<span class="${cls}">${htmlEsc(s)}</span>` : htmlEsc(s); };
  // stop: '}' while inside ${ } of a template
  const code = (stop) => {
    let depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (stop && c === '}' && depth === 0) return;
      let m;
      const rest = src.slice(i, i + 400);
      if (src.startsWith('//', i)) { let e = src.indexOf('\n', i); if (e < 0) e = src.length; put('c-note', src.slice(i, e)); i = e; }
      else if (src.startsWith('/*', i)) { let e = src.indexOf('*/', i); e = e < 0 ? src.length : e + 2; put('c-note', src.slice(i, e)); i = e; }
      else if (c === '`') template();
      else if ((m = /^(?:'(?:[^'\\\n]|\\.)*'?|"(?:[^"\\\n]|\\.)*"?)/.exec(rest))) { put('c-str', m[0]); i += m[0].length; }
      else if ((m = /^[A-Za-z_$][\w$]*/.exec(rest))) { put(JS_WORDS.has(m[0]) ? 'c-key' : /^\s*\(/.test(src.slice(i + m[0].length, i + m[0].length + 3)) ? 'c-fn' : '', m[0]); i += m[0].length; }
      else if ((m = /^\d[\d_.]*/.exec(rest))) { put('c-num', m[0]); i += m[0].length; }
      else if (c === '/' && /[(,=:[!&|?{};]\s*$/.test(src.slice(Math.max(0, i - 6), i)) && (m = /^\/(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/\w*/.exec(rest))) { put('c-str', m[0]); i += m[0].length; }
      else { if (c === '{') depth++; if (c === '}') depth--; put('', c); i++; }
    }
  };
  const template = () => {
    let start = i++;
    while (i < src.length) {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '`') { i++; break; }
      if (src.startsWith('${', i)) {
        put('c-str', src.slice(start, i)); put('c-slot', '${'); i += 2; code(true);
        if (i < src.length) { put('c-slot', '}'); i++; }
        start = i; continue;
      }
      i++;
    }
    put('c-str', src.slice(start, i));
  };
  code(false);
  return out;
}
const colourHtml = (src) => htmlEsc(src)
  .replace(/(&lt;!--[\s\S]*?--&gt;)|(&lt;\/?[a-z][\w-]*)((?:(?!&gt;)[\s\S])*?)(&gt;)/gi, (all, note, open, attrs, close) =>
    (note ? `<span class="c-note">${note}</span>` : `<span class="c-key">${open}</span>${attrs.replace(/(&quot;[\s\S]*?&quot;)/g, '<span class="c-str">$1</span>')}<span class="c-key">${close}</span>`));

function makeEditor(value, { colour = colourJs, label, onInput, rows } = {}) {
  const box = document.createElement('div');
  box.className = 'editor';
  box.innerHTML = '<div class="gutter" aria-hidden="true"></div><div class="sheet"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div>';
  const [gutter, sheet] = box.children, [pre, area] = sheet.children;
  if (rows) box.style.height = `${rows * 1.55 + 1.6}em`;
  area.setAttribute('aria-label', label);
  let badLine = null, leave = false;
  const draw = () => {
    pre.innerHTML = colour(area.value) + '\n';
    const n = area.value.split('\n').length;
    gutter.innerHTML = Array.from({ length: n }, (_, i) => `<span${i + 1 === badLine ? ' class="bad"' : ''}>${i + 1}</span>`).join('');
    scroll();
  };
  const scroll = () => { pre.style.transform = `translate(${-area.scrollLeft}px, ${-area.scrollTop}px)`; gutter.scrollTop = area.scrollTop; };
  const insert = (t) => { if (!document.execCommand('insertText', false, t)) area.setRangeText(t, area.selectionStart, area.selectionEnd, 'end'); };
  area.addEventListener('scroll', scroll);
  area.addEventListener('input', () => { badLine = null; draw(); onInput?.(area.value); });
  area.addEventListener('blur', () => { leave = false; });
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { leave = true; return; } // Escape, then Tab, moves on to the next control
    if (e.key === 'Tab' && !leave && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      const { selectionStart: a, selectionEnd: b, value: v } = area;
      const from = v.lastIndexOf('\n', a - 1) + 1;
      if (a === b && !e.shiftKey) return insert('  ');
      const block = v.slice(from, b);
      const next = e.shiftKey ? block.replace(/^ {1,2}/gm, '') : block.replace(/^/gm, '  ');
      area.setSelectionRange(from, b); insert(next); area.setSelectionRange(a === b ? Math.max(from, a - (block.length - next.length)) : from, from + next.length);
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      const before = area.value.slice(area.value.lastIndexOf('\n', area.selectionStart - 1) + 1, area.selectionStart);
      insert('\n' + /^\s*/.exec(before)[0] + (/[{([]\s*$/.test(before) ? '  ' : ''));
    }
    if (e.key !== 'Shift') leave = false;
  });
  area.value = value;
  draw();
  return {
    el: box, area,
    get value() { return area.value; },
    set value(v) { area.value = v; badLine = null; draw(); onInput?.(v); },
    mark(line) {
      badLine = line; draw();
      if (line) { const h = parseFloat(getComputedStyle(area).lineHeight) || 20; area.scrollTop = Math.max(0, (line - 4) * h); scroll(); }
    },
  };
}
