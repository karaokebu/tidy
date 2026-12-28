import { useId, ViewTransition, type ReactNode } from "react";

import { Link } from "react-router";

import { APP_NAME } from "#/shared/config/index.ts";
import { restoreFocus } from "#/shared/lib/interaction.ts";
import { pathIn, useLocale } from "#/shared/lib/locale.ts";
import { Ink } from "#/shared/ui/Ink/index.ts";
import { Logo } from "#/shared/ui/Logo/index.ts";
import styles from "#/shared/ui/Screen/Screen.module.css";

type ScreenProps = {
  heading?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
  status?: ReactNode;
  brand?: boolean;
  fit?: boolean;
  compact?: boolean;
  side?: "hidden" | "shown";
  wide?: boolean;
  step?: string;
  children: ReactNode;
};

export const Screen = ({
  heading,
  actions,
  back,
  status,
  brand = true,
  fit = false,
  compact = false,
  side,
  wide = false,
  step = "",
  children,
}: ScreenProps) => {
  const locale = useLocale();
  const headingId = useId();
  return (
    <>
      <header className={styles.header}>
        {brand && (
          <Link
            to={pathIn(locale, "/")}
            className={styles.brand}
            aria-label={{ en: `${APP_NAME} home`, ja: `${APP_NAME}のトップ` }[locale]}
            onClick={() => {
              document.documentElement.dataset.direction = "back";
            }}
          >
            <Logo />
          </Link>
        )}
        {status && (
          <ViewTransition enter="fadeEnter" exit="fadeExit" update="none">
            <div className={styles.status}>{status}</div>
          </ViewTransition>
        )}
      </header>
      <ViewTransition key={step} enter="screenEnter" exit="screenExit" update="none">
        <main
          ref={restoreFocus}
          tabIndex={-1}
          aria-labelledby={heading ? headingId : undefined}
          className={[
            styles.body,
            fit && styles.fit,
            compact && styles.compact,
            side && styles.split,
            side === "shown" && styles.sideShown,
            wide && styles.wide,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {heading && (
            <div id={headingId} className={styles.heading}>
              <Ink block>{heading}</Ink>
            </div>
          )}
          <div className={styles.content}>{children}</div>
          {(back ?? actions) && (
            <div className={back ? styles.actionsWithBack : styles.actions}>
              {back}
              {actions}
            </div>
          )}
        </main>
      </ViewTransition>
    </>
  );
};
