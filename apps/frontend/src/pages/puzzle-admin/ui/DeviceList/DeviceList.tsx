import styles from "#/pages/puzzle-admin/ui/DeviceList/DeviceList.module.css";
import { DeviceRow } from "#/pages/puzzle-admin/ui/DeviceRow/index.ts";

import type { RoomTile } from "websocket-contract";

type DeviceListProps = {
  tiles: readonly RoomTile[];
  statusOf: (tile: RoomTile) => string;
  onRemove: (id: string) => void;
};

export const DeviceList = ({ tiles, statusOf, onRemove }: DeviceListProps) => (
  <ul className={styles.devices} tabIndex={-1}>
    {tiles.map((tile) => (
      <DeviceRow key={tile.id} tile={tile} status={statusOf(tile)} onRemove={onRemove} />
    ))}
  </ul>
);
