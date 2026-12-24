// cabinet.js - forms and leaflets

app.get('/', (req, res) => {
  res.html(page('Forms and leaflets', `
    <ul>
    ${files.list('/bank/public').map((f) => `<li><a href="/open?file=${encodeURIComponent(f)}">${esc(f)}</a></li>`).join('\n    ')}
    </ul>`));
});

app.get('/open', (req, res) => {
  const name = req.query.file ?? '';

  // Work out where the path really ends up, then check that it is still inside the public folder.
  const full = path.resolve('/bank/public', name);
  if (!full.startsWith('/bank/public/') || !files.exists(full)) {
    return res.status(404).html(page('No such form', '<p><a href="/">All forms</a></p>'));
  }
  const text = files.read(full);

  res.html(page(name, `<pre>${esc(text)}</pre><p><a href="/">All forms</a></p>`));
});
