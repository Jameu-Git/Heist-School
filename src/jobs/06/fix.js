// lockers.js - safe deposit lockers

app.get('/', (req, res) => {
  res.html(page('Safe deposit lockers', `
    <p>Rent a locker and choose your own four-number PIN.</p>
    <form method="post" action="/lockers/open">
      <label>Locker <input name="number" inputmode="numeric" autocomplete="off"></label>
      <label>PIN <input name="pin" inputmode="numeric" maxlength="4" autocomplete="off"></label>
      <button>Open</button>
    </form>
    <h2>A word from the manager</h2>
    <p class="small">"I have run this bank since 1987, the proudest year of my life, and I think of it every single day." - D. Pinch</p>`));
});

app.post('/lockers/open', (req, res) => {
  const locker = db.get('SELECT * FROM lockers WHERE number = ?', [req.body.number]);
  if (!locker) return res.status(404).html(page('No such locker', '<p><a href="/">Back</a></p>'));

  // Counted per locker, on the locker's own row, so changing address or spelling the number oddly does not help.
  if (locker.wrong_tries >= 5) {
    return res.status(429).html(page('Locker frozen', '<p>Too many wrong PINs. Please bring some identification to the front desk.</p>'));
  }

  if (req.body.pin !== locker.pin) {
    db.run('UPDATE lockers SET wrong_tries = wrong_tries + 1 WHERE number = ?', [locker.number]);
    return res.status(403).html(page('Wrong PIN', '<p>That did not open it. <a href="/">Try again</a>.</p>'));
  }
  db.run('UPDATE lockers SET wrong_tries = 0 WHERE number = ?', [locker.number]);

  res.html(page(`Locker ${locker.number}`, `<div class="note"><p>${esc(locker.contents)}</p></div>`));
});
