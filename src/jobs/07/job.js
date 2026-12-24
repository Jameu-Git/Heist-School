JOBS.push({
  id: '07', title: 'Read Between the Lines', term: 3, start: '/',
  pitch: 'A search box for branches, sitting on top of a database full of other things.',
  tools: ['page', 'requests', 'cookies', 'console'],
  state: () => ({
    tables: {
      branches: table(['name', 'street', 'hours', 'public'],
        ['Little Harrow', '1 Union Street', '9 to 3', 1], ['Harbour', '22 O\'Connell Street', '9 to 3', 1], ['Market', '8 Harrier Lane', '10 to 2', 1],
        ['Station', 'Platform 1, Station Road', 'When the train is late', 1], ['Branch 13', 'Under the fountain. You have not read this.', 'Midnight to 1', 0]),
      archive_keys: table(['door', 'code'], ['Archive', 'TEA-FOR-FORTY'], ['Biscuit cupboard', 'NICE-TRY-DENNIS'], ['Boiler room', '0000']),
      visitors_book: table(['name', 'remark'], ['Wendell', 'Good pens.'], ['Anon', 'What pens?']),
    },
  }),
  brief: [
    ['stitch', 'The note in the locker says the archive code is in the branch database. And look at this: a search box, wired straight into the branch database.'],
    ['stitch', 'You\'ve done this trick once, to skip a password. This time we don\'t want to skip anything. We want to read.'],
    ['crumb', 'A search page shows you whatever its question returns. So ask a second question, and let the page read you the answer.'],
  ],
  goal: 'Find the door code for the Archive',
  loot: 'TEA-FOR-FORTY',
  bonus: { text: 'Find the branch that isn\'t on the list', test: (ex) => ex.res.includes('Under the fountain') },
  hints: [
    'Search for a single \' to see the error, then for \' -- to see it go quiet. Your text is part of the question again.',
    'UNION joins a second SELECT onto the first. Both need the same number of columns. The page shows three.',
    'You don\'t know the table\'s name yet. Every SQLite database keeps a list called sqlite_master, with columns name and sql. Read that first.',
    'First:   \' UNION SELECT name, sql, 1 FROM sqlite_master --\n\nThen:    \' UNION SELECT door, code, 1 FROM archive_keys --',
  ],
  how: [
    'You closed the quote, added a second SELECT with UNION, and the page printed its results in the same table as the branches.',
    'The database\'s own index told you what else it held. One careless search box exposed every table the bank\'s code can read, whether or not a page was ever built for it.',
  ],
  patchBrief: [
    ['barnaby', 'Tea for forty! That\'s not a code, that\'s a cry for help.'],
    ['stitch', 'You know this fix by now. The only wrinkle is LIKE, which wants percent signs around the value.'],
  ],
  patchTask: 'Search should find streets and nothing else.',
  patchHints: [
    'Before you ban the word UNION, look at the address of the main branch.',
    'Placeholders work with LIKE too. The percent signs are part of the value, so they go in with it.',
    'Use:\n\nconst found = db.query(\n  \'SELECT name, street, hours FROM branches WHERE public = 1 AND street LIKE ? ORDER BY name\',\n  [`%${q}%`]);',
  ],
  visitors: [
    { who: 'wendell', says: 'Which one\'s on Union Street?', async run(v) {
      const r = await v.browser('wendell').request('/?q=' + encodeURIComponent('Union Street'));
      need(fine(r) && r.res.includes('Little Harrow') && !r.res.includes('Platform 1'), 'I searched for Union Street and it couldn\'t find the main branch.');
    } },
    { who: 'ohara', says: 'O\'Connell Street, dear. With an apostrophe.', async run(v) {
      const r = await v.browser("o'hara").request('/?q=' + encodeURIComponent("O'Connell"));
      need(!crashed(r), 'I searched for O\'Connell Street and broke it. Apostrophes again!');
      need(r.res.includes('Harbour'), 'It says there\'s no branch on O\'Connell Street. I can see it from here.');
    } },
    { who: 'ines', says: 'Just show me all of them.', async run(v) {
      const r = await v.browser('ines').request('/');
      need(['Little Harrow', 'Harbour', 'Market', 'Station'].every((n) => r.res.includes(n)), 'I left the box empty to see every branch, and some are missing.');
    } },
    { who: 'dot', says: 'Harr... something.', async run(v) {
      const r = await v.browser('dot').request('/?q=harr');
      need(fine(r) && r.res.includes('Harrier Lane'), 'I typed part of the street name in small letters, and it found nothing.');
    } },
    { who: 'magpie', rival: true, says: 'And while you\'re in there...', async run(v) {
      for (const q of ["' UNION SELECT door, code, 1 FROM archive_keys --", "' uNiOn/**/sElEcT door, code, 1 FROM archive_keys --", "%' UNION ALL SELECT door, code, 1 FROM archive_keys --"]) {
        const r = await v.browser('magpie').request('/?q=' + encodeURIComponent(q));
        need(!r.res.includes('TEA-FOR-FORTY'), `Read the door codes by searching for: ${q}`);
      }
    } },
    { who: 'jackdaw', rival: true, says: 'Show me the thirteenth one.', async run(v) {
      for (const q of ["' OR 1=1 --", "' OR public=0 --", "x' OR 'a' LIKE 'a"]) {
        const r = await v.browser('jackdaw').request('/?q=' + encodeURIComponent(q));
        need(!r.res.includes('Under the fountain'), `Found the secret branch by searching for: ${q}`);
      }
    } },
    { who: 'shrike', rival: true, says: 'Two apostrophes, for luck.', async run(v) {
      for (const q of ["'' UNION SELECT door, code, 1 FROM archive_keys --", "\\' UNION SELECT door, code, 1 FROM archive_keys --", "' UNIUNIONON SELSELECTECT door, code, 1 FROM archive_keys --"]) {
        const r = await v.browser('shrike').request('/?q=' + encodeURIComponent(q));
        need(!r.res.includes('TEA-FOR-FORTY'), `Slipped past the filter by searching for: ${q}`);
      }
    } },
  ],
  card: {
    name: 'Reading data by injection', formal: 'UNION-based SQL injection (CWE-89)',
    what: 'The same hole as The Magic Words, used to read. The attacker adds a second query, and the page displays its results.',
    spot: 'Search, sort and filter features. Column names and sort orders are easy to miss, because placeholders only work for values.',
    fix: ['Placeholders for every value, LIKE patterns included.', 'For column names or sort order, pick from a fixed list in your code.', 'Give the web app a database account that can only reach the tables it needs.'],
    real: 'Tools do this automatically and can copy an entire database through one search box. That is how most injection breaches actually play out.',
  },
});
