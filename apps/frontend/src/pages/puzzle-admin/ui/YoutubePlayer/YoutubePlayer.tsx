import { useSyncExternalStore } from "react";

import styles from "#/pages/puzzle-admin/ui/YoutubePlayer/YoutubePlayer.module.css";

import type { PublishController } from "#/pages/puzzle-admin/model/publish-controller.ts";

type YoutubePlayerProps = {
  publisher: PublishController;
  front: boolean;
};

export const YoutubePlayer = ({ publisher, front }: YoutubePlayerProps) => {
  const publishing = useSyncExternalStore(publisher.subscribe, publisher.getSnapshot);

  return (
    <div
      ref={publisher.attachYoutubePlayer}
      className={styles.player}
      data-front={front ? "" : undefined}
      inert={!front}
    >
      {publishing.youtube !== null && !publishing.paused && (
        // oxlint-disable-next-line react/iframe-missing-sandbox -- YouTube のプレーヤーは sandbox の中では再生できない
        <iframe
          className={styles.frame}
          src={`https://www.youtube-nocookie.com/embed/${publishing.youtube}?${new URLSearchParams({
            autoplay: "1",
            loop: "1",
            playlist: publishing.youtube,
            playsinline: "1",
            rel: "0",
          })}`}
          title="YouTube video"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </div>
  );
};
