# Putting MixMind online

Ten minutes. At the end you get a web address, and phones offer to install the
app to the home screen.

You need this for the install button and for the camera scan. Opening
`mixmind-standalone.html` from your desktop works fine for everything else.

---

## Why hosting changes anything

Browsers only offer "Add to Home Screen" for pages served over `https://`. A
file opened from your desktop can't be installed, can't register a service
worker, and so can't work offline. That is a browser rule, not a MixMind one.

---

## 1. Get the files onto GitHub

If the repository already exists, push to `main` and skip to step 2.

Otherwise: **github.com** → **New repository** → name it `mixmind` → **Public**
→ **Create**. Then, in the folder containing `index.html`:

```bash
git init
git add .
git commit -m "MixMind"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/mixmind.git
git push -u origin main
```

---

## 2. Turn on Pages

**Settings** → **Pages** (left sidebar) → under **Source** choose
**GitHub Actions**.

That is the whole configuration. `.github/workflows/pages.yml` is already in
the repository; it stages the six files the app needs and publishes them on
every push to `main`.

---

## 3. Wait for the first build

**Actions** tab → the run at the top. Green tick means done, roughly a minute.

Your address is:

```
https://YOUR-NAME.github.io/mixmind/
```

Open it on your phone. In Safari: **Share** → **Add to Home Screen**. In
Chrome: the **⋮** menu → **Install app**. It then opens full-screen with no
browser chrome, and works with no signal.

---

## 4. Every change after this

```bash
git add .
git commit -m "what changed"
git push
```

The site rebuilds itself. Installed copies pick up the change on next open —
the service worker fetches fresh HTML and data first, falling back to the cache
only when there is no network.

---

## If it doesn't work

| What you see | Fix |
|---|---|
| 404 at the address | The first Actions run hasn't finished, or Pages source isn't set to **GitHub Actions**. |
| Page loads unstyled | Nothing to fix — the webfonts are still loading, or the network blocks Google Fonts. |
| No install prompt | Must be `https://`, and on iOS must be Safari. Chrome on iOS cannot install web apps. |
| Old version after a push | Check the Actions run went green. Then fully close the installed app and reopen. |

---

## Next

The camera scan needs one more piece — a small proxy that holds the API key.
See `SCAN-SETUP-CLOUDFLARE.md`. Everything else works now.
