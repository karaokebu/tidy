import { useId, type CSSProperties } from "react";

import { useLocale } from "#/shared/lib/locale.ts";
import { ClayBadge } from "#/shared/ui/index.ts";
import { SCENES } from "#/widgets/how-to-play/model/scenes.ts";
import styles from "#/widgets/how-to-play/ui/HowToPlay/HowToPlay.module.css";
import { PhoneShape } from "#/widgets/how-to-play/ui/PhoneShape/index.ts";
import { VideoPicture } from "#/widgets/how-to-play/ui/VideoPicture/index.ts";

export const HowToPlay = () => {
  const locale = useLocale();
  const bodyId = useId();
  const screenId = useId();
  const fadeId = useId();
  const reachId = useId();

  return (
    <div className={styles.guide}>
      <div className={styles.marks}>
        {SCENES.map((scene) => (
          <span
            key={scene.axis + scene.mark}
            className={scene.mark === "check" ? styles.matchedMark : styles.mark}
            style={{ animationDelay: scene.delay }}
          >
            <ClayBadge tone={scene.mark === "check" ? "success" : "danger"} icon={scene.mark} />
          </span>
        ))}
      </div>
      <svg
        className={styles.figure}
        viewBox="-152 -62 304 166"
        role="img"
        aria-label={
          {
            en: "Two phones slide together, two pairs from the left and the right and then one pair from above and below, and a hand pinches its thumb and forefinger together across the two screens. A cross appears when the video is turned the wrong way or when the phones are slid apart along the edge, and a check mark appears when the video lines up, even with one phone upright and the other on its side.",
            ja: "2台のスマホが、左右から2組、続いて上下から1組、近づいて並び、手が2つの画面にまたがって親指と人差し指でつまみます。映像の向きが合っていないときと、辺に沿ってずれているときはバツ印が、片方が縦向きでもう片方が横向きでも映像がつながったときはチェック印が出ます。",
          }[locale]
        }
      >
        <defs>
          <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className={styles.bodyTop} />
            <stop offset="1" className={styles.bodyBottom} />
          </linearGradient>
          <linearGradient id={screenId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className={styles.screenStart} />
            <stop offset="1" className={styles.screenEnd} />
          </linearGradient>
          <linearGradient id={fadeId} gradientUnits="userSpaceOnUse" x1="0" y1="86" x2="0" y2="104">
            <stop offset="0" stopColor="white" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id={reachId} maskUnits="userSpaceOnUse" x="-152" y="-62" width="304" height="166">
            <rect x="-152" y="-62" width="304" height="166" fill={`url(#${fadeId})`} />
          </mask>
        </defs>
        {SCENES.flatMap((scene) =>
          scene.pieces.map(({ size, turn, tilt, crop, far, near, key }, slot) => (
            <g
              key={key}
              className={scene.mark === "check" ? styles.matched : styles.visitor}
              style={
                {
                  "--far": far,
                  "--near": near,
                  animationDelay: scene.delay,
                } as CSSProperties
              }
            >
              <g transform={`rotate(${turn})`}>
                <PhoneShape
                  kind={slot === 0 ? "iphone" : "android"}
                  width={Math.min(size.width, size.height)}
                  height={Math.max(size.width, size.height)}
                  body={`url(#${bodyId})`}
                  screen={`url(#${screenId})`}
                >
                  <g transform={`rotate(${tilt - turn}) translate(${crop})`}>
                    <VideoPicture />
                  </g>
                </PhoneShape>
              </g>
            </g>
          )),
        )}
        <g mask={`url(#${reachId})`}>
          <g className={styles.pose}>
            <circle className={styles.ripple} cx={-24} cy={10} r={9} />
            <circle className={styles.ripple} cx={24} cy={-10} r={9} />
            <path className={styles.hint} d="M-10 -1l4 4l-4 4M10 -7l-4 4l4 4" />
            <g className={styles.hand}>
              <g transform="translate(11.4 16.7) rotate(30.1)">
                {[styles.rim, styles.shade, styles.skin, styles.detail].map((pass) => (
                  <g key={pass} className={pass}>
                    <path
                      className={styles.flesh}
                      d="M-5.6 -3L12 -1L24 2L35 8C38.5 14 39.5 24 37.5 32C36 39 33.5 45 33 52C33.5 80 36 120 38 150L1 150C3 120 5.5 80 5 56C3.5 48 -2 40 -4 30C-5 20 -5.5 8 -5.6 -3Z"
                    />
                    <path
                      className={styles.flesh}
                      transform="translate(12 -2) rotate(3)"
                      d="M-4.9 4L-5.1 -9.8C-5.4 -13.9 5.4 -13.9 5.1 -9.8L4.9 4Z"
                    />
                    <path
                      className={styles.flesh}
                      transform="translate(23.5 1) rotate(9)"
                      d="M-4.7 4L-4.9 -9C-5.2 -12.9 5.2 -12.9 4.9 -9L4.7 4Z"
                    />
                    <path
                      className={styles.flesh}
                      transform="translate(34 7) rotate(16)"
                      d="M-4.2 4L-4.4 -7.3C-4.6 -10.9 4.6 -10.9 4.4 -7.3L4.2 4Z"
                    />
                    <path
                      className={styles.crease}
                      d="M6.2 -3.5L5.8 4M18 -1.5L17.4 5.5M29.2 3L28.2 9.5M9.9 -10.2q3 -1.4 6 .2M22.5 -6.4q2.9 -1.1 5.8 .7M34.4 .8q2.6 -.7 5 .9"
                    />
                    <g transform="translate(2 46)">
                      <g className={styles.thumbSwing}>
                        <path
                          className={styles.flesh}
                          d="M7 14C3 8 -9 -5 -15 -13C-17 -15.5 -18.5 -17 -20.8 -18.8L-18 -30C-14 -33 -9 -36 -6 -44L6 -40L10 8Z"
                        />
                        <g transform="translate(-16 -24) rotate(-63.4)">
                          <g className={styles.thumbFlex}>
                            <path
                              className={styles.flesh}
                              d="M-6.2 0A6.2 6.2 0 0 0 6.2 0C6.2 -5 5.5 -9 5.5 -13C6.1 -17 6.2 -21 5.6 -24C4.7 -27.5 2.4 -28.5 0 -28.5C-2.4 -28.5 -4.7 -27.5 -5.6 -24C-6.2 -21 -6.1 -17 -5.5 -13C-5.5 -9 -6.2 -5 -6.2 0Z"
                            />
                            <rect
                              className={styles.nail}
                              x={-3.7}
                              y={-27.6}
                              width={7.4}
                              height={8.2}
                              rx={3.2}
                            />
                            <path className={styles.crease} d="M-3.8 -12.8q3.8 -1.5 7.6 0" />
                          </g>
                        </g>
                      </g>
                    </g>
                    <g transform="rotate(-3.8)">
                      <g className={styles.fingerFlex}>
                        <path
                          className={styles.flesh}
                          d="M-5.2 0A5.2 5.2 0 0 0 5.2 0C5.2 -6 5 -12 5 -17C4.8 -21 4.6 -24 4.5 -27C4.4 -31 3.9 -35 0 -35C-3.9 -35 -4.4 -31 -4.5 -27C-4.6 -24 -4.8 -21 -5 -17C-5 -12 -5.2 -6 -5.2 0Z"
                        />
                        <rect
                          className={styles.nail}
                          x={-2.7}
                          y={-34.2}
                          width={5.4}
                          height={6.6}
                          rx={2.2}
                        />
                        <path className={styles.crease} d="M-3 -17q3 -1.3 6 0" />
                      </g>
                    </g>
                  </g>
                ))}
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
};
