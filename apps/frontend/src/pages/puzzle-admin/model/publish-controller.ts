import { EMPTY_STREAM_PLAN, STREAM_TIMING, type StreamPlan, type TileCrop } from "tiling-puzzle";
import { z } from "zod";

import { openPuzzleSocket } from "#/entities/puzzle/index.ts";
import { readHostSecret } from "#/pages/puzzle-admin/model/admin-client.ts";
import { mixForPosition, openAudioCapture } from "#/pages/puzzle-admin/model/audio-capture.ts";
import {
  createEffectStage,
  VIDEO_EFFECTS,
  type VideoEffect,
} from "#/pages/puzzle-admin/model/effects.ts";
import { openStreamPublisher } from "#/pages/puzzle-admin/model/stream-publisher.ts";
import { createTileEncoders, type TileEncoders } from "#/pages/puzzle-admin/model/tile-encoders.ts";
import {
  openCamera,
  openFile,
  openStill,
  type VideoCapture,
} from "#/pages/puzzle-admin/model/video-capture.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import { createServerClock, type ConnectionStatus } from "#/shared/lib/realtime.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { PublishSample } from "#/pages/puzzle-admin/model/publish-stats.ts";

import type { PuzzleServerMessage } from "websocket-contract";

export type PublishSnapshot = {
  status: "idle" | "starting" | "live" | "failed";
  message: string;
  progress: number | null;
  room: ConnectionStatus;
  plan: StreamPlan | null;
  relayUrl: string | null;
  relayCat: string | null;
  source: VideoCapture["size"] | null;
  kind: "camera" | "file" | null;
  paused: boolean;
  effect: VideoEffect;
  sound: boolean | null;
  crops: readonly TileCrop[];
};

const TIMING = {
  still: { bitsPerPixel: 0.15, frameRate: 5 },
  video: { bitsPerPixel: 0.05, frameRate: 60 },
} as const;

type Source = { kind: "camera" } | { kind: "file"; file: File } | { kind: "still"; url: string };

const startFormSchema = z.object({ source: z.enum(["camera", "file"]) });

type Session = {
  capture: VideoCapture;
  encoders: TileEncoders;
  output: () => CanvasImageSource;
  sample: () => Promise<PublishSample>;
  still: boolean;
  stop: () => void;
};

export const createPublishController = (roomId: string) => {
  const secret = readHostSecret(roomId);
  const clock = createServerClock();
  let session: Session | null = null;
  let announce: ((live: boolean) => void) | null = null;
  let startAt = 0;
  let stillRun: { url: string; result: Promise<string> } | null = null;
  let pendingStill: string | null = null;
  const store = createStore<PublishSnapshot>({
    crops: [],
    effect: "none",
    kind: null,
    message: "",
    paused: false,
    plan: null,
    progress: null,
    relayCat: null,
    relayUrl: null,
    room: "connecting",
    sound: null,
    source: null,
    status: "idle",
  });
  const { update } = store;

  const stop = (status: PublishSnapshot["status"] = "idle", message = "") => {
    if (session) {
      announce?.(false);
    }
    session?.stop();
    session = null;
    stillRun = null;
    update({ crops: [], message, paused: false, sound: null, status });
  };

  const fail = (still: boolean, message: string) => {
    stop(still ? "idle" : "failed", still ? "" : message);
  };

  const follow = (current: Session, plan: StreamPlan) => {
    current.encoders.prepare(plan).catch((error: unknown) => {
      console.error("Failed to prepare the new crop plan", error);
      if (session === current) {
        fail(current.still, "Couldn't switch the layout");
      }
    });
  };

  const open = async (source: Source) => {
    const { relayUrl } = store.getSnapshot();
    if (!relayUrl) {
      return "The relay is not set up on this server";
    }
    const still = source.kind === "still";
    const timing = still ? TIMING.still : TIMING.video;
    stop();
    if (!still) {
      update({ message: "", progress: null, status: "starting" });
    }
    const cleanup = createCleanup("the publisher");
    const isCurrent = () => session?.stop === cleanup.run;
    try {
      const capture = await (source.kind === "file"
        ? openFile(source.file)
        : source.kind === "still"
          ? openStill(source.url)
          : openCamera(timing.frameRate));
      cleanup.add(capture.stop);

      const relay: {
        publisher: Awaited<ReturnType<typeof openStreamPublisher>> | null;
        tracks: readonly string[];
        connecting: boolean;
      } = { connecting: false, publisher: null, tracks: [] };
      const connectRelay = async () => {
        relay.connecting = true;
        try {
          const latest = store.getSnapshot();
          const attempt = { lost: false };
          const opened = await openStreamPublisher({
            onClosed: (error) => {
              console.warn("Lost the connection to the relay", error);
              attempt.lost = true;
              relay.publisher?.close();
              relay.publisher = null;
            },
            relayCat: latest.relayCat,
            streamId: roomId,
            url: new URL(latest.relayUrl ?? relayUrl),
          });
          if (attempt.lost || !cleanup.isPending()) {
            opened.close();
            return;
          }
          try {
            opened.setTracks(relay.tracks);
          } catch (error) {
            opened.close();
            throw error;
          }
          relay.publisher = opened;
        } finally {
          relay.connecting = false;
        }
      };
      await connectRelay();
      cleanup.add(() => {
        relay.publisher?.close();
      });
      const reconnecting = setInterval(() => {
        if (relay.publisher === null && !relay.connecting) {
          connectRelay().catch((error: unknown) => {
            console.warn("Failed to reconnect to the relay", error);
          });
        }
      }, 2000);
      cleanup.add(() => {
        clearInterval(reconnecting);
      });

      const encoders = createTileEncoders({
        bitsPerPixel: timing.bitsPerPixel,
        frameRate: timing.frameRate,
        onError: (track, error) => {
          console.error(`Publishing ${track} failed`, error);
          fail(still, "The video stopped");
        },
        onFrame: (track, frame) => {
          relay.publisher?.publish(track, frame);
        },
        onSwitch: (crops) => {
          relay.tracks = crops.map((crop) => crop.track);
          relay.publisher?.setTracks(relay.tracks);
          if (!still) {
            update({ crops });
          }
        },
        source: capture.size,
      });
      cleanup.add(encoders.close);

      const applyEffect = still ? null : createEffectStage(capture.size);
      let output: CanvasImageSource = capture.image;
      let lastGroup = -1;
      let lastCapturedAt = 0;
      let heldFor = 0;
      let lastTickAt: number | null = null;
      const pace = { gapMaxMs: 0, ticks: 0, workMaxMs: 0, workMs: 0 };
      const ticker = setInterval(() => {
        const tickAt = performance.now();
        pace.gapMaxMs = Math.max(pace.gapMaxMs, tickAt - (lastTickAt ?? tickAt));
        lastTickAt = tickAt;
        const waiting = source.kind === "file" && clock.now() < startAt;
        const holding = waiting && heldFor !== startAt && !capture.playback.paused();
        const releasing = !waiting && heldFor !== 0;
        if (holding || releasing) {
          heldFor = holding ? startAt : 0;
          if (capture.playback.paused() !== holding) {
            capture.playback.toggle().catch((error: unknown) => {
              console.warn("Failed to hold the video for the countdown", error);
            });
          }
        }
        const capturedAt = Math.max(clock.now(), lastCapturedAt + 1);
        lastCapturedAt = capturedAt;
        const group = Math.floor(capturedAt / STREAM_TIMING.groupMs);
        const keyFrame = group !== lastGroup;
        lastGroup = group;
        output = applyEffect
          ? applyEffect(capture.image, store.getSnapshot().effect)
          : capture.image;
        encoders.encode({ capturedAt, image: output, keyFrame });
        const workMs = performance.now() - tickAt;
        pace.ticks++;
        pace.workMs += workMs;
        pace.workMaxMs = Math.max(pace.workMaxMs, workMs);
      }, 1000 / timing.frameRate);
      cleanup.add(() => {
        clearInterval(ticker);
      });

      const audible =
        source.kind === "file" && capture.audible
          ? await openAudioCapture(
              {
                file: source.file,
                media: capture.audible,
                onProgress: (progress) => {
                  update({ progress });
                },
              },
              clock.now,
              (block) => {
                const { crops, sound } = store.getSnapshot();
                if (!sound || !isCurrent()) {
                  return;
                }
                for (const crop of crops) {
                  const center = crop.source.x + crop.source.width / 2;
                  relay.publisher?.publishAudio(crop.track, {
                    capturedAt: block.capturedAt,
                    samples: mixForPosition(block, center / capture.size.width),
                  });
                }
              },
            ).catch((error: unknown) => {
              console.warn("Could not capture the sound of the video", error);
              return null;
            })
          : null;
      if (audible) {
        cleanup.add(audible.close);
      }

      session = {
        capture,
        encoders,
        output: () => output,
        sample: async () => {
          const taken = {
            at: performance.now(),
            frameRate: timing.frameRate,
            kind: source.kind,
            source: capture.size,
            tick: { ...pace },
            tracks: encoders.counters(),
          };
          pace.gapMaxMs = 0;
          pace.workMaxMs = 0;
          const transport = await (relay.publisher?.counters().catch(() => null) ?? null);
          return { ...taken, transport };
        },
        still,
        stop: cleanup.run,
      };
      if (source.kind !== "still") {
        const leaving = new AbortController();
        window.addEventListener(
          "beforeunload",
          (event) => {
            event.preventDefault();
          },
          { signal: leaving.signal },
        );
        cleanup.add(() => {
          leaving.abort();
        });
        update({
          crops: [],
          kind: source.kind,
          paused: false,
          sound: audible ? false : null,
          source: capture.size,
          status: "live",
        });
      }
      follow(session, store.getSnapshot().plan ?? EMPTY_STREAM_PLAN);
      announce?.(true);
      return "";
    } catch (error) {
      console.error("Failed to start publishing", error);
      cleanup.run();
      if (!still) {
        update({ status: "failed" });
      }
      return "Couldn't start the stream";
    }
  };

  const showStill = async (url: string) => {
    if (stillRun?.url !== url) {
      pendingStill = store.getSnapshot().relayUrl === null ? url : null;
      const run = { result: open({ kind: "still", url }), url };
      stillRun = run;
      const failed = (await run.result) !== "";
      if (failed && stillRun === run) {
        stillRun = null;
      }
      return run.result;
    }
    return stillRun.result;
  };

  const handleMessage = (message: PuzzleServerMessage) => {
    if (message.type === "pong") {
      clock.receive(message);
      return;
    }
    if (message.type !== "plan") {
      return;
    }
    const { type: _type, relayCat, relayUrl, startAt: roundStartAt, ...plan } = message;
    if (roundStartAt !== startAt && clock.now() < roundStartAt) {
      session?.capture.playback.rewind();
    }
    startAt = roundStartAt;
    if (relayUrl !== store.getSnapshot().relayUrl || relayCat !== store.getSnapshot().relayCat) {
      update({ relayCat, relayUrl });
      if (relayUrl && pendingStill !== null && !session) {
        showStill(pendingStill).catch((error: unknown) => {
          console.error("Failed to show the picture", error);
        });
      }
    }
    if (plan.layoutVersion === store.getSnapshot().plan?.layoutVersion) {
      return;
    }
    update({ plan });
    if (session) {
      follow(session, plan);
    }
  };

  const start = async (form: FormData) => {
    const input = startFormSchema.safeParse(Object.fromEntries(form));
    if (!input.success) {
      return "Choose a source video";
    }
    const file = form.get("file");
    const source =
      input.data.source === "file"
        ? file instanceof File && file.type.startsWith("video/")
          ? { file, kind: "file" as const }
          : null
        : { kind: input.data.source };
    if (!source) {
      return "Choose a video file";
    }
    pendingStill = null;
    const message = await open(source);
    return message;
  };

  return {
    attachSourcePreview: (canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext("2d");
      let frame = requestAnimationFrame(function loop() {
        frame = requestAnimationFrame(loop);
        if (!ctx || !session) {
          return;
        }
        const { capture, output } = session;
        const shown = Math.round(canvas.clientWidth * window.devicePixelRatio);
        const width = shown === 0 ? canvas.width : Math.min(capture.size.width, shown);
        const height = Math.round((capture.size.height * width) / capture.size.width);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        ctx.drawImage(output(), 0, 0, width, height);
      });
      return () => {
        cancelAnimationFrame(frame);
      };
    },
    getSnapshot: store.getSnapshot,
    inspect: async () => {
      const sample = await (session?.sample() ?? null);
      return sample;
    },
    rotateEffect: () => {
      const next = VIDEO_EFFECTS.indexOf(store.getSnapshot().effect) + 1;
      update({ effect: VIDEO_EFFECTS[next % VIDEO_EFFECTS.length] });
    },
    showStill,
    start,
    subscribe: store.subscribeWith(() => {
      const puzzleSocket = openPuzzleSocket(roomId, {
        onMessage: handleMessage,
        onOpen: () => {
          puzzleSocket.send({ role: "publisher", secret, type: "hello" });
          clock.burst();
        },
        onStatus: (room) => {
          update({ room });
        },
      });
      announce = (live) => {
        puzzleSocket.send({ live, type: "stream" });
      };
      const stopClock = clock.start((t0) => {
        puzzleSocket.send({ t0, type: "ping" });
      });
      return () => {
        stop();
        stopClock();
        puzzleSocket.dispose();
      };
    }),
    togglePlayback: () => {
      if (store.getSnapshot().kind === "file" && clock.now() < startAt) {
        return;
      }
      const current = session;
      current?.capture.playback
        .toggle()
        .catch((error: unknown) => {
          console.warn("Failed to switch the source on or off", error);
        })
        .then(() => {
          if (session !== current) {
            current.capture.stop();
            return;
          }
          const paused = current.capture.playback.paused();
          update({ paused });
          if (store.getSnapshot().kind === "camera") {
            announce?.(!paused);
          }
        })
        .catch((error: unknown) => {
          console.error("Failed to report the source state", error);
        });
    },
    toggleSound: () => {
      const { sound } = store.getSnapshot();
      if (sound !== null) {
        update({ sound: !sound });
      }
    },
  };
};

export type PublishController = ReturnType<typeof createPublishController>;
