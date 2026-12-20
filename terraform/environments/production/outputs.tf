output "moq_relay_id" {
  value = cloudflare_moq_relay.this.id
}

output "newrelic_dashboard_url" {
  value = module.newrelic.dashboard_url
}

output "newrelic_browser_config" {
  value = module.newrelic.browser_config
}
