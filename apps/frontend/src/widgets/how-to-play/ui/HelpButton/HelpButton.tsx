import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import { CaretLeftIcon, CaretRightIcon, QuestionIcon } from "@phosphor-icons/react";

import { useLocale } from "#/shared/lib/locale.ts";
import { Button, GlassDialog, VisuallyHidden } from "#/shared/ui/index.ts";
import styles from "#/widgets/how-to-play/ui/HelpButton/HelpButton.module.css";
import { HowToPlay } from "#/widgets/how-to-play/ui/HowToPlay/index.ts";
import { StepFigure } from "#/widgets/how-to-play/ui/StepFigure/index.ts";

export const HelpButton = () => {
  const locale = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState(0);
  const pages = (
    {
      en: [
        {
          lines: ["The host needs one PC and", "players need 2 or more phones."],
          scene: "prepare",
          title: "Get a PC and phones",
        },
        {
          lines: ["The host creates a room,", "and players scan its QR code."],
          scene: "join",
          title: "Create a room and join",
        },
        {
          lines: ["Parts of the host's video", "are shown on each phone."],
          scene: "start",
          title: "The host starts a video",
        },
        {
          lines: ["Line up the video, then pinch.", "Join every phone to solve it."],
          scene: "pinch",
          title: "Players match up, then pinch",
        },
      ],
      ja: [
        {
          lines: ["ホストのPCが1台と、", "プレイヤーのスマホが2台以上必要です。"],
          scene: "prepare",
          title: "PCとスマホを用意",
        },
        {
          lines: ["ホストがルームを作成し、", "プレイヤーはQRコードを読み取ります。"],
          scene: "join",
          title: "ルームを作成してQRコードで参加",
        },
        {
          lines: ["ホストが選んだ映像の一部分が切り抜かれ、", "それぞれのスマホに映ります。"],
          scene: "start",
          title: "ホストが映像を選んでスタート",
        },
        {
          lines: ["映像がつながる向きに並べてピンチ。", "すべてつながると完成です。"],
          scene: "pinch",
          title: "プレイヤーが合わせてピンチ",
        },
      ],
    } as const
  )[locale];
  const page = pages[step] ?? pages[0];

  return (
    <>
      <Button
        className={styles.open}
        aria-label={{ en: "How to play", ja: "遊び方" }[locale]}
        aria-haspopup="dialog"
        onClick={() => {
          setStep(0);
          dialogRef.current?.showModal();
        }}
      >
        <QuestionIcon weight="bold" aria-hidden="true" />
      </Button>
      <GlassDialog ref={dialogRef} title={page.title}>
        <div className={styles.stage}>
          <div className={styles.scene}>
            <StepFigure scene={page.scene} />
          </div>
          {page.scene === "pinch" && (
            <div className={styles.pinch}>
              <HowToPlay />
            </div>
          )}
        </div>
        <p className={styles.text} aria-live="polite">
          <VisuallyHidden>{`${step + 1}/${pages.length} ${page.title}`}</VisuallyHidden>
          {page.lines.map((line) => (
            <span key={line} className={styles.line}>
              {line}
            </span>
          ))}
        </p>
        <div className={styles.pager}>
          <Button
            ref={previousRef}
            className={step === 0 ? `${styles.turn} ${styles.away}` : styles.turn}
            aria-label={{ en: "Previous", ja: "前へ" }[locale]}
            onClick={() => {
              if (page.scene === "pinch" && "startViewTransition" in document) {
                document.startViewTransition(() => {
                  flushSync(() => {
                    setStep(step - 1);
                  });
                });
              } else {
                setStep(step - 1);
              }
              if (step === 1) {
                nextRef.current?.focus();
              }
            }}
          >
            <CaretLeftIcon weight="bold" aria-hidden="true" />
          </Button>
          <span className={styles.dots} aria-hidden="true">
            {pages.map(({ scene }) => (
              <span key={scene} className={scene === page.scene ? styles.here : styles.dot} />
            ))}
          </span>
          <Button
            ref={nextRef}
            className={step === pages.length - 1 ? `${styles.turn} ${styles.away}` : styles.turn}
            aria-label={{ en: "Next", ja: "次へ" }[locale]}
            onClick={() => {
              setStep(step + 1);
              if (step === pages.length - 2) {
                previousRef.current?.focus();
              }
            }}
          >
            <CaretRightIcon weight="bold" aria-hidden="true" />
          </Button>
        </div>
      </GlassDialog>
    </>
  );
};
