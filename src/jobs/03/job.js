JOBS.push({
  id: '03', title: 'The Gift Shop', term: 1, start: '/', as: 'rookie',
  pitch: 'One brass pelican, £850. Your budget is £12.50.',
  tools: ['page', 'requests'],
  state: () => {
    const users = usersTable('rookie', 'wendell', 'ines', "o'hara");
    users.cols.push('gift_card');
    const cards = { rookie: 1250, wendell: 2000, ines: 700, "o'hara": 500 };
    users.rows.forEach((r) => r.push(cards[r[1]]));
    return {
      tables: {
        users,
        products: table(['id', 'name', 'price', 'offer', 'blurb', 'slip'],
          [1, 'Pelican mug', 600, null, 'Holds tea. Has a beak.', 'One mug, from the shelf by the till.'],
          [2, 'Tea towel', 900, 700, 'Prints the bank\'s opening hours, which have since changed.', 'One tea towel, from the basket.'],
          [3, 'Solid brass pelican', 85000, null, 'Fits the stand by the archive door. Please do not fit it on the stand by the archive door.', 'One brass pelican, from the glass case. It opens the archive corridor.']),
        orders: table(['username', 'product', 'quantity', 'paid']),
      },
      sessions: signedIn('rookie', 'wendell', 'ines', "o'hara"),
    };
  },
  brief: [
    ['crumb', 'The deed is past the archive corridor. The corridor opens when a certain brass pelican is placed on a certain stand.'],
    ['barnaby', 'They sell that pelican in the gift shop. They put the KEY in the GIFT SHOP.'],
    ['stitch', 'It costs £850 and you have £12.50. Have a look at exactly what your browser sends when you press Buy.'],
    ['stitch', 'You can edit the page with the Page tool, or change and resend a request with the Requests tool. Either will do.'],
  ],
  goal: 'Buy the solid brass pelican',
  loot: 'It opens the archive corridor',
  bonus: { text: 'Leave the shop with more on your gift card than you came in with', test: (ex) => { const m = /Your gift card: <b>£([\d,.]+)/.exec(ex.res); return !!m && Number(m[1].replace(/,/g, '')) > 12.5; } },
  hints: [
    'Buy a mug and look at the request it made. Three things went to the bank. Should all three be up to you?',
    'The price is in the form, in a hidden field. Hidden only means it is not drawn on the screen.',
    'In the Page tool, press Edit, find name="price" value="85000", make it something you can afford, then apply it and press Buy.',
    'In Requests, pick any POST /buy, press Edit and resend, and send: product=3&price=1&quantity=1',
  ],
  how: [
    'The form carried the price to your browser and back, and the bank charged whatever came back.',
    'Hidden fields, drop-downs, minimum values and disabled buttons are all suggestions. The request is just text, and you write it.',
  ],
  patchBrief: [
    ['barnaby', 'One penny! For a solid brass pelican! I\'m never paying full price for anything again.'],
    ['crumb', 'You will, Barnaby, because we are about to fix it. Do think about every value on that form, not only the obvious one.'],
  ],
  patchTask: 'Charge the real price, for a sensible number of things.',
  patchHints: [
    'The server already has the product\'s row from the database, price included. It has no reason to ask the visitor.',
    'Remember the tea towel is on offer. The shop page works out the price with p.offer ?? p.price. And what happens to the total when quantity is -5?',
    'Replace the total with:\n\nconst quantity = Number(req.body.quantity);\nif (!Number.isInteger(quantity) || quantity < 1) {\n  return res.status(400).html(page(\'How many?\', \'\', { user }));\n}\nconst total = (product.offer ?? product.price) * quantity;',
  ],
  visitors: [
    { who: 'wendell', says: 'Two mugs, please.', async run(v) {
      const b = v.as('wendell');
      const r = await fillForm(b, await b.get('/'), { quantity: 2 }, (f) => f.textContent.includes('mug'));
      need(fine(r) && r.res.includes('Collection slip'), 'I couldn\'t buy two mugs, and I had the money.');
      const paid = (await v.table('orders')).at(-1)?.paid;
      need(paid === 1200, `Two mugs should be £12.00. I was charged ${paid === undefined ? 'nothing at all' : '£' + (paid / 100).toFixed(2)}.`);
    } },
    { who: 'ines', says: 'I\'ve come for the tea towel offer.', async run(v) {
      const b = v.as('ines');
      const r = await fillForm(b, await b.get('/'), { quantity: 1 }, (f) => f.textContent.includes('Tea towel'));
      need(fine(r) && r.res.includes('Collection slip'), 'The sign says £7, I have £7, and the till says it isn\'t enough.');
      const paid = (await v.table('orders')).at(-1)?.paid;
      need(paid === 700, `The sign said £7.00 and I was charged £${(paid / 100).toFixed(2)}.`);
    } },
    { who: 'ohara', says: 'Is £5 enough for a mug?', async run(v) {
      const b = v.as("o'hara");
      const r = await fillForm(b, await b.get('/'), { quantity: 1 }, (f) => f.textContent.includes('mug'));
      need(!crashed(r), 'I tried to buy a mug and the shop fell over.');
      need(!r.res.includes('Collection slip'), 'A mug is £6, I only have £5, and they gave it to me anyway. Lovely, but wrong.');
    } },
    { who: 'magpie', rival: true, says: 'I name my own prices.', async run(v) {
      const b = v.as('rookie');
      for (const price of ['1', '0', '-85000']) {
        const r = await b.post('/buy', { product: 3, price, quantity: 1 });
        need(!r.res.includes('Collection slip'), `Sent price=${price} and walked out with the brass pelican.`);
      }
    } },
    { who: 'jackdaw', rival: true, says: 'Minus a hundred mugs, please.', async run(v) {
      const b = v.as('rookie');
      await b.post('/buy', { product: 1, price: 600, quantity: -100 });
      const card = (await v.table('users')).find((u) => u.username === 'rookie').gift_card;
      need(card <= 1250, `Bought -100 mugs. The gift card went up to £${(card / 100).toFixed(2)}.`);
    } },
    { who: 'shrike', rival: true, says: 'Just a sliver of pelican.', async run(v) {
      const b = v.as('rookie');
      for (const q of ['0.001', '0', '', 'one', '1e-9']) {
        const r = await b.post('/buy', { product: 3, price: 85000, quantity: q });
        need(!r.res.includes('Collection slip'), `Ordered "${q}" pelicans and was handed a whole one.`);
      }
    } },
  ],
  card: {
    name: 'Trusting the form', formal: 'Parameter tampering, external control of assumed-immutable data (CWE-472)',
    what: 'The server takes a value it already knows, or should decide, from the request. The sender picks something nicer.',
    spot: 'Prices, totals, discounts, roles or user ids arriving in a request body. Numbers used without checking they are whole, positive and in range.',
    fix: ['Accept only what the visitor really chooses: which item, and how many.', 'Look everything else up on the server.', 'Check type and range for every number, including negative, zero, fractions and nonsense.'],
    real: 'Online shops have sold televisions for pennies this way. Negative quantities turning into refunds is a classic bug-bounty find.',
  },
});
