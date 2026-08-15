# MixMind

Your second brain behind the bar. Ninety cocktails, shelf matching, party batching.

A progressive web app in vanilla JavaScript. No framework, no build step, no
dependencies.

## Look at it right now

Open `mixmind-standalone.html` in any browser. No setup, no server.

## Put it online

Push to `main`. The included GitHub Actions workflow publishes to GitHub Pages
on every push — turn it on once at **Settings → Pages → Source → GitHub Actions**.

Once it is served over HTTPS, phones will offer to install it to the home
screen, where it runs full-screen and works offline.

Click-by-click walkthrough: `docs/PUT-IT-ONLINE.md`

## Make the camera scan work

Optional. The app is fully usable with the shelf ticked by hand.

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

Paste the address it prints into the app under **Scan → Reader endpoint**.

The key lives in Cloudflare's secret store and is never sent to the browser.
Full instructions and troubleshooting: `docs/SCAN-SETUP-CLOUDFLARE.md`

## Working on it

```bash
node tests/check-data.js        # recipes resolve, no duplicate ids, valid enums
node tools/build-standalone.js  # regenerate mixmind-standalone.html
python3 tests/render.py         # drive every screen in a real browser
cd worker && npm test           # the scan proxy, with the model stubbed
```

Run the first three after touching `index.html` or `data.js`, the last after
touching `worker/`. CI runs all of them on every push and pull request.

The scan contract is covered from both ends without needing a deployed proxy:
`worker/test/` stubs the model and checks validation, CORS and that the reply
is filtered against the known ingredient list; `tests/render.py` stubs the
network and checks the app sends the agreed request and handles the reply and
the failure case.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The whole app — CSS and JS inline |
| `data.js` | 90 drinks, shelf groups, ingredient aliasing |
| `worker/` | The scan proxy. Holds the API key so the app never has to |
| `tools/` | Build script for the standalone file |
| `tests/` | Data checks and the browser render pass |
| `docs/` | Hosting, Cloudflare, image prompts, commercial notes |

## Docs

- `CLAUDE.md` — architecture, data schema, test commands. Claude Code reads this automatically
- `docs/PUT-IT-ONLINE.md` — hosting, click by click
- `docs/SCAN-SETUP-CLOUDFLARE.md` — makes the shelf-scan feature work
- `docs/MIDJOURNEY-PACK.md` — every image prompt, plus the licensing traps
- `docs/BUILD-AND-SELL.md` — pricing, competitors, legal, honest market read
