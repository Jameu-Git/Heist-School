// passbook.js - online statements

app.get('/', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).html(page('Please sign in', '<p>You need to be signed in to see this.</p>'));

  // Accounts can have more than one holder, so holders live in their own table.
  const mine = db.query(`
    SELECT accounts.number, accounts.title
    FROM accounts JOIN holders ON holders.account = accounts.number
    WHERE holders.username = ?`, [user.username]);

  res.html(page('Your accounts', `
    <table>
      <tr><th>Account</th><th>Name</th></tr>
      ${mine.map((a) => `<tr><td><a href="/statement?account=${a.number}">${a.number}</a></td><td>${esc(a.title)}</td></tr>`).join('')}
    </table>
    <p class="small">Customer account numbers start at 2001. Numbers from 1001 to 1009 are for staff.</p>`, { user }));
});

app.get('/statement', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).html(page('Please sign in', '<p>You need to be signed in to see this.</p>'));

  const account = db.get('SELECT * FROM accounts WHERE number = ?', [req.query.account]);
  if (!account) return res.status(404).html(page('No such account', '<p>Please check the number and try again.</p>', { user }));

  // Being signed in is not enough: this person must hold this account.
  const holder = db.get('SELECT * FROM holders WHERE account = ? AND username = ?', [account.number, user.username]);
  if (!holder) return res.status(404).html(page('No such account', '<p>Please check the number and try again.</p>', { user }));

  const lines = db.query('SELECT * FROM lines WHERE account = ?', [account.number]);
  res.html(page(`Account ${account.number}`, `
    <p>${esc(account.title)}</p>
    <table>
      <tr><th>Date</th><th>Details</th><th class="n">Amount</th></tr>
      ${lines.map((l) => `<tr><td>${esc(l.date)}</td><td>${esc(l.details)}</td><td class="n">${money(l.pence)}</td></tr>`).join('')}
    </table>
    <p><a href="/">Back to your accounts</a></p>`, { user }));
});
