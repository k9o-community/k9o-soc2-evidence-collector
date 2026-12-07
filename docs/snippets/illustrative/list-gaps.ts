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
