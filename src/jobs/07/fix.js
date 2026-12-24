// branches.js - find your nearest pelican

app.get('/', (req, res) => {
  const q = req.query.q ?? '';

  const found = db.query('SELECT name, street, hours FROM branches WHERE public = 1 AND street LIKE ? ORDER BY name', [`%${q}%`]);

  res.html(page('Find a branch', `
    <form method="get" action="/">
      <label>Street <input name="q" value="${esc(q)}" autocomplete="off"></label>
      <button>Search</button>
    </form>
    <h2>${found.length === 1 ? '1 branch' : `${found.length} branches`}</h2>
    <table>
      <tr><th>Branch</th><th>Street</th><th>Open</th></tr>
      ${found.map((b) => `<tr><td>${esc(b.name)}</td><td>${esc(b.street)}</td><td>${esc(b.hours)}</td></tr>`).join('')}
    </table>`));
});
