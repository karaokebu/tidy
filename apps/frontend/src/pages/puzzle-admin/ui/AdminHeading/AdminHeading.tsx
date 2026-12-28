import { useLocale } from "#/shared/lib/locale.ts";

import type { MEDIA_MODES } from "#/pages/puzzle-admin/model/admin-client.ts";

type AdminHeadingProps = {
  view: "choose" | "gather" | "media" | "playing";
  mode: (typeof MEDIA_MODES)[number];
  lostSource: "camera" | "file" | "screen" | null;
};

export const AdminHeading = ({ view, mode, lostSource }: AdminHeadingProps) => (
  <h1>
    {
      {
        en: {
          choose: "Choose what to show",
          gather: "Invite phones",
          media: {
            camera: "Use the camera",
            screen: "Choose a screen",
            video: "Choose a video",
          }[mode],
          playing: lostSource
            ? { camera: "Use the camera", file: "Choose a video", screen: "Choose a screen" }[
                lostSource
              ]
            : "Line up & connect",
        },
        ja: {
          choose: "配信方法を選択",
          gather: "端末を接続",
          media: { camera: "カメラを使用", screen: "共有する画面を選択", video: "動画を選択" }[
            mode
          ],
          playing: lostSource
            ? { camera: "カメラを使用", file: "動画を選択", screen: "共有する画面を選択" }[
                lostSource
              ]
            : "端末を並べてつなぐ",
        },
      }[useLocale()][view]
    }
  </h1>
);
