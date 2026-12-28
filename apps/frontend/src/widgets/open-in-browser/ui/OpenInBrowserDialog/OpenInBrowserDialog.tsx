import { ArrowSquareOutIcon, CompassIcon } from "@phosphor-icons/react";

import { useLocale } from "#/shared/lib/locale.ts";
import { DrawnArrow, GlassDialog } from "#/shared/ui/index.ts";
import {
  externalBrowserHref,
  type InAppBrowser,
} from "#/widgets/open-in-browser/model/in-app-browser.ts";
import styles from "#/widgets/open-in-browser/ui/OpenInBrowserDialog/OpenInBrowserDialog.module.css";

type OpenInBrowserDialogProps = {
  browser: InAppBrowser;
  url: URL;
};

export const OpenInBrowserDialog = ({ browser, url }: OpenInBrowserDialogProps) => {
  const locale = useLocale();
  const href = externalBrowserHref(browser, url);
  const safari = browser.os === "ios" && browser.app !== "line";

  return (
    <GlassDialog
      openOnMount
      title={{ en: "Open in your browser", ja: "ブラウザで開いてください" }[locale]}
      titleClassName={browser.app === "x" ? styles.pointerTitle : undefined}
    >
      {href !== null && (
        <a className={styles.open} href={href}>
          {safari ? (
            <CompassIcon weight="bold" aria-hidden="true" />
          ) : (
            <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
          )}
          <span>
            {
              {
                en: safari ? "Open in Safari" : "Open",
                ja: safari ? "Safariで開く" : "開く",
              }[locale]
            }
          </span>
        </a>
      )}
      {browser.app === "x" && (
        <DrawnArrow
          className={styles.pointer}
          curl="M62 8C66 50 44 84 12 110"
          head="M26 109 12 110l4-13.5"
        />
      )}
    </GlassDialog>
  );
};
