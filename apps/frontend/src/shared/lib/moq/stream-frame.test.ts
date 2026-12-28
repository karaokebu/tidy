import { describe, expect, it } from "vitest";

import {
  decodeAudioChunk,
  decodeStreamFrame,
  encodeAudioChunk,
  encodeStreamFrame,
} from "#/shared/lib/moq/stream-frame.ts";

const data = new Uint8Array([0, 0, 0, 1, 0x65, 0x88]);

describe("stream frame", () => {
  it("round-trips a keyframe with its decoder setup", () => {
    const frame = {
      capturedAt: 1_765_700_000_123.5,
      data,
      layoutVersion: 70_000,
      setup: { codec: "avc1.42e01f", codedHeight: 360, codedWidth: 640 },
    };
    expect(decodeStreamFrame(encodeStreamFrame(frame))).toEqual(frame);
  });

  it("round-trips a delta frame with its layout but without setup", () => {
    const frame = { capturedAt: 42, data, layoutVersion: 70_001, setup: null };
    expect(decodeStreamFrame(encodeStreamFrame(frame))).toEqual(frame);
  });

  it("reads a frame that sits at an offset in a larger buffer", () => {
    const encoded = encodeStreamFrame({ capturedAt: 7, data, layoutVersion: 1, setup: null });
    const padded = new Uint8Array(encoded.byteLength + 3);
    padded.set(encoded, 3);
    expect(decodeStreamFrame(padded.subarray(3))?.capturedAt).toBe(7);
  });

  it("accepts an HEVC keyframe", () => {
    const setup = {
      codec: "hvc1.1.6.L153.B0",
      codedHeight: 2160,
      codedWidth: 3840,
    };
    expect(
      decodeStreamFrame(encodeStreamFrame({ capturedAt: 1, data, layoutVersion: 2, setup }))?.setup,
    ).toEqual(setup);
  });

  it("rejects truncated or malformed frames", () => {
    const key = encodeStreamFrame({
      capturedAt: 1,
      data,
      layoutVersion: 70_000,
      setup: { codec: "avc1.42e01f", codedHeight: 360, codedWidth: 640 },
    });
    expect(decodeStreamFrame(new Uint8Array(4))).toBeUndefined();
    expect(decodeStreamFrame(key.subarray(0, 16))).toBeUndefined();
    expect(decodeStreamFrame(new Uint8Array(12))).toBeUndefined();
    expect(
      decodeStreamFrame(new Uint8Array([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])),
    ).toBeUndefined();
    const badCodec = encodeStreamFrame({
      capturedAt: 1,
      data,
      layoutVersion: 1,
      setup: { codec: "vp09.00", codedHeight: 360, codedWidth: 640 },
    });
    expect(decodeStreamFrame(badCodec)).toBeUndefined();
  });
});

const sized = (bytes: number) =>
  decodeAudioChunk(encodeAudioChunk({ capturedAt: 1, data: new Uint8Array(bytes) }));

describe("audio chunk", () => {
  const packet = new Uint8Array([120, 1, 2, 3, 4]);

  it("round-trips the Opus packet and the capture time", () => {
    const decoded = decodeAudioChunk(
      encodeAudioChunk({ capturedAt: 1_765_700_000_020.25, data: packet }),
    );
    expect(decoded?.capturedAt).toBe(1_765_700_000_020.25);
    expect([...(decoded?.data ?? [])]).toEqual([...packet]);
  });

  it("reads a chunk that sits at an odd offset in a larger buffer", () => {
    const encoded = encodeAudioChunk({ capturedAt: 7, data: packet });
    const padded = new Uint8Array(encoded.byteLength + 1);
    padded.set(encoded, 1);
    expect([...(decodeAudioChunk(padded.subarray(1))?.data ?? [])]).toEqual([...packet]);
  });

  it("is told apart from video frames in both directions", () => {
    const audio = encodeAudioChunk({ capturedAt: 1, data: packet });
    expect(decodeStreamFrame(audio)).toBeUndefined();
    expect(
      decodeAudioChunk(encodeStreamFrame({ capturedAt: 1, data, layoutVersion: 1, setup: null })),
    ).toBeUndefined();
  });

  it("rejects an empty packet and one larger than an Opus frame can be", () => {
    expect(sized(0)).toBeUndefined();
    expect(sized(1276)).toBeUndefined();
    expect(sized(1275)).toBeDefined();
  });
});
