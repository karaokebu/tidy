import { useMemo } from "react";

import { encode } from "uqr";

import styles from "#/pages/puzzle-admin/ui/QrCode/QrCode.module.css";

type QrCodeProps = {
  value: string;
  label: string;
};

export const QrCode = ({ value, label }: QrCodeProps) => {
  const { path, size } = useMemo(() => {
    const qr = encode(value, { border: 2, ecc: "M" });
    const d = qr.data
      .flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : [])))
      .join("");
    return { path: d, size: qr.size };
  }, [value]);

  return (
    <svg
      className={styles.qr}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} className={styles.light} />
      <path d={path} className={styles.dark} />
    </svg>
  );
};
