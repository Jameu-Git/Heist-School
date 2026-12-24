// suggestions.js - the suggestion box

app.get('/', (req, res) => {
  const all = db.query('SELECT * FROM suggestions ORDER BY id DESC');
  res.html(page('The suggestion box', `
    <p>Mr Pinch reads every suggestion personally. He has been told he has to.</p>
    <form method="post" action="/suggest">
      <label>Name <input name="name" autocomplete="off"></label>
      <label>Suggestion <textarea name="text"></textarea></label>
      <button>Post it</button>
    </form>
    <h2>Suggestions so far</h2>
    ${all.map((s) => `
    <div class="note" title="From ${esc(s.name)}">
      <p>${esc(s.text)}</p>
      <p class="small">${esc(s.name)}</p>
    </div>`).join('')}`, { user: currentUser(req) }));
});

app.post('/suggest', (req, res) => {
  const { name = '', text = '' } = req.body;
  if (!text.trim()) return res.redirect('/');
  db.run('INSERT INTO suggestions (name, text) VALUES (?, ?)', [name.trim() || 'Anonymous', text]);
  res.redirect('/');
});

app.post('/signin', (req, res) => {
  const { username, password } = req.body;
  const user = db.get('SELECT * FROM users WHERE username = ? AND password_hash = ?', [username, hash(password)]);
  if (!user) return res.status(401).html(page('Sign in', '<p class="error">Wrong username or password.</p>'));
  res.cookie('session', sessions.create(user.username), { httpOnly: true });   // scripts cannot read it
  res.redirect('/');
});

app.get('/diary', (req, res) => {
  const user = currentUser(req);
  if (!user || user.role !== 'manager') {
    return res.status(403).html(page('The manager\'s diary', '<p class="error">This diary is private. It belongs to the manager.</p>'));
  }
  res.html(page('The manager\'s diary', `
    <div class="note"><p><b>Tuesday.</b> Moved the paperwork to the filing cabinet, in the folder next to the public one. Nobody will think of next to.</p></div>
    <div class="note"><p><b>Wednesday.</b> Practised signature.</p></div>`, { user }));
});
