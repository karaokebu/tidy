import styles from "#/pages/puzzle-tile/ui/UpdateRequired/UpdateRequired.module.css";
import { APP_NAME } from "#/shared/config/index.ts";
import { ClayBadge, HomeButton, Ink, Screen } from "#/shared/ui/index.ts";

import type { Detection } from "#/pages/puzzle-tile/model/device-catalog.ts";

type UpdateRequiredProps = {
  platform: Detection["platform"];
};

export const UpdateRequired = ({ platform }: UpdateRequiredProps) => {
  const os = { Android: null, PC: null, iPad: "iPadOS", iPhone: "iOS" }[platform];
  return (
    <Screen heading={<h1>Update {os ?? "your browser"} to play</h1>} actions={<HomeButton />}>
      <ClayBadge tone="danger" icon="cross" />
      <p className={styles.note}>
        <Ink>
          <span translate="no">{APP_NAME}</span>{" "}
          {os ? `needs ${os} 26.4 or later.` : "needs a newer browser to show the picture."}
        </Ink>
      </p>
      {os && (
        <p className={styles.path}>
          <Ink>Settings → General → Software Update</Ink>
        </p>
      )}
    </Screen>
  );
};
