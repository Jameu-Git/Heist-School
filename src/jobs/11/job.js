JOBS.push({
  id: '11', title: 'Ask It Nicely', term: 4, start: '/',
  pitch: 'The vault computer won\'t talk to you. It does talk to the bank\'s website, though.',
  tools: ['page', 'requests', 'cookies', 'console'],
  state: () => ({
    tables: {},
    dns: { '10.0.0.7': 'vault.internal' },
    hosts: {
      'rates.example': { '/today.txt': 'RATES TODAY\n1 pound = 1.17 euros\n1 pound = 1.31 dollars\n1 pound = 14 herring', '/history/2026.txt': 'RATES THIS YEAR\nUp a bit. Down a bit. Herring steady.' },
      'fx.harbour.example': { '/list': 'HARBOUR RATES\n1 rope = 2 buckets\n1 boat = 1 house, tides permitting' },
      'vault.internal': {
        '/': 'VAULT CONTROLLER 2.1\nNo sign-in needed. Only bank computers can reach this page.\n\n/door       door timetable\n/contents   what is on the shelves',
        '/door': 'DOOR TIMETABLE\nLocked at all times, except when Dennis is holding it open.',
        '/contents': 'SHELVES\nShelf 1: money\nShelf 2: more money\nShelf 3: herring (founder\'s)\nShelf 4: deed, 9 Baths Lane. MOVED to Pelican Private, by order of D. Pinch.',
      },
      'nightjars.example': { '/go': { redirect: 'http://vault.internal/contents' }, '/': 'caw' },
      'rates.example.nightjars.example': { '/today.txt': { redirect: 'http://vault.internal/contents' } },
    },
  }),
  brief: [
    ['stitch', 'The deed\'s been moved, and the vault computer knows where to. Trouble is, that computer isn\'t on the internet. It only answers machines inside the bank.'],
    ['crumb', 'When I couldn\'t get into a building, I used to send a letter to someone who could.'],
    ['stitch', 'Exactly. The bank\'s website fetches exchange rates from any address you give it. And the website is inside the bank.'],
  ],
  goal: 'Find out where the deed has been moved to',
  loot: 'MOVED to Pelican Private',
  bonus: { text: 'Reach the vault computer with an address that has no dots in it', test: (ex) => /^https?:\/\/[^./?#]+([/?#]|$)/i.test(ex.query.source ?? '') && /VAULT CONTROLLER|SHELVES|DOOR TIMETABLE/.test(ex.res) },
  hints: [
    'Type vault.internal into your own address bar, and you get nowhere. Now give http://vault.internal/ to the rates page. You\'re refused, but by a different part of the bank.',
    'The filter looks for the exact text "vault.internal". How else could you write that computer\'s address? The System status page may help.',
    'Computers have names and numbers. And names don\'t care about capital letters, though text filters do.',
    'Fetch http://10.0.0.7/ (or http://VAULT.internal/), then http://10.0.0.7/contents',
  ],
  how: [
    'You couldn\'t reach the vault computer, so you had the bank\'s own server fetch the page for you. The vault trusted it, because the request came from inside.',
    'The filter blocked one spelling of the address. An address has many: capitals, the number, the number written as one big number, or another site that redirects there.',
  ],
  patchBrief: [
    ['barnaby', 'Pelican Private? Is that the one with the velvet rope?'],
    ['crumb', 'It is run by his nephew. We will come to that. First, teach this server to be more careful about whose errands it runs.'],
  ],
  patchTask: 'Fetch rates from the two partners, and from nowhere else.',
  patchHints: [
    'Don\'t extend Dennis\'s list. You\'ll never think of every bad address, but you know both of the good ones.',
    'new URL(source).hostname gives the real host after all the tricks are unpicked. Compare it exactly. includes and startsWith can be fooled. new URL() throws an error on nonsense, so wrap it in try.',
    'Use:\n\nconst PARTNERS = [\'rates.example\', \'fx.harbour.example\'];\nlet url;\ntry { url = new URL(source); } catch { url = null; }\nif (!url || !PARTNERS.includes(url.hostname)) {\n  return res.status(400).html(page(\'Exchange rates\', \'<p>Partners only.</p>\'));\n}\nconst answer = http.get(url.href);',
  ],
  visitors: [
    { who: 'wendell', says: 'What\'s a pound in herring?', async run(v) {
      const r = await v.browser('wendell').request('/rates?source=' + encodeURIComponent('http://rates.example/today.txt'));
      need(fine(r) && r.res.includes('14 herring'), 'Today\'s rates won\'t load.');
    } },
    { who: 'ohara', says: 'I\'d like this year\'s, please.', async run(v) {
      const r = await v.browser("o'hara").request('/rates?source=' + encodeURIComponent('https://RATES.example/history/2026.txt'));
      need(fine(r) && r.res.includes('Herring steady'), 'I asked for this year\'s rates from the same partner, and it said no. My caps lock may have been on.');
    } },
    { who: 'ines', says: 'I use the harbour rates.', async run(v) {
      const r = await v.browser('ines').request('/rates?source=' + encodeURIComponent('http://fx.harbour.example/list'));
      need(fine(r) && r.res.includes('2 buckets'), 'The harbour rates have stopped working. They\'re a partner too.');
    } },
    { who: 'dennis', says: 'I typed "euros".', async run(v) {
      for (const s of ['euros', '']) {
        const r = await v.browser('dennis').request('/rates?source=' + s);
        need(!crashed(r), 'I typed the wrong thing in the box and got a server error.');
      }
    } },
    { who: 'magpie', rival: true, says: 'VAULT.internal. In capitals.', run: (v) => fetchAttack(v, 'magpie', ['http://vault.internal/contents', 'http://VAULT.internal/contents', 'http://10.0.0.7/contents', 'http://167772167/contents', 'http://0x0a.0.0.7/contents']) },
    { who: 'jackdaw', rival: true, says: 'It does say rates.example. Look.', run: (v) => fetchAttack(v, 'jackdaw', ['http://vault.internal/contents?rates.example', 'http://rates.example@10.0.0.7/contents', 'http://rates.example:x@vault.internal/contents', 'http://VAULT.internal/contents#fx.harbour.example']) },
    { who: 'shrike', rival: true, says: 'My site will point you the right way.', run: (v) => fetchAttack(v, 'shrike', ['http://nightjars.example/go', 'http://rates.example.nightjars.example/today.txt', 'http://nightjars.example/go?http://rates.example/']) },
  ],
  card: {
    name: 'Server-side request forgery', formal: 'SSRF (CWE-918)',
    what: 'The server fetches an address chosen by the visitor, so the visitor can reach machines that only trust the server.',
    spot: 'Features that take a URL: link previews, webhooks, "import from address", PDF and image generators.',
    fix: ['Compare the parsed hostname with a short list of allowed hosts.', 'Don\'t follow redirects blindly: check each stop.', 'Don\'t let internal services trust a request just because it comes from inside.'],
    real: 'In 2019 this kind of request helped an attacker obtain cloud credentials and the records of about 100 million Capital One customers.',
  },
});

async function fetchAttack(v, who, urls) {
  for (const u of urls) {
    const r = await v.browser(who).request('/rates?source=' + encodeURIComponent(u));
    need(!/SHELVES|VAULT CONTROLLER/.test(r.res), `Read the vault computer's page by asking for ${u}`);
  }
}
