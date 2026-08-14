// Data integrity checks for data.js. Run with: node tests/check-data.js
const d = require("../data.js");

let failed = 0;
const fail = (msg) => { console.error("FAIL  " + msg); failed++; };
const pass = (msg) => console.log("ok    " + msg);

// 1. Every drink resolves to real shelf entries, or matching silently breaks.
const shelf = new Set(d.SHELF_GROUPS.flatMap(g => g.items));
const unresolved = new Set();
d.DRINKS.forEach(x => x.ingredients.forEach(i => {
  const k = d.shelfKey(i[0]);
  if (!shelf.has(k) && !d.ASSUMED.has(k)) unresolved.add(i[0]);
}));
unresolved.size
  ? fail(`ingredients missing from the shelf: ${[...unresolved].join(", ")}`)
  : pass(`all ingredients across ${d.DRINKS.length} drinks resolve`);

// 2. ids are slugified names, so duplicate names collide into one drink.
const seen = new Map();
d.DRINKS.forEach(x => {
  const slug = x.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  seen.set(slug, (seen.get(slug) || 0) + 1);
});
const dupes = [...seen].filter(([, n]) => n > 1).map(([s]) => s);
dupes.length ? fail(`duplicate slugs: ${dupes.join(", ")}`) : pass("no duplicate drink ids");

// 3. Required fields, and enums the filter UI depends on.
const BASES = new Set(d.BASES.map(b => b.k ?? b.key ?? b.id ?? b));
const FAMILIES = new Set(d.FAMILIES.map(f => f.k ?? f.key ?? f.id ?? f));
const ERAS = new Set(d.ERAS.map(e => e.k ?? e.key ?? e.id ?? e));
const PROFILES = new Set(d.PROFILES.map(p => p.k ?? p.key ?? p.id ?? p));

const problems = [];
d.DRINKS.forEach(x => {
  for (const f of ["base", "family", "era", "effort", "profile", "glass", "ingredients", "method"]) {
    if (x[f] === undefined || x[f] === null) problems.push(`${x.name}: missing ${f}`);
  }
  if (!Array.isArray(x.ingredients) || !x.ingredients.length) problems.push(`${x.name}: no ingredients`);
  if (!Array.isArray(x.method) || !x.method.length) problems.push(`${x.name}: no method`);
  if (![1, 2, 3].includes(x.effort)) problems.push(`${x.name}: effort ${x.effort} not 1-3`);
  (x.base || []).forEach(b => { if (BASES.size && !BASES.has(b)) problems.push(`${x.name}: unknown base "${b}"`); });
  (x.profile || []).forEach(p => { if (PROFILES.size && !PROFILES.has(p)) problems.push(`${x.name}: unknown profile "${p}"`); });
  if (FAMILIES.size && !FAMILIES.has(x.family)) problems.push(`${x.name}: unknown family "${x.family}"`);
  if (ERAS.size && !ERAS.has(x.era)) problems.push(`${x.name}: unknown era "${x.era}"`);
});
problems.length
  ? problems.forEach(fail)
  : pass("every drink has the required fields and valid enums");

process.exit(failed ? 1 : 0);
