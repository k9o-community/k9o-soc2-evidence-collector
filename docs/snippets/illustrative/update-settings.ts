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
