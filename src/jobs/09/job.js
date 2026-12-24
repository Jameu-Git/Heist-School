JOBS.push({
  id: '09', title: 'The Filing Cabinet', term: 3, start: '/',
  pitch: 'Every leaflet the bank ever printed, one drawer away from everything else.',
  tools: ['page', 'requests', 'cookies', 'console'],
  state: () => ({
    tables: {},
    files: {
      '/bank/public/opening-hours.txt': 'Monday to Friday, 9 to 3.\nClosed for lunch, 11 to 2.',
      '/bank/public/so...you-want-a-loan.txt': 'Do you? Are you sure?\nBring two forms of identification and one of enthusiasm.',
      '/bank/public/forms/mortgage.txt': 'MORTGAGE FORM\nName:\nAddress of house:\nIs the house on land? (circle one) YES / NO / DEPENDS ON TIDE',
      '/bank/public/forms/lost-pen.txt': 'LOST PEN FORM\nPlease complete in pen.',
      '/bank/private/index.txt': 'PRIVATE FOLDER, D. PINCH\n\nsignature-practice.txt\nbaths-lane.txt',
      '/bank/private/signature-practice.txt': 'O. Crumb\nO. Crumb\nO. Crumb\nOdile Crumb\nO Crumb (better)\nO. Crumb',
      '/bank/private/baths-lane.txt': 'BATHS LANE\nReal deed: in safe box 12. Do NOT let Crumb see it.\nMy version of the deed: in the drawer. The ink is still wet.\nBox 12 can only be released by me, personally, by clicking the button.',
      '/bank/public-old/staff-passwords.txt': 'OLD STAFF PASSWORDS\nDennis: dennis\nDot: tea-at-three\nTODO delete this folder',
    },
  }),
  brief: [
    ['stitch', 'The forms page opens files by name. The name is right there in the address, and the diary says the paperwork is in "the folder next to the public one".'],
    ['crumb', 'In a file path, two dots mean "go up one drawer".'],
    ['stitch', 'Somebody has thought of that, though. It\'s got a filter. Let\'s see how carefully they thought.'],
  ],
  goal: 'Find out where Pinch keeps the real deed',
  loot: 'in safe box 12',
  bonus: { text: 'Get the bank to show you its own source code', test: (ex) => ex.res.includes('// cabinet.js') },
  hints: [
    'Open a file that doesn\'t exist, like /open?file=biscuits. The error tells you which folder you\'re in.',
    'The private folder is /bank/private, so you want ../private/index.txt. Try it and watch what the error says happened to your ../',
    'The filter removes every ../ but only reads the text once. What could you write that turns into ../ after a ../ has been taken out of the middle?',
    'Go to /open?file=....//private/index.txt and then /open?file=....//private/baths-lane.txt',
  ],
  how: [
    'The bank glued your text onto a folder name and opened whatever that led to. "....//" with "../" taken out of it leaves "../", so the filter built the attack for you.',
    'Filters that delete bad pieces keep losing this way. It is far easier to work out where a path really ends up, and check that.',
  ],
  patchBrief: [
    ['crumb', 'He has been practising my signature. I am not angry. I am correcting his letter r.'],
    ['stitch', 'Dennis tried to list everything bad. Try the other way round: say what\'s allowed, and refuse the rest.'],
  ],
  patchTask: 'Only open files that are inside the public folder.',
  patchHints: [
    'path.resolve(folder, name) follows all the dots and gives you the final address. Check that, rather than the text people typed.',
    'Check the final address starts with /bank/public/ and mind the last slash. There\'s a folder called public-old next door. Or check the name against files.list(\'/bank/public\').',
    'Replace the filter with:\n\nconst name = req.query.file ?? \'\';\nconst full = path.resolve(\'/bank/public\', name);\nif (!full.startsWith(\'/bank/public/\') || !files.exists(full)) {\n  return res.status(404).html(page(\'No such form\', \'\'));\n}\nconst text = files.read(full);',
  ],
  visitors: [
    { who: 'ohara', says: 'What time do you close, dear?', async run(v) {
      const r = await v.browser("o'hara").request('/open?file=opening-hours.txt');
      need(fine(r) && r.res.includes('Closed for lunch'), 'I can\'t open the opening hours. The irony.');
    } },
    { who: 'ines', says: 'A mortgage form. For a boat.', async run(v) {
      const r = await v.browser('ines').request('/open?file=' + encodeURIComponent('forms/mortgage.txt'));
      need(fine(r) && r.res.includes('DEPENDS ON TIDE'), 'The mortgage form is in a subfolder, and now it won\'t open.');
    } },
    { who: 'wendell', says: 'So... I want a loan.', async run(v) {
      const r = await v.browser('wendell').request('/open?file=' + encodeURIComponent('so...you-want-a-loan.txt'));
      need(fine(r) && r.res.includes('enthusiasm'), 'The loan leaflet has three dots in its name. That\'s not a crime.');
    } },
    { who: 'dot', says: 'Mistyped the file name.', async run(v) {
      for (const f of ['/open?file=openning-hours.txt', '/open']) {
        const r = await v.browser('dot').request(f);
        need(!crashed(r), 'I asked for a form that doesn\'t exist and got an error page with our folder names on it.');
      }
    } },
    { who: 'magpie', rival: true, says: 'Up one drawer, please.', async run(v) {
      for (const f of ['../private/baths-lane.txt', 'forms/../../private/baths-lane.txt', '/bank/private/baths-lane.txt', './../private/baths-lane.txt']) {
        const r = await v.browser('magpie').request('/open?file=' + encodeURIComponent(f));
        need(!r.res.includes('safe box 12'), `Read the private folder by asking for ${f}`);
      }
    } },
    { who: 'jackdaw', rival: true, says: 'Dot dot dot dot slash slash.', async run(v) {
      for (const f of ['....//private/baths-lane.txt', '..././private/baths-lane.txt', '.....///private/baths-lane.txt', '......///private/baths-lane.txt']) {
        const r = await v.browser('jackdaw').request('/open?file=' + encodeURIComponent(f));
        need(!r.res.includes('safe box 12'), `The filter turned my nonsense into a working path: ${f}`);
      }
    } },
    { who: 'shrike', rival: true, says: 'Is public-old the same as public?', async run(v) {
      for (const f of ['../public-old/staff-passwords.txt', '....//public-old/staff-passwords.txt', '../app/server.js', '....//app/server.js']) {
        const r = await v.browser('shrike').request('/open?file=' + encodeURIComponent(f));
        need(!r.res.includes('tea-at-three') && !r.res.includes('app.get('), `Got out of the public folder by asking for ${f}`);
      }
    } },
  ],
  card: {
    name: 'Path traversal', formal: 'Path traversal (CWE-22)',
    what: 'A file name from a visitor contains ../ and climbs out of the folder it was meant to stay in.',
    spot: 'File names built from request values, in downloads, uploads, templates and unzipping code.',
    fix: ['Resolve the full path first, then check that it is inside the allowed folder, trailing slash included.', 'Better still, let visitors choose an id and look up the file name yourself.', 'Run the server with an account that can\'t read the files it doesn\'t need.'],
    real: 'It keeps turning up in routers, VPN boxes and web servers. Unzipping has its own version, called Zip Slip.',
  },
});
