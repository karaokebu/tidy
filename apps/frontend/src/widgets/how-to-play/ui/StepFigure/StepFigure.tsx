import { useId } from "react";

import { useLocale } from "#/shared/lib/locale.ts";
import { PhoneShape } from "#/widgets/how-to-play/ui/PhoneShape/index.ts";
import styles from "#/widgets/how-to-play/ui/StepFigure/StepFigure.module.css";
import { VideoPicture } from "#/widgets/how-to-play/ui/VideoPicture/index.ts";

type StepFigureProps = {
  scene: "prepare" | "join" | "start" | "pinch";
};

export const StepFigure = ({ scene }: StepFigureProps) => {
  const locale = useLocale();
  const bodyId = useId();
  const screenId = useId();
  const displayId = useId();
  const body = `url(#${bodyId})`;
  const screen = `url(#${screenId})`;
  return (
    <svg className={styles.figure} viewBox="0 0 304 244" aria-hidden="true">
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className={styles.bodyTop} />
          <stop offset="1" className={styles.bodyBottom} />
        </linearGradient>
        <linearGradient id={screenId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className={styles.screenStart} />
          <stop offset="1" className={styles.screenEnd} />
        </linearGradient>
        <clipPath id={displayId}>
          <rect x={-57} y={-37} width={114} height={70} rx={5} />
        </clipPath>
      </defs>
      <g
        className={scene === "pinch" ? styles.gone : styles.mover}
        style={{
          translate: {
            join: "152px 58px",
            pinch: "152px 24px",
            prepare: "112px 58px",
            start: "152px 58px",
          }[scene],
        }}
      >
        <g className={styles.device}>
          <rect x={-62} y={-42} width={124} height={80} rx={9} fill={body} />
          <rect x={-57} y={-37} width={114} height={70} rx={5} fill={screen} />
          <rect x={-76} y={40} width={152} height={9} rx={4.5} fill={body} />
        </g>
        <g className={scene === "start" ? styles.on : styles.off}>
          <g clipPath={`url(#${displayId})`}>
            <g transform="translate(-14 -2) scale(0.6)">
              <VideoPicture />
            </g>
          </g>
          <rect
            className={scene === "start" ? styles.frame : styles.outline}
            x={-42.8}
            y={-30.8}
            width={28.8}
            height={57.6}
            rx={4}
          />
          <rect
            className={scene === "start" ? styles.frame : styles.outline}
            x={-14}
            y={-16.4}
            width={57.6}
            height={28.8}
            rx={4}
          />
        </g>
        <g className={scene === "join" ? styles.on : styles.off}>
          <g className={scene === "join" ? styles.qr : undefined}>
            <rect className={styles.paper} x={-23} y={-25} width={46} height={46} rx={5} />
            <path
              className={styles.dark}
              transform="translate(-19 -21)"
              d="M0 0h12v12h-12zM26 0h12v12h-12zM0 26h12v12h-12zM16 2h4v4h-4zM16 10h4v4h-4zM2 16h4v4h-4zM10 16h4v4h-4zM18 18h4v4h-4zM26 16h4v4h-4zM32 22h4v4h-4zM18 28h4v4h-4zM26 30h4v4h-4zM34 32h4v4h-4zM16 34h4v4h-4z"
            />
            <path
              className={styles.paper}
              transform="translate(-19 -21)"
              d="M2.5 2.5h7v7h-7zM28.5 2.5h7v7h-7zM2.5 28.5h7v7h-7z"
            />
            <path
              className={styles.dark}
              transform="translate(-19 -21)"
              d="M4.5 4.5h3v3h-3zM30.5 4.5h3v3h-3zM4.5 30.5h3v3h-3z"
            />
          </g>
        </g>
      </g>
      {(
        [
          { kind: "iphone", letter: "A", slot: 0 },
          { kind: "android", letter: "B", slot: 1 },
        ] as const
      ).map(({ kind, letter, slot }) => (
        <g
          key={kind}
          className={scene === "pinch" ? styles.handed : styles.holder}
          style={{
            translate: {
              join: `${104 + slot * 96}px 186px`,
              pinch: `${128 + slot * 48}px 140px`,
              prepare: `${85 + slot * 54}px 186px`,
              start: `${104 + slot * 96}px 186px`,
            }[scene],
          }}
        >
          <g className={styles.device}>
            <PhoneShape kind={kind} width={48} height={96} body={body} screen={screen}>
              <g
                className={scene === "start" || scene === "pinch" ? styles.on : styles.off}
                transform={slot === 0 ? "translate(24 0)" : "rotate(-90) translate(-48 0)"}
              >
                <VideoPicture />
              </g>
            </PhoneShape>
            <g className={scene === "join" ? styles.on : styles.off}>
              <path
                className={scene === "join" ? styles.finder : styles.outline}
                style={{ animationDelay: `${slot * 0.3}s` }}
                d="M-11 -5v-6h6M5 -11h6v6M11 5v6h-6M-5 11h-6v-6"
              />
              <text
                className={scene === "join" ? styles.sign : styles.ink}
                style={{ animationDelay: `${slot * 0.3}s` }}
                y={10}
                textAnchor="middle"
                fontSize={28}
                fontWeight={700}
              >
                {letter}
              </text>
            </g>
          </g>
        </g>
      ))}
      <g className={scene === "prepare" ? styles.on : styles.off}>
        <text className={styles.ink} x={204} y={64} fontSize={15} fontWeight={700}>
          {{ en: "Host", ja: "ホスト" }[locale]}
        </text>
        <text className={styles.ink} x={204} y={192} fontSize={15} fontWeight={700}>
          {{ en: "Players", ja: "プレイヤー" }[locale]}
        </text>
      </g>
    </svg>
  );
};
