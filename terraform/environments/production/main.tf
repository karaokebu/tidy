resource "cloudflare_moq_relay" "this" {
  account_id = var.cloudflare_account_id
  name       = "karaokebu-production"
}

module "newrelic" {
  source = "../../modules/newrelic"

  worker_name         = "karaokebu"
  url                 = "https://tidy.stream"
  discord_webhook_url = var.discord_webhook_url
}
