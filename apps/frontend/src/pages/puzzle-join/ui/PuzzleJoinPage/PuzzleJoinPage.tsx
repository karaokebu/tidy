import { useId, useRef, useState, useSyncExternalStore } from "react";

import { BackspaceIcon, QrCodeIcon, SignInIcon, XIcon } from "@phosphor-icons/react";
import { Form, Navigate, useNavigation } from "react-router";

import styles from "#/pages/puzzle-join/ui/PuzzleJoinPage/PuzzleJoinPage.module.css";
import {
  BackButton,
  Button,
  ClayBadge,
  Ink,
  LiveStatus,
  Screen,
  VisuallyHidden,
} from "#/shared/ui/index.ts";

import type { JoinScanner } from "#/pages/puzzle-join/model/join.ts";

type PuzzleJoinPageProps = {
  scanner: JoinScanner;
  numpad: boolean;
  rejection: { rejected: "invalid" | "missing" } | null;
};

export const PuzzleJoinPage = ({ scanner, numpad, rejection }: PuzzleJoinPageProps) => {
  const scan = useSyncExternalStore(scanner.subscribe, scanner.getSnapshot);
  const codeId = useId();
  const formId = useId();
  const padTitleId = useId();
  const alertTitleId = useId();
  const padRef = useRef<HTMLDialogElement>(null);
  const navigation = useNavigation();
  const [code, setCode] = useState("");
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
      {scan.roomId !== null && <Navigate to={`/puzzles/${scan.roomId}`} replace />}
      <Screen
        heading={<h1>Join a room</h1>}
        back={<BackButton to="/" />}
        actions={
          <Button
            type="submit"
            form={formId}
            variant="primary"
            pending={navigation.state !== "idle"}
            icon={<SignInIcon weight="bold" aria-hidden="true" />}
          >
            Join
          </Button>
        }
      >
        <div className={styles.finder}>
          <video
            ref={scanner.attachVideo}
            className={styles.video}
            muted
            playsInline
            aria-label="Camera view for scanning the QR code"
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
                Scan QR code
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
                idle: "",
                scanning: "",
                starting: "Starting the camera…",
                unavailable: "Camera unavailable",
              }[scan.camera]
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
            <Ink>or, enter Room Code</Ink>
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
                setRetyped(true);
                setCode(event.currentTarget.value.replaceAll(/\D/g, "").slice(0, 4));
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
              { invalid: "That code isn't valid", missing: "Wrong number!" }[rejection.rejected]}
          </p>
          <dialog ref={padRef} className={styles.pad} aria-labelledby={padTitleId}>
            <h2 id={padTitleId} className={styles.padTitle}>
              Enter Room Code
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
            <div className={styles.keys}>
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((digit) => (
                <Button
                  key={digit}
                  className={styles.key}
                  onClick={() => {
                    const next = `${code}${digit}`.slice(0, 4);
                    setCode(next);
                    if (next.length === 4) {
                      padRef.current?.close();
                    }
                  }}
                >
                  {digit}
                </Button>
              ))}
              <Button
                className={styles.keyClose}
                aria-label="Close"
                onClick={() => {
                  padRef.current?.close();
                }}
              >
                <XIcon weight="bold" aria-hidden="true" />
              </Button>
              <Button
                className={styles.keyDelete}
                aria-label="Delete"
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
          <span role="status">{navigation.state !== "idle" && "Joining…"}</span>
        </VisuallyHidden>
        {alerted && (
          <dialog
            key={attempt}
            ref={(dialog) => {
              if (dialog && dialog.dataset.shown === undefined) {
                dialog.dataset.shown = "";
                dialog.showModal();
              }
            }}
            role="alertdialog"
            aria-labelledby={alertTitleId}
            className={styles.pad}
          >
            <h2 id={alertTitleId} className={styles.padTitle}>
              Wrong number!
            </h2>
            <form method="dialog">
              <Button type="submit" className={styles.alertClose} aria-label="Close">
                <XIcon weight="bold" aria-hidden="true" />
              </Button>
            </form>
          </dialog>
        )}
      </Screen>
    </>
  );
};
