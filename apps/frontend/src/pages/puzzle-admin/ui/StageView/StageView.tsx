import type { ReactNode } from "react";

import { cropMarks } from "#/pages/puzzle-admin/model/preview.ts";
import styles from "#/pages/puzzle-admin/ui/StageView/StageView.module.css";

import type {
  PublishController,
  PublishSnapshot,
} from "#/pages/puzzle-admin/model/publish-controller.ts";

type StageViewProps = {
  publisher: PublishController;
  publishing: PublishSnapshot;
  label: string;
  crops: boolean;
  children?: ReactNode;
  footer?: ReactNode;
};

export const StageView = ({
  publisher,
  publishing,
  label,
  crops,
  children,
  footer,
}: StageViewProps) => {
  const { source } = publishing;
  const aspect = source ? source.width / source.height : 16 / 9;

  return (
    <div className={styles.area}>
      <div
        className={styles.stage}
        style={{
          aspectRatio: aspect,
          width: `min(100cqw - var(--stage-reserve-inline, 0px), (100cqh - var(--stage-reserve, 0px)) * ${aspect})`,
        }}
        data-camera-off={publishing.kind === "camera" && publishing.paused ? "" : undefined}
      >
        <canvas
          ref={publisher.attachSourcePreview}
          className={styles.preview}
          role="img"
          aria-label={label}
        />
        {crops && source && publishing.crops.length > 0 && (
          <svg
            className={styles.crops}
            viewBox={`0 0 ${source.width} ${source.height}`}
            role="img"
            aria-label={`Where the ${publishing.crops.length} phones are in the video`}
          >
            {cropMarks(source, publishing.crops).map((mark) => (
              <g key={mark.track}>
                <rect {...mark.rect} />
                <line {...mark.marker} />
              </g>
            ))}
          </svg>
        )}
        <div className={styles.actions}>{children}</div>
      </div>
      {footer}
    </div>
  );
};
