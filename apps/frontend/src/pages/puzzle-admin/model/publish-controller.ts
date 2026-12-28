import {
  EMPTY_STREAM_PLAN,
  STREAM_TIMING,
  WALL_TRACK,
  type StreamPlan,
  type TileCrop,
} from "tiling-puzzle";
import { z } from "zod";

import { openPuzzleSocket } from "#/entities/puzzle/index.ts";
import { readHostSecret } from "#/pages/puzzle-admin/model/admin-client.ts";
import { openAudioCapture } from "#/pages/puzzle-admin/model/audio-capture.ts";
import { publishFailure, startFailure } from "#/pages/puzzle-admin/model/connection-failure.ts";
import { createLiveEncoder, type LiveEncoder } from "#/pages/puzzle-admin/model/live-encoder.ts";
import { paintPreview } from "#/pages/puzzle-admin/model/preview.ts";
import {
  createRecordingSender,
  type RecordingSender,
} from "#/pages/puzzle-admin/model/recording-sender.ts";
import { openStreamPublisher } from "#/pages/puzzle-admin/model/stream-publisher.ts";
import {
  loadSampleVideo,
  openDevice,
  openFile,
  type SourceSize,
  type VideoCapture,
} from "#/pages/puzzle-admin/model/video-capture.ts";
import { VIDEO_QUALITIES, type VideoQuality } from "#/pages/puzzle-admin/model/video-quality.ts";
import {
  createVideoRecorder,
  type VideoRecorder,
} from "#/pages/puzzle-admin/model/video-recording.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import { reportError } from "#/shared/lib/monitoring.ts";
import { createServerClock, type ConnectionStatus } from "#/shared/lib/realtime.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { AudioChunk, StreamFrame } from "#/shared/lib/moq/index.ts";

import type { PuzzleServerMessage } from "websocket-contract";

export type PublishSnapshot = {
  status: "idle" | "starting" | "live" | "failed";
  message: string;
  progress: number | null;
  preparedPercent: number | null;
  prepared: boolean;
  room: ConnectionStatus;
  plan: StreamPlan | null;
  relayUrl: string | null;
  relayCat: string | null;
  source: SourceSize | null;
  kind: "camera" | "file" | "screen" | null;
  paused: boolean;
  quality: VideoQuality;
  qualityFrom: "default" | "speed test" | "host";
  sound: boolean | null;
  crops: readonly TileCrop[];
};

const TIMING = { bitsPerPixel: 0.045, frameRate: 60 } as const;

type Source = { kind: "camera" | "screen" } | { kind: "file"; file: File };

const startFormSchema = z.object({ source: z.enum(["camera", "file", "sample", "screen"]) });

type Session = {
  capture: VideoCapture;
  wall: LiveEncoder | RecordingSender;
  recorder: VideoRecorder | null;
  stop: () => void;
};

export const createPublishController = (roomId: string) => {
  const secret = readHostSecret(roomId);
  const clock = createServerClock();
  let session: Session | null = null;
  let sampleLoad: AbortController | null = null;
  let announce: ((live: boolean) => void) | null = null;
  let startAt = 0;
  const store = createStore<PublishSnapshot>({
    crops: [],
    kind: null,
    message: "",
    paused: false,
    plan: null,
    prepared: false,
    preparedPercent: null,
    progress: null,
    quality: VIDEO_QUALITIES[1],
    qualityFrom: "default",
    relayCat: null,
    relayUrl: null,
    room: "connecting",
    sound: null,
    source: null,
    status: "idle",
  });
  const { update } = store;

  const stop = (status: PublishSnapshot["status"] = "idle", message = "") => {
    sampleLoad?.abort();
    sampleLoad = null;
    if (session) {
      announce?.(false);
    }
    session?.stop();
    session = null;
    update({ crops: [], message, paused: false, preparedPercent: null, sound: null, status });
  };

  const follow = (current: Session, plan: StreamPlan) => {
    const { maxSide } = store.getSnapshot().quality;
    current.wall
      .prepare(plan, current.capture.size(), maxSide)
      .then((ready) => {
        if (ready) {
          current.recorder?.select(maxSide);
        }
      })
      .catch((error: unknown) => {
        reportError("Failed to prepare the new crop plan", error);
        if (session === current) {
          stop("failed", publishFailure("layout"));
        }
      });
  };

  const setQuality = (quality: VideoQuality, qualityFrom: "speed test" | "host") => {
    const { kind, plan } = store.getSnapshot();
    if (kind === "file" && session && (plan?.tiles.length ?? 0) > 0) {
      return;
    }
    update({ quality, qualityFrom });
    if (session) {
      follow(session, store.getSnapshot().plan ?? EMPTY_STREAM_PLAN);
    }
  };

  const open = async (source: Source) => {
    const { relayUrl } = store.getSnapshot();
    if (!relayUrl) {
      return publishFailure("relay");
    }
    stop();
    update({ message: "", prepared: false, progress: null, status: "starting" });
    const cleanup = createCleanup("the publisher");
    const isCurrent = () => session?.stop === cleanup.run;
    let connecting = false;
    const relay: {
      publisher: Awaited<ReturnType<typeof openStreamPublisher>> | null;
      tracks: readonly string[];
      connecting: boolean;
    } = { connecting: false, publisher: null, tracks: [] };
    const publishSound = (block: AudioChunk) => {
      if (store.getSnapshot().sound && isCurrent()) {
        relay.publisher?.publishAudio(WALL_TRACK, block);
      }
    };
    try {
      const capture = await (source.kind === "file"
        ? openFile(source.file)
        : openDevice(source.kind, TIMING.frameRate, {
            now: clock.now,
            onEnded: () => {
              if (isCurrent() && source.kind === "screen") {
                stop();
              } else if (isCurrent()) {
                update({ paused: true });
                announce?.(false);
              }
            },
            onSound: publishSound,
          }));
      cleanup.add(capture.stop);

      const connectRelay = async () => {
        relay.connecting = true;
        try {
          const latest = store.getSnapshot();
          const attempt = { lost: false };
          const opened = await openStreamPublisher({
            onClosed: (error) => {
              reportError("Lost the connection to the relay", error);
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
      connecting = true;
      await connectRelay();
      connecting = false;
      cleanup.add(() => {
        relay.publisher?.close();
      });
      const reconnecting = setInterval(() => {
        if (relay.publisher === null && !relay.connecting) {
          connectRelay().catch((error: unknown) => {
            reportError("Failed to reconnect to the relay", error);
          });
        }
      }, 2000);
      cleanup.add(() => {
        clearInterval(reconnecting);
      });

      const wallEvents = {
        ...TIMING,
        onError: (error: unknown) => {
          reportError("Publishing the video failed", error);
          stop("failed", publishFailure("stopped"));
        },
        onFrame: (frame: StreamFrame) => {
          relay.publisher?.publish(WALL_TRACK, frame);
        },
        onSwitch: (crops: readonly TileCrop[]) => {
          relay.tracks = crops.length > 0 ? [WALL_TRACK] : [];
          relay.publisher?.setTracks(relay.tracks);
          update({ crops });
        },
      };
      const wall =
        source.kind === "file" ? createRecordingSender(wallEvents) : createLiveEncoder(wallEvents);
      cleanup.add(wall.close);

      let size = capture.size();
      let lastGroup = -1;
      let lastCapturedAt = 0;
      let heldFor = 0;
      let recorder: VideoRecorder | null = null;
      const ticker = setInterval(() => {
        const waiting = source.kind === "file" && clock.now() < startAt;
        const holding = waiting && heldFor !== startAt && !capture.playback.paused();
        const releasing = !waiting && heldFor !== 0;
        if (holding || releasing) {
          heldFor = holding ? startAt : 0;
          if (capture.playback.paused() !== holding) {
            capture.playback.toggle().catch((error: unknown) => {
              reportError("Failed to hold the video for the countdown", error);
            });
          }
        }
        const latestSize = capture.size();
        if (session && isCurrent() && latestSize !== size) {
          size = latestSize;
          update({ crops: [], source: size });
          follow(session, store.getSnapshot().plan ?? EMPTY_STREAM_PLAN);
        }
        const capturedAt = Math.max(clock.now(), lastCapturedAt + 1);
        lastCapturedAt = capturedAt;
        if ("send" in wall) {
          const player = capture.playback.paused() ? null : recorder?.player();
          if (player && capture.audible) {
            const mediaAt = capture.audible.currentTime * 1000;
            wall.send({ capturedAt, mediaAt, player, source: size });
          }
          return;
        }
        const group = Math.floor(capturedAt / STREAM_TIMING.groupMs);
        const keyFrame = group !== lastGroup;
        lastGroup = group;
        wall.encode({
          capturedAt,
          frameNumber: capture.frameNumber(),
          image: capture.image,
          keyFrame,
          source: size,
        });
      }, 1000 / TIMING.frameRate);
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
              publishSound,
            ).catch((error: unknown) => {
              reportError("Could not capture the sound of the video", error);
              return null;
            })
          : null;
      if (audible) {
        cleanup.add(audible.close);
      }

      if (source.kind === "file" && capture.audible) {
        recorder = createVideoRecorder(
          {
            ...TIMING,
            durationMs: capture.audible.duration * 1000,
            file: source.file,
            size,
          },
          {
            onFailed: () => {
              if (isCurrent()) {
                stop("failed", publishFailure("prepare"));
              }
            },
            onProgress: ({ percent, ready }) => {
              if (isCurrent()) {
                update({ prepared: ready, preparedPercent: percent });
              }
            },
          },
        );
        cleanup.add(recorder.close);
      }

      session = { capture, recorder, stop: cleanup.run, wall };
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
        sound: audible || capture.hasLiveSound() ? false : null,
        source: size,
        status: "live",
      });
      follow(session, store.getSnapshot().plan ?? EMPTY_STREAM_PLAN);
      announce?.(true);
      return "";
    } catch (error) {
      cleanup.run();
      const cancelled = error instanceof DOMException && error.name === "NotAllowedError";
      if (source.kind === "screen" && cancelled) {
        update({ status: "idle" });
        return "";
      }
      reportError("Failed to start publishing", error);
      update({ status: "failed" });
      return startFailure(error, { connecting, fromFile: source.kind === "file" });
    }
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
    }
    if (plan.layoutVersion === store.getSnapshot().plan?.layoutVersion) {
      return;
    }
    update({ plan });
    if (session) {
      follow(session, plan);
    }
  };

  const startSample = async () => {
    stop();
    const load = new AbortController();
    sampleLoad = load;
    update({ progress: null, status: "starting" });
    const message = await loadSampleVideo(load.signal, (progress) => {
      update({ progress });
    }).then(
      async (file) => {
        const failure = load.signal.aborted ? "" : await open({ file, kind: "file" });
        return failure;
      },
      (error: unknown) => {
        if (load.signal.aborted) {
          return "";
        }
        reportError("Failed to load the sample video", error);
        return publishFailure("sample");
      },
    );
    if (message !== "") {
      stop("failed");
      update({ kind: "file" });
    }
    return message;
  };

  const start = async (form: FormData) => {
    const input = startFormSchema.safeParse(Object.fromEntries(form));
    if (!input.success) {
      return publishFailure("source");
    }
    if (input.data.source === "sample") {
      return startSample();
    }
    const file = form.get("file");
    const source =
      input.data.source === "file"
        ? file instanceof File && file.type.startsWith("video/")
          ? { file, kind: "file" as const }
          : null
        : { kind: input.data.source };
    if (!source) {
      return publishFailure("file");
    }
    const message = await open(source);
    return message;
  };

  return {
    attachSourcePreview: (canvas: HTMLCanvasElement) =>
      paintPreview(
        canvas,
        () => session && { image: session.capture.image, size: session.capture.size() },
      ),
    changeQuality: (quality: VideoQuality) => {
      setQuality(quality, "host");
    },
    getSnapshot: store.getSnapshot,
    lowerQuality: () => {
      if (store.getSnapshot().qualityFrom === "default") {
        setQuality(VIDEO_QUALITIES[0], "speed test");
      }
    },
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
      if (store.getSnapshot().kind === "screen") {
        stop();
        return;
      }
      const current = session;
      current?.capture.playback
        .toggle()
        .catch((error: unknown) => {
          reportError("Failed to switch the source on or off", error);
        })
        .then(() => {
          if (session !== current) {
            current.capture.stop();
            return;
          }
          const paused = current.capture.playback.paused();
          update({ paused });
          if (store.getSnapshot().kind !== "file") {
            announce?.(!paused);
          }
        })
        .catch((error: unknown) => {
          reportError("Failed to report the source state", error);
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
