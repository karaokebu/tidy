import styles from "#/pages/puzzle-admin/ui/SolvedResult/SolvedResult.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { ClayBadge, Ink, VisuallyHidden } from "#/shared/ui/index.ts";

type SolvedResultProps = {
  seconds: number | null;
};

export const SolvedResult = ({ seconds }: SolvedResultProps) => {
  const locale = useLocale();
  return (
    <div className={styles.result}>
      <VisuallyHidden>
        <h1>{{ en: "Solved!", ja: "完成！" }[locale]}</h1>
      </VisuallyHidden>
      <ClayBadge tone="success" icon="check" />
      {seconds !== null && (
        <p className={styles.time}>
          <Ink>
            {
              {
                en: `Time: ${Math.floor(seconds / 60)}m ${seconds % 60}s`,
                ja: `タイム: ${Math.floor(seconds / 60)}分${seconds % 60}秒`,
              }[locale]
            }
          </Ink>
        </p>
      )}
    </div>
  );
};
