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
