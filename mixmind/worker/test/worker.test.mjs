// Exercises the scan proxy without a network call or an API key.
// The Anthropic SDK is replaced with a stub, so these tests cover the parts
// that are ours: validation, CORS, filtering the model's answer against the
// known list, and how failures are reported back to the app.
//
//   cd worker && npm test

import { test, mock } from "node:test";
import assert from "node:assert/strict";

// What the stubbed model will return next, and what it was asked.
let nextResult = { content: [{ type: "text", text: '{"bottles":[]}' }] };
let nextError = null;
let lastRequest = null;

mock.module("@anthropic-ai/sdk", {
  defaultExport: class Anthropic {
    constructor(opts) {
      this.apiKey = opts.apiKey;
      this.messages = {
        create: async (req) => {
          lastRequest = req;
          if (nextError) throw nextError;
          return nextResult;
        },
      };
    }
  },
});

const { default: worker } = await import("../src/index.js");

const ENV = { ANTHROPIC_API_KEY: "sk-ant-test", ALLOWED_ORIGIN: "https://example.com" };
const KNOWN = ["Gin", "Campari", "Sweet vermouth", "Bourbon"];

const post = (body, env = ENV, origin = "https://example.com") =>
  worker.fetch(
    new Request("https://w.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env
  );

const goodBody = (over = {}) =>
  ({ image: "aGVsbG8=", media_type: "image/jpeg", known: KNOWN, ...over });

const modelReturns = (bottles) => {
  nextError = null;
  nextResult = { content: [{ type: "text", text: JSON.stringify({ bottles }) }] };
};

test("preflight is allowed from the configured origin", async () => {
  const res = await worker.fetch(
    new Request("https://w.dev/", { method: "OPTIONS", headers: { Origin: "https://example.com" } }),
    ENV
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "https://example.com");
  assert.equal(res.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");
});

test("an unlisted origin is not echoed back as allowed", async () => {
  modelReturns([]);
  const res = await post(goodBody(), ENV, "https://evil.example");
  assert.notEqual(res.headers.get("Access-Control-Allow-Origin"), "https://evil.example");
});

test("GET is refused", async () => {
  const res = await worker.fetch(new Request("https://w.dev/"), ENV);
  assert.equal(res.status, 405);
});

test("a missing key is reported without leaking why", async () => {
  const res = await post(goodBody(), { ALLOWED_ORIGIN: "*" });
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.match(body.error, /not configured/);
  assert.doesNotMatch(JSON.stringify(body), /sk-ant/);
});

test("malformed JSON, a missing image and a bad known list are all rejected", async () => {
  assert.equal((await post("{not json")).status, 400);
  assert.equal((await post(goodBody({ image: undefined }))).status, 400);
  assert.equal((await post(goodBody({ known: [] }))).status, 400);
  assert.equal((await post(goodBody({ known: "Gin" }))).status, 400);
});

test("an oversized photo is turned away before it costs anything", async () => {
  lastRequest = null;
  const res = await post(goodBody({ image: "A".repeat(9 * 1024 * 1024) }));
  assert.equal(res.status, 413);
  assert.equal(lastRequest, null, "must not call the model");
});

test("the happy path returns only what the model saw", async () => {
  modelReturns(["Gin", "Campari"]);
  const res = await post(goodBody());
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).bottles, ["Gin", "Campari"]);
});

test("bottles outside the known list are dropped", async () => {
  modelReturns(["Gin", "Absinthe", "Unicorn Tears"]);
  const res = await post(goodBody());
  assert.deepEqual((await res.json()).bottles, ["Gin"]);
});

test("duplicates are collapsed", async () => {
  modelReturns(["Gin", "Gin", "Campari"]);
  assert.deepEqual((await (await post(goodBody())).json()).bottles, ["Gin", "Campari"]);
});

test("an unreadable model reply is a clean error, not a crash", async () => {
  nextError = null;
  nextResult = { content: [{ type: "text", text: "sorry, I can't do that" }] };
  const res = await post(goodBody());
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /unreadable/);
});

test("a refusal returns an empty shelf rather than an error page", async () => {
  nextError = null;
  nextResult = { stop_reason: "refusal", content: [] };
  const res = await post(goodBody());
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).bottles, []);
});

test("rate limits and auth failures map to distinct messages", async () => {
  nextError = Object.assign(new Error("rate"), { status: 429 });
  assert.equal((await post(goodBody())).status, 429);

  nextError = Object.assign(new Error("auth"), { status: 401 });
  const res = await post(goodBody());
  assert.equal(res.status, 500);
  assert.match((await res.json()).error, /not configured correctly/);
});

test("the image and the known list actually reach the model", async () => {
  modelReturns([]);
  await post(goodBody({ media_type: "image/png" }));
  assert.equal(lastRequest.model, "claude-opus-5");
  const [img, txt] = lastRequest.messages[0].content;
  assert.equal(img.source.media_type, "image/png");
  assert.equal(img.source.data, "aGVsbG8=");
  assert.match(txt.text, /Sweet vermouth/);
});

test("an unexpected media type falls back to jpeg rather than failing", async () => {
  modelReturns([]);
  await post(goodBody({ media_type: "application/pdf" }));
  assert.equal(lastRequest.messages[0].content[0].source.media_type, "image/jpeg");
});
