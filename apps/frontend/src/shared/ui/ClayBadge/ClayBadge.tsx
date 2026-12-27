import { ArrowsOutIcon, CheckIcon, DotsThreeIcon, InfoIcon, XIcon } from "@phosphor-icons/react";

import styles from "#/shared/ui/ClayBadge/ClayBadge.module.css";

type ClayBadgeProps = {
  tone: "success" | "danger" | "waiting" | "info" | "primary";
  icon: "check" | "cross" | "dots" | "expand" | "info";
  size?: "small" | "medium" | "large";
};

export const ClayBadge = ({ tone, icon, size = "medium" }: ClayBadgeProps) => {
  const Icon = {
    check: CheckIcon,
    cross: XIcon,
    dots: DotsThreeIcon,
    expand: ArrowsOutIcon,
    info: InfoIcon,
  }[icon];
  return (
    <span className={`${styles[tone]} ${styles[size]}`} aria-hidden="true">
      <Icon className={styles.icon} weight="bold" />
    </span>
  );
};
