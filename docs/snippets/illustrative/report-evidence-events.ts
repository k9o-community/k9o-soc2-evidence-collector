// Report evidence events from your application. Identifiers and short text only, never a credential.
// Needs a caller with the PROJECT_ADMIN role.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const soc2 = k9o.extensions.get("soc2-evidence-collector");

try {
  const result = await soc2.events.ingest({
    body: {
      events: [
        {
          event_id: "<event-id>",
          control_id: "CC6.3",
          event_type: "access.review.completed",
          occurred_at: new Date().toISOString(),
          outcome: "success",
          actor_ref: "<actor-ref>",
          description: "<description>",
        },
      ],
    },
  });
  // The events are stored as reported: tenant-asserted, not verified by the platform.
  console.log(result.stored, result.duplicates, result.source);
} catch (error) {
  // INVALID_EVENTS: the message lists up to 50 problems (event index, field, code); nothing was stored.
  // BATCH_TOO_LARGE or BODY_TOO_LARGE: split the batch. INGEST_RATE_LIMITED or INGEST_DAILY_CEILING: wait.
  console.log(`Error: ${error instanceof Error ? error.message : error}`);
}
