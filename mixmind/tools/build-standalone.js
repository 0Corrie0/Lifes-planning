// Inlines data.js into index.html so the app opens from the filesystem with
// no server. Run after any change to index.html or data.js:
//   node tools/build-standalone.js
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

const data = read("data.js")
  .split("\n")
  .filter(l => !l.includes("module.exports") && !l.includes("typeof module"))
  .join("\n");

let html = read("index.html");

const tag = '<script src="data.js"></script>';
if (!html.includes(tag)) {
  console.error(`Could not find ${tag} in index.html — has the script tag changed?`);
  process.exit(1);
}

html = html
  .replace(tag, "<script>\n" + data + "\n</script>")
  // file:// has no service worker; registering one throws in the console.
  .replace(
    'if ("serviceWorker" in navigator) {',
    'if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {'
  );

const out = path.join(root, "mixmind-standalone.html");
fs.writeFileSync(out, html);
console.log(`wrote mixmind-standalone.html (${(html.length / 1024).toFixed(0)} KB)`);
