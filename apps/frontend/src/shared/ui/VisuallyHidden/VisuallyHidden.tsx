import type { ReactNode } from "react";

import styles from "#/shared/ui/VisuallyHidden/VisuallyHidden.module.css";

type VisuallyHiddenProps = {
  as?: "h1" | "legend" | "p" | "span";
  children: ReactNode;
};

export const VisuallyHidden = ({ as: Tag = "span", children }: VisuallyHiddenProps) => (
  <Tag className={styles.root}>{children}</Tag>
);
