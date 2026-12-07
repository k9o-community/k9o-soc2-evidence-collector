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
