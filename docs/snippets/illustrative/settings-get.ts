// Illustrative: shows the shape of the call. Replace the placeholders for your project.
// Read the effective settings (resolved feature flags) for this install.

import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2EvidenceCollector = k9o.extensions.get("soc2-evidence-collector");

try {
  const result = await soc2EvidenceCollector.settings.get();
  console.log(result);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
}
