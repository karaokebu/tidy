import { lineSpeed, type LineSpeedSnapshot } from "#/pages/puzzle-admin/model/line-speed.ts";
import { carries2K, speedFor2K } from "#/pages/puzzle-admin/model/video-quality.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { AdminClient } from "#/pages/puzzle-admin/model/admin-client.ts";
import type {
  PublishController,
  PublishSnapshot,
} from "#/pages/puzzle-admin/model/publish-controller.ts";

type DebugSample = {
  speed: LineSpeedSnapshot;
  phones: number;
  quality: Pick<PublishSnapshot, "quality" | "qualityFrom">;
};

const mbps = (measured: LineSpeedSnapshot["up"]) =>
  measured ? `${measured.timedOut ? "<" : ""}${measured.mbps.toFixed(1)}` : "–";

export const debugRows = ({ speed, phones, quality }: DebugSample) => {
  const { down, message, step, up } = speed;
  const needed = speedFor2K(phones);
  const verdict =
    step === "done" && up && down
      ? carries2K({ down: down.mbps, up: up.mbps }, phones)
        ? "ok · "
        : "too slow · "
      : "";
  const measured = `↑${mbps(up)} ↓${mbps(down)}Mbps`;
  return [
    {
      label: "speed",
      value: {
        done: measured,
        down: `${measured} · testing`,
        failed: `failed · ${message}`,
        idle: "not tested",
        up: up ? `↑${mbps(up)}Mbps · testing` : "testing ↑…",
      }[step],
    },
    {
      label: "2K",
      value: `${verdict}needs ↑${needed.up.toFixed(1)} ↓${needed.down.toFixed(1)}`,
    },
    { label: "quality", value: `${quality.quality.label} · by ${quality.qualityFrom}` },
  ];
};

export const createDebugMonitor = (client: AdminClient, publisher: PublishController) => {
  const read = () => ({
    rows: debugRows({
      phones: client.getSnapshot().state?.tiles.filter((tile) => tile.connected).length ?? 0,
      quality: publisher.getSnapshot(),
      speed: lineSpeed.getSnapshot(),
    }),
  });
  const store = createStore(read());
  const refresh = () => {
    store.update(read());
  };
  const subscribe = store.subscribeWith(() => {
    const unsubscribes = [client, publisher, lineSpeed].map((source) => source.subscribe(refresh));
    refresh();
    return () => {
      for (const unsubscribe of unsubscribes) {
        unsubscribe();
      }
    };
  });
  return { getSnapshot: store.getSnapshot, subscribe };
};

export type DebugMonitor = ReturnType<typeof createDebugMonitor>;
