# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Report evidence events from your application. Identifiers and short text only, never a credential.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/evidence/events" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"events": [{"event_id": "<event-id>", "control_id": "CC6.3", "event_type": "access.review.completed", "occurred_at": "<timestamp>", "outcome": "success", "actor_ref": "<actor-ref>", "description": "<description>"}]}'
