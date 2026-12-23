import type { Ref } from "react";

import { ShuffleIcon } from "@phosphor-icons/react";

import { Button, GlassDialog } from "#/shared/ui/index.ts";

type ShuffleDialogProps = {
  ref: Ref<HTMLDialogElement>;
  startAction: (form: FormData) => void;
  starting: boolean;
  canStart: boolean;
  message: string;
};

export const ShuffleDialog = ({
  ref,
  startAction,
  starting,
  canStart,
  message,
}: ShuffleDialogProps) => (
  <GlassDialog ref={ref} title="Shuffle and start over?">
    <form action={startAction}>
      <input type="hidden" name="image" value="live" />
      <Button
        type="submit"
        variant="primary"
        pending={starting}
        disabled={!canStart}
        icon={<ShuffleIcon weight="bold" aria-hidden="true" />}
      >
        Shuffle
      </Button>
    </form>
    {message !== "" && <p role="alert">{message}</p>}
  </GlassDialog>
);
