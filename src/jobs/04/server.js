// signin.js - online banking

app.get('/', (req, res) => {
  const user = currentUser(req);
  if (user) return res.redirect('/home');
  res.html(page('Sign in', `
    <form method="post" action="/signin">
      <label>Username <input name="username" autocomplete="off"></label>
      <label>Password <input type="password" name="password"></label>
      <button>Sign in</button>
    </form>
    <p class="small">Trouble signing in? Speak to Dot at the front desk, or write to the manager, Mr D. Pinch. Usernames are surnames, in small letters.</p>`));
});

app.post('/signin', (req, res) => {
  const { username = '', password = '' } = req.body;

  const user = db.get(`SELECT * FROM users WHERE username = '${username}' AND password_hash = '${hash(password)}'`);

  if (!user) return res.status(401).html(page('Sign in', '<p class="error">Wrong username or password.</p><p><a href="/">Try again</a></p>'));
  res.cookie('session', sessions.create(user.username), { httpOnly: true });
  res.redirect('/home');
});

app.get('/home', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.redirect('/');
  const memos = db.query('SELECT * FROM memos WHERE username = ?', [user.username]);
  res.html(page(`Good morning, ${user.name}`, `
    ${memos.map((m) => `<div class="note"><p>${esc(m.text)}</p></div>`).join('')}
    <form method="post" action="/signout"><button>Sign out</button></form>`, { user }));
});

app.post('/signout', (req, res) => {
  sessions.destroy(req.cookies.session);
  res.clearCookie('session');
  res.redirect('/');
});
