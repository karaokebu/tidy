import { CameraIcon, FilmStripIcon, MonitorIcon } from "@phosphor-icons/react";
import { Link } from "react-router";

import styles from "#/pages/puzzle-admin/ui/KindChoices/KindChoices.module.css";
import { useLocale } from "#/shared/lib/locale.ts";

type KindChoicesProps = { adminPath: string; screenCapture: boolean };

export const KindChoices = ({ adminPath, screenCapture }: KindChoicesProps) => {
  const locale = useLocale();
  return (
    <nav aria-label={{ en: "What to show", ja: "配信方法" }[locale]} className={styles.kinds}>
      {[
        ...(screenCapture
          ? [
              {
                icon: <MonitorIcon weight="duotone" aria-hidden="true" />,
                label: { en: "Screen capture", ja: "画面共有" }[locale],
                to: "screen",
              },
            ]
          : []),
        {
          icon: <FilmStripIcon weight="duotone" aria-hidden="true" />,
          label: { en: "Video", ja: "動画" }[locale],
          to: "video",
        },
        {
          icon: <CameraIcon weight="duotone" aria-hidden="true" />,
          label: { en: "Camera", ja: "カメラ" }[locale],
          to: "camera/gather",
        },
      ].map((kind) => (
        <Link
          key={kind.to}
          to={`${adminPath}/${kind.to}`}
          prefetch="intent"
          className={styles.kind}
          onClick={() => {
            document.documentElement.dataset.direction = "forward";
          }}
        >
          <span className={styles.kindIcon}>{kind.icon}</span>
          <span>{kind.label}</span>
        </Link>
      ))}
    </nav>
  );
};
