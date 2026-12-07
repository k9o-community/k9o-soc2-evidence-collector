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
