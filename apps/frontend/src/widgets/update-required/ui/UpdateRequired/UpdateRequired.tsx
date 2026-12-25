import { APP_NAME } from "#/shared/config/index.ts";
import { ClayBadge, HomeButton, Ink, Screen } from "#/shared/ui/index.ts";
import styles from "#/widgets/update-required/ui/UpdateRequired/UpdateRequired.module.css";

import type { Platform } from "#/shared/lib/platform.ts";

type UpdateRequiredProps = {
  platform: Platform;
};

export const UpdateRequired = ({ platform }: UpdateRequiredProps) => {
  const os = { Android: null, PC: null, iPad: "iPadOS", iPhone: "iOS" }[platform];
  return (
    <Screen heading={<h1>{`Update ${os ?? "your browser"} to play`}</h1>} actions={<HomeButton />}>
      <ClayBadge tone="danger" icon="cross" />
      <p className={styles.note}>
        <Ink>
          <span translate="no">{APP_NAME}</span>{" "}
          <span>
            {os ? `needs ${os} 26.4 or later.` : "needs a newer browser to show the picture."}
          </span>
        </Ink>
      </p>
    </Screen>
  );
};
