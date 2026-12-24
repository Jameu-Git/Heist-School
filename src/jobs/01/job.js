JOBS.push({
  id: '01', title: 'The Noticeboard', term: 1, start: '/',
  pitch: 'A password box guards the staff noticeboard. Ask who is doing the guarding.',
  tools: ['page', 'requests'], newTool: 'page',
  state: () => ({ tables: {} }),
  brief: [
    ['crumb', 'Welcome to night class. I am Professor Crumb. Forty years in safes, never once arrested, because I always filled in the paperwork.'],
    ['crumb', 'Desmond Pinch, manager of Pelican Mutual, says he owns our building. He does not. The deed that proves it is in his vault, and we are going to go and get it.'],
    ['stitch', 'Small steps, though. First we need a way into the building. The staff noticeboard will have something. It wants a password.'],
    ['stitch', 'I have opened the bank\'s site for you. On the right is the Page tool: it shows what the bank sent your browser, not only what your browser chose to show you.'],
  ],
  goal: 'Read the staff noticeboard',
  loot: 'under the third flowerpot',
  bonus: { text: 'Get in without ever typing the right password', test: (ex) => ex.res.includes('under the third flowerpot') && ex.form.password !== 'gulls-are-thieves' },
  hints: [
    'Type any old password and press Go in, then look at the Requests tool. Notice what is missing: the bank was never asked.',
    'If the bank was not asked, the decision was made in your own browser. So the right answer has to be somewhere in the page you were sent.',
    'Open the Page tool on the staff noticeboard and read the script at the bottom. Look at what your typing gets compared with.',
    'The password is gulls-are-thieves. Or ignore the box entirely and type /staff/board into the address bar.',
  ],
  how: [
    'The password check ran in your browser, as part of the page. Anything sent to a browser can be read by the person using it, so the password came with the lock.',
    'Worse, the noticeboard itself never checked anything. The script was a sign saying "please knock" next to a door with no lock.',
  ],
  patchBrief: [
    ['crumb', 'Key found. Now, house rule: we lock up behind us. A crew called the Nightjars follows us around, and they do not steal deeds. They steal pensions.'],
    ['stitch', 'This is the bank\'s real code, and what you type really runs. Make the server do the checking, then open the doors and see who gets in.'],
  ],
  patchTask: 'Only people with the password may see the board, and the password must not be sent to anyone.',
  patchHints: [
    'Two jobs here. The /staff/board page needs to check the password itself, and the /staff page needs to stop giving it away.',
    'Whatever was typed in the box arrives at the server as req.body.password. Compare that with STAFF_PASSWORD at the top of the /staff/board page, before anything is sent.',
    'Start /staff/board with:\n\nif (req.body.password !== STAFF_PASSWORD) {\n  return res.status(403).html(page(\'Staff noticeboard\', \'<p>Wrong password.</p>\'));\n}\n\nThen delete the whole <script> block and the onsubmit="..." part of the form.',
  ],
  visitors: [
    { who: 'dot', says: 'Morning! Just checking the rota.', async run(v) {
      const b = v.browser('dot');
      const p = await v.open(b, '/staff');
      await p.eval(`document.querySelector('[type=password]').value = 'gulls-are-thieves'; document.querySelector('form').requestSubmit(document.querySelector('form button'))`);
      await p.settle(() => b.last.path !== '/staff' || b.last.method === 'POST');
      need(!crashed(b.last), 'I typed the right password and the page fell over.');
      need(b.last.res.includes('third flowerpot'), 'I typed the right password and still can\'t see the noticeboard.');
    } },
    { who: 'dennis', says: 'I always get the password slightly wrong.', async run(v) {
      const b = v.browser('dennis');
      const r = await b.post('/staff/board', { password: 'gulls-are-thieve' });
      need(!crashed(r), 'I mistyped the password and the site crashed. That can\'t be right.');
      need(!r.res.includes('third flowerpot'), 'I got the password wrong and it let me in anyway.');
    } },
    { who: 'magpie', rival: true, says: 'Why knock?', async run(v) {
      const b = v.browser('magpie');
      for (const r of [await b.request('/staff/board'), await b.post('/staff/board', {}), await b.post('/staff/board', { password: '' })]) {
        need(!r.res.includes('third flowerpot'), 'Went straight to /staff/board and read everything. No password needed.');
      }
    } },
    { who: 'jackdaw', rival: true, says: 'I like to read.', async run(v) {
      const b = v.browser('jackdaw');
      const pages = [await b.request('/staff'), await b.request('/')];
      need(!pages.some((r) => r.res.includes('gulls-are-thieves')), 'Read the page\'s source and found the password sitting in it.');
    } },
  ],
  card: {
    name: 'Client-side checks', formal: 'Client-side enforcement of server-side security (CWE-602)',
    what: 'A rule is enforced by code running in the visitor\'s browser, where the visitor can read it, change it or skip it.',
    spot: 'Passwords, prices, limits or permissions being checked in front-end code, with no matching check in the handler that does the work.',
    fix: ['Repeat every check that matters on the server.', 'Never send secrets to the browser, not even hidden or minified ones.', 'Keep browser checks for convenience only, like catching a typo early.'],
    real: 'It turns up as API keys left in app bundles, "hidden" admin pages, and buttons that are greyed out while their endpoint works fine.',
  },
});
