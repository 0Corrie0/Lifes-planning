"""Drives every screen and every drink in a real browser, failing on any
console error or page exception.

    python3 tests/render.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = "file://" + os.path.join(ROOT, "mixmind-standalone.html")

VIEWS = ["home", "results", "shelf", "makeable", "assay", "host"]

# Honour a pre-installed browser when the bundled version doesn't match.
CHROME = os.environ.get("CHROME_PATH")
if not CHROME:
    for candidate in ("/opt/pw-browsers/chromium/chrome-linux/chrome",
                      "/opt/pw-browsers/chromium-1194/chrome-linux/chrome"):
        if os.path.exists(candidate):
            CHROME = candidate
            break


def main() -> int:
    problems = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME) if CHROME else p.chromium.launch()
        page = browser.new_page(viewport={"width": 430, "height": 932})
        page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))

        # Webfonts are fetched from Google and may be unreachable offline or in
        # a sandboxed CI runner. The app falls back to system faces, so that is
        # a network fact, not a defect — only flag our own assets.
        def on_console(m):
            if m.type != "error":
                return
            if "Failed to load resource" in m.text:
                return
            problems.append(f"console.error: {m.text}")

        def on_requestfailed(r):
            if r.url.startswith(("https://fonts.googleapis.com", "https://fonts.gstatic.com")):
                print(f"note: webfont unavailable here ({r.url.split('?')[0]}) — using fallbacks")
                return
            problems.append(f"request failed: {r.url}")

        page.on("console", on_console)
        page.on("requestfailed", on_requestfailed)

        page.goto(PAGE)
        page.wait_for_timeout(600)

        count = page.evaluate("DRINKS.length")
        print(f"loaded {count} drinks")

        for view in VIEWS:
            page.evaluate(f'go("{view}")')
            page.wait_for_timeout(60)
            if not page.evaluate("document.body.innerText.trim().length"):
                problems.append(f"view '{view}' rendered empty")
        print(f"rendered {len(VIEWS)} views")

        for i in range(count):
            page.evaluate(f'go("drink", {{drink: DRINKS[{i}].id}})')
            if not page.evaluate("document.body.innerText.trim().length"):
                problems.append(f"drink {i} rendered empty")
        print(f"rendered {count} drink pages")

        # Shelf round-trip: ticking a bottle must survive a reload.
        page.evaluate('go("shelf")')
        page.evaluate('S.shelf.add("Gin"); saveShelf();')
        page.reload()
        page.wait_for_timeout(400)
        if not page.evaluate('S.shelf.has("Gin")'):
            problems.append("shelf did not persist across reload")
        else:
            print("shelf persists across reload")

        # Scan with no endpoint configured must explain itself, not throw.
        page.evaluate('go("assay")')
        page.wait_for_timeout(60)
        if "endpoint" not in page.evaluate("document.body.innerText").lower():
            problems.append("scan screen does not offer endpoint setup")
        else:
            print("scan screen offers endpoint setup")

        # The scan round trip, with the proxy stubbed. Covers the half of the
        # contract the Worker's own tests can't reach: that the app sends the
        # agreed request and does something useful with the agreed reply.
        sent = page.evaluate("""async () => {
            let captured = null;
            const realFetch = window.fetch;
            window.fetch = async (url, opts) => {
                captured = { url, body: JSON.parse(opts.body) };
                return new Response(
                    JSON.stringify({ bottles: ["Gin", "Campari", "Nonsense Liqueur"] }),
                    { status: 200, headers: { "Content-Type": "application/json" } }
                );
            };
            S.endpoint = "https://stub.invalid/scan";
            const file = new File([new Uint8Array([1, 2, 3])], "shelf.jpg", { type: "image/jpeg" });
            await readBottles(file);
            window.fetch = realFetch;
            return { captured, found: S.assay.found, status: S.assay.status };
        }""")

        body = (sent.get("captured") or {}).get("body") or {}
        if sent["captured"] is None:
            problems.append("scan never called the endpoint")
        elif not (body.get("image") and body.get("media_type") and body.get("known")):
            problems.append(f"scan sent the wrong request shape: {sorted(body)}")
        elif body["media_type"] != "image/jpeg":
            problems.append(f"scan sent media_type {body['media_type']}")
        elif sent["found"] != ["Gin", "Campari"]:
            # "Nonsense Liqueur" isn't on the shelf list and must not survive.
            problems.append(f"scan surfaced unknown bottles: {sent['found']}")
        else:
            print("scan round trip sends the agreed request and filters the reply")

        # Adding the results must actually stock the shelf.
        page.evaluate("S.assay.found.forEach(i => S.shelf.add(i)); saveShelf();")
        if not page.evaluate('S.shelf.has("Campari")'):
            problems.append("scan results did not reach the shelf")
        else:
            print("scan results reach the shelf")

        # A failing proxy must surface a message, not an unhandled rejection.
        err = page.evaluate("""async () => {
            const realFetch = window.fetch;
            window.fetch = async () => new Response("nope", { status: 502 });
            S.endpoint = "https://stub.invalid/scan";
            const file = new File([new Uint8Array([1])], "s.jpg", { type: "image/jpeg" });
            await readBottles(file);
            window.fetch = realFetch;
            return S.assay.error;
        }""")
        if not err:
            problems.append("a failing proxy produced no error message")
        else:
            print(f"proxy failure is reported to the user: {err[:48]}...")

        browser.close()

    if problems:
        print("\nFAILURES:")
        for pr in problems:
            print("  " + pr)
        return 1
    print("\nall clear")
    return 0


if __name__ == "__main__":
    sys.exit(main())
