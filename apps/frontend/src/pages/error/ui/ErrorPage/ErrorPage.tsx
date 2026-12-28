import styles from "#/pages/error/ui/ErrorPage/ErrorPage.module.css";
import { APP_NAME } from "#/shared/config/index.ts";
import { ClayBadge, HomeButton, Ink, Screen } from "#/shared/ui/index.ts";

type ErrorPageProps = {
  heading: string;
  message: string;
};

export const ErrorPage = ({ heading, message }: ErrorPageProps) => (
  <Screen heading={<h1>{heading}</h1>} actions={<HomeButton />}>
    <title>{`${message} | ${APP_NAME}`}</title>
    <ClayBadge tone="danger" icon="cross" />
    <p className={styles.message}>
      <Ink>{message}</Ink>
    </p>
  </Screen>
);
