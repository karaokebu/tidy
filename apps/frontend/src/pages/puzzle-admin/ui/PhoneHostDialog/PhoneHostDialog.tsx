import { useId } from "react";

import styles from "#/pages/puzzle-admin/ui/PhoneHostDialog/PhoneHostDialog.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { ClayBadge, GlassDialog } from "#/shared/ui/index.ts";

export const PhoneHostDialog = () => {
  const locale = useLocale();
  const messageId = useId();

  return (
    <GlassDialog
      openOnMount
      alert
      describedBy={messageId}
      title={{
        en: ["Hosting works best on a computer"],
        ja: ["ホストにはPCが", "おすすめです"],
      }[locale].map((phrase) => (
        <span key={phrase} className={styles.phrase}>
          {phrase}
        </span>
      ))}
    >
      <ClayBadge tone="info" icon="info" />
      <p id={messageId} className={styles.message}>
        {{
          en: ["The video may not play smoothly", "when you host on this phone."],
          ja: ["この端末でホストすると、", "映像の配信が不安定になることがあります。"],
        }[locale].map((line) => (
          <span key={line} className={styles.line}>
            {line}
          </span>
        ))}
      </p>
    </GlassDialog>
  );
};
