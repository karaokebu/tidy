import { CheckIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/PreparationRing/PreparationRing.module.css";
import { useLocale } from "#/shared/lib/locale.ts";

type PreparationRingProps = { percent: number };

export const PreparationRing = ({ percent }: PreparationRingProps) => (
  <div
    className={styles.root}
    data-done={percent === 100 ? "" : undefined}
    role="progressbar"
    aria-label={{ en: "Preparing the video", ja: "動画を準備中" }[useLocale()]}
    aria-valuenow={percent}
  >
    <svg viewBox="0 0 44 44" className={styles.ring} aria-hidden="true">
      <circle cx="22" cy="22" r="19" className={styles.track} />
      <circle
        cx="22"
        cy="22"
        r="19"
        className={styles.value}
        pathLength="100"
        strokeDasharray={`${percent} 100`}
      />
    </svg>
    {percent === 100 ? (
      <CheckIcon weight="bold" className={styles.check} aria-hidden="true" />
    ) : (
      <span>{`${percent}%`}</span>
    )}
  </div>
);
