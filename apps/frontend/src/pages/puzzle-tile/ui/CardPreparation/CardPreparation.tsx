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
      <svg className={styles.picture} viewBox="0 0 128 204" aria-hidden="true">
        <rect className={styles.phone} x="14" y="2" width="100" height="200" rx="14" />
        <rect className={styles.card} x="20" y="44" width="73" height="116" rx="7" />
        <path className={styles.edge} d="M95 34v136" />
      </svg>
      <p className={styles.lead}>
        <span className={styles.line}>
          <Ink>{{ en: "Grab a card to help", ja: "映像をぴったりつなげるため、" }[locale]}</Ink>
        </span>
        <span className={styles.line}>
          <Ink>{{ en: "the video line up", ja: "カードを1枚用意してください" }[locale]}</Ink>
        </span>
      </p>
      <p className={styles.note}>
        <Ink>
          {
            {
              en: "Transit, student or loyalty card",
              ja: "交通系ICカード、学生証、ポイントカードなど",
            }[locale]
          }
        </Ink>
      </p>
      <Button className={styles.skip} onClick={onSkip}>
        {{ en: "I don't have a card", ja: "カードがない" }[locale]}
      </Button>
    </div>
  );
};
