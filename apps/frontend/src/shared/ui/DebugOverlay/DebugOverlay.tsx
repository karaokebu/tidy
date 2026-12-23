import { useSyncExternalStore } from "react";

import styles from "#/shared/ui/DebugOverlay/DebugOverlay.module.css";

import type { DebugRow } from "#/shared/lib/debug-rows.ts";

type DebugOverlayProps = {
  monitor: {
    subscribe: (listener: () => void) => () => void;
    getSnapshot: () => { rows: DebugRow[] };
  };
};

export const DebugOverlay = ({ monitor }: DebugOverlayProps) => {
  const { rows } = useSyncExternalStore(monitor.subscribe, monitor.getSnapshot);
  return (
    <dl className={styles.overlay} aria-hidden="true">
      {rows.map(({ label, value }) => (
        <div key={label} className={styles.row}>
          <dt className={styles.label}>{label}</dt>
          <dd className={styles.value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
};
