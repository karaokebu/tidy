import {
  CENTERED,
  EMPTY_STREAM_PLAN,
  STREAM_TIMING,
  type StreamPlan,
  type TileCrop,
  type Vec,
} from "tiling-puzzle";
import {
  CLOSE_CODE,
  parsePuzzleServerMessage,
  type PuzzleClientMessage,
  type PuzzleServerMessage,
} from "websocket-contract";
import { z } from "zod";

import { socketUrl } from "#/entities/puzzle/index.ts";
import { mixForPosition, openAudioCapture } from "#/pages/puzzle-admin/model/audio-capture.ts";
import {
  createEffectStage,
  VIDEO_EFFECTS,
  type VideoEffect,
} from "#/pages/puzzle-admin/model/effects.ts";
import { openStreamPublisher } from "#/pages/puzzle-admin/model/stream-publisher.ts";
import { createTileEncoders, type TileEncoders } from "#/pages/puzzle-admin/model/tile-encoders.ts";
import { openVideoCapture, type VideoCapture } from "#/pages/puzzle-admin/model/video-capture.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import {
  createRealtimeSocket,
  createServerClock,
  type ConnectionStatus,
} from "#/shared/lib/realtime.ts";
import { createStore } from "#/shared/lib/store.ts";

export type PublishSnapshot = {
  status: "idle" | "starting" | "live" | "failed";
  message: string;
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
  anchor: Vec;
};

const FRAME_RATE = 60;

const startFormSchema = z.object({ source: z.enum(["camera", "file"]) });

type Session = {
  capture: VideoCapture;
  encoders: TileEncoders;
  output: () => CanvasImageSource;
  stop: () => void;
};

export const createPublishController = (roomId: string) => {
  const secretKey = `karaokebu:puzzle-publisher:${roomId}`;
  const secret = localStorage.getItem(secretKey) ?? crypto.randomUUID();
  localStorage.setItem(secretKey, secret);
  const clock = createServerClock();
  let session: Session | null = null;
  let announce: ((live: boolean) => void) | null = null;
  let startAt = 0;
  const store = createStore<PublishSnapshot>({
    anchor: CENTERED,
    crops: [],
    effect: "none",
    kind: null,
    message: "",
    paused: false,
    plan: null,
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
    update({ crops: [], message, paused: false, sound: null, status });
  };

  const follow = (current: Session, plan: StreamPlan) => {
    current.encoders.prepare(plan, store.getSnapshot().anchor).catch((error: unknown) => {
      console.error("Failed to prepare the new crop plan", error);
      if (session === current) {
        stop("failed", "Couldn't switch the layout");
      }
    });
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
    startAt = roundStartAt;
    if (relayUrl !== store.getSnapshot().relayUrl || relayCat !== store.getSnapshot().relayCat) {
      update({ relayCat, relayUrl });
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
    const { relayCat, relayUrl } = store.getSnapshot();
    if (!relayUrl) {
      return "The relay is not set up on this server";
    }
    stop();
    update({ message: "", status: "starting" });
    const cleanup = createCleanup("the publisher");
    const isCurrent = () => session?.stop === cleanup.run;
    try {
      const capture = await openVideoCapture(source, FRAME_RATE);
      cleanup.add(capture.stop);

      const publisher = await openStreamPublisher({
        onClosed: (error) => {
          if (isCurrent()) {
            console.error("Lost the connection to the relay", error);
            stop("failed", "Lost the connection to the relay");
          }
        },
        relayCat,
        streamId: roomId,
        url: new URL(relayUrl),
      });
      cleanup.add(publisher.close);

      const encoders = createTileEncoders({
        frameRate: FRAME_RATE,
        onError: (track, error) => {
          console.error(`Publishing ${track} failed`, error);
          stop("failed", "The video stopped");
        },
        onFrame: publisher.publish,
        onSwitch: (crops) => {
          publisher.setTracks(crops.map((crop) => crop.track));
          update({ crops });
        },
        source: capture.size,
      });
      cleanup.add(encoders.close);

      const applyEffect = createEffectStage(capture.size);
      let output: CanvasImageSource = capture.image;
      let lastGroup = -1;
      let lastCapturedAt = 0;
      let heldFor = 0;
      const ticker = setInterval(() => {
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
        output = applyEffect(capture.image, store.getSnapshot().effect);
        encoders.encode({ capturedAt, image: output, keyFrame });
      }, 1000 / FRAME_RATE);
      cleanup.add(() => {
        clearInterval(ticker);
      });

      const audible =
        source.kind === "file" && capture.audible
          ? await openAudioCapture(
              { file: source.file, media: capture.audible },
              clock.now,
              (block) => {
                const { crops, sound } = store.getSnapshot();
                if (!sound || !isCurrent()) {
                  return;
                }
                for (const crop of crops) {
                  const center = crop.source.x + crop.source.width / 2;
                  publisher.publishAudio(crop.track, {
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
        stop: cleanup.run,
      };
      update({
        anchor: CENTERED,
        crops: [],
        kind: source.kind,
        paused: false,
        sound: audible ? false : null,
        source: capture.size,
        status: "live",
      });
      follow(session, store.getSnapshot().plan ?? EMPTY_STREAM_PLAN);
      announce?.(true);
      return "";
    } catch (error) {
      console.error("Failed to start publishing", error);
      cleanup.run();
      update({ status: "failed" });
      return "Couldn't start the stream";
    }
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
    moveCrops: (anchor: Vec) => {
      update({ anchor });
      if (session) {
        follow(session, store.getSnapshot().plan ?? EMPTY_STREAM_PLAN);
      }
    },
    rotateEffect: () => {
      const next = VIDEO_EFFECTS.indexOf(store.getSnapshot().effect) + 1;
      update({ effect: VIDEO_EFFECTS[next % VIDEO_EFFECTS.length] });
    },
    start,
    subscribe: store.subscribeWith(() => {
      const puzzleSocket = createRealtimeSocket<PuzzleServerMessage, PuzzleClientMessage>({
        closeCodes: CLOSE_CODE,
        onMessage: handleMessage,
        onOpen: () => {
          puzzleSocket.send({ role: "publisher", secret, type: "hello" });
          clock.burst();
        },
        onStatus: (room) => {
          update({ room });
        },
        parse: parsePuzzleServerMessage,
        url: () => socketUrl(roomId),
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
