# SOC 2 Evidence Collector API reference

Every route, table, setting and error of SOC 2 Evidence Collector. For orientation, see the [README](README.md).

URL of every route: `<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api<path>`. The platform mounts the routes at `/api` followed directly by the path listed in `openapi.yaml`. Every route takes `Authorization: Bearer <operator-token>` and the role `PROJECT_ADMIN`. A route answers `409 EXTENSION_NOT_ENABLED` until the extension is enabled in the project, and `405 METHOD_NOT_ALLOWED` for a method the path does not serve.

An error answer is `{ "error": { "code", "message" } }`.

## Contents

1. [Functions](#1-functions)
2. [Routes](#2-routes)
3. [Tables](#3-tables)
4. [Schedules](#4-schedules)
5. [Settings](#5-settings)
6. [Events the extension writes](#6-events-the-extension-writes)
7. [Errors](#7-errors)

## 1. Functions

One function, `host`, receives every route request. It also serves three lifecycle calls from the platform: `enable` and `configure` (apply the settings and save them) and `purge` (clears the install state and the saved settings; it deletes no other rows). Install state is held in memory: after a restart it is rebuilt from the saved settings, and the daily run, package and ingest counters start at zero.

## 2. Routes

### `GET /settings` and `POST /settings`

Handle methods: `settings.get` (`GET`) and `settings.save` (`POST`)

`GET` returns the settings in force. `POST` replaces the settings with the body: a setting not in the body returns to its default. Both answer the five resolved settings (section 5). The body is checked strictly: an unknown name, a value of the wrong type or a value outside its range is refused and nothing changes.

**Errors**: `400 INVALID_REQUEST_BODY` (the body is not a JSON object, or a setting is not valid; `message` names it).

**Example**: SDK form `snippets/illustrative/update-settings.ts`, then curl form `snippets/illustrative/update-settings.sh`.

### `POST /evidence/run`

Handle method: `evidence.run`

Records one run for each scored control in scope, or for one control. It reads the control's earlier runs and its events in the period, stores the run, then opens, updates or closes gaps.

| | |
|---|---|
| Called by | operator, the Console **Run evidence collection** button |
| Needs | `PROJECT_ADMIN` |
| Idempotent | no (each call records new runs and uses one of `max_runs_per_day`, counted before it starts) |
| Limits | `max_runs_per_day` a UTC day |

**Input**: an optional JSON object.

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `control_id` | string | no | every scored control in `tsc_scope` | One of `CC6.1`, `CC6.2`, `CC6.3`, `CC7.1`, `CC7.2`, `CC8.1`, `C1.1`. |

**Output** (`200`)

| Field | Type | Notes |
|---|---|---|
| `ok` | boolean | `true`. |
| `run.run_at` | ISO 8601 timestamp | |
| `run.trigger_source` | string | `on-demand`. |
| `run.results` | array of object | Per control: `run_id`, `control_id`, `tsc_ref`, `effectiveness_pct` (number 0 to 100: days with a recorded run, this one included, over `period_days`), `artifact_count` (runs recorded in the period, this one included), `period_days`, `platform_event_count`, `reported_event_count`, `event_days` (days in the period with an event), `evidence_status` (`platform_and_reported`, `platform_only`, `reported_only`, `no_events`), `events_truncated`, `platform_mapped`. |
| `run.gaps`, `gaps` | array of object | The results below `evidence_threshold_pct`. |
| `remediated` | array of string | Controls whose gap was closed by this run. |
| `platform_sync` | object | As the output of `GET /audit/sync`. |

Events are read from the stored rows of the period, at most 10 pages of 1,000 rows per source and control. When the cap is reached `events_truncated` is `true` and the counts are lower bounds. `platform_mapped` is `false` for a control the project audit log holds no evidence for.

A gap is the row `gap_<control id, lower case, each non-word run as _>` (for example `gap_cc6_1`). A control below the threshold writes or refreshes it with status `open` (an `assigned` gap stays `assigned`). A control at or above the threshold sets an existing gap, not already `remediated`, to `remediated`.

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `SOC2_EVIDENCE_COLLECTOR_CONTROL_CONFIG_INVALID` | 400 | `control_id` is not in the catalogue, or is not scored. | Use a scored control. |
| `SOC2_EVIDENCE_COLLECTOR_MAX_RUNS_EXCEEDED` | 429 | The daily run ceiling is reached. | After 00:00 UTC. |
| `SOC2_EVIDENCE_COLLECTOR_EVIDENCE_READ_FAILED` | 503 | A read failed. Nothing is stored. | Run it again. |

**Example**: SDK form `snippets/illustrative/run-evidence.ts`, then curl form `snippets/illustrative/run-evidence.sh`.

### `POST /evidence/events`

Handle method: `events.ingest`

Stores evidence events your application reports, each with `source: reported` (tenant-asserted).

| | |
|---|---|
| Called by | operator token, from your application |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (key: `event_id`; the first record stands) |
| Limits | 100 events and 64 KiB a request; burst of 10 requests, then 1 a second; 20,000 events a UTC day; held in memory |

**Input**: `{ "events": [ ... ] }`, 1 to 100 events, and no other key. An event holds only these fields.

| Field | Type | Required | Notes |
|---|---|---|---|
| `event_id` | string | yes | 1 to 128 characters: a letter or digit, then letters, digits and `. _ : @ / -`. Unique in the request. |
| `control_id` | string | yes | A control in the catalogue (section 3), scored or not. |
| `event_type` | string | yes | 1 to 128 characters: a letter or digit, then letters, digits and `. _ : -`. |
| `occurred_at` | ISO 8601 timestamp | yes | At most 5 minutes ahead, not older than 400 days. |
| `outcome` | string | no | `success`, `failure` or `denied`. |
| `actor_ref`, `resource_type`, `resource_ref` | string | no | 1 to 128 characters. |
| `description` | string | no | 1 to 500 characters. |

A field name that names a secret (password, token, API key, private key, access key, credential, authorization, bearer, cookie, session id, signature, PIN, CVV, SSN) is refused. So is a value shaped like a credential: a JWT, a private key block, a cloud or vendor key prefix, a code-host or chat token, a Bearer header, `name=value` for a secret name, or an unbroken run of 40 or more base64 or hex characters. The whole batch is checked first; one problem stores nothing.

**Output** (`200`): `stored` (integer, new events), `duplicates` (integer, already stored) and `source` (`reported`).

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `INVALID_REQUEST_BODY` | 400 | The body is not `{ "events": [...] }`, or `events` is empty. | Fix the body. |
| `INVALID_EVENTS` | 400 | Any event is invalid. `message` ends with up to 50 problems: `index`, `field`, `code`, `message`. Codes: `not_an_object`, `secret_shaped_field`, `unknown_field`, `required`, `invalid`, `too_long`, `secret_shaped_value`, `duplicate_in_batch`, `unknown_control`, `in_future`, `too_old`. | Fix the events. |
| `BATCH_TOO_LARGE` | 413 | More than 100 events. | Split the batch. |
| `BODY_TOO_LARGE` | 413 | Body over 64 KiB. | Split the batch. |
| `INGEST_RATE_LIMITED` | 429 | The request rate is used up. `message` gives the seconds to wait. | Wait and send again. |
| `INGEST_DAILY_CEILING` | 429 | The 20,000 events of the UTC day are used. | After 00:00 UTC. |

**Example**: SDK form `snippets/illustrative/report-evidence-events.ts`, then curl form `snippets/illustrative/report-evidence-events.sh`.

### `POST /audit/sync`

Handle method: `sync.run`

Reads the project audit log into the `platform` source. Only events whose action is mapped to a control (section 3) are stored; the rest are counted in `scanned`. The extension's own audit reads are never stored, and the IP the platform returns is not stored. It resumes an interrupted sync from its saved cursor.

| | |
|---|---|
| Called by | operator, the Console **Sync audit log** button |
| Needs | `PROJECT_ADMIN`; read access to the project audit log |
| Idempotent | yes (an event is stored once, key `platform:<event id>`) |
| Limits | 30 pages of 200 events a call |

**Input**: none. The first sync reads the last 399 days. A later one starts 10 minutes before the newest event time of the last completed sync.

**Output** (`200`)

| Field | Type | Notes |
|---|---|---|
| `synced_through` | ISO 8601 timestamp or null | The end of the last completed window. |
| `last_synced_at` | ISO 8601 timestamp or null | |
| `last_status` | string | `never`, `complete`, `partial` (the page budget ran out), `rate_limited` (the platform's audit read limit), `denied` or `failed`. A `rate_limited` result is returned with status `200`. |
| `events_scanned`, `events_stored` | integer | Lifetime totals. |
| `resumable` | boolean | `true` when the next call continues an interrupted sync. |
| `scanned`, `stored`, `pages` | integer | This call. |
| `complete` | boolean | `true` when the window was read to its end. |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `SOC2_EVIDENCE_COLLECTOR_PLATFORM_READ_DENIED` | 403 | The platform refused the read: the grant is not held, or the install is not first-party. | None from the caller. |
| `SOC2_EVIDENCE_COLLECTOR_EVIDENCE_READ_FAILED` | 503 | The read failed. Events already read are kept. | Call again. |

**Example**: SDK form `snippets/illustrative/sync-platform-audit.ts`, then curl form `snippets/illustrative/sync-platform-audit.sh`.

### `GET /audit/sync`

Handle method: `sync.status`

Where the sync stands. Needs `PROJECT_ADMIN`; idempotent; no limit. **Output**: `synced_through`, `last_synced_at`, `last_status`, `events_scanned`, `events_stored`, `resumable`, as above.

**Example**: SDK form `snippets/illustrative/get-sync-status.ts`, then curl form `snippets/illustrative/get-sync-status.sh`.

### `POST /packages/generate`

Handle method: `packages.generate`

Builds an evidence package from the stored runs and events, records a package row, and returns the CSV files.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_ADMIN` |
| Idempotent | no (each call is a new package and uses one of `max_packages_per_day`, counted before it starts) |
| Limits | `max_packages_per_day` a UTC day; 200 event rows per control in `events_csv` |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `type` | string | yes | | `type-i` (the latest recorded run per control, events over that run's period) or `type-ii` (coverage over `period_days`, events over the same period). |
| `period_days` | number | no | `operating_effectiveness_period_days` | `type-ii` only; at least 30. |
| `delegateToken` | string | no | | A compliance-export token. Adds the platform-signed bundle to the response. |

A control is included when it has a run or an event in the window.

**Output** (`200`)

| Field | Type | Notes |
|---|---|---|
| `package_id`, `type`, `period_days`, `generated_at` | string, string, integer, ISO 8601 timestamp | `period_days` is `0` for `type-i`. |
| `control_count` | integer | Controls included. |
| `csv` | string | The binder. Columns: `control_id`, `tsc_ref`, `coverage_pct`, `run_count`, `period_days`, `package_type`, `platform_events`, `reported_events`, `event_days`, `evidence_status`, `events_truncated`. |
| `events_csv` | string | Columns: `source`, `source_label`, `control_id`, `action`, `event_id`, `occurred_at`, `outcome`, `actor_ref`, `resource_type`, `resource_ref`, `description`. A text starting with `=`, `+`, `-`, `@`, a tab or a carriage return is prefixed with `'`. |
| `event_rows` | object | `platform` and `reported`: rows in `events_csv`. |
| `narrative` | string | States what coverage and event counts are and are not, and when the platform source was last synced. |
| `sha256_hash` | string | SHA-256 over `csv`, a blank line and `events_csv`, computed by this extension. It shows the files were not edited after; it is not a platform signature. |
| `artifact_uri` | string | Empty: the files are not stored. |
| `platform_bundle_sealed` | boolean | `true` when the platform-signed bundle was fetched; its digest, size and signer are recorded in `soc2_platform_bundles`. |
| `platform_bundle` | object | The platform-signed bundle, untouched. Present only when `platform_bundle_sealed` is `true`. It is not kept in the project: save it. |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `INVALID_REQUEST_BODY` | 400 | `type` is not `type-i` or `type-ii`. | Fix `type`. |
| `SOC2_EVIDENCE_COLLECTOR_PERIOD_TOO_SHORT` | 400 | `type-ii` with a period under 30 days. | Use 30 or more. |
| `SOC2_EVIDENCE_COLLECTOR_MAX_RUNS_EXCEEDED` | 429 | The daily package ceiling is reached (the code is shared with runs). | After 00:00 UTC. |
| `SOC2_EVIDENCE_COLLECTOR_PACKAGE_GENERATION_FAILED` | 500 | Serialisation failed, or the platform bundle could not be fetched. No package row is stored. | Read `message`. |

**Example**: SDK form `snippets/illustrative/generate-package.ts`, then curl form `snippets/illustrative/generate-package.sh`.

### `GET /gaps`

Handle method: `gaps.list`

Lists gaps that are not `remediated` and whose `current_pct` is below the threshold.

| | |
|---|---|
| Called by | operator, the Console gap tracker |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (read only) |
| Limits | the first 1,000 gap rows are read |

**Input** (query): `threshold_pct` (number, optional, default `evidence_threshold_pct`).

**Output** (`200`): `gaps`, each with `gap_id`, `control_id`, `tsc_ref`, `current_pct`, `threshold_pct`, `owner` (string or null), `target_date` (`YYYY-MM-DD` or null), `status` (`open` or `assigned`) and `recommendation`.

**Errors**: `400 INVALID_QUERY` (`threshold_pct` is not a number).

**Example**: SDK form `snippets/illustrative/list-gaps.ts`, then curl form `snippets/illustrative/list-gaps.sh`.

### `POST /gaps/assign`

Handle method: `gaps.assign`

Records an owner and a target date on a gap and sets its status to `assigned`. It needs no approval and does not check that the gap exists.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (key: `gap_id`; a second call replaces the owner and date) |
| Limits | none |

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `gap_id` | string | yes | Non-empty. |
| `owner` | string | yes | Non-empty. |
| `target_date` | string | yes | `YYYY-MM-DD`. |

**Output** (`200`): `assigned` (`true`) and `gap_id`.

**Errors**: `400 INVALID_REQUEST_BODY` (a field missing or not a string); `400 SOC2_EVIDENCE_COLLECTOR_CONTROL_CONFIG_INVALID` (`target_date` is not `YYYY-MM-DD`, or `gap_id` or `owner` is blank).

**Example**: SDK form `snippets/illustrative/assign-gap.ts`, then curl form `snippets/illustrative/assign-gap.sh`.

## 3. Tables

Eight tables of the extension in your project; only the extension reads and writes them.

| Table | Key | Holds |
|---|---|---|
| `soc2_evidence_runs` | `run_id` | `control_id`, `tsc_ref`, `effectiveness_pct`, `artifact_count`, `run_at`, `period_days`, `status` (`completed`), `trigger_source` (`on-demand`), `platform_event_count`, `reported_event_count`, `event_days`, `evidence_status`, `events_truncated`. |
| `soc2_evidence_events` | `idem_key` (`<source>:<event_id>`) | `source` (`platform` or `reported`), `event_id`, `control_id` (reported only; null for platform), `action` (the audit action, or the reported `event_type`), `actor_ref`, `resource_type`, `resource_ref`, `outcome`, `description` (reported only), `occurred_at`, `ingested_at`. |
| `soc2_sync_state` | `sync_key` (`platform`) | `synced_through`, `high_water`, the resume cursor and its window, `last_synced_at`, `last_status`, `events_scanned`, `events_stored`, `updated_at`. |
| `soc2_control_gaps` | `gap_id` | `control_id`, `tsc_ref`, `current_pct`, `threshold_pct`, `owner`, `target_date`, `status` (`open`, `assigned`, `remediated`), `recommendation`, `detected_at`, `updated_at`. |
| `soc2_evidence_packages` | `package_id` | `type`, `period_days`, `generated_at`, `sha256_hash`, `artifact_uri` (empty), `control_count`. |
| `soc2_platform_bundles` | `package_id` | `framework` (`SOC2-Type-II`), `convenience_hash` (SHA-256 of the bundle's JSON serialisation; not tamper evidence), `size_bytes` (length of that serialisation in UTF-8 bytes), `signer` (`platform`), `sealed_at`. The bundle itself is not stored. |
| `soc2_settings` | `setting_key` (`current`) | `feature_flags` (JSON, the saved settings), `updated_at`. |

The extension deletes no row.

**Control catalogue.** A control is scored when `Scored` is yes. A reported event may name any of the 13.

| Control | Title | Category | Scored |
|---|---|---|---|
| `CC6.1` | Logical and physical access controls | security | yes |
| `CC6.2` | Registration and authorization of new users | security | yes |
| `CC6.3` | Role-based access removal | security | yes |
| `CC7.1` | Detection and monitoring of configuration changes | security | yes |
| `CC7.2` | Monitoring of system components for anomalies | security | yes |
| `CC8.1` | Change management authorization | security | yes |
| `CC1.1` | Integrity and ethical values | security | no |
| `CC2.1` | Internal communication of objectives | security | no |
| `CC9.2` | Vendor and business partner risk management | security | no |
| `A1.1` | Capacity and availability monitoring | availability | no |
| `C1.1` | Confidential information identification and protection | confidentiality | yes |
| `PI1.1` | Processing integrity controls over inputs | processing-integrity | no |
| `P1.1` | Privacy notice and consent | privacy | no |

**Audit actions stored for each control.** The sync stores an event with one of these actions and no other. The project audit log holds no evidence for `CC1.1`, `CC2.1`, `CC9.2`, `A1.1`, `PI1.1` and `P1.1`, so only reported events evidence them. The project log records no failed sign-in, so failed authentication is not evidenced.

| Control | Actions |
|---|---|
| `CC6.1` | `iam_policies.policy.created`, `iam_policies.policy.updated`, `iam_policies.policy.deleted`, `iam_policies.policy.widen.requested`, `iam_policies.policy.widen.approved`, `iam_policies.policy.widen.applied`, `iam_policies.binding.attached`, `iam_policies.binding.detached`, `iam_policies.binding.widen.requested`, `iam_policies.binding.widen.approved`, `iam_policies.binding.widen.applied`, `data.write.auth.idp_config.create`, `data.write.auth.idp_config.enable`, `data.write.auth.idp_config.disable`, `data.write.auth.idp_config.update`, `data.write.auth.idp_config.delete`, `data.write.security.session_policy_changed`, `data.write.auth.signin`, `data.write.auth.federation.signin`, `data.write.auth.refresh` |
| `CC6.2` | `project.member.invited`, `project.member.role_changed`, `project.group.created`, `project.group.member_added`, `data.write.auth.signup`, `data.write.capture.guest_principal_minted`, `iam_policies.binding.attached`, `iam_policies.binding.widen.approved`, `iam_policies.binding.widen.applied` |
| `CC6.3` | `project.member.removed`, `project.member.role_changed`, `project.group.member_removed`, `project.group.deleted`, `data.write.capture.guest_principal_revoked`, `iam_policies.binding.detached`, `iam_policies.policy.deleted` |
| `CC7.1` | `data.write.project.settings_updated`, `data.write.security.siem_config_changed`, `data.write.security.session_policy_changed`, `data.write.storage.bucket.created`, `data.write.storage.bucket.updated`, `data.write.storage.bucket.deleted`, `data.write.storage.bucket.mode_changed`, `data.write.auth.idp_config.update`, `data.write.collection.gate_scope_changed`, `collection.protection_enabled`, `project.migration_protection_toggle_enabled`, `data.write.trust_tier.policy_loosened`, `data.write.trust_tier.policy_tightened`, `data.write.soft_delete.retention_changed`, `warden.frame_log.retention_changed`, `data.write.warden.classification_policy_set`, `data.write.erasure.trigger.created`, `data.write.erasure.trigger.updated`, `data.write.erasure.trigger.deleted` |
| `CC7.2` | `data.write.project.alert_rule_set`, `data.write.project.alert_rule_retired`, `data.write.project.alert_rule_loosen_requested`, `data.write.security.siem_config_changed`, `extension.function_invocation_rejected`, `function.failed`, `function.deploy_failed` |
| `CC8.1` | `migration.queued`, `migration.pending_approval_created`, `migration.applied_from_pending`, `data.write.approval.pending`, `data.write.approval.auto_approved`, `data.write.approval.applied`, `policies.policy.published.approved`, `policies.policy.published.applied`, `iam_policies.policy.widen.requested`, `iam_policies.policy.widen.approved`, `iam_policies.policy.widen.applied`, `data.write.collection.gate_scope.loosen.requested`, `data.write.project.alert_rule_loosen_requested`, `function.deploy_started`, `function.deploy_completed`, `function.deploy_failed`, `function.artifact_uploaded`, `extension.migration.applied`, `extension.migration.rolled_back` |
| `C1.1` | `data.write.warden.classification_policy_set`, `data.read.field.revealed`, `data.write.storage.bucket.mode_changed`, `data.write.kibo_vault.measurement_policy_set`, `data.write.kibo_vault.measurement_added`, `data.write.kibo_vault.measurement_revoked`, `data.write.trust_tier.policy_loosened`, `data.write.trust_tier.policy_tightened` |

## 4. Schedules

None. The extension declares no cron expression and no background step. Runs, syncs and packages happen only when a route is called.

## 5. Settings

Changed by `POST /settings` or the Console **Settings** page, by `PROJECT_ADMIN`. A change applies to the next call and keeps the daily counters.

| Setting | Type | Default | Range | Meaning |
|---|---|---|---|---|
| `tsc_scope` | array of string | `security` | a non-empty list from `security`, `availability`, `confidentiality`, `processing-integrity`, `privacy` | Categories whose scored controls a run covers. |
| `operating_effectiveness_period_days` | integer | `90` | 1 or more | The rolling period of a score, and the default `type-ii` period. |
| `evidence_threshold_pct` | number | `85` | 0 to 100 | A control scoring below it is a gap. |
| `max_runs_per_day` | integer | `10` | 1 or more | Runs a UTC day, counted in the running function; the count restarts at zero if it restarts. |
| `max_packages_per_day` | integer | `5` | 1 or more | Packages a UTC day, counted the same way. |

## 6. Events the extension writes

None. It writes no audit event and triggers no workflow; the platform records the actions.

## 7. Errors

| Code | Status | Meaning | Retry |
|---|---|---|---|
| `SOC2_EVIDENCE_COLLECTOR_EVIDENCE_READ_FAILED` | 503 | A read of runs, events or the project audit log failed. | Yes. |
| `SOC2_EVIDENCE_COLLECTOR_PACKAGE_GENERATION_FAILED` | 500 | Package serialisation or the platform bundle failed. | Yes. |
| `SOC2_EVIDENCE_COLLECTOR_MAX_RUNS_EXCEEDED` | 429 | The daily run or package ceiling is reached. | After 00:00 UTC. |
| `SOC2_EVIDENCE_COLLECTOR_CONTROL_CONFIG_INVALID` | 400 | An unknown or unscored control, or a bad gap assignment. | After a fix. |
| `SOC2_EVIDENCE_COLLECTOR_PERIOD_TOO_SHORT` | 400 | A `type-ii` period under 30 days. | After a fix. |
| `SOC2_EVIDENCE_COLLECTOR_PLATFORM_READ_DENIED` | 403 | The platform refused the project audit read. | No. |
| `INVALID_REQUEST_BODY` | 400 | The body or a field is not valid for the call. | After a fix. |
| `INVALID_QUERY` | 400 | `threshold_pct` is not a number. | After a fix. |
| `INVALID_EVENTS` | 400 | A reported event is invalid. | After a fix. |
| `BATCH_TOO_LARGE`, `BODY_TOO_LARGE` | 413 | More than 100 events, or over 64 KiB. | After splitting. |
| `INGEST_RATE_LIMITED`, `INGEST_DAILY_CEILING` | 429 | The ingest rate or daily event ceiling is used up. | After a wait. |
| `EXTENSION_NOT_ENABLED` | 409 | The extension is not enabled in this project. | After enabling. |
| `METHOD_NOT_ALLOWED` | 405 | The method is not served on the path. | No. |

The gateway answers `K9O_UNAUTHORIZED` and `K9O_FORBIDDEN` before a request reaches the extension.
