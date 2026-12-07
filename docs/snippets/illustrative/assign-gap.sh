# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Assign an owner and a target date to a gap.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/gaps/assign" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"gap_id": "<gap-id>", "owner": "<owner>", "target_date": "2027-03-31"}'
