import { CaretLeftIcon } from "@phosphor-icons/react";

import { useLocale } from "#/shared/lib/locale.ts";
import styles from "#/shared/ui/BackButton/BackButton.module.css";
import { Button } from "#/shared/ui/Button/index.ts";

type BackButtonProps = {
  to?: string;
  onClick?: () => void;
};

export const BackButton = ({ to, onClick }: BackButtonProps) => {
  const locale = useLocale();
  return (
    <Button to={to} direction="back" className={styles.back} onClick={onClick}>
      <CaretLeftIcon weight="bold" aria-hidden="true" className={styles.caret} />
      <span className={styles.label}>{{ en: "Back", ja: "戻る" }[locale]}</span>
    </Button>
  );
};
