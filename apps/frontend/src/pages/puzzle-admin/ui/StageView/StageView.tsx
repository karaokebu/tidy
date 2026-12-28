import type { ReactNode } from "react";

import { cropMarks } from "#/pages/puzzle-admin/model/preview.ts";
import { PreparationRing } from "#/pages/puzzle-admin/ui/PreparationRing/index.ts";
import styles from "#/pages/puzzle-admin/ui/StageView/StageView.module.css";
import { useLocale } from "#/shared/lib/locale.ts";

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
  const { source, preparedPercent } = publishing;
  const locale = useLocale();
  const aspect = source ? source.width / source.height : 16 / 9;

  return (
    <div className={styles.area}>
      <div
        className={styles.stage}
        style={{
          aspectRatio: aspect,
          width: `min(100cqw - var(--stage-reserve-inline, 0px), (100cqh - var(--stage-reserve, 0px)) * ${aspect})`,
        }}
        data-source-off={publishing.kind !== "file" && publishing.paused ? "" : undefined}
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
            aria-label={
              {
                en: `Where the ${publishing.crops.length} phones are in the video`,
                ja: `映像内の端末${publishing.crops.length}台の位置`,
              }[locale]
            }
          >
            {cropMarks(source, publishing.crops).map((mark) => (
              <g key={mark.id}>
                <rect {...mark.rect} />
                <line {...mark.marker} />
              </g>
            ))}
          </svg>
        )}
        {preparedPercent !== null && (
          <div className={styles.preparation}>
            <PreparationRing percent={preparedPercent} />
          </div>
        )}
        <div className={styles.actions}>{children}</div>
      </div>
      {footer}
    </div>
  );
};
