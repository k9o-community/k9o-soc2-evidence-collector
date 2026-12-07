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
