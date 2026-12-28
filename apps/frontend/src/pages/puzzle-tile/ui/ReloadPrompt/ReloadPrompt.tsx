import { ArrowClockwiseIcon } from "@phosphor-icons/react";

import { revealOnGesture } from "#/pages/puzzle-tile/model/edge-swipe.ts";
import styles from "#/pages/puzzle-tile/ui/ReloadPrompt/ReloadPrompt.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { Button } from "#/shared/ui/index.ts";

export const ReloadPrompt = () => {
  const locale = useLocale();
  return (
    <Button
      ref={revealOnGesture}
      popover="manual"
      variant="primary"
      className={styles.prompt}
      icon={<ArrowClockwiseIcon weight="bold" aria-hidden="true" />}
      onClick={() => {
        window.location.reload();
      }}
    >
      {{ en: "Reload", ja: "再読み込み" }[locale]}
    </Button>
  );
};
