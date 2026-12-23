import { useRef, useState } from "react";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";

import {
  CARD_WIDTH_MIN_PX,
  RULER_PX_PER_CARD_PX,
  cardWidthForKey,
  clampCardWidth,
} from "#/pages/puzzle-tile/model/device-catalog.ts";
import styles from "#/pages/puzzle-tile/ui/CardCalibration/CardCalibration.module.css";
import { StudentIdIcon } from "#/pages/puzzle-tile/ui/StudentIdIcon/index.ts";
import { holdToRepeat } from "#/shared/lib/interaction.ts";
import { Button } from "#/shared/ui/index.ts";

type CardCalibrationProps = {
  formId: string;
  initialWidthPx: number;
  onConfirm: (cardWidthPx: number) => void;
};

export const CardCalibration = ({ formId, initialWidthPx, onConfirm }: CardCalibrationProps) => {
  const [widthPx, setWidthPx] = useState(() => clampCardWidth(initialWidthPx, window.innerWidth));
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number } | null>(null);
  return (
    <form
      id={formId}
      className={styles.root}
      action={() => {
        onConfirm(widthPx);
      }}
    >
      <div className={styles.controls}>
        <Button
          ref={holdToRepeat}
          className={styles.step}
          aria-label="Narrower"
          onClick={() => {
            const maxPx = stage.current?.clientWidth ?? window.innerWidth;
            setWidthPx((current) => clampCardWidth(current - 1, maxPx));
          }}
        >
          <CaretLeftIcon weight="bold" aria-hidden="true" />
        </Button>
        <div
          className={styles.ruler}
          role="slider"
          tabIndex={0}
          aria-label="Card width"
          aria-valuemin={CARD_WIDTH_MIN_PX}
          aria-valuemax={Math.max(Math.round(window.innerWidth), CARD_WIDTH_MIN_PX)}
          aria-valuenow={Math.round(widthPx)}
          onPointerDown={(event) => {
            if (drag.current === null) {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { pointerId: event.pointerId, x: event.clientX };
            }
          }}
          onPointerMove={(event) => {
            if (drag.current?.pointerId === event.pointerId) {
              const movedPx = (event.clientX - drag.current.x) / RULER_PX_PER_CARD_PX;
              const maxPx = stage.current?.clientWidth ?? window.innerWidth;
              drag.current.x = event.clientX;
              setWidthPx((current) => clampCardWidth(current + movedPx, maxPx));
            }
          }}
          onLostPointerCapture={(event) => {
            if (drag.current?.pointerId === event.pointerId) {
              drag.current = null;
            }
          }}
          onKeyDown={(event) => {
            const next = cardWidthForKey(
              event.key,
              widthPx,
              stage.current?.clientWidth ?? window.innerWidth,
            );
            if (next !== null) {
              event.preventDefault();
              setWidthPx(next);
            }
          }}
        >
          <span
            className={styles.ticks}
            style={{ backgroundPositionX: `${widthPx * RULER_PX_PER_CARD_PX}px` }}
          />
        </div>
        <Button
          ref={holdToRepeat}
          className={styles.step}
          aria-label="Wider"
          onClick={() => {
            const maxPx = stage.current?.clientWidth ?? window.innerWidth;
            setWidthPx((current) => clampCardWidth(current + 1, maxPx));
          }}
        >
          <CaretRightIcon weight="bold" aria-hidden="true" />
        </Button>
      </div>
      <div ref={stage} className={styles.stage}>
        <div className={styles.card} style={{ width: `${widthPx}px` }}>
          <StudentIdIcon className={styles.model} />
        </div>
      </div>
    </form>
  );
};
