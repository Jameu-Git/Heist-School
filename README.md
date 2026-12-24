# Heist School

A puzzle game about web security. You join a night class and rob a fictional bank, one hole at a time. After each break-in you switch sides, open the bank's code and fix the hole you came in through.

**[Play it in your browser](https://jameu-git.github.io/Heist-School/heist-school.html)**

![The front page of Heist School: a torch beam lights up part of the Pelican Mutual bank at night, above the first three jobs](docs/screenshot.png)

Open `heist-school.html` in a browser. It's one file: nothing to install, no account, and it works offline (only the fonts come from the internet). Progress stays in that browser. A desktop-sized window works best.

## How it plays

1. **Break in.** You get a pretend browser and a set of tools: page source, requests, cookies, a console, a drop box for stolen data and a website of your own. Any trick that would work on the bank's code works here, not only the one in the hints.
2. **Lock up.** You edit the bank's actual code, then open the doors. Customers try to use the site, and a rival crew tries to rob it. Block apostrophes and Mrs O'Hara can't sign in.
3. **Marks.** You get a grade for each half, some extra credit, and a page for your field guide.

| Job | What it teaches |
|---|---|
| 1 The Noticeboard | Client-side checks |
| 2 Someone Else's Passbook | Missing ownership checks (IDOR) |
| 3 The Gift Shop | Trusting the form |
| 4 The Magic Words | SQL injection |
| 5 The Cookie Jar | Forged cookies |
| 6 Four Little Numbers | Brute force and lockouts |
| 7 Read Between the Lines | Reading data with UNION |
| 8 The Suggestion Box | Cross-site scripting |
| 9 The Filing Cabinet | Path traversal |
| 10 You Have Won a Boat | Cross-site request forgery |
| 11 Ask It Nicely | Server-side request forgery |
| 12 The Nephew's Vault | Chaining three of the above |

Stuck? "Ask Stitch" goes from a nudge to the full answer. "Open every job now", at the bottom of the front page, removes the order.

Everything happens inside the page. The bank, its database and the "internet" are simulated, and nothing is sent anywhere. Try these techniques only on systems you own or have written permission to test.

## Change it

| Where | What it is |
|---|---|
| `src/jobs/NN/` | One job: `server.js` (the flawed code), `fix.js` (a working patch), `job.js` (story, hints, visitors, field guide) |
| `src/sql.js` | The database engine, modelled on SQLite |
| `src/server.js` | The web server that runs the bank's code, inside a worker |
| `src/net.js`, `src/frame.js` | Browsers, cookies and other sites; the sandboxed page |
| `src/play.js` | Winning, and sending visitors through the door |
| `src/app.js`, `editor.js`, `portraits.js`, `sound.js`, `story.js`, `style.css` | The game around it |

```
python build.py        joins src/ into heist-school.html
python tests/run.py    the database, every break-in, every fix, and 22 fixes that look right but aren't
python tests/ui.py     plays the finished game in a hidden browser
```

The tests need Python and either Edge or Chrome.

## Limits

- `hash()` and `sign()` in the bank's code are simple stand-ins for bcrypt and HMAC-SHA256.
- The pretend browser covers what the jobs need. It isn't a complete browser.
