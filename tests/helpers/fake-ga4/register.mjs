// `node --import tests/helpers/fake-ga4/register.mjs script.mjs` swaps
// @google-analytics/data for fake-ga4/client.mjs, so the analytics scripts run
// offline against canned rows. Used by script-parity.spec.ts.
import { register } from "node:module";

register("./hooks.mjs", import.meta.url);
