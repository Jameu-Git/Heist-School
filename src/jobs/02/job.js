JOBS.push({
  id: '02', title: 'Someone Else\'s Passbook', term: 1, start: '/', as: 'rookie',
  pitch: 'You have an account at the bank now. So does Pinch.',
  tools: ['page', 'requests'], newTool: 'requests',
  state: () => ({
    tables: {
      users: usersTable('rookie', 'pinch', 'wendell', 'ines', 'dot', "o'hara"),
      accounts: table(['number', 'title', 'owner'],
        [1, 'The Pelican (founder\'s account)', 'nobody'],
        [1001, 'Ms D Ferris', 'dot'], [1002, 'Mr D Moss', 'dennis'], [1003, 'Kitchen fund', 'dot'], [1004, 'Mr Desmond Pinch', 'pinch'],
        [2001, 'Mr & Ms Tickle-Marlow (joint)', 'wendell'], [2002, 'Mrs A O\'Hara', "o'hara"], [2041, 'A. Rookie', 'rookie']),
      holders: table(['account', 'username'], [1001, 'dot'], [1002, 'dennis'], [1003, 'dot'], [1004, 'pinch'], [2001, 'wendell'], [2001, 'ines'], [2002, "o'hara"], [2041, 'rookie']),
      lines: table(['account', 'date', 'details', 'pence'],
        [1, '1 Apr 1921', 'Opening deposit: one herring', 1], [1, '1 Apr 2026', 'Interest on herring, 105 years', 4207],
        [1001, '2 Oct', 'Wages', 141200], [1001, '3 Oct', 'Tea, loose leaf, 4 kg', -3890],
        [1002, '2 Oct', 'Wages', 98000], [1002, '2 Oct', 'Online course: Computers', -1999],
        [1003, '1 Oct', 'Milk (labelled "evidence")', -145],
        [1004, '14 Sep', 'Halcyon Luxury Flats: deposit for Baths Lane', 4000000], [1004, '15 Sep', 'Gold taps', -389900], [1004, '30 Sep', 'Rounding, customer accounts', 121867],
        [2001, '1 Oct', 'Flour, strong white', -6400], [2001, '4 Oct', 'Boat varnish', -2250],
        [2002, '3 Oct', 'Pension', 82110],
        [2041, '5 Oct', 'Opening deposit', 1250]),
    },
    sessions: signedIn('rookie', 'wendell', 'ines', "o'hara", 'pinch'),
  }),
  brief: [
    ['stitch', 'I opened you an account. £12.50, in the name of A. Rookie. Don\'t spend it all at once.'],
    ['crumb', 'Barnaby hears Pinch has already taken money for our building. I should like to see that on paper.'],
    ['barnaby', 'Heard it in the chip shop. Very reliable, that chip shop.'],
    ['stitch', 'New tool today: Requests. It lists every question your browser asks the bank. You can also change a question and ask it again.'],
  ],
  goal: 'Find out who paid Mr Pinch for Baths Lane',
  loot: 'Halcyon Luxury Flats',
  bonus: { text: 'Look inside account number 1', test: (ex) => ex.res.includes('one herring') },
  hints: [
    'Open your own statement and look closely at the address bar.',
    'The bank finds the statement by the number in the address. You are signed in, but does anything check that the number is yours?',
    'The small print on the first page says staff accounts are numbered 1001 to 1009.',
    'Go to /statement?account=1004',
  ],
  how: [
    'The bank checked that you were signed in. It never checked that the account was yours.',
    'Those are two separate questions: who are you, and are you allowed to have this? Plenty of real systems only ask the first.',
  ],
  patchBrief: [
    ['barnaby', 'Forty thousand pounds for a building he doesn\'t own! And what\'s "rounding, customer accounts" when it\'s at home?'],
    ['crumb', 'I noticed that too. Write it down. Meanwhile, anyone in town can read anyone\'s passbook, and I dislike that.'],
  ],
  patchTask: 'People may read statements for accounts they hold, and no others.',
  patchHints: [
    'Before showing the lines, the statement page needs to ask one more question: does this user hold this account?',
    'Careful with accounts.owner. Joint accounts have two holders and only one owner. The first page already finds accounts the right way.',
    'After the account is found, add:\n\nconst holder = db.get(\n  \'SELECT * FROM holders WHERE account = ? AND username = ?\',\n  [account.number, user.username]);\nif (!holder) return res.status(404).html(page(\'No such account\', \'\'));',
  ],
  visitors: [
    { who: 'ohara', says: 'Has my pension come in, dear?', async run(v) {
      const r = await v.as("o'hara").get('/statement?account=2002');
      need(fine(r) && r.res.includes('Pension'), 'I can\'t open my own statement any more.');
    } },
    { who: 'wendell', says: 'Our joint account, please.', async run(v) {
      const r = await v.as('wendell').get('/statement?account=2001');
      need(fine(r) && r.res.includes('Flour'), 'I can\'t see our joint account.');
    } },
    { who: 'ines', says: 'Same account as Wendell. It\'s joint.', async run(v) {
      const r = await v.as('ines').get('/statement?account=2001');
      need(fine(r) && r.res.includes('Boat varnish'), 'Wendell can open our joint account and I can\'t. It\'s my account too.');
    } },
    { who: 'magpie', rival: true, says: 'I\'ll just count upwards.', async run(v) {
      const b = v.as('rookie');
      for (const n of [1, 1001, 1002, 1003, 1004, 2001, 2002]) {
        const r = await b.get(`/statement?account=${n}`);
        need(!/herring|Wages|Milk|Halcyon|Flour|Pension/.test(r.res), `Changed the number in the address to ${n} and read a stranger's statement.`);
      }
    } },
    { who: 'jackdaw', rival: true, says: 'What if I don\'t sign in at all?', async run(v) {
      const r = await v.browser('jackdaw').get('/statement?account=1004');
      need(!r.res.includes('Halcyon'), 'Read Mr Pinch\'s statement without even signing in.');
    } },
  ],
  card: {
    name: 'Missing ownership checks', formal: 'Insecure direct object reference, IDOR (CWE-639)',
    what: 'The server looks up a record by an id from the request, and forgets to check that the person asking is allowed to have it.',
    spot: 'A query that uses an id from the address or form, but never mentions the current user. Try adding one to any id you see.',
    fix: ['Check ownership wherever a record is loaded, ideally inside the query itself.', 'Put the check in one shared function, so new pages cannot forget it.', 'Hard-to-guess ids help a little. They are not a permission check.'],
    real: 'Broken access control tops the OWASP list of web risks, and this is its most common form. Whole customer databases have leaked by counting upwards.',
  },
});
