import { ViewTransition } from "react";

import { APP_NAME } from "#/shared/config/index.ts";
import { Ink } from "#/shared/ui/Ink/index.ts";
import styles from "#/shared/ui/Logo/Logo.module.css";

type LogoProps = {
  size?: "small" | "large";
};

export const Logo = ({ size = "small" }: LogoProps) => (
  <span className={styles[size]} translate="no">
    <ViewTransition name="logo" default="none" share="logoShare">
      <Ink>{APP_NAME}</Ink>
    </ViewTransition>
  </span>
);
