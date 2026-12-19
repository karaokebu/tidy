import { useState } from "react";

import { ArrowsHorizontalIcon } from "@phosphor-icons/react";

import {
  CARD_WIDTH_MIN_PX,
  cardWidthForKey,
  clampCardWidth,
} from "#/pages/puzzle-tile/model/device-catalog.ts";
import styles from "#/pages/puzzle-tile/ui/CardCalibration/CardCalibration.module.css";
import { StudentIdIcon } from "#/pages/puzzle-tile/ui/StudentIdIcon/index.ts";

type CardCalibrationProps = {
  formId: string;
  initialWidthPx: number;
  onConfirm: (cardWidthPx: number) => void;
};

export const CardCalibration = ({ formId, initialWidthPx, onConfirm }: CardCalibrationProps) => {
  const [widthPx, setWidthPx] = useState(() => clampCardWidth(initialWidthPx, window.innerWidth));
  return (
    <form
      id={formId}
      className={styles.root}
      action={() => {
        onConfirm(widthPx);
      }}
    >
      <div
        className={styles.stage}
        role="slider"
        tabIndex={0}
        aria-label="Card width"
        aria-valuemin={CARD_WIDTH_MIN_PX}
        aria-valuemax={Math.max(Math.round(window.innerWidth), CARD_WIDTH_MIN_PX)}
        aria-valuenow={Math.round(widthPx)}
        onClick={(event) => {
          setWidthPx(
            clampCardWidth(
              event.clientX - event.currentTarget.getBoundingClientRect().left,
              event.currentTarget.clientWidth,
            ),
          );
        }}
        onPointerDown={(event) => {
          if (event.target instanceof Element && event.target.closest(`.${styles.handle}`)) {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            setWidthPx(
              clampCardWidth(
                event.clientX - event.currentTarget.getBoundingClientRect().left,
                event.currentTarget.clientWidth,
              ),
            );
          }
        }}
        onKeyDown={(event) => {
          const next = cardWidthForKey(event.key, widthPx, event.currentTarget.clientWidth);
          if (next !== null) {
            event.preventDefault();
            setWidthPx(next);
          }
        }}
      >
        <div className={styles.card} style={{ width: `${widthPx}px` }}>
          <StudentIdIcon className={styles.model} />
          <span className={styles.handle}>
            <ArrowsHorizontalIcon weight="bold" aria-hidden="true" />
          </span>
        </div>
      </div>
    </form>
  );
};
