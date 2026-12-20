// Fake BetaAnalyticsDataClient. Logs the constructor options and every
// runReport request to $FAKE_GA4_LOG, and answers from $FAKE_GA4_SCENARIO:
//
//   responses: { "<dims>|<startDate>" or "<dims>": rows }   dims = dimension names joined by ","
//   reject:    { "<dims>": "error message" }                runReport rejects with it
//
// A row is a flat list of strings: the dimension values, then the metric values.
// A request that matches no response gets a report with no `rows` at all.
import fs from "node:fs";

const { FAKE_GA4_LOG, FAKE_GA4_SCENARIO } = process.env;
const log = (entry) => fs.appendFileSync(FAKE_GA4_LOG, JSON.stringify(entry) + "\n");
const scenario = () => JSON.parse(fs.readFileSync(FAKE_GA4_SCENARIO, "utf8"));

export class BetaAnalyticsDataClient {
  constructor(options) {
    log({ client: options });
  }

  async runReport(request) {
    log({ runReport: request });
    const { responses = {}, reject = {} } = scenario();
    const dims = (request.dimensions ?? []).map((d) => d.name).join(",");
    if (reject[dims]) throw new Error(reject[dims]);
    const rows = responses[`${dims}|${request.dateRanges?.[0]?.startDate}`] ?? responses[dims];
    const n = request.dimensions?.length ?? 0;
    const report =
      rows === undefined
        ? {}
        : {
            rows: rows.map((r) => ({
              dimensionValues: r.slice(0, n).map((value) => ({ value })),
              metricValues: r.slice(n).map((value) => ({ value })),
            })),
          };
    return [report, request, {}];
  }
}
