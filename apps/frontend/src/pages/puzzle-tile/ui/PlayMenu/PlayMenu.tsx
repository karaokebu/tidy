import { HandTapIcon, SignOutIcon } from "@phosphor-icons/react";
import { NavigationType, useBlocker, useNavigate } from "react-router";

import { leaveRoom } from "#/pages/puzzle-tile/model/play-menu.ts";
import styles from "#/pages/puzzle-tile/ui/PlayMenu/PlayMenu.module.css";
import { pathIn, useLocale } from "#/shared/lib/locale.ts";
import { Button, GlassDialog } from "#/shared/ui/index.ts";
import { HowToPlay } from "#/widgets/how-to-play/index.ts";

type PlayMenuView = "closed" | "menu" | "guide";

type PlayMenuProps = {
  view: PlayMenuView;
  playing: boolean;
  onView: (view: PlayMenuView) => void;
};

export const PlayMenu = ({ view, playing, onView }: PlayMenuProps) => {
  const locale = useLocale();
  const navigate = useNavigate();
  useBlocker(({ historyAction }) => {
    if (!playing || historyAction !== NavigationType.Pop) {
      return false;
    }
    onView("menu");
    return true;
  });
  return (
    <div className={styles.menu}>
      {view === "menu" && (
        <div
          role="group"
          aria-label={{ en: "Menu", ja: "メニュー" }[locale]}
          className={styles.bar}
        >
          <Button
            variant="primary"
            icon={<HandTapIcon weight="bold" aria-hidden="true" />}
            aria-haspopup="dialog"
            onClick={() => {
              onView("guide");
            }}
          >
            {{ en: "How to play", ja: "遊び方" }[locale]}
          </Button>
          <Button
            variant="primary"
            direction="back"
            icon={<SignOutIcon weight="bold" aria-hidden="true" />}
            onClick={() => {
              leaveRoom(async () => {
                await navigate(pathIn(locale, "/"));
              });
            }}
          >
            {{ en: "Leave room", ja: "ルームから出る" }[locale]}
          </Button>
        </div>
      )}
      <GlassDialog
        ref={(dialog) => {
          if (view === "guide" && dialog?.open === false) {
            dialog.showModal();
          } else if (view !== "guide" && dialog?.open) {
            dialog.close();
          }
        }}
        title={{ en: "Match up, then pinch", ja: "映像を合わせてピンチ" }[locale]}
        onClose={() => {
          if (view !== "menu") {
            onView("closed");
          }
        }}
      >
        <div className={styles.guide}>
          <HowToPlay />
        </div>
      </GlassDialog>
    </div>
  );
};
