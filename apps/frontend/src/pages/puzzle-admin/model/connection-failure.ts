import { documentLocale } from "#/shared/lib/locale.ts";

export const connectionFailed = () =>
  ({ en: "Couldn't connect", ja: "接続できませんでした" })[documentLocale()];

export const playBlocked = () =>
  ({ en: "Your browser stopped the video", ja: "ブラウザが再生を止めました" })[documentLocale()];

type StartAttempt = { connecting: boolean; fromFile: boolean };

export const startFailure = (error: unknown, { connecting, fromFile }: StartAttempt) => {
  if (connecting) {
    return connectionFailed();
  }
  if (fromFile && error instanceof DOMException && error.name === "NotAllowedError") {
    return playBlocked();
  }
  return fromFile && error instanceof DOMException && error.name === "NotSupportedError"
    ? {
        en: "This device can't play it. Try another one.",
        ja: "この端末では再生できません。別の動画をお試しください。",
      }[documentLocale()]
    : { en: "Couldn't start the stream", ja: "配信を開始できませんでした" }[documentLocale()];
};

export const publishFailure = (
  reason: "layout" | "relay" | "stopped" | "sample" | "source" | "file",
) =>
  ({
    en: {
      file: "Choose a video file",
      layout: "Couldn't switch the layout",
      relay: "The relay is not set up on this server",
      sample: "Couldn't load the sample video",
      source: "Choose a source video",
      stopped: "The video stopped",
    },
    ja: {
      file: "動画ファイルを選択してください",
      layout: "レイアウトを切り替えられませんでした",
      relay: "このサーバーには配信先が設定されていません",
      sample: "サンプル動画を読み込めませんでした",
      source: "動画を選択してください",
      stopped: "動画が停止しました",
    },
  })[documentLocale()][reason];
