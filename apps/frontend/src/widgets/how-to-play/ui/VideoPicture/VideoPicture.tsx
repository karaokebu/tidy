import styles from "#/widgets/how-to-play/ui/VideoPicture/VideoPicture.module.css";

export const VideoPicture = () => (
  <>
    <circle className={styles.sun} cy={-4} r={15} />
    <path className={styles.hill} d="M-140 70V14C-100 -2 -60 26 -20 12S60 -4 140 10V70z" />
  </>
);
