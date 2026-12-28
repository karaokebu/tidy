import { useId, useSyncExternalStore } from "react";

import { backgroundAlert } from "#/pages/puzzle-admin/model/background-alert.ts";
import styles from "#/pages/puzzle-admin/ui/BackgroundDialog/BackgroundDialog.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { ClayBadge, GlassDialog } from "#/shared/ui/index.ts";

export const BackgroundDialog = () => {
  const locale = useLocale();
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
        title={{
          en: ["Keep this tab in front"],
          ja: ["このタブを表示したままに", "してください"],
        }[locale].map((phrase) => (
          <span key={phrase} className={styles.phrase}>
            {phrase}
          </span>
        ))}
      >
        <ClayBadge tone="info" icon="info" />
        <p id={messageId} className={styles.message}>
          {{
            en: ["The phones may freeze while it's hidden."],
            ja: ["タブが隠れていると、", "端末の映像が止まることがあります。"],
          }[locale].map((line) => (
            <span key={line} className={styles.line}>
              {line}
            </span>
          ))}
        </p>
      </GlassDialog>
    )
  );
};
