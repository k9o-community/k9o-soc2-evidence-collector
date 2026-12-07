# SOC 2 Evidence Collector

SOC 2 Evidence Collector records a test run for each SOC 2 control when an operator asks, scores each control by how many days in a rolling period have a recorded run, and counts the evidence events behind each control from two labelled sources: the project's own audit log and events your application reports. It tracks gaps and returns CSV evidence packages. It calls no outside host, holds no credential and runs nothing on a schedule.

## Contents

1. [Quick start](#1-quick-start)
2. [What it does and does not do](#2-what-it-does-and-does-not-do)
3. [Requirements](#3-requirements)
4. [Install and configure](#4-install-and-configure)
5. [Troubleshooting](#5-troubleshooting)
6. [What it stores and where it sends data](#6-what-it-stores-and-where-it-sends-data)
7. [Limits](#7-limits)
8. [Placeholders](#8-placeholders)
9. [Where to go next](#9-where-to-go-next)

## 1. Quick start

1. Install the extension in your project and enable it ([section 4](#4-install-and-configure)). Every setting has a default, so none is required.
2. Use an operator token with the role `PROJECT_ADMIN` ([section 3](#3-requirements)).
3. Install the client: `npm install @k9o/core`.

Record an evidence run for one control and print its coverage and event counts.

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

The answer is `200` with `run.results` (one entry per control: `control_id`, `effectiveness_pct`, event counts and `evidence_status`), `gaps`, `remediated` and `platform_sync`. A first run scores a control `1` day over the period, about 1.11% with the default 90 days, because coverage builds up one day at a time. A route answers `409 EXTENSION_NOT_ENABLED` until the extension is enabled in the project.

The [usage guide](usage-guide.md) syncs the audit log, reports events, works the gaps and generates a package. More files are in [snippets/](snippets/).

## 2. What it does and does not do

It does:

- Record one run per control in scope when you call `POST /evidence/run` or press **Run evidence collection** in the Console. A control's score is collection coverage: days with a recorded run divided by days in the period, as a percentage. A run counts for the day it is recorded.
- Show beside each score the number of platform events, the number of reported events, the days that have an event, and an evidence status. Event counts never change the score.
- Read the project audit log into a `platform` source (`POST /audit/sync`), storing only the events that map to a control. Store events your application posts (`POST /evidence/events`) as `reported`: tenant-asserted, never described as verified.
- Track a gap for each control below the threshold, assign an owner and a target date, and mark a gap remediated when a later run reaches the threshold.
- Return a Type I or Type II package as CSV, with a narrative that states what the numbers are.

It does not:

- Judge whether a control operated effectively. A score shows how consistently a run was recorded; an event count shows that events exist.
- Run or score controls outside the automatic set. Only CC6.1, CC6.2, CC6.3, CC7.1, CC7.2, CC8.1 and C1.1 are scored. CC1.1, CC2.1, CC9.2, A1.1, PI1.1 and P1.1 are in the catalogue, are never run, and can only carry reported events.
- Run on a schedule or send a notification. Call the sync and the run from your own scheduler or from the Console.
- Keep a package. The CSV binder and the events CSV are in the response; save them. A package row (id, type, checksum, control count) is stored.
- Sign anything. The package checksum is a SHA-256 over its own CSV, computed by this extension. With a compliance-export token the response also returns the platform-signed bundle; it is not kept, and only its digest, size and signer are stored beside the package row.

## 3. Requirements

- An operator token with `PROJECT_ADMIN` for every route.
- For the `platform` source: read access to the project audit log, which only first-party extensions hold. Without it `POST /audit/sync` answers `403 SOC2_EVIDENCE_COLLECTOR_PLATFORM_READ_DENIED`.
- For the platform-signed bundle: a compliance-export token passed as `delegateToken`.
- `@k9o/core`, the client the Quick start example imports.

## 4. Install and configure

Enabling the extension validates and saves the settings. Change them on the Console **Settings** page or with `POST /settings`; every setting has a default, so none is required.

| Setting | Default | Effect |
|---|---|---|
| `tsc_scope` | `security` | Trust Services categories to run: `security`, `availability`, `confidentiality`, `processing-integrity`, `privacy`. |
| `operating_effectiveness_period_days` | `90` | The rolling period a score covers. |
| `evidence_threshold_pct` | `85` | A control scoring below it is a gap. |
| `max_runs_per_day`, `max_packages_per_day` | `10`, `5` | Runs and packages a UTC day. |

All five settings are in the [API reference](api-reference.md#5-settings).

Routes are served at `<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api<path>`, all for `PROJECT_ADMIN`: `GET`, `POST /settings`; `POST /evidence/run`; `POST /evidence/events`; `POST`, `GET /audit/sync`; `POST /packages/generate`; `GET /gaps`; `POST /gaps/assign`. Every route is mounted at `/api` followed by its path. See the [API reference](api-reference.md).

## 5. Troubleshooting

| You see | Cause | Fix |
|---|---|---|
| `403 ..._PLATFORM_READ_DENIED` | The extension has no read access to the project audit log. | The read is granted to first-party installs only. |
| Sync `last_status` `rate_limited` or `partial` | The platform's audit read limit, or more pages than one call reads. | Call `POST /audit/sync` again; it resumes. |
| `400 INVALID_EVENTS` | An event is invalid, so the batch is refused whole. | Read the problems in `message`; fix them. |
| `429 ..._MAX_RUNS_EXCEEDED` | The daily run or package ceiling is reached. | Wait for 00:00 UTC or raise the setting. |
| `409 EXTENSION_NOT_ENABLED` | The extension is not enabled in the project. | Enable it in the project. |
| A control stays a gap | Coverage grows one day per day with a run. | Run it on every day of the period. |

## 6. What it stores and where it sends data

**Stores**, in seven tables of your project: runs, evidence events of both sources (identifiers, action names, times, outcome, and for reported events up to 500 characters of text), where the sync stopped, gaps, package rows, the digest, size and signer of platform-signed bundles, and the settings. Daily counters and the ingest rate limit are kept in memory.

**Sends**: nothing outside the project. It calls no vendor API hostname. It reads the project audit log, and with a compliance-export token fetches the platform-signed bundle and returns it to you.

## 7. Limits

| Limit | Value |
|---|---|
| Evidence runs a UTC day | 10 (`max_runs_per_day`) |
| Packages a UTC day | 5 (`max_packages_per_day`) |
| Reported events per request; body | 100; 64 KiB |
| Ingest rate | burst of 10 requests, then 1 a second; 20,000 events a UTC day |
| A reported event's `occurred_at` | at most 5 minutes ahead, not older than 400 days |
| Audit log pages per sync call | 30 pages of 200 events; the first sync reads 399 days back |
| Event rows listed per control in a package | 200 |

## 8. Placeholders

| Placeholder | Meaning | Where to find it |
|---|---|---|
| `<gateway-url>`, `<project-slug>` | The project's gateway URL and slug. | Given by the platform for your project. |
| `<org-slug>` | The slug of your organization. | The Console, in the project settings. |
| `K9O_API_KEY` | The environment variable that holds your project API key. | Created by a project administrator in the Console. |
| `<operator-token>` | An operator token with the role `PROJECT_ADMIN`. | Issued to the operator by your project. |
| `<gap-id>` | The id of a gap, such as `gap_cc6_1`. | The `gap_id` that `GET /gaps` returns. |
| `<owner>` | The person or team that owns a gap. | Your own records. |
| `<event-id>` | A unique id for a reported event. | You choose it; see the event fields in the [API reference](api-reference.md#2-routes). |
| `<actor-ref>`, `<description>` | Short text for a reported event. | You write them; no credential. |
| `<timestamp>` | An ISO 8601 time with an offset, when the event happened. | Your application. |

## 9. Where to go next

- [Usage guide](usage-guide.md): configure, run, sync the audit log, report events, work gaps, generate a package.
- [API reference](api-reference.md): every route, table, setting and error.
- [Snippets](snippets/): the code files the pages quote.
