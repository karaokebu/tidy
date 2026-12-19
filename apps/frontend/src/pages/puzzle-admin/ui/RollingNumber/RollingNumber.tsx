import styles from "#/pages/puzzle-admin/ui/RollingNumber/RollingNumber.module.css";
import { VisuallyHidden } from "#/shared/ui/index.ts";

type RollingNumberProps = {
  value: number;
};

export const RollingNumber = ({ value }: RollingNumberProps) => {
  const digits = String(Math.max(Math.trunc(value), 0))
    .split("")
    .map((digit, index, all) => ({
      digit,
      place: all.length - index,
    }));
  return (
    <>
      <VisuallyHidden>{value}</VisuallyHidden>
      <span aria-hidden="true">
        {digits.map(({ digit, place }) => (
          <span key={place} className={styles.digit}>
            <span className={styles.reel} style={{ marginTop: `calc(${digit} * -1lh)` }}>
              {Array.from({ length: 10 }, (_, face) => (
                <span key={face} className={styles.face}>
                  {face}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </>
  );
};
