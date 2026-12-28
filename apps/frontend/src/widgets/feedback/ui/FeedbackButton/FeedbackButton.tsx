import { useId, useRef, useState } from "react";

import { BugIcon, ChatTextIcon, LightbulbIcon, PaperPlaneRightIcon } from "@phosphor-icons/react";

import { useLocale } from "#/shared/lib/locale.ts";
import { Button, ClayBadge, GlassDialog, VisuallyHidden } from "#/shared/ui/index.ts";
import { FEEDBACK_MAX_LENGTH, sendFeedback } from "#/widgets/feedback/model/send-feedback.ts";
import styles from "#/widgets/feedback/ui/FeedbackButton/FeedbackButton.module.css";

type FeedbackButtonProps = {
  report?: string;
  className?: string;
};

export const FeedbackButton = ({ report, className }: FeedbackButtonProps) => {
  const locale = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formId = useId();
  const messageId = useId();
  const errorId = useId();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed" | "limited">("idle");
  const refused = status === "failed" || status === "limited";

  return (
    <>
      <Button
        className={report === undefined ? styles.open : className}
        aria-label={
          report === undefined ? { en: "Send feedback", ja: "フィードバック" }[locale] : undefined
        }
        aria-haspopup="dialog"
        icon={report === undefined ? undefined : <BugIcon weight="bold" aria-hidden="true" />}
        onClick={() => {
          if (status !== "sending") {
            setStatus("idle");
          }
          dialogRef.current?.showModal();
        }}
      >
        {report === undefined ? (
          <ChatTextIcon weight="bold" aria-hidden="true" />
        ) : (
          { en: "Report a problem", ja: "不具合を報告" }[locale]
        )}
      </Button>
      <GlassDialog
        ref={dialogRef}
        title={
          status === "sent"
            ? { en: "Feedback sent", ja: "送信しました" }[locale]
            : { en: "Send feedback", ja: "フィードバック" }[locale]
        }
        actions={
          status !== "sent" && (
            <Button
              type="submit"
              form={formId}
              variant="primary"
              pending={status === "sending"}
              icon={<PaperPlaneRightIcon weight="bold" aria-hidden="true" />}
            >
              {{ en: "Send", ja: "送信" }[locale]}
            </Button>
          )
        }
      >
        <div className={styles.body}>
          <form
            id={formId}
            className={styles.form}
            data-sent={status === "sent" ? "" : undefined}
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              setStatus("sending");
              sendFeedback(new FormData(form), report ?? "header")
                .then((result) => {
                  if (result === "sent") {
                    form.reset();
                  }
                  setStatus(result);
                })
                .catch(() => {
                  setStatus("failed");
                });
            }}
          >
            <fieldset className={styles.kinds}>
              <VisuallyHidden as="legend">{{ en: "Type", ja: "種類" }[locale]}</VisuallyHidden>
              <label className={styles.kind}>
                <input
                  className={styles.radio}
                  type="radio"
                  name="kind"
                  value="bug"
                  defaultChecked
                />
                <BugIcon weight="bold" aria-hidden="true" />
                {{ en: "Problem", ja: "不具合" }[locale]}
              </label>
              <label className={styles.kind}>
                <input className={styles.radio} type="radio" name="kind" value="idea" />
                <LightbulbIcon weight="bold" aria-hidden="true" />
                {{ en: "Idea", ja: "要望" }[locale]}
              </label>
            </fieldset>
            <label htmlFor={messageId} className={styles.label}>
              {{ en: "Message", ja: "内容" }[locale]}
            </label>
            <textarea
              id={messageId}
              className={styles.message}
              name="message"
              rows={5}
              required
              maxLength={FEEDBACK_MAX_LENGTH}
              aria-invalid={refused || undefined}
              aria-describedby={refused ? errorId : undefined}
            />
            <p
              id={errorId}
              className={styles.error}
              role="alert"
              data-shown={refused ? "" : undefined}
            >
              {refused &&
                {
                  en: {
                    failed: "Couldn't send",
                    limited: "Try again later",
                  },
                  ja: {
                    failed: "送信できませんでした",
                    limited: "時間をおいてお試しください",
                  },
                }[locale][status]}
            </p>
          </form>
          {status === "sent" && (
            <p
              ref={(sent) => {
                sent?.focus();
              }}
              className={styles.sent}
              tabIndex={-1}
            >
              <ClayBadge tone="success" icon="check" />
              <VisuallyHidden>{{ en: "Feedback sent", ja: "送信しました" }[locale]}</VisuallyHidden>
            </p>
          )}
        </div>
      </GlassDialog>
    </>
  );
};
