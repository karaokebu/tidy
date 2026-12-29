import { useId, type ReactNode } from "react";

import styles from "#/widgets/how-to-play/ui/PhoneShape/PhoneShape.module.css";

type PhoneShapeProps = {
  kind: "iphone" | "android";
  width: number;
  height: number;
  body: string;
  screen: string;
  children?: ReactNode;
};

export const PhoneShape = ({ kind, width, height, body, screen, children }: PhoneShapeProps) => {
  const clipId = useId();
  const unit = Math.min(width / 48, 1.25);
  const inset = (kind === "iphone" ? 3 : 2.5) * unit;
  const radius = (kind === "iphone" ? 12 : 6) * unit;
  const glass = {
    height: height - inset * 2,
    rx: radius - inset,
    width: width - inset * 2,
    x: -width / 2 + inset,
    y: -height / 2 + inset,
  };

  return (
    <>
      <rect
        className={styles.key}
        x={width / 2 - unit}
        y={-height / 4}
        width={2.5 * unit}
        height={15 * unit}
        rx={unit}
      />
      <rect
        className={styles.key}
        x={kind === "iphone" ? -width / 2 - 1.5 * unit : width / 2 - unit}
        y={-height / 4 - 12 * unit}
        width={2.5 * unit}
        height={8 * unit}
        rx={unit}
      />
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={radius} fill={body} />
      <rect {...glass} fill={screen} />
      {children !== undefined && (
        <>
          <clipPath id={clipId}>
            <rect {...glass} />
          </clipPath>
          <g clipPath={`url(#${clipId})`}>{children}</g>
        </>
      )}
      {kind === "iphone" ? (
        <rect
          className={styles.cutout}
          x={-7 * unit}
          y={-height / 2 + 6.5 * unit}
          width={14 * unit}
          height={4.5 * unit}
          rx={2.25 * unit}
        />
      ) : (
        <circle className={styles.cutout} cy={-height / 2 + 7.5 * unit} r={2.2 * unit} />
      )}
      <rect
        className={styles.bar}
        x={(kind === "iphone" ? -8 : -6) * unit}
        y={height / 2 - 7.5 * unit}
        width={(kind === "iphone" ? 16 : 12) * unit}
        height={(kind === "iphone" ? 1.8 : 1.4) * unit}
        rx={unit}
      />
    </>
  );
};
