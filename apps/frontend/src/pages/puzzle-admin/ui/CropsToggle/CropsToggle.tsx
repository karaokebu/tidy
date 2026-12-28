import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/CropsToggle/CropsToggle.module.css";
import { useLocale } from "#/shared/lib/locale.ts";

type CropsToggleProps = {
  shown: boolean;
  onToggle: () => void;
};

export const CropsToggle = ({ shown, onToggle }: CropsToggleProps) => {
  const locale = useLocale();
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={{ en: "Show where each phone is", ja: "各端末の位置を表示" }[locale]}
      aria-pressed={shown}
      onClick={onToggle}
    >
      {shown ? (
        <EyeSlashIcon weight="bold" aria-hidden="true" />
      ) : (
        <EyeIcon weight="bold" aria-hidden="true" />
      )}
    </button>
  );
};
