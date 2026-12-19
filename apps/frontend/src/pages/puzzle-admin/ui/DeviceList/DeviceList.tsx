import { TrashIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/DeviceList/DeviceList.module.css";

import type { RoomTile } from "websocket-contract";

type DeviceListProps = {
  tiles: readonly RoomTile[];
  statusOf?: (tile: RoomTile) => string;
  onRemove: (id: string) => void;
};

export const DeviceList = ({ tiles, statusOf, onRemove }: DeviceListProps) => (
  <ul className={styles.devices} tabIndex={-1}>
    {tiles.map((tile) => {
      const status = statusOf?.(tile) ?? "";
      return (
        <li key={tile.id} className={styles.device}>
          <span className={styles.label}>{tile.label}</span>
          {status && <strong className={styles.status}>{status}</strong>}
          <button
            type="button"
            className={styles.remove}
            aria-label={`Remove ${tile.label}${status ? ` (${status})` : ""}`}
            onClick={(event) => {
              event.currentTarget.closest("ul")?.focus();
              onRemove(tile.id);
            }}
          >
            <TrashIcon className={styles.removeIcon} weight="bold" aria-hidden="true" />
            <TrashIcon className={styles.removeIconHover} weight="fill" aria-hidden="true" />
          </button>
        </li>
      );
    })}
  </ul>
);
