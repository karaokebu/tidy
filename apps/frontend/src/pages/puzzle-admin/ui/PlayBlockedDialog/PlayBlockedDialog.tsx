import { useId } from "react";

import { PlayIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/PlayBlockedDialog/PlayBlockedDialog.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { Button, GlassDialog } from "#/shared/ui/index.ts";

type PlayBlockedDialogProps = {
  message: string;
  prepare: () => void;
  playAction: (form: FormData) => void;
};

export const PlayBlockedDialog = ({ message, prepare, playAction }: PlayBlockedDialogProps) => {
  const locale = useLocale();
  const messageId = useId();

  return (
    <GlassDialog
      openOnMount
      alert
      describedBy={messageId}
      title={{ en: "Tap to play", ja: "タップして再生" }[locale]}
    >
      <p id={messageId} className={styles.message}>
        {message}
      </p>
      <form
        action={playAction}
        onSubmit={(event) => {
          event.currentTarget.closest("dialog")?.close();
        }}
      >
        <input type="hidden" name="source" value="blocked" />
        <Button
          type="submit"
          variant="primary"
          icon={<PlayIcon weight="fill" aria-hidden="true" />}
          onClick={prepare}
        >
          {{ en: "Play the video", ja: "動画を再生" }[locale]}
        </Button>
      </form>
    </GlassDialog>
  );
};
