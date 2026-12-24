// private.js - Pelican Private, banking for people with too many spoons
// Built in one weekend by Tarquin Pinch. Uncle Desmond says it's fine.

const show = (title, body, user) => page(title, body, { user, theme: 'private', brand: 'Pelican Private' });

app.get('/', (req, res) => {
  res.html(show('Welcome. Wipe your feet.', `
    <form method="get" action="/services">
      <label>How may we help? <input name="q" placeholder="polo, butlers, yachts" autocomplete="off"></label>
      <button>Ask the concierge</button>
    </form>
    <p class="small"><a href="/signin">Staff entrance</a></p>`, currentUser(req)));
});

app.get('/services', (req, res) => {
  const q = req.query.q ?? '';
  const found = db.query('SELECT name, details FROM services WHERE name LIKE ?', [`%${q}%`]);
  res.html(show('The concierge suggests', `
    ${found.map((s) => `<div class="note"><p><b>${esc(s.name)}</b><br>${esc(s.details)}</p></div>`).join('') || '<p>We are appalled, but we do not have that.</p>'}
    <p><a href="/">Ask again</a></p>`));
});

app.get('/signin', (req, res) => {
  res.html(show('Staff entrance', `
    <form method="post" action="/signin">
      <label>Username <input name="username" autocomplete="off"></label>
      <label>Password <input type="password" name="password"></label>
      <button>Enter</button>
    </form>`));
});

app.post('/signin', (req, res) => {
  const user = db.get('SELECT * FROM users WHERE username = ? AND password = ?', [req.body.username, req.body.password]);
  if (!user) return res.status(401).html(show('Staff entrance', '<p class="error">Who?</p><p><a href="/signin">Try again</a></p>'));
  res.cookie('session', sessions.create(user.username), { httpOnly: true, sameSite: 'Lax' });
  res.redirect('/desk');
});

app.get('/desk', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.redirect('/signin');
  const messages = db.query('SELECT * FROM messages ORDER BY id DESC');
  res.html(show('Staff desk', `
    <p><a href="/vault">The private vault</a> · <a href="/office">Uncle's office</a></p>
    <h2>Messages to Uncle Desmond</h2>
    <form method="post" action="/messages">
      <label>New message <textarea name="text"></textarea></label>
      <button>Send</button>
    </form>
    ${messages.map((m) => `
    <div class="note"><p>${esc(m.text)}</p><p class="small">${esc(m.sender)}</p></div>`).join('')}`, user));
});

app.post('/messages', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.redirect('/signin');
  if (req.body.text?.trim()) db.run('INSERT INTO messages (sender, text) VALUES (?, ?)', [user.name, req.body.text]);
  res.redirect('/desk');
});

app.get('/office', (req, res) => {
  const user = currentUser(req);
  if (user?.role !== 'manager') return res.status(403).html(show('Uncle\'s office', '<p class="error">Uncle Desmond only. He has a key card and everything.</p>', user));
  res.html(show('My office', `
    <div class="note"><p>Vault phrase: <b>HERRING AT DAWN</b></p></div>
    <div class="note"><p>Vault PIN: three numbers. Tarquin says four would be "a lot to carry around".</p></div>`, user));
});

app.get('/vault', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.redirect('/signin');
  res.html(show('The private vault', `
    <form method="post" action="/vault">
      <label>Vault phrase <input name="phrase" autocomplete="off"></label>
      <label>PIN <input name="pin" maxlength="3" autocomplete="off"></label>
      <button>Turn the wheel</button>
    </form>`, user));
});

app.post('/vault', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.redirect('/signin');
  const vault = db.get('SELECT * FROM vault WHERE id = 1');

  if (vault.wrong_tries >= 5) {
    return res.status(429).html(show('The vault is frozen', '<p>Too many wrong tries. Fetch an adult.</p>', user));
  }
  if (String(req.body.phrase).trim().toUpperCase() !== vault.phrase) {
    return res.status(403).html(show('The wheel does not turn', '<p class="error">That is not the phrase.</p><p><a href="/vault">Back</a></p>', user));
  }
  if (req.body.pin !== vault.pin) {
    db.run('UPDATE vault SET wrong_tries = wrong_tries + 1 WHERE id = 1');
    return res.status(403).html(show('The wheel does not turn', '<p class="error">Right phrase, wrong PIN.</p><p><a href="/vault">Back</a></p>', user));
  }
  db.run('UPDATE vault SET wrong_tries = 0 WHERE id = 1');
  res.html(show('The vault is open', `<div class="note"><p>${esc(vault.contents)}</p></div>`, user));
});
