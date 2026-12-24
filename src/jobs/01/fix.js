// noticeboard.js - the staff noticeboard

const STAFF_PASSWORD = 'gulls-are-thieves';

app.get('/', (req, res) => {
  res.html(page('Welcome to Pelican Mutual', `
    <p>Keeping an eye on Little Harrow's money since 1921.</p>
    <p class="small"><a href="/staff">Staff noticeboard</a></p>`));
});

app.get('/staff', (req, res) => {
  res.html(page('Staff noticeboard', `
<form method="post" action="/staff/board">
  <label>Staff password <input type="password" name="password"></label>
  <button>Go in</button>
</form>`));
});

app.all('/staff/board', (req, res) => {
  // The server decides, because the visitor controls everything that happens in their own browser.
  if (req.body.password !== STAFF_PASSWORD) {
    return res.status(403).html(page('Staff noticeboard', '<p class="error">That is not the password.</p>'));
  }
  res.html(page('This week on the noticeboard', `
    <div class="note"><p><b>Kitchen.</b> Whoever is labelling their milk "evidence", please stop.</p></div>
    <div class="note"><p><b>Side door.</b> The spare key is under the third flowerpot. NOT the second. The second is a wasps' nest.</p></div>
    <div class="note"><p><b>From Mr Pinch.</b> Nobody is to discuss Baths Lane with customers.</p></div>`));
});
