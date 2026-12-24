locals {
  api_requests = "FROM Log WHERE service.name = '${var.worker_name}' AND event = 'api_request'"
  spans        = "FROM Span WHERE service.name = '${var.worker_name}'"
  error_logs   = "FROM Log WHERE service.name = '${var.worker_name}' AND severity.text IN ('error', 'ERROR')"
  connections  = "FROM Log WHERE service.name = '${var.worker_name}' AND event = 'room_connections'"

  browser_page_views = "FROM PageView WHERE appName = '${var.worker_name}'"
  browser_timings    = "FROM PageViewTiming WHERE appName = '${var.worker_name}'"
  browser_errors     = "FROM JavaScriptError WHERE appName = '${var.worker_name}'"
  browser_requests   = "FROM AjaxRequest WHERE appName = '${var.worker_name}'"

  stream_health  = "FROM PageAction WHERE appName = '${var.worker_name}' AND actionName = 'streamHealth'"
  publish_health = "FROM PageAction WHERE appName = '${var.worker_name}' AND actionName = 'publishHealth'"
  stream_errors  = "FROM JavaScriptError WHERE appName = '${var.worker_name}' AND context IS NOT NULL"
}

resource "newrelic_one_dashboard" "this" {
  name        = var.worker_name
  permissions = "public_read_only"

  page {
    name = "API"

    widget_line {
      title  = "ルートごとの所要時間 p95 (ms)"
      row    = 1
      column = 1
      width  = 8
      height = 3

      nrql_query {
        query = "SELECT percentile(durationMs, 95) ${local.api_requests} FACET method, route TIMESERIES AUTO"
      }
    }

    widget_billboard {
      title  = "全体の p95 (ms) とエラー率 (%)"
      row    = 1
      column = 9
      width  = 4
      height = 3

      nrql_query {
        query = "SELECT percentile(durationMs, 95) AS 'p95', percentage(count(*), WHERE numeric(status) >= 500) AS '5xx' ${local.api_requests}"
      }
    }

    widget_table {
      title  = "ルートごとの集計"
      row    = 4
      column = 1
      width  = 12
      height = 4

      nrql_query {
        query = "SELECT count(*) AS '件数', average(durationMs) AS '平均', percentile(durationMs, 50, 95, 99), max(durationMs) AS '最大', percentage(count(*), WHERE numeric(status) >= 500) AS '5xx (%)' ${local.api_requests} FACET method, route LIMIT 50"
      }
    }

    widget_line {
      title  = "ルートごとの件数"
      row    = 8
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) ${local.api_requests} FACET method, route TIMESERIES AUTO"
      }
    }

    widget_stacked_bar {
      title  = "ステータスコードの内訳"
      row    = 8
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) ${local.api_requests} FACET status TIMESERIES AUTO"
      }
    }
  }

  page {
    name = "部屋"

    widget_billboard {
      title  = "いまオンラインの部屋と端末 (直近 24 時間の記録から)"
      row    = 1
      column = 1
      width  = 4
      height = 3

      nrql_query {
        query = "SELECT count(*) AS 'rooms', sum(sockets) AS 'devices' FROM (SELECT latest(sockets) AS sockets ${local.connections} FACET room LIMIT MAX) WHERE sockets > 0 SINCE 1 day ago"
      }
    }

    widget_line {
      title  = "出入りのあった部屋の数"
      row    = 1
      column = 5
      width  = 8
      height = 3

      nrql_query {
        query = "SELECT uniqueCount(room) ${local.connections} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "1 部屋あたりの接続数の最大"
      row    = 4
      column = 1
      width  = 12
      height = 3

      nrql_query {
        query = "SELECT max(sockets) ${local.connections} TIMESERIES AUTO"
      }
    }
  }

  page {
    name = "Worker 全体"

    widget_line {
      title  = "全リクエストの所要時間 (ms)"
      row    = 1
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT percentile(duration.ms, 50, 95, 99) ${local.spans} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "リクエスト数と、正常に終わらなかった数"
      row    = 1
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) AS '全体', filter(count(*), WHERE cloudflare.outcome != 'ok') AS '異常終了' ${local.spans} TIMESERIES AUTO"
      }
    }

    widget_table {
      title  = "遅いパス (API 以外)"
      row    = 4
      column = 1
      width  = 6
      height = 4

      nrql_query {
        query = "SELECT count(*) AS '件数', percentile(duration.ms, 95) AS 'p95' ${local.spans} AND url.path NOT LIKE '/api/%' FACET url.path LIMIT 20"
      }
    }

    widget_table {
      title  = "エラーログ"
      row    = 4
      column = 7
      width  = 6
      height = 4

      nrql_query {
        query = "SELECT timestamp, message ${local.error_logs} LIMIT 50"
      }
    }
  }

  page {
    name = "Browser"

    widget_billboard {
      title  = "Core Web Vitals p75 (LCP と FCP は秒、INP はミリ秒)"
      row    = 1
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT percentile(largestContentfulPaint, 75) AS 'LCP', percentile(firstContentfulPaint, 75) AS 'FCP', percentile(interactionToNextPaint, 75) AS 'INP', percentile(cumulativeLayoutShift, 75) AS 'CLS' ${local.browser_timings}"
      }
    }

    widget_billboard {
      title  = "ページビューとセッション"
      row    = 1
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) AS 'ページビュー', uniqueCount(session) AS 'セッション' ${local.browser_page_views}"
      }
    }

    widget_line {
      title  = "ページの表示にかかった時間 (秒)"
      row    = 4
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT percentile(duration, 50, 95) ${local.browser_page_views} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "ページビューとセッションの数"
      row    = 4
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) AS 'ページビュー', uniqueCount(session) AS 'セッション' ${local.browser_page_views} TIMESERIES AUTO"
      }
    }

    widget_stacked_bar {
      title  = "JavaScript のエラー"
      row    = 7
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) ${local.browser_errors} FACET errorMessage TIMESERIES AUTO"
      }
    }

    widget_table {
      title  = "JavaScript のエラーの内訳"
      row    = 7
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) AS '件数', uniqueCount(session) AS 'セッション', latest(pageUrl) AS '最後に出たページ' ${local.browser_errors} FACET errorClass, errorMessage LIMIT 50"
      }
    }

    widget_table {
      title  = "ブラウザからの通信 (秒)"
      row    = 10
      column = 1
      width  = 8
      height = 4

      nrql_query {
        query = "SELECT count(*) AS '件数', percentile(timeToLoadEventStart, 50, 95), percentage(count(*), WHERE httpResponseCode >= 400) AS '4xx / 5xx (%)' ${local.browser_requests} FACET httpMethod, hostname, httpResponseCode LIMIT 50"
      }
    }

    widget_pie {
      title  = "ブラウザと端末の種類"
      row    = 10
      column = 9
      width  = 4
      height = 4

      nrql_query {
        query = "SELECT count(*) ${local.browser_page_views} FACET userAgentName, deviceType"
      }
    }
  }

  page {
    name = "映像"

    widget_line {
      title  = "タイル: 受信 (Mbps)"
      row    = 1
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT average(receivedMbps) AS '平均', min(receivedMbps) AS '最小' ${local.stream_health} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "タイル: 表示 (fps)"
      row    = 1
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT average(videoFps) AS '平均', min(videoFps) AS '最小' ${local.stream_health} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "タイル: 撮ってから表示までの遅れ (ms)"
      row    = 4
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT percentile(shownDelayMs, 50, 95), max(lagMaxMs) AS '届くまでの最大' ${local.stream_health} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "タイル: 捨てたフレームとデコード待ち"
      row    = 4
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT sum(droppedFrames) AS '捨てたフレーム', max(pending) AS 'デコード待ち (最大)', max(queued) AS 'デコーダーの中 (最大)' ${local.stream_health} TIMESERIES AUTO"
      }
    }

    widget_table {
      title  = "タイル: 端末ごと"
      row    = 7
      column = 1
      width  = 12
      height = 4

      nrql_query {
        query = "SELECT count(*) AS '件数', average(receivedMbps) AS '受信 Mbps', average(videoFps) AS 'fps', min(videoFps) AS '最小 fps', sum(droppedFrames) AS '捨てたフレーム', max(lagMaxMs) AS '遅れの最大 (ms)', latest(wsRttMs) AS 'WebSocket の往復 (ms)', latest(effectiveType) AS '回線', latest(downlinkMbps) AS '推定の下り Mbps' ${local.stream_health} FACET room, session, userAgentName, userAgentOS, codec LIMIT 100"
      }
    }

    widget_line {
      title  = "送信: エンコードと送信 (Mbps)"
      row    = 11
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT average(encodedMbps) AS 'エンコード', average(sentMbps) AS '送信', average(estimatedSendMbps) AS '送れる量の推定' ${local.publish_health} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "送信: エンコード (fps)"
      row    = 11
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT average(encodedFps) AS 'エンコード', average(ticksPerSecond) AS '取り込み', average(targetFps) AS '目標' ${local.publish_health} TIMESERIES AUTO"
      }
    }

    widget_line {
      title  = "送信: エンコードの詰まりと relay の往復"
      row    = 14
      column = 1
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT sum(backloggedFrames) AS '詰まって送らなかったフレーム', max(queued) AS 'エンコード待ち (最大)', average(relayRttMs) AS 'relay の往復 (ms)' ${local.publish_health} TIMESERIES AUTO"
      }
    }

    widget_table {
      title  = "送信: 部屋ごと"
      row    = 14
      column = 7
      width  = 6
      height = 3

      nrql_query {
        query = "SELECT count(*) AS '件数', average(encodedMbps) AS 'エンコード Mbps', average(sentMbps) AS '送信 Mbps', average(encodedFps) AS 'fps', sum(backloggedFrames) AS '詰まり', latest(tiles) AS '台数', percentage(count(*), WHERE relayConnected IS false) AS 'relay 切断 (%)' ${local.publish_health} FACET room, kind, codec, userAgentName, userAgentOS LIMIT 50"
      }
    }

    widget_table {
      title  = "映像のエラー"
      row    = 17
      column = 1
      width  = 12
      height = 4

      nrql_query {
        query = "SELECT count(*) AS '件数', uniqueCount(session) AS 'セッション', latest(codec) AS 'コーデック', latest(receivedMbps) AS '受信 Mbps', latest(videoFps) AS 'fps', latest(userAgentOS) AS 'OS' ${local.stream_errors} FACET context, stage, errorMessage, room, userAgentName LIMIT 50"
      }
    }
  }
}

resource "newrelic_alert_policy" "this" {
  name                = var.worker_name
  incident_preference = "PER_CONDITION"
}

resource "newrelic_synthetics_monitor" "ping" {
  name                = "${var.worker_name} の死活監視"
  type                = "SIMPLE"
  status              = "ENABLED"
  period              = "EVERY_MINUTE"
  uri                 = var.url
  locations_public    = ["AP_NORTHEAST_1", "AP_SOUTHEAST_1", "US_WEST_1"]
  verify_ssl          = true
  bypass_head_request = true
}

resource "newrelic_nrql_alert_condition" "ping" {
  policy_id = newrelic_alert_policy.this.id
  name      = "外から開けない (2 か所以上の監視地点で失敗)"
  type      = "static"

  aggregation_window = 120
  aggregation_method = "event_flow"
  aggregation_delay  = 120
  fill_option        = "static"
  fill_value         = 0

  nrql {
    query = "SELECT uniqueCount(location) FROM SyntheticCheck WHERE monitorName = '${newrelic_synthetics_monitor.ping.name}' AND result = 'FAILED'"
  }

  critical {
    operator              = "above_or_equals"
    threshold             = 2
    threshold_duration    = 240
    threshold_occurrences = "all"
  }
}

resource "newrelic_nrql_alert_condition" "api_server_errors" {
  policy_id = newrelic_alert_policy.this.id
  name      = "API が 5xx を返している"
  type      = "static"

  aggregation_window = 300
  aggregation_method = "event_flow"
  aggregation_delay  = 120
  fill_option        = "static"
  fill_value         = 0

  nrql {
    query = "SELECT count(*) ${local.api_requests} AND numeric(status) >= 500"
  }

  critical {
    operator              = "above_or_equals"
    threshold             = 5
    threshold_duration    = 300
    threshold_occurrences = "all"
  }
}

resource "newrelic_nrql_alert_condition" "abnormal_outcomes" {
  policy_id = newrelic_alert_policy.this.id
  name      = "Worker が例外や資源の上限で落ちている"
  type      = "static"

  aggregation_window = 300
  aggregation_method = "event_flow"
  aggregation_delay  = 120
  fill_option        = "static"
  fill_value         = 0

  nrql {
    query = "SELECT count(*) ${local.spans} AND cloudflare.outcome IN ('exception', 'exceededCpu', 'exceededMemory')"
  }

  critical {
    operator              = "above_or_equals"
    threshold             = 5
    threshold_duration    = 300
    threshold_occurrences = "all"
  }
}

resource "newrelic_nrql_alert_condition" "error_logs" {
  policy_id = newrelic_alert_policy.this.id
  name      = "エラーログが続けて出ている"
  type      = "static"

  aggregation_window = 300
  aggregation_method = "event_flow"
  aggregation_delay  = 120
  fill_option        = "static"
  fill_value         = 0

  nrql {
    query = "SELECT count(*) ${local.error_logs}"
  }

  critical {
    operator              = "above_or_equals"
    threshold             = 5
    threshold_duration    = 300
    threshold_occurrences = "all"
  }
}

locals {
  discord_webhook_prefix = "https://discord.com/api/webhooks/"
  notifies_discord       = nonsensitive(var.discord_webhook_url != "")
}

resource "newrelic_notification_destination" "discord" {
  count = local.notifies_discord ? 1 : 0

  name = "${var.worker_name} Discord"
  type = "WEBHOOK"

  property {
    key   = "source"
    value = "terraform"
  }

  secure_url {
    prefix        = local.discord_webhook_prefix
    secure_suffix = trimprefix(var.discord_webhook_url, local.discord_webhook_prefix)
  }
}

resource "newrelic_notification_channel" "discord" {
  count = local.notifies_discord ? 1 : 0

  name           = "${var.worker_name} Discord"
  type           = "WEBHOOK"
  destination_id = newrelic_notification_destination.discord[0].id
  product        = "IINT"

  property {
    key   = "payload"
    label = "Payload Template"
    value = <<-EOT
      {
        "username": "New Relic (${var.worker_name})",
        "embeds": [
          {
            "title": {{ json issueTitle }},
            "url": {{ json issuePageUrl }},
            "color": {{#eq "CLOSED" state}}3066993{{else}}15158332{{/eq}},
            "description": "{{#eq "CLOSED" state}}✅ 解消しました{{else}}🚨 発生しています{{/eq}}",
            "fields": [
              {
                "name": "条件",
                "value": {{#if accumulations.conditionName}}{{ json accumulations.conditionName.[0] }}{{else}}"-"{{/if}}
              },
              {
                "name": "優先度",
                "value": {{#if priorityText}}{{ json priorityText }}{{else}}"-"{{/if}},
                "inline": true
              },
              {
                "name": "継続時間",
                "value": {{#if issueDurationText}}{{ json issueDurationText }}{{else}}"-"{{/if}},
                "inline": true
              },
              {
                "name": "発生 (日本時間)",
                "value": {{#if activatedAt}}{{#timezone activatedAt 'Asia/Tokyo'}}{{/timezone}}{{else}}"-"{{/if}},
                "inline": true
              }
            ],
            "footer": { "text": "${var.worker_name} ・ New Relic" }
          }
        ]
      }
    EOT
  }
}

resource "newrelic_workflow" "discord" {
  count = local.notifies_discord ? 1 : 0

  name                  = "${var.worker_name} Discord"
  muting_rules_handling = "NOTIFY_ALL_ISSUES"

  issues_filter {
    name = "policy"
    type = "FILTER"

    predicate {
      attribute = "labels.policyIds"
      operator  = "EXACTLY_MATCHES"
      values    = [newrelic_alert_policy.this.id]
    }
  }

  destination {
    channel_id = newrelic_notification_channel.discord[0].id
  }
}

resource "newrelic_browser_application" "this" {
  name = var.worker_name
}
