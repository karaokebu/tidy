variable "worker_name" {
  type        = string
  description = "ログとトレースを送っている Worker の名前。New Relic では service.name になる"
}

variable "url" {
  type        = string
  description = "利用者が開く URL。外から 1 分おきに開けるかを確かめる"
}

variable "discord_webhook_url" {
  type        = string
  description = "アラートを流す Discord の Webhook の URL。空なら通知しない"
  default     = ""
  sensitive   = true
}
