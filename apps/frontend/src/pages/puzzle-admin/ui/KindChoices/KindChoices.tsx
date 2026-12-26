import {
  CameraIcon,
  FilmStripIcon,
  ImageIcon,
  MonitorIcon,
  YoutubeLogoIcon,
} from "@phosphor-icons/react";
import { Link } from "react-router";

import styles from "#/pages/puzzle-admin/ui/KindChoices/KindChoices.module.css";

import type { MEDIA_MODES } from "#/pages/puzzle-admin/model/admin-client.ts";

type KindChoicesProps = { adminPath: string; modes: readonly (typeof MEDIA_MODES)[number][] };

export const KindChoices = ({ adminPath, modes }: KindChoicesProps) => (
  <nav aria-label="What to show" className={styles.kinds}>
    {[
      ...(modes.includes("screen")
        ? [
            {
              icon: <MonitorIcon weight="duotone" aria-hidden="true" />,
              label: "Screen capture",
              to: "screen",
            },
          ]
        : []),
      ...(modes.includes("youtube")
        ? [
            {
              icon: <YoutubeLogoIcon weight="duotone" aria-hidden="true" />,
              label: "YouTube",
              to: "youtube",
            },
          ]
        : []),
      {
        icon: <ImageIcon weight="duotone" aria-hidden="true" />,
        label: "Picture",
        to: "picture",
      },
      {
        icon: <FilmStripIcon weight="duotone" aria-hidden="true" />,
        label: "Video",
        to: "video",
      },
      {
        icon: <CameraIcon weight="duotone" aria-hidden="true" />,
        label: "Camera",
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
