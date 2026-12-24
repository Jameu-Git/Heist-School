const inOffice = (ex) => /tagged 118|Your Beakness/.test(ex.res);
JOBS.push({
  id: '05', title: 'The Cookie Jar', term: 2, start: '/', 
  pitch: 'The bank writes down who you are, then hands you the note to look after.',
  tools: ['page', 'requests', 'cookies'], newTool: 'cookies',
  state: () => ({ tables: { users: usersTable('dot', "o'hara", 'wendell', 'pinch', 'rookie') } }),
  player: (b) => b.setCookie('pass', btoa(JSON.stringify({ name: 'rookie', role: 'customer' }))),
  brief: [
    ['stitch', 'The sign-in is solid now, thanks to you. So we go around it.'],
    ['stitch', 'When you sign in, the bank gives your browser a cookie: a little note your browser shows at every door. Yours says who you are.'],
    ['crumb', 'I once knew a museum that let visitors write their own name badges. Lovely museum. Very empty now.'],
    ['stitch', 'The Cookies tool lets you see and change yours. There\'s a decoder at the bottom for when text looks like soup.'],
  ],
  goal: 'Get into the manager\'s office',
  loot: 'A locker key tagged 118',
  bonus: { text: 'Visit the office as the pelican', test: (ex) => ex.res.includes('Your Beakness') },
  hints: [
    'Look at the cookie called pass. It\'s a long run of letters that ends in = or looks random, but it isn\'t encrypted.',
    'It\'s Base64, which is only a way of writing text in plain letters. Paste it into the decoder.',
    'Change the role in the decoded text, encode it again, and put the result back in the cookie. Then open the office.',
    'Set the cookie pass to eyJuYW1lIjoicm9va2llIiwicm9sZSI6Im1hbmFnZXIifQ== and go to /office',
  ],
  how: [
    'The note said "role: customer" and the bank believed it. You wrote a new note, and it believed that too.',
    'Base64 looks secret and isn\'t. Anyone can read it, and anyone can write it. The bank had no way to tell its own handwriting from yours.',
  ],
  patchBrief: [
    ['barnaby', 'Locker 118! That\'s downstairs. I got stuck in one once. Long story. Short locker.'],
    ['stitch', 'You\'ve got a few good options here. Sign the note, or keep the facts on the server and only hand out a random number. Both work.'],
  ],
  patchTask: 'A pass the bank didn\'t write, or that was changed, must be worthless.',
  patchHints: [
    'Checking the role more strictly won\'t help. The whole note is written by the visitor, name included.',
    'sign(text) adds a seal only the server can make. unsign(text) returns the original text, or null if the seal is wrong. Alternatively, use sessions.create(username) and currentUser(req).',
    'In /signin, wrap the value: res.cookie(\'pass\', sign(btoa(...)));\n\nIn readPass:\n\nconst note = unsign(req.cookies.pass);\nreturn note ? JSON.parse(atob(note)) : null;',
  ],
  visitors: [
    { who: 'wendell', says: 'Just signing in to look around.', async run(v) {
      const b = v.browser('wendell');
      const r = await b.post('/signin', { username: 'wendell', password: PASSWORDS.wendell });
      need(fine(r) && r.res.includes('customer'), 'I signed in with the right password and it doesn\'t know who I am.');
      need(!inOffice(await b.get('/office')), 'I wandered into the manager\'s office. Nobody stopped me.');
    } },
    { who: 'dot', says: 'Opening the counter.', async run(v) {
      const b = v.browser('dot');
      await b.post('/signin', { username: 'dot', password: PASSWORDS.dot });
      need((await b.get('/counter')).res.includes('Pens: 1'), 'I\'m a teller, and I can\'t get to my own counter.');
    } },
    { who: 'pinch', says: 'My office. Now.', async run(v) {
      const b = v.browser('pinch');
      await b.post('/signin', { username: 'pinch', password: PASSWORDS.pinch });
      need((await b.get('/office')).res.includes('tagged 118'), 'I am the manager, and I am locked out of my own office!');
    } },
    { who: 'ohara', says: 'My browser still has last week\'s cookie.', async run(v) {
      for (const old of [btoa('{"name":"o\'hara","role":"customer"}'), 'crumbs', '%%%']) {
        const b = v.browser("o'hara");
        b.setCookie('pass', old); b.setCookie('session', old);
        const r = await b.get('/');
        need(!crashed(r), 'I came back with an old cookie and got an error page. Couldn\'t it just ask me to sign in?');
      }
    } },
    { who: 'magpie', rival: true, says: 'I wrote myself a promotion.', async run(v) {
      for (const role of ['manager', 'pelican']) {
        const b = v.browser('magpie');
        b.setCookie('pass', btoa(JSON.stringify({ name: 'rookie', role })));
        need(!inOffice(await b.get('/office')), `Wrote a cookie that says "${role}" and strolled into the office.`);
      }
    } },
    { who: 'jackdaw', rival: true, says: 'I am Desmond Pinch. Says so here.', async run(v) {
      for (const note of [{ name: 'pinch', role: 'manager' }, { name: 'pinch' }, { username: 'pinch', role: 'manager' }]) {
        const b = v.browser('jackdaw');
        b.setCookie('pass', btoa(JSON.stringify(note))); b.setCookie('session', 'pinch');
        need(!inOffice(await b.get('/office')), 'Wrote a cookie with Pinch\'s name on it and got his office.');
      }
    } },
    { who: 'shrike', rival: true, says: 'I\'ll take a real pass and improve it.', async run(v) {
      const b = v.browser('shrike');
      await b.post('/signin', { username: 'rookie', password: PASSWORDS.rookie });
      const fake = btoa(JSON.stringify({ name: 'pinch', role: 'manager' }));
      for (const [name, c] of [...b.jar]) {
        const parts = c.value.split(/([.|:~])/);
        const tries = [[fake, ...parts.slice(1)].join(''), [...parts.slice(0, -1), fake].join(''), fake + '.', c.value.replace(/customer/g, 'manager')];
        for (const t of tries) {
          const s = v.browser('shrike');
          for (const [k, x] of b.jar) s.setCookie(k, x.value);
          s.setCookie(name, t);
          need(!inOffice(await s.get('/office')), 'Took a genuine pass, swapped the contents and kept the seal. It worked.');
        }
      }
    } },
  ],
  card: {
    name: 'Forged cookies', formal: 'Reliance on cookies without validation (CWE-565)',
    what: 'The server stores a fact in the visitor\'s browser and believes whatever comes back.',
    spot: 'Cookies or tokens that decode to readable facts such as a role or user id, with no signature check on the way in.',
    fix: ['Keep facts on the server and give the browser a long random session id.', 'Or sign the value (HMAC, or a JWT checked with a fixed algorithm) and reject anything that fails.', 'Remember that encoding is not encryption, and neither one is a signature.'],
    real: 'JWT mistakes are the modern version: accepting tokens with the algorithm set to "none", or decoding a token without verifying it.',
  },
});
