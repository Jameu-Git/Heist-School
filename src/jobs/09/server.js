// cabinet.js - forms and leaflets

app.get('/', (req, res) => {
  res.html(page('Forms and leaflets', `
    <ul>
    ${files.list('/bank/public').map((f) => `<li><a href="/open?file=${encodeURIComponent(f)}">${esc(f)}</a></li>`).join('\n    ')}
    </ul>`));
});

app.get('/open', (req, res) => {
  // Dennis: people were using ../ to wander about, so I take it out. Sorted.
  const name = (req.query.file ?? '').replaceAll('../', '');

  const text = files.read('/bank/public/' + name);

  res.html(page(name, `<pre>${esc(text)}</pre><p><a href="/">All forms</a></p>`));
});
