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
2. Run it locally, before shipping the code, so no event is lost:

   ```bash
   flox activate -- rake ga4_dimensions
   ```

   The key and property ID come from `.env.local` (gitignored). Never print that file or put the
   key in chat.
3. Ship the code (`ship` skill).
4. Tell the user which were created (`+`), which failed (`!`), and the slot count (`N of 50`).

Running it again is safe: registered names are skipped (`=`).

Only on a machine without the key, use the workflow after shipping:
`gh workflow run ga4-dimensions.yml --ref main`. It registers the list as it stands on `main`.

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

- "Set GA4_SERVICE_ACCOUNT_JSON and GA4_PROPERTY_ID": `.env.local` is missing or incomplete.
- `PERMISSION_DENIED` or "does not have permission": the service account needs the **Editor** role
  on the GA4 property (Admin, Property access management).
- "has not been used in project" or "is disabled": enable the Google Analytics Admin API in the
  service account's Google Cloud project.
