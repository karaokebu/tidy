import { useId, useSyncExternalStore } from "react";

import { backgroundAlert } from "#/pages/puzzle-admin/model/background-alert.ts";
import styles from "#/pages/puzzle-admin/ui/BackgroundDialog/BackgroundDialog.module.css";
import { ClayBadge, GlassDialog } from "#/shared/ui/index.ts";

export const BackgroundDialog = () => {
  const { returnedAt } = useSyncExternalStore(
    backgroundAlert.subscribe,
    backgroundAlert.getSnapshot,
  );
  const messageId = useId();

  return (
    returnedAt !== null && (
      <GlassDialog
        key={returnedAt}
        openOnMount
        alert
        describedBy={messageId}
        title="Keep this tab in front"
      >
        <span className={styles.badge}>
          <ClayBadge tone="info" icon="info" />
        </span>
        <p id={messageId} className={styles.message}>
          The phones may freeze while it&apos;s hidden
        </p>
      </GlassDialog>
    )
  );
};
