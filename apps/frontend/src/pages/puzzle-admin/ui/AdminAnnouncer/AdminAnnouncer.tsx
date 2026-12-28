import styles from "#/pages/puzzle-admin/ui/AdminAnnouncer/AdminAnnouncer.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { LiveStatus, VisuallyHidden } from "#/shared/ui/index.ts";

type AdminAnnouncerProps = {
  starting: boolean;
  solved: boolean;
  joined: number | null;
  inRoom: number | null;
};

export const AdminAnnouncer = ({ starting, solved, joined, inRoom }: AdminAnnouncerProps) => {
  const locale = useLocale();
  return (
    <LiveStatus className={styles.announcer}>
      <VisuallyHidden>
        {[
          starting && { en: "Starting…", ja: "開始中…" }[locale],
          solved && { en: "Puzzle solved.", ja: "パズルが完成しました。" }[locale],
          joined !== null &&
            {
              en: `${joined} ${joined === 1 ? "phone" : "phones"} joined`,
              ja: `${joined}台が参加中`,
            }[locale],
          inRoom !== null &&
            {
              en: `${inRoom} ${inRoom === 1 ? "phone" : "phones"} in the room`,
              ja: `ルームに${inRoom}台`,
            }[locale],
        ]
          .filter(Boolean)
          .join(" ")}
      </VisuallyHidden>
    </LiveStatus>
  );
};
