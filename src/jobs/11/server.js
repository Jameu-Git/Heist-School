// rates.js - exchange rates from our partners

app.get('/', (req, res) => {
  res.html(page('Exchange rates', `
    <form method="get" action="/rates">
      <label>Rates page to show <input name="source" value="http://rates.example/today.txt" autocomplete="off"></label>
      <button>Fetch</button>
    </form>
    <p class="small">Our partners are rates.example and fx.harbour.example. <a href="/status">System status</a></p>`));
});

app.get('/rates', (req, res) => {
  const source = req.query.source ?? '';

  // Dennis: SECURITY. Do not remove.
  if (source.includes('vault.internal')) {
    return res.status(403).html(page('No', '<p class="error">You may not ask for the vault computer.</p>'));
  }

  const answer = http.get(source);
  res.html(page('Exchange rates', `<pre>${esc(answer.body)}</pre><p><a href="/">Back</a></p>`));
});

app.get('/status', (req, res) => {
  res.html(page('System status', `
    <table>
      <tr><th>Computer</th><th>Address</th><th>Status</th></tr>
      <tr><td>rates.example</td><td>on the internet</td><td>Up</td></tr>
      <tr><td>fx.harbour.example</td><td>on the internet</td><td>Up</td></tr>
      <tr><td>vault.internal</td><td>10.0.0.7</td><td>Up. Only answers this server.</td></tr>
      <tr><td>Kettle</td><td>Kitchen</td><td>Down. Engineers informed.</td></tr>
    </table>`));
});
