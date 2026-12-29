import { ViewTransition } from "react";

import { TrainSimpleIcon, UserIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-tile/ui/CardPreparation/CardPreparation.module.css";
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
          <svg className={styles.chip} viewBox="0 0 26 40">
            <rect width="26" height="22" rx="4" />
            <path d="M7 28q6 4 12 0M3 34q10 6 20 0" />
          </svg>
        </div>
        <div className={styles.transit}>
          <TrainSimpleIcon className={styles.train} weight="fill" />
        </div>
        <ViewTransition name="card" default="none" share="cardShare">
          <div className={styles.student}>
            <UserIcon className={styles.photo} weight="fill" />
            <span className={styles.name} />
            <span className={styles.detail} />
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
