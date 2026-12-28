import { useActionState } from "react";

import { CheckIcon, CopyIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/RoomCode/RoomCode.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { Ink, LiveStatus, VisuallyHidden } from "#/shared/ui/index.ts";

type RoomCodeProps = {
  roomId: string;
  surface?: "backdrop" | "glass";
};

export const RoomCode = ({ roomId, surface = "backdrop" }: RoomCodeProps) => {
  const locale = useLocale();
  const [copy, copyAction] = useActionState(
    async (previous: { count: number; copied: boolean }) => {
      try {
        await navigator.clipboard.writeText(roomId.toUpperCase());
        return { copied: true, count: previous.count + 1 };
      } catch {
        return { copied: false, count: previous.count + 1 };
      }
    },
    { copied: false, count: 0 },
  );

  return (
    <form action={copyAction}>
      <button
        type="submit"
        className={styles.code}
        aria-label={
          {
            en: `Copy room code ${roomId.toUpperCase()}`,
            ja: `ルームコード${roomId.toUpperCase()}をコピー`,
          }[locale]
        }
      >
        {surface === "glass" ? (
          <span className={styles.letters}>{roomId}</span>
        ) : (
          <span className={styles.lettersOnBackdrop}>
            <Ink>{roomId}</Ink>
          </span>
        )}
        <span key={copy.count} className={copy.copied ? styles.copied : styles.icons}>
          <CopyIcon weight="bold" aria-hidden="true" className={styles.copyIcon} />
          <CheckIcon weight="bold" aria-hidden="true" className={styles.checkIcon} />
        </span>
      </button>
      <LiveStatus className={styles.status}>
        <VisuallyHidden>
          {copy.count > 0 &&
            {
              en: copy.copied ? "Copied" : "Couldn't copy",
              ja: copy.copied ? "コピーしました" : "コピーできませんでした",
            }[locale]}
        </VisuallyHidden>
      </LiveStatus>
    </form>
  );
};
