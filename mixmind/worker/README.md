# The scan proxy

Three commands and the camera button works. The API key lives in Cloudflare's
secret store and is never sent to the browser.

## Deploy

```bash
cd worker
npm install
npx wrangler login              # opens a browser once
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

`wrangler deploy` prints the address, something like
`https://mixmind-assay.your-name.workers.dev`. Open MixMind → **Scan** → paste
it into **Reader endpoint** → **Save endpoint**. That is the whole setup.

Get the key from `console.anthropic.com` → **API Keys** → **Create Key**. It is
shown once and starts `sk-ant-`. **It is a payment method** — anyone who has it
can spend your money. It goes into `wrangler secret put` and nowhere else.
Never into a file in this repository.

## Before you deploy: lock down the origin

`wrangler.toml` has:

```toml
ALLOWED_ORIGIN = "https://0corrie0.github.io"
```

Change it to wherever MixMind is actually hosted. Without this, any website can
call your Worker and spend your credit. Several origins are fine — separate
them with commas. `*` allows everything; use it only while testing.

## The contract

`POST /` with:

```json
{ "image": "<base64, no data: prefix>", "media_type": "image/jpeg", "known": ["Gin", "Campari"] }
```

Returns:

```json
{ "bottles": ["Gin"] }
```

`bottles` is always a subset of `known` — the Worker filters the model's answer
against the list before returning it, so a hallucinated ingredient can never
reach the app.

## Costs

One scan is one image plus a short prompt — fractions of a cent. The Worker
itself is free well past any plausible personal use.

## Watching it work

```bash
npx wrangler tail
```

Streams live requests. Useful when the app says the reader returned an error
and you want to know which one.
