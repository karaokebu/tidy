import { useRef } from "react";

import { QuestionIcon } from "@phosphor-icons/react";

import { Button, GlassDialog } from "#/shared/ui/index.ts";
import styles from "#/widgets/how-to-play/ui/HelpButton/HelpButton.module.css";
import { HowToPlay } from "#/widgets/how-to-play/ui/HowToPlay/index.ts";

export const HelpButton = () => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <Button
        className={styles.open}
        aria-label="How to play"
        aria-haspopup="dialog"
        onClick={() => {
          dialogRef.current?.showModal();
        }}
      >
        <QuestionIcon weight="bold" aria-hidden="true" />
      </Button>
      <GlassDialog ref={dialogRef} title="Match up, then pinch">
        <HowToPlay />
      </GlassDialog>
    </>
  );
};
