// Fake google-auth-library for the GA4 Admin API. Logs the auth options and
// every request to $FAKE_GA4_LOG, and answers from $FAKE_GA4_SCENARIO:
//
//   dimensions: [{ parameterName, scope }]   what the property has registered
//   listError:  "message"                    listing rejects with it
//   createErrors: { "<name>": "message" }    creating that dimension rejects
import fs from "node:fs";

const { FAKE_GA4_LOG, FAKE_GA4_SCENARIO } = process.env;
const log = (entry) => fs.appendFileSync(FAKE_GA4_LOG, JSON.stringify(entry) + "\n");

export class GoogleAuth {
  constructor(options) {
    log({ auth: options });
  }
  async getClient() {
    return {
      async request(req) {
        log({ request: req });
        const s = JSON.parse(fs.readFileSync(FAKE_GA4_SCENARIO, "utf8"));
        if ((req.method ?? "GET") === "GET") {
          if (s.listError) throw new Error(s.listError);
          // like the real API: no key at all when nothing is registered
          return { data: s.dimensions?.length ? { customDimensions: s.dimensions } : {} };
        }
        const error = s.createErrors?.[req.data.parameterName];
        if (error) throw new Error(error);
        return { data: req.data };
      },
    };
  }
}
