resource "cloudflare_moq_relay" "this" {
  account_id = var.cloudflare_account_id
  name       = "karaokebu-dev"
}

module "newrelic" {
  source = "../../modules/newrelic"

  worker_name = "karaokebu-dev"
  url         = "https://dev.tidy.stream"
}
