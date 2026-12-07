# SOC 2 Evidence Collector usage guide

Tasks, in the order you do them. The calls are in the [API reference](api-reference.md); the placeholders are in the [README](README.md#8-placeholders). Each snippet calls the extension through its handle, `k9o.extensions.get("soc2-evidence-collector")` on the `@k9o/core` client, and needs a caller with the `PROJECT_ADMIN` role. Each operation in `openapi.yaml` declares its handle method as `x-k9o-method`, a `<group>.<verb>` name, for example `evidence.run` is called as `soc2.evidence.run(input)`. The input object holds the query parameters under `query` and the body fields under `body`, and no other key; the result holds the fields of its `200` answer. A handle method sends one request to the extension's declared route, with the caller's credential, and the gateway admits operator sessions only.

| Placeholder | Meaning |
|---|---|
| `<event-id>` | Your id for one event: 1 to 128 characters, starting with a letter or digit, then letters, digits and `. _ : @ / -`. The same id is the same event. |
| `<actor-ref>` | An opaque reference to the person, same characters. Not a name or an email. |
| `<description>` | Up to 500 characters of text. No credentials. |
| `<occurred-at-iso-8601>` | An ISO 8601 time such as `2026-05-01T09:30:00Z`. |
| `<gap-id>` | A `gap_id` from `GET /gaps`, such as `gap_cc6_1`. |
| `<owner>` | The remediation owner, free text. |

## Contents

1. [Choose the scope and record a run](#1-choose-the-scope-and-record-a-run)
2. [Read the project audit log](#2-read-the-project-audit-log)
3. [Report events from your application](#3-report-events-from-your-application)
4. [Work the gaps](#4-work-the-gaps)
5. [Generate an evidence package](#5-generate-an-evidence-package)

## 1. Choose the scope and record a run

**Goal**: set which Trust Services categories to cover, then record a run.

**Before you start**: the extension is enabled.

1. Send `POST /settings` with the settings you want. The body replaces the settings: one you leave out returns to its default, and an unknown name is refused.

`snippets/illustrative/update-settings.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Replace the settings. A setting not in the body returns to its default.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const settings = await soc2.settings.save({
    body: {
      tsc_scope: ["security", "confidentiality"],
      operating_effectiveness_period_days: 90,
      evidence_threshold_pct: 85,
      max_runs_per_day: 10,
      max_packages_per_day: 5,
    },
  });
  // The settings in force.
  console.log(settings);
} catch (error) {
  // INVALID_REQUEST_BODY: an unknown setting, or a value outside its range. The message names it.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/update-settings.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Replace the settings. A setting not in the body returns to its default.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/settings" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"tsc_scope": ["security", "confidentiality"], "operating_effectiveness_period_days": 90, "evidence_threshold_pct": 85, "max_runs_per_day": 10, "max_packages_per_day": 5}'
```

2. Send `POST /evidence/run` with `{}` for every scored control in scope, or `{ "control_id": "CC6.1" }` for one.

`snippets/illustrative/run-evidence.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Record an evidence run for one control and print its coverage and event counts.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const { run } = await soc2.evidence.run({ body: { control_id: "CC6.1" } });
  // effectiveness_pct is collection coverage: the share of days in the period with a recorded run.
  for (const r of run.results) {
    console.log(r.control_id, r.effectiveness_pct, r.platform_event_count, r.reported_event_count, r.evidence_status);
  }
} catch (error) {
  // SOC2_EVIDENCE_COLLECTOR_CONTROL_CONFIG_INVALID: an unknown control, or one outside the automatic run set.
  // SOC2_EVIDENCE_COLLECTOR_MAX_RUNS_EXCEEDED: the daily ceiling is reached; try again after 00:00 UTC.
  // SOC2_EVIDENCE_COLLECTOR_EVIDENCE_READ_FAILED: a read failed; nothing was stored; run it again.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/run-evidence.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Record an evidence run for one control.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/evidence/run" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"control_id": "CC6.1"}'
```

**Check**: `200` with `run.results`: for each control `effectiveness_pct` (coverage), `artifact_count` (runs recorded in the period), `platform_event_count`, `reported_event_count`, `event_days` and `evidence_status` (`platform_and_reported`, `platform_only`, `reported_only` or `no_events`). `gaps` lists the controls below the threshold.

**When it goes wrong**: `400 SOC2_EVIDENCE_COLLECTOR_CONTROL_CONFIG_INVALID` (the control is unknown, or is not in the automatic run set); `429 SOC2_EVIDENCE_COLLECTOR_MAX_RUNS_EXCEEDED` (the daily ceiling; one call uses one run however many controls it covers); `503 SOC2_EVIDENCE_COLLECTOR_EVIDENCE_READ_FAILED` (nothing is stored; run it again).

**Next**: task 2.

## 2. Read the project audit log

**Goal**: copy the audit events that evidence your controls into the platform source.

**Before you start**: the extension has read access to the project audit log (first-party extensions only).

1. Send `POST /audit/sync`. The first call reads 399 days back, 30 pages of 200 events a call; a `partial` or `rate_limited` call continues on the next.

`snippets/illustrative/sync-platform-audit.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Read the project audit log into the platform event source now.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const sync = await soc2.sync.run({});
  console.log(sync);
} catch (error) {
  // A refused read, for example a rate limit or a denied read of the project audit log, rejects; the saved position is kept.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/sync-platform-audit.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read the project audit log into the platform event source now.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/audit/sync" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json"
```

2. Send `GET /audit/sync` to see where it stands.

`snippets/illustrative/get-sync-status.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Read where the platform audit-log sync stands.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const status = await soc2.sync.status({});
  // last_status is never, complete, partial, rate_limited, denied or failed. resumable is true when the next sync continues one.
  console.log(status.last_status, status.synced_through, status.events_scanned, status.events_stored, status.resumable);
} catch (error) {
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/get-sync-status.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read where the platform audit-log sync stands.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/audit/sync" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json"
```

**Check**: the sync answers `complete: true` and `last_status` `complete`, with `synced_through` the end of the window read. Only events whose action maps to a control are stored (the actions are in the [API reference](api-reference.md#3-tables)); the rest are counted in `events_scanned`. A control's counts include platform events only after a sync.

**When it goes wrong**: `403 SOC2_EVIDENCE_COLLECTOR_PLATFORM_READ_DENIED` (no read access); `503 SOC2_EVIDENCE_COLLECTOR_EVIDENCE_READ_FAILED` (the read failed; events already read are kept and the next call resumes). `rate_limited` is not an error status: call again.

**Next**: task 3.

## 3. Report events from your application

**Goal**: add evidence the project audit log cannot hold, such as an access review or a training, labelled as yours.

**Before you start**: the events carry identifiers and short text only. A credential-shaped field name or value is refused.

1. Send `POST /evidence/events` with up to 100 events. Each needs `event_id`, `control_id` (one of the 13 catalogue controls), `event_type` and `occurred_at`; `outcome` (`success`, `failure` or `denied`), `actor_ref`, `resource_type`, `resource_ref` and `description` are optional.

`snippets/illustrative/report-evidence-events.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Report evidence events from your application. Identifiers and short text only, never a credential.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const result = await soc2.events.ingest({
    body: {
      events: [
        {
          event_id: "<event-id>",
          control_id: "CC6.3",
          event_type: "access.review.completed",
          occurred_at: new Date().toISOString(),
          outcome: "success",
          actor_ref: "<actor-ref>",
          description: "<description>",
        },
      ],
    },
  });
  // The events are stored as reported: tenant-asserted, not verified by the platform.
  console.log(result.stored, result.duplicates, result.source);
} catch (error) {
  // INVALID_EVENTS: the message lists up to 50 problems (event index, field, code); nothing was stored.
  // BATCH_TOO_LARGE or BODY_TOO_LARGE: split the batch. INGEST_RATE_LIMITED or INGEST_DAILY_CEILING: wait.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/report-evidence-events.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Report evidence events from your application. Identifiers and short text only, never a credential.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/evidence/events" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"events": [{"event_id": "<event-id>", "control_id": "CC6.3", "event_type": "access.review.completed", "occurred_at": "<timestamp>", "outcome": "success", "actor_ref": "<actor-ref>", "description": "<description>"}]}'
```

**Check**: `200` with `stored`, `duplicates` and `source` `reported`. A repeated `event_id` keeps the first record. The events count under `reported_event_count` from the next run.

**When it goes wrong**: `400 INVALID_EVENTS` (the message lists up to 50 problems with the event index, the field and a code, never a value; nothing is stored); `413 BATCH_TOO_LARGE` or `BODY_TOO_LARGE`; `429 INGEST_RATE_LIMITED` or `INGEST_DAILY_CEILING`.

**Next**: task 4.

## 4. Work the gaps

**Goal**: give each control below the threshold an owner and a date.

1. Send `GET /gaps`. It lists gaps that are not remediated and are below `threshold_pct` (default `evidence_threshold_pct`).

`snippets/illustrative/list-gaps.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// List the controls below the evidence threshold.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const { gaps } = await soc2.gaps.list({});
  for (const gap of gaps) console.log(gap.gap_id, gap.control_id, gap.current_pct, gap.threshold_pct, gap.status, gap.owner);
} catch (error) {
  // INVALID_QUERY: threshold_pct is not a number.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/list-gaps.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# List the controls below the evidence threshold.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/gaps" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json"
```

2. Send `POST /gaps/assign` with `gap_id`, `owner` and `target_date` (`YYYY-MM-DD`).

`snippets/illustrative/assign-gap.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Assign an owner and a target date to a gap.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const result = await soc2.gaps.assign({ body: { gap_id: "<gap-id>", owner: "<owner>", target_date: "2027-03-31" } });
  console.log(result.assigned, result.gap_id);
} catch (error) {
  // SOC2_EVIDENCE_COLLECTOR_CONTROL_CONFIG_INVALID: target_date is not YYYY-MM-DD. INVALID_REQUEST_BODY: a field is missing.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/assign-gap.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Assign an owner and a target date to a gap.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/gaps/assign" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"gap_id": "<gap-id>", "owner": "<owner>", "target_date": "2027-03-31"}'
```

**Check**: the assignment answers `{ "assigned": true, "gap_id": "<gap-id>" }` and the gap shows `status` `assigned`. A later run that brings the control to the threshold sets it `remediated`; a run that leaves it below keeps `assigned`.

**When it goes wrong**: `400 SOC2_EVIDENCE_COLLECTOR_CONTROL_CONFIG_INVALID` (`target_date` is not `YYYY-MM-DD`); `400 INVALID_REQUEST_BODY` (a field missing). The call does not check that `gap_id` exists.

**Next**: task 5.

## 5. Generate an evidence package

**Goal**: produce CSV files for an assessor.

**Before you start**: runs are recorded for the period, and the sync and reported events are in place if you want them in the package.

1. Send `POST /packages/generate` with `type` `type-i` (the latest recorded run per control) or `type-ii` (coverage over `period_days`, at least 30; default `operating_effectiveness_period_days`). Add `delegateToken`, a compliance-export token, to also get the platform-signed bundle back; save it, only its digest, size and signer are stored.

`snippets/illustrative/generate-package.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
// Generate a Type II evidence package over 90 days. The binder is returned and not stored, so save it from this result.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const pack = await soc2.packages.generate({ body: { type: "type-ii", period_days: 90 } });
  // csv is the binder, events_csv lists the events labelled by source, narrative says what the numbers are.
  // sha256_hash covers csv and events_csv: a local check, not a platform signature.
  console.log(pack.package_id, pack.sha256_hash, pack.event_rows, pack.platform_bundle_sealed);
} catch (error) {
  // SOC2_EVIDENCE_COLLECTOR_PERIOD_TOO_SHORT: period_days is below 30.
  // SOC2_EVIDENCE_COLLECTOR_MAX_RUNS_EXCEEDED: the daily package ceiling is reached.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
```

The same call with `curl`:

`snippets/illustrative/generate-package.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Generate a Type II evidence package over 90 days. The binder is returned and not stored, so save it from this result.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/packages/generate" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"type": "type-ii", "period_days": 90}'
```

**Check**: `200` with `csv` (one row per control), `events_csv` (the events, each labelled by source), `narrative`, `sha256_hash`, `event_rows`, `platform_bundle_sealed` and, when that is `true`, `platform_bundle`. Save `csv`, `events_csv` and `platform_bundle` now: they are not stored. The hash was computed by this extension over both files; it shows they were not edited after, and is not a platform signature.

**When it goes wrong**: `400 SOC2_EVIDENCE_COLLECTOR_PERIOD_TOO_SHORT` (`period_days` below 30); `429 SOC2_EVIDENCE_COLLECTOR_MAX_RUNS_EXCEEDED` (the daily package ceiling); `500 SOC2_EVIDENCE_COLLECTOR_PACKAGE_GENERATION_FAILED` (serialisation failed, or the platform bundle could not be fetched; no package row is stored, and the call still used one of the day's packages).

## More operations

| Operation | Route | Platform SDK | curl |
|---|---|---|---|
| `settings.get` | `GET /settings` | [SDK](snippets/illustrative/settings-get.ts) | see above |
