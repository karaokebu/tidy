import styles from "#/pages/puzzle-tile/ui/TransitCardIcon/TransitCardIcon.module.css";

export const TransitCardIcon = () => (
  <svg className={styles.icon} viewBox="0 0 108 172" aria-hidden="true">
    <rect className={styles.card} width="108" height="172" rx="10" />
    <g transform="rotate(90) translate(0 -108)">
      <path className={styles.arrow} d="M22 8H11m3-3-3 3 3 3" />
      <path className={styles.panel} d="M14 23h54l40 71H14z" />
      <rect className={styles.name} x="20" y="80" width="68" height="9" rx="4" />
      <rect className={styles.mark} x="130" y="11" width="32" height="14" rx="7" />
      <circle className={styles.ring} cx="132" cy="18" r="8" />
      <circle className={styles.mark} cx="151" cy="31" r="2" />
      <circle className={styles.mark} cx="158" cy="31" r="2" />
    </g>
  </svg>
);
