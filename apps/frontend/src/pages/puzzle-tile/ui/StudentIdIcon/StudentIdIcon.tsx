import styles from "#/pages/puzzle-tile/ui/StudentIdIcon/StudentIdIcon.module.css";

export const StudentIdIcon = () => (
  <svg className={styles.icon} viewBox="0 0 108 172" aria-hidden="true">
    <rect className={styles.card} width="108" height="172" rx="10" />
    <g transform="rotate(90) translate(0 -108)">
      <path className={styles.band} d="M0 10A10 10 0 0 1 10 0h152a10 10 0 0 1 10 10v18H0z" />
      <path className={styles.cap} d="m25 6 15 6-15 6-15-6zm-8 10v4c2 3 14 3 16 0v-4l-8 3z" />
      <rect className={styles.onBand} x="48" y="10" width="60" height="8" rx="4" />
      <rect className={styles.photo} x="14" y="40" width="44" height="54" rx="5" />
      <circle className={styles.person} cx="36" cy="59" r="8" />
      <path className={styles.person} d="M20 94c0-12 7-18 16-18s16 6 16 18z" />
      <rect className={styles.line} x="70" y="46" width="86" height="9" rx="4" />
      <rect className={styles.line} x="70" y="66" width="64" height="7" rx="3" />
      <rect className={styles.line} x="70" y="82" width="74" height="7" rx="3" />
    </g>
  </svg>
);
