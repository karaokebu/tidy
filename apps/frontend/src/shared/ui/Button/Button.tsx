import type { ComponentProps, ReactNode } from "react";

import { Link, useNavigation } from "react-router";

import { pathIn, useLocale } from "#/shared/lib/locale.ts";
import styles from "#/shared/ui/Button/Button.module.css";
import { Spinner } from "#/shared/ui/Spinner/index.ts";
import { Tooltip } from "#/shared/ui/Tooltip/index.ts";

type ButtonProps = Omit<ComponentProps<"button">, "type"> & {
  to?: string;
  type?: "button" | "submit";
  variant?: "primary" | "secondary";
  size?: "regular" | "compact";
  icon?: ReactNode;
  direction?: "forward" | "back";
  pending?: boolean;
  tooltip?: string;
};

export const Button = ({
  to,
  className,
  type = "button",
  variant = "secondary",
  size = "regular",
  icon,
  direction,
  pending = false,
  disabled = false,
  tooltip,
  children,
  onClick,
  ...props
}: ButtonProps) => {
  const navigation = useNavigation();
  const locale = useLocale();
  const href = to === undefined ? undefined : pathIn(locale, to);
  const base = variant === "primary" ? styles.primary : styles.button;
  const classes = [base, size === "compact" && styles.compact, className].filter(Boolean).join(" ");
  const content = (
    <>
      <span className={styles.content}>
        {icon && <span className={styles.icon}>{icon}</span>}
        <span className={styles.label}>{children}</span>
      </span>
      <Spinner className={styles.spinner} />
    </>
  );

  const control =
    href === undefined ? (
      <button
        aria-label={tooltip}
        {...props}
        type={type === "submit" ? "submit" : "button"}
        className={classes}
        disabled={disabled || pending}
        aria-busy={pending || undefined}
        onClick={(event) => {
          if (direction) {
            document.documentElement.dataset.direction = direction;
          }
          onClick?.(event);
        }}
      >
        {content}
      </button>
    ) : (
      <Link
        to={href}
        aria-label={tooltip}
        prefetch="intent"
        className={classes}
        aria-busy={navigation.location?.pathname === href || undefined}
        onClick={() => {
          document.documentElement.dataset.direction = direction ?? "forward";
        }}
      >
        {content}
      </Link>
    );

  return tooltip === undefined ? control : <Tooltip label={tooltip}>{control}</Tooltip>;
};
