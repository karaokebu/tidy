import { useRef } from "react";

import { TrashIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/DeviceRow/DeviceRow.module.css";
import { Button, GlassDialog } from "#/shared/ui/index.ts";

import type { RoomTile } from "websocket-contract";

type DeviceRowProps = {
  tile: RoomTile;
  status: string;
  onRemove: (id: string) => void;
};

export const DeviceRow = ({ tile, status, onRemove }: DeviceRowProps) => {
  const confirmRef = useRef<HTMLDialogElement>(null);
  return (
    <li className={styles.device}>
      <span className={styles.letter}>{tile.letter}</span>
      <span className={styles.label}>{tile.label}</span>
      {status && <strong className={styles.status}>{status}</strong>}
      <button
        type="button"
        className={styles.remove}
        aria-label={`Remove ${tile.letter} ${tile.label}${status ? ` (${status})` : ""}`}
        aria-haspopup={tile.connected ? "dialog" : undefined}
        onClick={(event) => {
          if (tile.connected) {
            confirmRef.current?.showModal();
            return;
          }
          event.currentTarget.closest("ul")?.focus();
          onRemove(tile.id);
        }}
      >
        <TrashIcon className={styles.removeIcon} weight="bold" aria-hidden="true" />
        <TrashIcon className={styles.removeIconHover} weight="fill" aria-hidden="true" />
      </button>
      <GlassDialog ref={confirmRef} alert title={`Remove ${tile.letter} ${tile.label}?`}>
        <Button
          variant="primary"
          icon={<TrashIcon weight="bold" aria-hidden="true" />}
          onClick={(event) => {
            const list = event.currentTarget.closest("ul");
            confirmRef.current?.close();
            list?.focus();
            onRemove(tile.id);
          }}
        >
          Remove
        </Button>
      </GlassDialog>
    </li>
  );
};
