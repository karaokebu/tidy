import { useSyncExternalStore } from "react";

import styles from "#/shared/ui/DebugOverlay/DebugOverlay.module.css";

type DebugOverlayProps = {
  monitor: {
    getSnapshot: () => { rows: readonly { label: string; value: string }[] };
    subscribe: (listener: () => void) => () => void;
  };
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
