import { HouseIcon } from "@phosphor-icons/react";

import { useLocale } from "#/shared/lib/locale.ts";
import { Button } from "#/shared/ui/Button/index.ts";

type HomeButtonProps = {
  className?: string;
};

export const HomeButton = ({ className }: HomeButtonProps) => {
  const locale = useLocale();
  return (
    <Button
      to="/"
      variant="primary"
      direction="back"
      className={className}
      icon={<HouseIcon weight="bold" aria-hidden="true" />}
    >
      {{ en: "Back to top", ja: "トップへ戻る" }[locale]}
    </Button>
  );
};
