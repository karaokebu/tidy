import * as Moq from "@moq/net";
import { broadcastPath } from "websocket-contract";

import { backoffMs } from "#/shared/lib/backoff.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import { reportError } from "#/shared/lib/monitoring.ts";
import {
  encodeAudioChunk,
  encodeStreamFrame,
  RELAY_VERSIONS,
  relayTokens,
  type AudioChunk,
  type StreamFrame,
} from "#/shared/lib/moq/index.ts";

type TrackFrame = { payload: Uint8Array; timestamp: Moq.Time.Timestamp };

type GroupSink = { writeFrame: (frame: TrackFrame) => void; finish: () => unknown };

type TrackSink = { appendGroup: (frame: TrackFrame) => GroupSink };

type WriteInput = { payload: Uint8Array; capturedAt: number; key: boolean };

type StreamPublisherOptions = {
  url: URL;
  relayCat: string | null;
  streamId: string;
  onClosed: (error: unknown) => void;
};

type OpenTrack = { writer: ReturnType<typeof createGroupWriter>; close: () => void };

export const createGroupWriter = (track: TrackSink) => {
  let group: GroupSink | null = null;
  let latest = 0;
  return {
    finish: () => {
      group?.finish();
      group = null;
    },
    write: ({ payload, capturedAt, key }: WriteInput) => {
      latest = key ? capturedAt : Math.max(latest, capturedAt);
      const timestamp = Moq.Time.Timestamp.fromMillis(latest);
      if (key) {
        group?.finish();
        group = track.appendGroup({ payload, timestamp });
      } else {
        group?.writeFrame({ payload, timestamp });
      }
    },
  };
};

const openStreamPublisher = async ({
  url,
  relayCat,
  streamId,
  onClosed,
}: StreamPublisherOptions) => {
  const cleanup = createCleanup("the relay publisher");
  try {
    const origin = new Moq.Origin.Producer();
    cleanup.add(() => {
      origin.close();
    });
    const connection = await Moq.Connection.connect({
      publish: origin.consume(),
      tokens: relayTokens(relayCat),
      url,
      versions: RELAY_VERSIONS,
    });
    cleanup.add(() => {
      connection.close().catch(() => {});
    });
    const route = origin.route(Moq.Path.from(broadcastPath(streamId)));
    cleanup.add(() => {
      route.close();
    });
    const tracks = new Map<string, OpenTrack>();
    const closeTrack = (name: string) => {
      const open = tracks.get(name);
      tracks.delete(name);
      open?.close();
    };
    cleanup.add(() => {
      for (const name of tracks.keys()) {
        closeTrack(name);
      }
    });
    connection.closed.then(
      (error) => {
        if (cleanup.isPending()) {
          onClosed(error);
        }
      },
      () => {},
    );
    return {
      close: cleanup.run,
      publish: (track: string, frame: StreamFrame) => {
        tracks.get(track)?.writer.write({
          capturedAt: frame.capturedAt,
          key: frame.setup !== null,
          payload: encodeStreamFrame(frame),
        });
      },
      publishAudio: (track: string, chunk: AudioChunk) => {
        tracks.get(track)?.writer.write({
          capturedAt: chunk.capturedAt,
          key: false,
          payload: encodeAudioChunk(chunk),
        });
      },
      setTracks: (names: readonly string[]) => {
        for (const name of tracks.keys()) {
          if (!names.includes(name)) {
            closeTrack(name);
          }
        }
        for (const name of names.filter((n) => !tracks.has(n))) {
          const track = route.broadcast.createTrack(name, { timescale: Moq.Time.Timescale.MILLI });
          if (!track) {
            throw new Error(`Could not set up the video track ${name}`);
          }
          const writer = createGroupWriter(track);
          tracks.set(name, {
            close: () => {
              writer.finish();
              track.close();
              route.broadcast.removeTrack(name);
            },
            writer,
          });
        }
      },
    };
  } catch (error) {
    cleanup.run();
    throw error;
  }
};

export const openSteadyPublisher = async (
  streamId: string,
  target: () => { relayCat: string | null; url: URL },
) => {
  let publisher: Awaited<ReturnType<typeof openStreamPublisher>> | null = null;
  let tracks: readonly string[] = [];
  let closed = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const connect = async () => {
    const attempt = { lost: false };
    const opened = await openStreamPublisher({
      ...target(),
      onClosed: (error) => {
        reportError("Lost the connection to the relay", error);
        attempt.lost = true;
        publisher?.close();
        publisher = null;
      },
      streamId,
    });
    if (attempt.lost || closed) {
      opened.close();
      return;
    }
    try {
      opened.setTracks(tracks);
    } catch (error) {
      opened.close();
      throw error;
    }
    publisher = opened;
  };

  const connectFirst = async (attempts: number): Promise<void> => {
    try {
      await connect();
    } catch (error) {
      if (attempts >= 4) {
        throw error;
      }
      reportError("Failed to connect to the relay", error, { attempts });
      await new Promise((resolve) => {
        setTimeout(resolve, backoffMs(attempts, 8000));
      });
      await connectFirst(attempts + 1);
    }
  };
  await connectFirst(1);

  const keepConnected = () => {
    timer = setTimeout(
      () => {
        if (publisher !== null) {
          failures = 0;
          keepConnected();
          return;
        }
        failures++;
        connect()
          .catch((error: unknown) => {
            reportError("Failed to reconnect to the relay", error, { failures });
          })
          .finally(() => {
            if (!closed) {
              keepConnected();
            }
          });
      },
      backoffMs(failures, 8000),
    );
  };
  keepConnected();

  return {
    close: () => {
      closed = true;
      if (timer !== null) {
        clearTimeout(timer);
      }
      publisher?.close();
    },
    publish: (track: string, frame: StreamFrame) => {
      publisher?.publish(track, frame);
    },
    publishAudio: (track: string, chunk: AudioChunk) => {
      publisher?.publishAudio(track, chunk);
    },
    setTracks: (names: readonly string[]) => {
      tracks = names;
      publisher?.setTracks(names);
    },
  };
};
