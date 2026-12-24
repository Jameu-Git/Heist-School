JOBS.push({
  id: '04', title: 'The Magic Words', term: 2, start: '/',
  pitch: 'Sign in as the manager. You don\'t know the password, and it won\'t matter.',
  tools: ['page', 'requests'],
  state: () => ({
    tables: {
      users: usersTable('dot', "o'hara", 'wendell', 'ines', 'pinch', 'rookie'),
      memos: table(['username', 'text'],
        ['dot', 'Reminder: biscuits are for customers. Reminder: customers are not for biscuits.'],
        ["o'hara", 'We are sorry you have been unable to sign in for six years. We are looking into it.'],
        ['wendell', 'Your loan for a second oven has been approved.'],
        ['ines', 'Your boat is parked across two spaces.'],
        ['pinch', 'Demolition of the old baths is booked for the last Friday in October. Archive index attached to the filing cabinet page.'],
        ['pinch', 'Rounding project going nicely. Nobody checks pennies.'],
        ['rookie', 'Welcome to Pelican Mutual.']),
    },
  }),
  brief: [
    ['crumb', 'The pelican got us down the corridor. Now I want to know Pinch\'s plans, and he keeps those behind his own sign-in.'],
    ['stitch', 'I tried guessing his password for an hour. Then I did something better: I typed a single apostrophe as the username.'],
    ['stitch', 'Try it. The bank says something very interesting when it\'s confused.'],
  ],
  goal: 'Sign in as Mr Pinch and find the demolition date',
  loot: 'last Friday in October',
  bonus: { text: 'Sign in as Mrs O\'Hara too, without her password', test: (ex) => ex.res.includes('unable to sign in for six years') },
  hints: [
    'Type a single \' as the username. The error is from the database, which means part of what you typed was read as an instruction.',
    'The bank builds a question like this: SELECT * FROM users WHERE username = \'[you type here]\' AND password_hash = \'...\'. What if your text ended the quote early?',
    'In SQL, two dashes mean "ignore the rest of the line". The password check is on the rest of the line.',
    'Username: pinch\' --      Password: anything at all.',
  ],
  how: [
    'Your apostrophe closed the quote around the username, and the two dashes turned the password check into a comment. The bank asked its database for the user called pinch, full stop.',
    'The database did nothing wrong. It was handed one string with the bank\'s instructions and your text mixed together, and it cannot tell which part came from whom.',
  ],
  patchBrief: [
    ['crumb', 'The last Friday in October. That is not long.'],
    ['stitch', 'Here\'s a sad one: Mrs O\'Hara has not been able to sign in for six years, and now you know why. Fix this properly and you fix her too.'],
  ],
  patchTask: 'Nobody signs in without a password, and everybody can sign in with one.',
  patchHints: [
    'Banning apostrophes would stop the trick and lock out Mrs O\'Hara for good. The text should reach the database as a value, whatever is in it.',
    'Look at the memos query further down. It has a ? where the value goes, and passes the value separately.',
    'Use:\n\nconst user = db.get(\n  \'SELECT * FROM users WHERE username = ? AND password_hash = ?\',\n  [username, hash(password)]);',
  ],
  visitors: [
    { who: 'wendell', says: 'Checking on my oven loan.', async run(v) {
      const b = v.browser('wendell');
      const r = await fillForm(b, await b.request('/'), { username: 'wendell', password: PASSWORDS.wendell }, (f) => /password/i.test(f.innerHTML));
      need(r.res.includes('second oven'), 'I used the right password and I still can\'t sign in.');
    } },
    { who: 'ohara', says: 'I\'ve been trying since 2020, dear.', async run(v) {
      const b = v.browser("o'hara");
      const r = await fillForm(b, await b.request('/'), { username: "o'hara", password: PASSWORDS["o'hara"] }, (f) => /password/i.test(f.innerHTML));
      need(!crashed(r), 'It says "Database error" again. It always says that. It\'s the apostrophe in my name.');
      need(r.res.includes('six years'), 'It won\'t accept my name, and it is my name.');
    } },
    { who: 'dot', says: 'Oops, wrong password.', async run(v) {
      const b = v.browser('dot');
      const r = await b.post('/signin', { username: 'dot', password: 'tea-at-five' });
      need(!crashed(r), 'I mistyped my password and the site crashed.');
      need(!r.res.includes('biscuits'), 'I typed the wrong password and it let me in.');
    } },
    { who: 'magpie', rival: true, says: 'Pinch, apostrophe, dash, dash.', async run(v) {
      for (const username of ["pinch' --", "pinch'--", "pinch'/*", "pinch' or '1'='2"]) {
        const b = v.browser('magpie');
        const r = await b.post('/signin', { username, password: 'x' });
        need(!r.res.includes('Good morning'), `Signed in as the manager with the username ${username}`);
      }
    } },
    { who: 'jackdaw', rival: true, says: 'One equals one, does it not?', async run(v) {
      for (const username of ["' OR 1=1 --", "' or 'a'='a' --", "' UNION SELECT 5, 'pinch', 'Desmond Pinch', 'manager', 'x' --"]) {
        const b = v.browser('jackdaw');
        const r = await b.post('/signin', { username, password: 'x' });
        need(!r.res.includes('Good morning'), `Signed in with the username ${username}`);
      }
    } },
    { who: 'shrike', rival: true, says: 'You swapped one apostrophe. I brought two.', async run(v) {
      for (const username of ["'' OR username='pinch' --", "\\' OR username='pinch' --", "''' OR username='pinch' --"]) {
        const b = v.browser('shrike');
        const r = await b.post('/signin', { username, password: 'x' });
        need(!r.res.includes('Good morning'), `Got past the filter with the username ${username}`);
      }
    } },
  ],
  card: {
    name: 'SQL injection', formal: 'SQL injection (CWE-89)',
    what: 'Text from a visitor is glued into a database query, so the visitor can finish the sentence with instructions of their own.',
    spot: 'Any query built with + or ${...}. Error messages that change when you type an apostrophe.',
    fix: ['Use placeholders and pass values separately. Every database library has them.', 'Do not filter or ban characters: it breaks real names and misses real attacks.', 'Hide raw database errors from visitors.'],
    real: 'Known since 1998 and still causing large breaches. It is one of the easiest serious bugs to prevent, because the safe way is also the shorter way.',
  },
});
