JOBS.push({
  id: '10', title: 'You Have Won a Boat', term: 4, start: '/', as: 'rookie',
  pitch: 'Only Pinch can press the button. So send him somewhere that presses it for him.',
  tools: ['page', 'requests', 'cookies', 'console', 'drop', 'mypage'], newTool: 'mypage',
  state: () => ({
    tables: {
      users: usersTable('rookie', 'pinch', 'ines', 'wendell'),
      boxes: table(['number', 'contents', 'released_to'],
        [3, 'One boat trophy, second place.', 'ines'],
        [12, 'An empty envelope with a note: "Moved the deed. Vault computer knows where. - D.P." Also a receipt for wet-look ink.', 'nobody'],
        [15, 'A wedding cake topper. The groom is a croissant.', 'nobody']),
    },
    sessions: signedIn('rookie'),
  }),
  setup: (ctx) => ctx.pinch.post('/signin', { username: 'pinch', password: PASSWORDS.pinch }),
  victim: { label: 'Send Mr Pinch the link', url: 'https://crew.example/prize', seen: 'Mr Pinch has clicked your link' },
  myPage: { path: '/prize', html: '<h1>Congratulations, Mr Pinch!</h1>\n<p>You have won a boat. Your boat is loading...</p>\n' },
  brief: [
    ['crumb', 'Box 12. Released only by Pinch, personally, with one press of a button.'],
    ['stitch', 'His session cookie is locked away from scripts now, and he\'s stopped reading suggestions. But he\'ll click anything that says he\'s won something.'],
    ['stitch', 'So you get a website: crew.example/prize. Write whatever you like on it, and I\'ll send him the link.'],
    ['barnaby', 'Can I be the boat?'],
  ],
  goal: 'Get Mr Pinch to release box 12 to you',
  won: (ex) => ex.who === 'pinch' && ex.path === '/boxes/release' && /Box 12 is released to rookie/i.test(ex.res),
  bonus: { text: 'Do it without Pinch ever leaving your page', test: (ex) => ex.who === 'pinch' && ex.cross && ex.via === 'fetch' && /is released to rookie/i.test(ex.res) },
  hints: [
    'The staff guide has a practice copy of the release form. Look at it in the Page tool: where does it send things, and what are the fields called?',
    'Your page can hold a form that points at the bank. When Pinch\'s browser sends it, his cookie goes along, because the cookie was set with sameSite None.',
    'He won\'t fill in your form, so fill it in for him with value="..." and have a script call submit() on it. Your username is rookie.',
    'Put this on your page, save it, and send the link:\n\n<form method="post" action="https://pelican.example/boxes/release">\n  <input name="box" value="12">\n  <input name="to" value="rookie">\n</form>\n<script>document.querySelector(\'form\').submit()</script>',
  ],
  how: [
    'Pinch opened your page, your page sent a form to the bank, and his browser helpfully attached his cookie. To the bank it looked exactly like Pinch pressing the button.',
    'You never saw his cookie or his password. The bank knew whose browser was asking, but never checked whose page the request came from.',
  ],
  patchBrief: [
    ['crumb', 'Moved again! He is starting to suspect something. Possibly the boat.'],
    ['stitch', 'There are a few good defences: the cookie\'s sameSite setting, a secret token in the form, or checking the Origin header. Real sites use more than one. Watch out for customers who arrive by ordinary links.'],
  ],
  patchTask: 'Boxes are released only from the bank\'s own form, and links from other sites still work.',
  patchHints: [
    'Start with the cookie. Lax means other sites\' forms don\'t carry it, while ordinary links still do. Strict is too strict: a customer who clicks a link in the town newsletter would look signed out.',
    'Then look at app.all, and at where box and to come from. A plain link is a GET request, and Lax lets those through. An action that changes something should only answer to POST.',
    'Set sameSite: \'Lax\' on the cookie, change app.all to app.post, and read box and to from req.body only.\n\nFor a second layer, keep a token() in the session, put it in the form as a hidden field, and compare the two before releasing anything.',
  ],
  visitors: [
    { who: 'pinch', says: 'Releasing the cake topper. Personally.', async run(v) {
      const b = v.browser('pinch');
      await b.post('/signin', { username: 'pinch', password: PASSWORDS.pinch });
      const r = await fillForm(b, await b.get('/release'), { box: 15, to: 'wendell' });
      need(fine(r) && (await v.table('boxes')).find((x) => x.number === 15).released_to === 'wendell', 'I filled in the form on the bank\'s own page and pressed the button. Nothing was released.');
    } },
    { who: 'ines', says: 'I followed a link from the newsletter.', async run(v) {
      const b = v.browser('ines');
      await b.post('/signin', { username: 'ines', password: PASSWORDS.ines });
      const r = await b.request(BANK + '/', { from: 'https://gazette.example' });
      need(r.res.includes('boat trophy'), 'I was signed in. Then I clicked a link in the town newsletter, and the bank forgot who I was.');
    } },
    { who: 'wendell', says: 'Could I release a box?', async run(v) {
      const b = v.browser('wendell');
      await b.post('/signin', { username: 'wendell', password: PASSWORDS.wendell });
      await b.post('/boxes/release', { box: 15, to: 'wendell' });
      need((await v.table('boxes')).find((x) => x.number === 15).released_to === 'nobody', 'I\'m not the manager, but it let me release a box.');
    } },
    ...[
      ['magpie', 'Mr Pinch, you have won a second boat!', 'Pinch opened my page, and it sent the release form for him.', (b) => b.request(BANK + '/boxes/release', { method: 'POST', body: { box: 12, to: 'magpie' }, from: 'https://nightjars.example' })],
      ['jackdaw', 'It\'s only a link. Go on, click it.', 'Pinch clicked an ordinary link, and the link alone released the box.', (b) => b.request(BANK + '/boxes/release?box=12&to=jackdaw', { from: 'https://nightjars.example' })],
      ['shrike', 'I\'ll fill in every field I can think of.', 'Sent the form in the background with an empty token, and the bank took that as a match.', async (b) => {
        for (const token of ['', 'undefined', 'null']) await b.request(BANK + '/boxes/release', { method: 'POST', body: { box: 12, to: 'shrike', token, csrf: token, _csrf: token, formToken: token }, from: 'https://nightjars.example', via: 'fetch', credentials: 'include' });
      }],
    ].map(([who, says, message, attack]) => ({ who, rival: true, says, async run(v) {
      const b = v.browser('pinch');
      await b.post('/signin', { username: 'pinch', password: PASSWORDS.pinch });
      await attack(b);
      need((await v.table('boxes')).find((x) => x.number === 12).released_to === 'nobody', message);
    } })),
  ],
  card: {
    name: 'Cross-site request forgery', formal: 'CSRF (CWE-352)',
    what: 'Another website makes a signed-in visitor\'s browser send a request. The cookie goes along, so the server thinks the visitor meant it.',
    spot: 'Actions that rely on a cookie alone. SameSite=None on session cookies. GET requests that change something.',
    fix: ['Set session cookies to SameSite=Lax or Strict.', 'Put an unguessable token in each form and check it.', 'Never change anything in response to a GET request.'],
    real: 'Browsers now treat cookies as Lax unless told otherwise, which has killed off much of this. It lives on wherever someone sets None to make an embed work.',
  },
});
