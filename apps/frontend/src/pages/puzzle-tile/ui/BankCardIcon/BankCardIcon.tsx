import styles from "#/pages/puzzle-tile/ui/BankCardIcon/BankCardIcon.module.css";

type BankCardIconProps = {
  className?: string;
};

export const BankCardIcon = ({ className }: BankCardIconProps) => (
  <svg
    className={className ? `${styles.icon} ${className}` : styles.icon}
    viewBox="0 0 108 172"
    aria-hidden="true"
  >
    <rect className={styles.card} width="108" height="172" rx="10" />
    <g transform="rotate(90) translate(0 -108)">
      <rect className={styles.chip} x="16" y="36" width="26" height="20" rx="4" />
      <path className={styles.contacts} d="M16 46h9m8 0h9M25 36v20m8-20v20" />
      <path className={styles.contactless} d="M50 41q3 5 0 10m6-13q5 8 0 16m6-19q7 11 0 22" />
      <rect className={styles.line} x="16" y="68" width="28" height="7" rx="3" />
      <rect className={styles.line} x="53" y="68" width="28" height="7" rx="3" />
      <rect className={styles.line} x="90" y="68" width="28" height="7" rx="3" />
      <rect className={styles.line} x="127" y="68" width="28" height="7" rx="3" />
      <rect className={styles.line} x="16" y="86" width="56" height="6" rx="3" />
    </g>
  </svg>
);
