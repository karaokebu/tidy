import styles from "#/pages/puzzle-admin/ui/SolvedResult/SolvedResult.module.css";
import { ClayBadge, Ink, VisuallyHidden } from "#/shared/ui/index.ts";

type SolvedResultProps = {
  seconds: number | null;
};

export const SolvedResult = ({ seconds }: SolvedResultProps) => (
  <div className={styles.result}>
    <VisuallyHidden>
      <h1>Solved!</h1>
    </VisuallyHidden>
    <ClayBadge tone="success" icon="check" />
    {seconds !== null && (
      <p className={styles.time}>
        <Ink>
          Time: {Math.floor(seconds / 60)}m {seconds % 60}s
        </Ink>
      </p>
    )}
  </div>
);
