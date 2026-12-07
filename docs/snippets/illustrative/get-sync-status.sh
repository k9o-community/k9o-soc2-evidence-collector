# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Read where the platform audit-log sync stands.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/audit/sync" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json"
