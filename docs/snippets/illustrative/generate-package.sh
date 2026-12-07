# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Generate a Type II evidence package over 90 days. The binder is returned and not stored, so save it from this result.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/packages/generate" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"type": "type-ii", "period_days": 90}'
