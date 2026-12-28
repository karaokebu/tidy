import { useRef } from "react";

import { QuestionIcon } from "@phosphor-icons/react";

import { useLocale } from "#/shared/lib/locale.ts";
import { Button, GlassDialog } from "#/shared/ui/index.ts";
import styles from "#/widgets/how-to-play/ui/HelpButton/HelpButton.module.css";
import { HowToPlay } from "#/widgets/how-to-play/ui/HowToPlay/index.ts";

export const HelpButton = () => {
  const locale = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <Button
        className={styles.open}
        aria-label={{ en: "How to play", ja: "遊び方" }[locale]}
        aria-haspopup="dialog"
        onClick={() => {
          dialogRef.current?.showModal();
        }}
      >
        <QuestionIcon weight="bold" aria-hidden="true" />
      </Button>
      <GlassDialog
        ref={dialogRef}
        title={{ en: "Match up, then pinch", ja: "映像を合わせて、つまむ" }[locale]}
      >
        <HowToPlay />
      </GlassDialog>
    </>
  );
};
