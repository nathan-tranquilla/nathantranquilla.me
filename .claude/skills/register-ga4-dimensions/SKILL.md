---
name: register-ga4-dimensions
description: Register the site's GA4 event parameters as custom dimensions. TRIGGER WHEN code starts sending a new GA4 event parameter (gtag, `send`, `trackShare`, LeadFacts), tests/unit/ga4-dimensions.spec.ts fails on the checked-in list, a GA4 report logs INVALID_ARGUMENT or "unavailable" for a `customEvent:<name>`, or the user asks to register a dimension.
---

# Register GA4 custom dimensions

GA4 only reports an event parameter once it is registered as a custom dimension
(`customEvent:<name>`), and it never backfills. So a new parameter is registered as part of shipping
the code that sends it. Events themselves need no registration.

## Do it

1. Add the parameter to `sent` in `src/scripts/Ga4Dimensions.res`. The spec fails until the list
   matches what the code sends. If a new file sends events, extend the spec's scan to cover it.
2. Ship it (`ship` skill). The workflow registers the list as it stands on `main`.
3. Run the workflow and read its log:

   ```bash
   gh workflow run ga4-dimensions.yml --ref main
   gh run list --workflow ga4-dimensions.yml --limit 1   # check its time: it must be the new run
   gh run watch <id> --exit-status
   gh run view <id> --log | grep -E ' [=+!] |Event dimensions|Admin API'
   ```

4. Tell the user which were created (`+`), which failed (`!`), and the slot count (`N of 50`).

Running it again is safe: registered names are skipped (`=`).

## Rules

- Event scope only, display name equal to the parameter name. User-scoped dimensions and custom
  metrics are not handled; ask first.
- 50 event-scoped slots on the property. A run that would pass 50 registers nothing.
- One name shared by several events is one dimension.
- Never register a parameter that could hold personal data. What the consultation form may send is
  fixed in `src/components/ui/LeadFacts.res`.
- Removing a name from the list does not unregister it. Archive it by hand in GA4 (Admin, Custom
  definitions); its history stops being reportable.

## When it fails

- `PERMISSION_DENIED` or "does not have permission": the service account needs the **Editor** role
  on the GA4 property (Admin, Property access management).
- "has not been used in project" or "is disabled": enable the Google Analytics Admin API in the
  service account's Google Cloud project.
