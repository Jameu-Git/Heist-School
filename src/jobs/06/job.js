JOBS.push({
  id: '06', title: 'Four Little Numbers', term: 2, start: '/',
  pitch: 'Ten thousand possible PINs. You have a computer and nowhere to be.',
  tools: ['page', 'requests', 'cookies', 'console'], newTool: 'console',
  state: () => ({
    tables: {
      lockers: table(['number', 'pin', 'wrong_tries', 'contents'],
        [7, '4410', 0, 'A tide table, a spare anchor and a tin of travel sweets.'],
        [42, '0650', 0, 'Sourdough starter, aged 31. Answers to Clint.'],
        [118, '1987', 0, 'A map of the bank\'s computers, a visitor\'s lanyard, and a note: "Archive keys are in the branch database. Do not tell Dennis."']),
    },
  }),
  brief: [
    ['barnaby', 'Locker 118, right down the stairs. It wants a PIN, though. Four numbers.'],
    ['crumb', 'In my day we did this by ear. It took all night, and one\'s ear got terribly cold.'],
    ['stitch', 'You get a Console. Whatever you type there runs as part of the bank\'s page, so it can fill in forms for you. Very, very quickly.'],
    ['stitch', 'There\'s a starter snippet under the Console. It tries one PIN. You\'ll want more than one.'],
  ],
  snippet: `const r = await fetch('/lockers/open', {
  method: 'POST',
  body: new URLSearchParams({ number: 118, pin: '0000' })
});
console.log(r.status);`,
  goal: 'Open locker 118',
  loot: 'Archive keys are in the branch database',
  bonus: { text: 'Open it in five guesses or fewer', test: (ex, ctx) => ex.res.includes('Archive keys are in the branch database') && guesses(ctx, '/lockers/open') <= 5 },
  hints: [
    'Try a few wrong PINs by hand. Does the bank ever slow you down, or stop you?',
    'It never does. So put the starter snippet in a loop from 0 to 9999, and stop when the status isn\'t 403.',
    'PINs have four digits, so 7 has to be sent as 0007. String(n).padStart(4, \'0\') does that.',
    'Run this in the Console:\n\nfor (let n = 0; n < 10000; n++) {\n  const pin = String(n).padStart(4, \'0\');\n  const r = await fetch(\'/lockers/open\', { method: \'POST\', body: new URLSearchParams({ number: 118, pin }) });\n  if (r.status === 200) { console.log(pin, await r.text()); break; }\n}',
  ],
  how: [
    'A four-digit PIN has 10,000 possibilities. That is a lot for a person and a few seconds for a loop.',
    'And people don\'t pick at random. They pick birthdays, anniversaries and the year they became manager, so a careful guesser needs far fewer tries.',
  ],
  patchBrief: [
    ['stitch', 'A map of the bank\'s computers. Oh, this is the good stuff.'],
    ['crumb', 'The PIN was never the problem. The problem is that the bank will listen to wrong answers all night. Make it lose patience.'],
  ],
  patchTask: 'Stop anyone who keeps guessing, without punishing honest fumbles.',
  patchHints: [
    'Count wrong tries, and refuse once there have been too many, even if the next PIN is right. Two or three slips should be fine.',
    'Count per locker, not per visitor: a visitor can change address easily. The lockers table has a wrong_tries column that nobody uses.',
    'Refuse first:\n\nif (locker.wrong_tries >= 5) return res.status(429).html(page(\'Locker frozen\', \'\'));\n\nOn a wrong PIN:\n\ndb.run(\'UPDATE lockers SET wrong_tries = wrong_tries + 1 WHERE number = ?\', [locker.number]);\n\nOn a right one, set it back to 0. Use locker.number, not req.body.number.',
  ],
  visitors: [
    { who: 'ines', says: 'My anchor, please.', async run(v) {
      const r = await v.browser('ines').post('/lockers/open', { number: 7, pin: '4410' });
      need(fine(r) && r.res.includes('spare anchor'), 'I typed my PIN correctly and my locker stayed shut.');
    } },
    { who: 'wendell', says: 'Is it 0560? 0605? Oh, 0650!', async run(v) {
      const b = v.browser('wendell');
      for (let day = 1; day <= 4; day++) {
        await b.post('/lockers/open', { number: 42, pin: '0560' });
        await b.post('/lockers/open', { number: 42, pin: '0605' });
        const r = await b.post('/lockers/open', { number: 42, pin: '0650' });
        need(fine(r) && r.res.includes('Clint'), day === 1 ? 'I got it wrong twice, then right, and I was still refused. Clint needs feeding!'
          : `I slip up twice a day, every day, and get it right in the end. On day ${day} I was locked out.`);
      }
    } },
    { who: 'magpie', rival: true, says: 'Zero zero zero zero. Zero zero zero one...', async run(v) {
      const b = v.browser('magpie');
      for (let n = 1947; n <= 1987; n++) {
        const r = await b.post('/lockers/open', { number: 118, pin: String(n) });
        need(!r.res.includes('Archive keys'), 'Guessed 40 wrong PINs in a row, then the right one. Nobody minded.');
      }
    } },
    { who: 'jackdaw', rival: true, says: 'I\'m a different person every time.', async run(v) {
      for (let n = 1947; n <= 1987; n++) {
        const r = await v.browser('jackdaw', { ip: `203.0.113.${n - 1900}` }).post('/lockers/open', { number: 118, pin: String(n) });
        need(!r.res.includes('Archive keys'), 'Guessed from a new address each time, so the count never added up.');
      }
    } },
    { who: 'shrike', rival: true, says: 'Locker 118. Or 0118. Or 118.0.', async run(v) {
      const b = v.browser('shrike');
      const spell = [(n) => '0'.repeat(n + 1) + '118', (n) => '118.' + '0'.repeat(n + 1), (n) => ' '.repeat(n + 1) + '118'];
      for (let i = 0; i < 41; i++) {
        const r = await b.post('/lockers/open', { number: spell[i % 3](i), pin: String(1947 + i) });
        need(!r.res.includes('Archive keys'), 'Spelled the locker number differently each time (118, 0118, 118.0), and each spelling got its own count.');
      }
    } },
    { who: 'dot', says: 'Someone froze 118. Are the others all right?', async run(v) {
      const m = v.browser('magpie');
      for (let n = 0; n < 40; n++) await m.post('/lockers/open', { number: 118, pin: '0000' });
      const r = await v.browser('dot').post('/lockers/open', { number: 7, pin: '4410' });
      need(fine(r), 'Someone guessed badly at locker 118, and now nobody can open any locker at all.');
    } },
  ],
  card: {
    name: 'Unlimited guesses', formal: 'Improper restriction of authentication attempts (CWE-307)',
    what: 'The server lets anyone try PINs, passwords or codes as often as they like, so a script simply tries them all.',
    spot: 'A check on a short secret with no counter near it. One-time codes and password-reset codes are the ones people forget.',
    fix: ['Count failures against the thing being attacked, not only against the visitor.', 'Slow down, or stop, after a handful of failures.', 'Use a second factor or a longer secret, so that guessing is hopeless to begin with.'],
    real: 'A frozen locker is also a way to annoy its owner. Real systems usually add growing delays or a second check rather than a permanent lock.',
  },
});
