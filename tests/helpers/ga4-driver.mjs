// Drives a ga4 module (scripts/ga4.mjs or its port, path in argv[2]) the way the
// analytics scripts do, for script-parity.spec.ts: the filter it builds, the
// client it makes from env and .env.local, and the requests it sends.
import path from "node:path";
import { pathToFileURL } from "node:url";

const mod = await import(pathToFileURL(path.resolve(process.argv[2])).href);
console.log(JSON.stringify(mod.blogPaths("landingPage")));
const ga = mod.ga4();
for (const name of ["GA4_PROPERTY_ID", "OTHER_KEY", "SPACED", "WITH_EQUALS", "lower", "EMPTY"]) {
  console.log(`${name}=${process.env[name]}`);
}
const report = await ga.run({
  dateRanges: [{ startDate: "7daysAgo", endDate: "today" }],
  dimensions: [{ name: "pagePath" }],
  metrics: [{ name: "sessions" }],
});
console.log(JSON.stringify(report));
console.log(JSON.stringify(await ga.run({ dimensions: [{ name: "pagePath" }], limit: 5 })));
