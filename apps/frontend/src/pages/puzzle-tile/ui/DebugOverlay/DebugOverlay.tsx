import { useSyncExternalStore } from "react";

import styles from "#/pages/puzzle-tile/ui/DebugOverlay/DebugOverlay.module.css";

import type { DebugMonitor } from "#/pages/puzzle-tile/model/debug-stats.ts";

type DebugOverlayProps = {
  monitor: DebugMonitor;
};

export const DebugOverlay = ({ monitor }: DebugOverlayProps) => {
  const { rows } = useSyncExternalStore(monitor.subscribe, monitor.getSnapshot);
  return (
    <dl className={styles.overlay} aria-hidden="true" translate="no">
      {rows.map(({ label, value }) => (
        <div key={label} className={styles.row}>
          <dt className={styles.label}>{label}</dt>
          <dd className={styles.value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
};
