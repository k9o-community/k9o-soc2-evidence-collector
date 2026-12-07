# Illustrative: shows the shape of the call. Replace the placeholders for your project.
# Replace the settings. A setting not in the body returns to its default.
# Needs an operator token with the PROJECT_ADMIN role.
curl -X POST "<gateway-url>/@<project-slug>/extensions/soc2-evidence-collector/api/settings" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{"tsc_scope": ["security", "confidentiality"], "operating_effectiveness_period_days": 90, "evidence_threshold_pct": 85, "max_runs_per_day": 10, "max_packages_per_day": 5}'
