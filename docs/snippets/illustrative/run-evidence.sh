# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Record an evidence run for one control.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/evidence/run" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"control_id": "CC6.1"}'
