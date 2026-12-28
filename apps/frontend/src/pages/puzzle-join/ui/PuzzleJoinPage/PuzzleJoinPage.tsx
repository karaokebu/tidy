import { useId, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { BackspaceIcon, QrCodeIcon, SignInIcon, XIcon } from "@phosphor-icons/react";
import { Form, Navigate, useNavigate, useNavigation, useSubmit } from "react-router";

import { confirmRoomCode, type JoinScanner } from "#/pages/puzzle-join/model/join.ts";
import styles from "#/pages/puzzle-join/ui/PuzzleJoinPage/PuzzleJoinPage.module.css";
import { pathIn, useLocale } from "#/shared/lib/locale.ts";
import {
  BackButton,
  Button,
  ClayBadge,
  GlassDialog,
  Ink,
  LiveStatus,
  Screen,
  VisuallyHidden,
} from "#/shared/ui/index.ts";
import { FeedbackButton } from "#/widgets/feedback/index.ts";
import { HelpButton } from "#/widgets/how-to-play/index.ts";

type PuzzleJoinPageProps = {
  scanner: JoinScanner;
  numpad: boolean;
  rejection: { rejected: "invalid" | "limited" | "missing" } | null;
};

export const PuzzleJoinPage = ({ scanner, numpad, rejection }: PuzzleJoinPageProps) => {
  const locale = useLocale();
  const scan = useSyncExternalStore(scanner.subscribe, scanner.getSnapshot);
  const codeId = useId();
  const formId = useId();
  const padTitleId = useId();
  const padRef = useRef<HTMLDialogElement>(null);
  const navigation = useNavigation();
  const navigate = useNavigate();
  const submit = useSubmit();
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [answered, setAnswered] = useState(rejection);
  const [attempt, setAttempt] = useState(0);
  const [retyped, setRetyped] = useState(false);
  if (rejection !== answered) {
    setAnswered(rejection);
    setRetyped(false);
    if (rejection?.rejected === "missing") {
      setCode("");
      setAttempt(attempt + 1);
    }
  }
  const alerted = numpad && rejection?.rejected === "missing";

  return (
    <>
      {scan.roomId !== null && <Navigate to={pathIn(locale, `/puzzles/${scan.roomId}`)} replace />}
      <Screen
        heading={<h1>{{ en: "Join a room", ja: "ルームに参加" }[locale]}</h1>}
        back={<BackButton to="/" />}
        status={
          <div className={styles.headerActions}>
            <FeedbackButton />
            <HelpButton />
          </div>
        }
        actions={
          <Button
            type="submit"
            form={formId}
            variant="primary"
            pending={navigation.state !== "idle"}
            icon={<SignInIcon weight="bold" aria-hidden="true" />}
          >
            {{ en: "Join", ja: "参加" }[locale]}
          </Button>
        }
      >
        <div className={styles.finder}>
          <video
            ref={scanner.attachVideo}
            className={styles.video}
            muted
            playsInline
            aria-label={
              { en: "Camera view for scanning the QR code", ja: "QRコード読み取り用のカメラ映像" }[
                locale
              ]
            }
          />
          {scan.camera === "idle" && (
            <div className={styles.finderAction}>
              <Button
                variant="primary"
                icon={<QrCodeIcon weight="bold" aria-hidden="true" />}
                onClick={() => {
                  scanner.start();
                }}
              >
                {{ en: "Scan QR code", ja: "QRコードをスキャン" }[locale]}
              </Button>
            </div>
          )}
          {scan.camera === "starting" && (
            <div className={styles.finderAction}>
              <ClayBadge tone="waiting" icon="dots" />
            </div>
          )}
          {scan.camera === "unavailable" && (
            <div className={styles.finderAction}>
              <ClayBadge tone="danger" icon="cross" />
            </div>
          )}
          <LiveStatus className={styles.hint}>
            {
              {
                en: {
                  idle: "",
                  scanning: "",
                  starting: "Starting the camera…",
                  unavailable: "Camera unavailable",
                },
                ja: {
                  idle: "",
                  scanning: "",
                  starting: "カメラを起動中…",
                  unavailable: "カメラを使用できません",
                },
              }[locale][scan.camera]
            }
          </LiveStatus>
        </div>
        <Form
          id={formId}
          method="post"
          className={styles.form}
          onSubmit={() => {
            document.documentElement.dataset.direction = "forward";
            padRef.current?.close();
          }}
        >
          <label htmlFor={codeId} className={styles.label}>
            <Ink>{{ en: "or, enter Room Code", ja: "またはルームコードを入力" }[locale]}</Ink>
          </label>
          <div className={styles.code}>
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className={styles.slot} aria-hidden="true">
                {code[index]}
              </span>
            ))}
            <input
              key={attempt}
              ref={(input) => {
                if (input && attempt > 0 && input.dataset.refocused === undefined) {
                  input.dataset.refocused = "";
                  input.focus();
                }
              }}
              id={codeId}
              className={styles.input}
              data-full={code.length === 4 ? "" : undefined}
              name="code"
              required
              inputMode={numpad ? "none" : "numeric"}
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint="go"
              aria-invalid={rejection !== null && !alerted && !retyped}
              value={code}
              onChange={(event) => {
                const next = event.currentTarget.value.replaceAll(/\D/g, "").slice(0, 4);
                setRetyped(true);
                flushSync(() => {
                  setCode(next);
                });
                if (next.length === 4 && next !== code) {
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              onClick={() => {
                if (numpad) {
                  padRef.current?.showModal();
                }
              }}
            />
          </div>
          <p
            className={styles.error}
            role="alert"
            data-shown={rejection && !alerted && !retyped ? "" : undefined}
          >
            {rejection &&
              !alerted &&
              {
                en: {
                  invalid: "That code isn't valid",
                  limited: "Too many tries. Try again later",
                  missing: "Wrong number!",
                },
                ja: {
                  invalid: "このコードは使用できません",
                  limited: "操作が多すぎます。時間をおいてお試しください",
                  missing: "コードが違います",
                },
              }[locale][rejection.rejected]}
          </p>
          <dialog ref={padRef} className={styles.pad} aria-labelledby={padTitleId}>
            <h2 id={padTitleId} className={styles.padTitle}>
              {{ en: "Enter Room Code", ja: "ルームコードを入力" }[locale]}
            </h2>
            <div className={styles.padCode} aria-hidden="true">
              {[0, 1, 2, 3].map((index) => (
                <span key={index} className={styles.slot}>
                  {code[index]}
                </span>
              ))}
            </div>
            <LiveStatus className={styles.padStatus}>
              <VisuallyHidden>{code.split("").join(" ")}</VisuallyHidden>
            </LiveStatus>
            <div className={styles.keys} inert={checking}>
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((digit) => (
                <Button
                  key={digit}
                  className={styles.key}
                  onClick={() => {
                    const next = `${code}${digit}`.slice(0, 4);
                    setCode(next);
                    if (next.length < 4) {
                      return;
                    }
                    setChecking(true);
                    confirmRoomCode(next, padRef.current)
                      .then(async (roomId) => {
                        setChecking(false);
                        document.documentElement.dataset.direction = "forward";
                        await (roomId === null
                          ? submit({ code: next }, { method: "post" })
                          : navigate(pathIn(locale, `/puzzles/${roomId}`)));
                      })
                      .catch((error: unknown) => {
                        console.warn("Joining with the room code failed", error);
                        setChecking(false);
                      });
                  }}
                >
                  {digit}
                </Button>
              ))}
              <Button
                className={styles.keyClose}
                aria-label={{ en: "Close", ja: "閉じる" }[locale]}
                onClick={() => {
                  padRef.current?.close();
                }}
              >
                <XIcon weight="bold" aria-hidden="true" />
              </Button>
              <Button
                className={styles.keyDelete}
                aria-label={{ en: "Delete", ja: "1文字削除" }[locale]}
                onClick={() => {
                  setCode((current) => current.slice(0, -1));
                }}
              >
                <BackspaceIcon weight="bold" aria-hidden="true" />
              </Button>
            </div>
          </dialog>
        </Form>
        <VisuallyHidden>
          <span role="status">
            {navigation.state !== "idle" && { en: "Joining…", ja: "参加中…" }[locale]}
          </span>
        </VisuallyHidden>
        {alerted && (
          <GlassDialog
            key={attempt}
            openOnMount
            alert
            title={{ en: "Wrong number!", ja: "コードが違います" }[locale]}
          />
        )}
      </Screen>
    </>
  );
};
