import styles from "#/pages/puzzle-admin/ui/ConnectionStatus/ConnectionStatus.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { LiveStatus } from "#/shared/ui/index.ts";

import type { ConnectionStatus as Status } from "#/shared/lib/realtime.ts";

type ConnectionStatusProps = { status: Status };

export const ConnectionStatus = ({ status }: ConnectionStatusProps) => (
  <LiveStatus className={styles.connection}>
    {
      {
        en: {
          closed: "",
          connecting: "Connecting…",
          full: "This room is full",
          open: "",
          reconnecting: "Connection lost. Reconnecting…",
          rejected: "Someone else is hosting this room",
          removed: "Connection closed",
          replaced: "Open in another tab",
        },
        ja: {
          closed: "",
          connecting: "接続中…",
          full: "このルームは満員です",
          open: "",
          reconnecting: "接続が切れました。再接続中…",
          rejected: "このルームには別のホストがいます",
          removed: "接続が切れました",
          replaced: "別のタブで開いています",
        },
      }[useLocale()][status]
    }
  </LiveStatus>
);
