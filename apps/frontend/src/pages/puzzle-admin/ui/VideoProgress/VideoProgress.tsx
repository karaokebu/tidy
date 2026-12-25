import styles from "#/pages/puzzle-admin/ui/VideoProgress/VideoProgress.module.css";

type VideoProgressProps = { value: number | null };

export const VideoProgress = ({ value }: VideoProgressProps) => (
  <progress className={styles.progress} aria-label="Loading the video" value={value ?? undefined} />
);
