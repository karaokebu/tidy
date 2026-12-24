import * as Moq from "@moq/net";
import { broadcastPath } from "websocket-contract";

import { createCleanup } from "#/shared/lib/cleanup.ts";
import {
  encodeAudioChunk,
  encodeStreamFrame,
  RELAY_VERSIONS,
  relayTokens,
  type AudioChunk,
} from "#/shared/lib/moq/index.ts";

import type { EncodedFrame } from "#/pages/puzzle-admin/model/tile-encoders.ts";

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

export const openStreamPublisher = async ({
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
      counters: async () => {
        const { bytesSent, estimatedSendRate, rtt } = await connection.stats();
        return {
          bytesSent: bytesSent ?? null,
          estimatedSendRate: estimatedSendRate ?? null,
          rttMs: rtt?.asMillis() ?? null,
        };
      },
      publish: (track: string, frame: EncodedFrame) => {
        tracks.get(track)?.writer.write({
          capturedAt: frame.capturedAt,
          key: frame.key,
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
