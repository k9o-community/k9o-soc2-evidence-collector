# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# List the controls below the evidence threshold.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X GET "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/gaps" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json"
