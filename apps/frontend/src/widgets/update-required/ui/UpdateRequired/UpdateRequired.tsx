import { APP_NAME } from "#/shared/config/index.ts";
import { useLocale } from "#/shared/lib/locale.ts";
import { ClayBadge, HomeButton, Ink, Screen } from "#/shared/ui/index.ts";
import styles from "#/widgets/update-required/ui/UpdateRequired/UpdateRequired.module.css";

import type { Platform } from "#/shared/lib/platform.ts";

type UpdateRequiredProps = {
  platform: Platform;
};

export const UpdateRequired = ({ platform }: UpdateRequiredProps) => {
  const locale = useLocale();
  const os = { Android: null, PC: null, iPad: "iPadOS", iPhone: "iOS" }[platform];
  return (
    <Screen
      heading={
        <h1>
          {
            {
              en: `Update ${os ?? "your browser"} to play`,
              ja: `${os ?? "ブラウザ"}を更新してください`,
            }[locale]
          }
        </h1>
      }
      actions={<HomeButton />}
    >
      <ClayBadge tone="danger" icon="cross" />
      <p className={styles.note}>
        <Ink>
          <span translate="no">{APP_NAME}</span>
          <span>
            {
              {
                en: os
                  ? ` needs ${os} 26.4 or later.`
                  : " needs a newer browser to show the picture.",
                ja: os
                  ? `で遊ぶには、${os} 26.4以降が必要です。`
                  : "で映像を表示するには、新しいブラウザが必要です。",
              }[locale]
            }
          </span>
        </Ink>
      </p>
    </Screen>
  );
};
