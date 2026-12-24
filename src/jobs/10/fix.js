// boxes.js - safe boxes

app.post('/signin', (req, res) => {
  const { username, password } = req.body;
  const user = db.get('SELECT * FROM users WHERE username = ? AND password_hash = ?', [username, hash(password)]);
  if (!user) return res.status(401).html(page('Sign in', '<p class="error">Wrong username or password.</p>'));
  // Lax: links from other sites still find you signed in, but their forms do not.
  res.cookie('session', sessions.create(user.username, { formToken: token() }), { httpOnly: true, sameSite: 'Lax' });
  res.redirect('/');
});

app.get('/', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.html(page('Safe boxes', '<p>Please sign in at the counter.</p>'));
  const mine = db.query('SELECT * FROM boxes WHERE released_to = ?', [user.username]);
  res.html(page('Safe boxes', `
    ${mine.map((b) => `<div class="note"><p><b>Box ${b.number}.</b> ${esc(b.contents)}</p></div>`).join('') || '<p>No boxes have been released to you.</p>'}
    ${user.role === 'manager' ? '<p><a href="/release">Release a box</a></p>' : ''}
    <p class="small"><a href="/help">Staff guide: how to release a box</a></p>`, { user }));
});

const releaseForm = (session) => `
    <form method="post" action="/boxes/release">
      <input type="hidden" name="token" value="${session?.formToken ?? ''}">
      <label>Box number <input name="box"></label>
      <label>Release to (username) <input name="to"></label>
      <button>Release</button>
    </form>`;

app.get('/help', (req, res) => {
  res.html(page('How to release a box', `
    <p>Only the manager can do this, by filling in the form below and pressing the button. There is no second step.</p>
    ${releaseForm()}
    <p class="small">This copy is for practice. It will refuse anyone but the manager.</p>`, { user: currentUser(req) }));
});

app.get('/release', (req, res) => {
  const user = currentUser(req);
  if (user?.role !== 'manager') return res.status(403).html(page('Managers only', '<p class="error">Only the manager can release boxes.</p>', { user }));
  res.html(page('Release a box', releaseForm(currentSession(req)), { user }));
});

app.post('/boxes/release', (req, res) => {
  const user = currentUser(req);
  if (user?.role !== 'manager') return res.status(403).html(page('Managers only', '<p class="error">Only the manager can release boxes.</p>', { user }));

  // Only our own page knows this session's token, so another site cannot send it.
  const expected = currentSession(req).formToken;
  if (!expected || req.body.token !== expected) {
    return res.status(403).html(page('Please use our form', '<p><a href="/release">Release a box</a></p>', { user }));
  }

  const { box, to } = req.body;
  const done = db.run('UPDATE boxes SET released_to = ? WHERE number = ?', [to, box]);
  if (!done.changes) return res.status(404).html(page('No such box', '<p><a href="/release">Back</a></p>', { user }));
  res.html(page('Done', `<p>Box ${esc(box)} is released to ${esc(to)}.</p>`, { user }));
});
