import type { ComponentProps, ReactNode } from "react";

import { Link, useNavigation } from "react-router";

import styles from "#/shared/ui/Button/Button.module.css";
import { Spinner } from "#/shared/ui/Spinner/index.ts";
import { Tooltip } from "#/shared/ui/Tooltip/index.ts";

type ButtonProps = Omit<ComponentProps<"button">, "type"> & {
  to?: string;
  type?: "button" | "submit";
  variant?: "primary" | "secondary";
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
  const base = variant === "primary" ? styles.primary : styles.button;
  const classes = className ? `${base} ${className}` : base;

  const control =
    to === undefined ? (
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
        <span className={styles.content}>
          {icon && <span className={styles.icon}>{icon}</span>}
          {children}
        </span>
        <Spinner className={styles.spinner} />
      </button>
    ) : (
      <Link
        to={to}
        aria-label={tooltip}
        prefetch="intent"
        className={classes}
        aria-busy={navigation.location?.pathname === to || undefined}
        onClick={() => {
          document.documentElement.dataset.direction = direction ?? "forward";
        }}
      >
        <span className={styles.content}>
          {icon && <span className={styles.icon}>{icon}</span>}
          {children}
        </span>
        <Spinner className={styles.spinner} />
      </Link>
    );

  return tooltip === undefined ? control : <Tooltip label={tooltip}>{control}</Tooltip>;
};
