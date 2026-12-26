import { CameraIcon, FilmStripIcon, ImageIcon } from "@phosphor-icons/react";
import { Link } from "react-router";

import styles from "#/pages/puzzle-admin/ui/KindChoices/KindChoices.module.css";

type KindChoicesProps = { adminPath: string };

export const KindChoices = ({ adminPath }: KindChoicesProps) => (
  <nav aria-label="What to show" className={styles.kinds}>
    {[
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
        {kind.label}
      </Link>
    ))}
  </nav>
);
