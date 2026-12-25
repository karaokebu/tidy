import { ArrowClockwiseIcon } from "@phosphor-icons/react";

import { Button } from "#/shared/ui/index.ts";
import { revealOnEdgeSwipe } from "#/widgets/reload-prompt/model/edge-swipe.ts";
import styles from "#/widgets/reload-prompt/ui/ReloadPrompt/ReloadPrompt.module.css";

export const ReloadPrompt = () => (
  <Button
    ref={revealOnEdgeSwipe}
    popover="manual"
    variant="primary"
    className={styles.prompt}
    icon={<ArrowClockwiseIcon weight="bold" aria-hidden="true" />}
    onClick={() => {
      window.location.reload();
    }}
  >
    Reload
  </Button>
);
