# Setting up the shelf scan

This makes the photo-scanning feature work. Nothing else in the app needs it —
MixMind is fully usable with the shelf ticked by hand.

**Do this after the app is hosted**, so you know the address to lock the proxy to.

Roughly five minutes.

---

## Why there is a proxy at all

Reading a photo of your shelf means calling an AI model, and that call needs an
API key. **An API key is a payment method.** Anything shipped to a browser can
be read by anyone who opens developer tools, so a key in `index.html` is a key
you have published.

So the key lives in a Cloudflare Worker instead: a small program on Cloudflare's
network. The app sends it a photo; it adds the key, calls the model, and sends
back a list of bottles. The key never leaves Cloudflare.

The Worker is written for you in `worker/`. You are running it, not writing it.

---

## What you need

- A Cloudflare account (free) — `dash.cloudflare.com/sign-up`
- An Anthropic API key — `console.anthropic.com` → **API Keys** → **Create Key**.
  Copy it immediately; it is shown once. It starts `sk-ant-`.
- Node.js installed (`node --version` should print something)

---

## 1. Point it at your app

Open `worker/wrangler.toml` and set `ALLOWED_ORIGIN` to wherever MixMind is
hosted:

```toml
ALLOWED_ORIGIN = "https://0corrie0.github.io"
```

Origin means scheme and domain only — no path, no trailing slash. This is what
stops other websites from calling your Worker and spending your credit. Several
are fine, separated by commas.

---

## 2. Deploy it

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

`wrangler login` opens a browser once. `secret put` prompts for the key and
stores it encrypted at Cloudflare — this is the only place it goes.

The last command prints your address:

```
https://mixmind-assay.your-name.workers.dev
```

Copy it.

---

## 3. Tell the app

Open MixMind → **Scan your shelf** → paste the address into **Reader endpoint**
→ **Save endpoint**.

It is stored on that device only, so do it once per phone. Take a photo of your
bottles and you should get a list back.

---

## When it doesn't work

| What you see | What it means |
|---|---|
| "No reader is connected yet" | The endpoint field is empty. Step 3. |
| "The reader returned 403" | `ALLOWED_ORIGIN` doesn't match where the app is served from. Check for a trailing slash or `http` vs `https`. |
| "The reader is not configured correctly" | The key is missing or rejected. Re-run `wrangler secret put ANTHROPIC_API_KEY`. |
| "The reader is busy" | Rate limited. Wait a moment. |
| "Nothing recognisable in that photo" | It worked — it just couldn't read the labels. Get them facing the camera in decent light. |

To watch requests live while you debug:

```bash
cd worker && npx wrangler tail
```

---

## What it costs

One scan is one photo plus a short prompt — a fraction of a cent. Cloudflare's
free tier covers 100,000 Worker requests a day, which is more scans than any
bar will ever do.

Set a spend cap at `console.anthropic.com` → **Billing** if you want a hard
ceiling.

---

## Rotating the key

If the key is ever exposed, revoke it at `console.anthropic.com` and:

```bash
cd worker && npx wrangler secret put ANTHROPIC_API_KEY && npx wrangler deploy
```

Nothing in the app changes — the address stays the same.
