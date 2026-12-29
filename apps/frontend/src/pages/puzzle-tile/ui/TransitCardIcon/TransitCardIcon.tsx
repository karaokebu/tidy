import { TrainSimpleIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-tile/ui/TransitCardIcon/TransitCardIcon.module.css";

export const TransitCardIcon = () => (
  <svg className={styles.icon} viewBox="0 0 108 172" aria-hidden="true">
    <rect className={styles.card} width="108" height="172" rx="10" />
    <g transform="rotate(90) translate(0 -108)">
      <TrainSimpleIcon className={styles.train} x="10" y="8" width="52" height="52" weight="fill" />
      <rect className={styles.line} x="72" y="20" width="84" height="9" rx="4" />
      <rect className={styles.line} x="72" y="40" width="56" height="7" rx="3" />
      <path className={styles.line} d="M0 78h172v20a10 10 0 0 1-10 10H10A10 10 0 0 1 0 98z" />
    </g>
  </svg>
);
