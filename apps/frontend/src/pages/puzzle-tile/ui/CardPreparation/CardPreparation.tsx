import { ViewTransition } from "react";

import { BankCardIcon } from "#/pages/puzzle-tile/ui/BankCardIcon/index.ts";
import styles from "#/pages/puzzle-tile/ui/CardPreparation/CardPreparation.module.css";
import { StudentIdIcon } from "#/pages/puzzle-tile/ui/StudentIdIcon/index.ts";
import { TransitCardIcon } from "#/pages/puzzle-tile/ui/TransitCardIcon/index.ts";
import { useLocale } from "#/shared/lib/locale.ts";
import { Button, Ink } from "#/shared/ui/index.ts";

type CardPreparationProps = {
  onSkip: () => void;
};

export const CardPreparation = ({ onSkip }: CardPreparationProps) => {
  const locale = useLocale();
  return (
    <div className={styles.root}>
      <div className={styles.picture} aria-hidden="true">
        <div className={styles.bank}>
          <BankCardIcon />
        </div>
        <div className={styles.transit}>
          <TransitCardIcon />
        </div>
        <ViewTransition name="card" default="none" share="cardShare">
          <div className={styles.student}>
            <StudentIdIcon />
          </div>
        </ViewTransition>
      </div>
      <p className={styles.lead}>
        <span className={styles.line}>
          <Ink>
            {{ en: "A student or transit card…", ja: "学生証や交通系ICカードなど、" }[locale]}
          </Ink>
        </span>
        <span className={styles.line}>
          <Ink>{{ en: "any one will do", ja: "どれか1枚でOK" }[locale]}</Ink>
        </span>
      </p>
      <p className={styles.note}>
        <Ink>
          {
            {
              en: "We'll use it to measure your screen",
              ja: "画面のサイズをはかるために使います",
            }[locale]
          }
        </Ink>
      </p>
      <Button className={styles.skip} direction="forward" onClick={onSkip}>
        {{ en: "I don't have a card", ja: "カードがない" }[locale]}
      </Button>
    </div>
  );
};
