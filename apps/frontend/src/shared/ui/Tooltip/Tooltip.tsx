import type { ReactNode } from "react";

import { dismissOnEscape } from "#/shared/lib/dismiss-on-escape.ts";
import styles from "#/shared/ui/Tooltip/Tooltip.module.css";

type TooltipProps = {
  label: string;
  children: ReactNode;
};

export const Tooltip = ({ label, children }: TooltipProps) => (
  <span ref={dismissOnEscape} className={styles.root}>
    {children}
    <span className={styles.tip} aria-hidden="true">
      {label}
    </span>
  </span>
);
