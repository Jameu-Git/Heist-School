// rates.js - exchange rates from our partners

const PARTNERS = ['rates.example', 'fx.harbour.example'];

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

  let url;
  try { url = new URL(source); } catch { url = null; }

  // Say who is allowed, instead of trying to list everyone who is not.
  if (!url || !PARTNERS.includes(url.hostname)) {
    return res.status(400).html(page('Exchange rates', '<p class="error">We only show rates from our partners.</p><p><a href="/">Back</a></p>'));
  }

  const answer = http.get(url.href);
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
