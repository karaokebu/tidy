output "dashboard_url" {
  value = newrelic_one_dashboard.this.permalink
}

output "browser_config" {
  value = newrelic_browser_application.this.js_config
}
