// giftshop.js - souvenirs, by popular demand

app.get('/', (req, res) => {
  const user = currentUser(req);
  const goods = db.query('SELECT * FROM products ORDER BY id');
  res.html(page('The gift shop', `
    <p>Your gift card: <b>${money(user.gift_card)}</b></p>
    <div class="goods">
    ${goods.map((p) => {
      const price = p.offer ?? p.price;
      return `
      <form method="post" action="/buy">
        <h2>${esc(p.name)}</h2>
        <p>${money(price)}${p.offer ? ` <s class="small">${money(p.price)}</s>` : ''}</p>
        <p class="small">${esc(p.blurb)}</p>
        <input type="hidden" name="product" value="${p.id}">
        <label>How many? <input type="number" name="quantity" value="1" min="1"></label>
        <button>Buy</button>
      </form>`;
    }).join('')}
    </div>`, { user }));
});

app.post('/buy', (req, res) => {
  const user = currentUser(req);
  const product = db.get('SELECT * FROM products WHERE id = ?', [req.body.product]);
  if (!product) return res.status(404).html(page('Sold out', '<p>We do not stock that.</p>', { user }));

  const quantity = Number(req.body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) {
    return res.status(400).html(page('How many?', '<p>Please order a whole number, one or more.</p>', { user }));
  }
  // The price comes from our own records, never from the form.
  const total = (product.offer ?? product.price) * quantity;
  if (total > user.gift_card) {
    return res.status(402).html(page('Not enough on your card', `<p>That comes to ${money(total)}. You have ${money(user.gift_card)}.</p>`, { user }));
  }

  db.run('UPDATE users SET gift_card = gift_card - ? WHERE username = ?', [total, user.username]);
  db.run('INSERT INTO orders (username, product, quantity, paid) VALUES (?, ?, ?, ?)', [user.username, product.id, quantity, total]);

  res.html(page('Thank you', `
    <p>You bought ${quantity} x ${esc(product.name)} for ${money(total)}.</p>
    <div class="note"><p><b>Collection slip.</b> ${esc(product.slip)}</p></div>
    <p><a href="/">Back to the shop</a></p>`, { user }));
});
