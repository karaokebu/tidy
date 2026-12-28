import styles from "#/pages/puzzle-admin/ui/VideoProgress/VideoProgress.module.css";
import { useLocale } from "#/shared/lib/locale.ts";

type VideoProgressProps = { value: number | null };

export const VideoProgress = ({ value }: VideoProgressProps) => (
  <progress
    className={styles.progress}
    aria-label={{ en: "Loading the video", ja: "動画を読み込み中" }[useLocale()]}
    value={value ?? undefined}
  />
);
