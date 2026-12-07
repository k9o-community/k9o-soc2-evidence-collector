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
