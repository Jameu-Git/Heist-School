// passes.js - who may go where

const ROLES = ['customer', 'teller', 'manager', 'pelican'];

// The pass is a small note we leave in the visitor's browser.
function readPass(req) {
  // unsign() gives null if the pass was changed, or was never ours.
  const note = unsign(req.cookies.pass);
  return note ? JSON.parse(atob(note)) : null;
}

app.get('/', (req, res) => {
  const pass = readPass(req);
  if (!pass) {
    return res.html(page('Sign in', `
      <form method="post" action="/signin">
        <label>Username <input name="username" autocomplete="off"></label>
        <label>Password <input type="password" name="password"></label>
        <button>Sign in</button>
      </form>`));
  }
  res.html(page(`Hello, ${pass.name}`, `
    <p>Your pass says: <b>${esc(pass.role)}</b>.</p>
    <ul>
      <li><a href="/counter">The counter</a> (tellers and up)</li>
      <li><a href="/office">The manager's office</a> (managers, and the pelican)</li>
    </ul>
    <form method="post" action="/signout"><button>Sign out</button></form>`));
});

app.post('/signin', (req, res) => {
  const { username, password } = req.body;
  const user = db.get('SELECT * FROM users WHERE username = ? AND password_hash = ?', [username, hash(password)]);
  if (!user) return res.status(401).html(page('Sign in', '<p class="error">Wrong username or password.</p><p><a href="/">Try again</a></p>'));

  res.cookie('pass', sign(btoa(JSON.stringify({ name: user.username, role: user.role }))), { httpOnly: true });
  res.redirect('/');
});

app.post('/signout', (req, res) => {
  res.clearCookie('pass');
  res.redirect('/');
});

app.get('/counter', (req, res) => {
  const pass = readPass(req);
  if (!pass) return res.redirect('/');
  if (!['teller', 'manager'].includes(pass.role)) return res.status(403).html(page('The counter', '<p class="error">Tellers only.</p>'));
  res.html(page('The counter', '<p>Pens: 1. Chains for pens: 14. Please reunite them.</p>'));
});

app.get('/office', (req, res) => {
  const pass = readPass(req);
  if (!pass) return res.redirect('/');
  if (pass.role === 'pelican') return res.html(page('The manager\'s office', '<p>Good afternoon, Your Beakness. A herring has been placed on the desk.</p>'));
  if (pass.role !== 'manager') return res.status(403).html(page('The manager\'s office', '<p class="error">Managers only. Your pass does not say manager.</p>'));
  res.html(page('The manager\'s office', `
    <div class="note"><p><b>On the desk.</b> A locker key tagged 118, and a photograph of Mr Pinch shaking his own hand in a mirror.</p></div>`));
});
