import { useRef } from "react";

import { CaretUpDownIcon } from "@phosphor-icons/react";

import { DeviceList } from "#/pages/puzzle-admin/ui/DeviceList/index.ts";
import styles from "#/pages/puzzle-admin/ui/DevicePanel/DevicePanel.module.css";
import { RollingNumber } from "#/pages/puzzle-admin/ui/RollingNumber/index.ts";
import { useLocale } from "#/shared/lib/locale.ts";
import { Button, GlassDialog, Ink } from "#/shared/ui/index.ts";

import type { AdminClient } from "#/pages/puzzle-admin/model/admin-client.ts";

import type { RoomTile } from "websocket-contract";

type DevicePanelProps = {
  tiles: readonly RoomTile[];
  statusOf: (tile: RoomTile) => string;
  lettersShown: boolean;
  client: Pick<AdminClient, "remove" | "showLetters">;
};

export const DevicePanel = ({
  tiles,
  statusOf,
  lettersShown,

  client,
}: DevicePanelProps) => {
  const locale = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const list = (
    <DeviceList
      tiles={tiles}
      statusOf={statusOf}
      onRemove={(id) => {
        client.remove(id);
      }}
    />
  );
  const unit = { en: tiles.length === 1 ? " phone" : " phones", ja: "台" }[locale];
  const signs = (
    <Button
      className={styles.toggle}
      size="compact"
      onClick={() => {
        client.showLetters(!lettersShown);
      }}
    >
      {
        {
          en: lettersShown ? "Hide signs" : "Show signs",
          ja: lettersShown ? "記号を非表示" : "記号を表示",
        }[locale]
      }
    </Button>
  );
  return (
    <div className={styles.panel}>
      {tiles.length > 0 && (
        <div className={styles.header}>
          <p className={styles.count}>
            <Ink>
              <RollingNumber value={tiles.length} />
              <span>{unit}</span>
            </Ink>
          </p>
          <div className={styles.signs}>{signs}</div>
          <Button
            className={styles.open}
            size="compact"
            aria-label={{ en: "Show all phones", ja: "すべての端末を表示" }[locale]}
            aria-haspopup="dialog"
            onClick={() => {
              dialogRef.current?.showModal();
            }}
          >
            <CaretUpDownIcon weight="bold" aria-hidden="true" />
          </Button>
        </div>
      )}
      {list}
      <GlassDialog ref={dialogRef} title={`${tiles.length}${unit}`} titleAction={signs}>
        <div className={styles.all}>{list}</div>
      </GlassDialog>
    </div>
  );
};
