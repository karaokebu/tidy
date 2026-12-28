import { PlusIcon, QrCodeIcon } from "@phosphor-icons/react";

import styles from "#/pages/home/ui/HomePage/HomePage.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { Button, Logo, Screen } from "#/shared/ui/index.ts";
import { FeedbackButton } from "#/widgets/feedback/index.ts";

export const HomePage = () => {
  const locale = useLocale();
  return (
    <Screen
      brand={false}
      status={<FeedbackButton />}
      actions={
        <div className={styles.actions}>
          <Button
            to="/puzzles/join"
            className={styles.action}
            icon={<QrCodeIcon weight="bold" aria-hidden="true" />}
          >
            {{ en: "Join a room", ja: "ルームに参加" }[locale]}
          </Button>
          <Button
            to="/puzzles/new"
            variant="primary"
            className={styles.action}
            icon={<PlusIcon weight="bold" aria-hidden="true" />}
          >
            {{ en: "Create a room", ja: "ルームを作成" }[locale]}
          </Button>
        </div>
      }
    >
      <h1>
        <Logo size="large" />
      </h1>
    </Screen>
  );
};
