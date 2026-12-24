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
      setup: { codec: "avc1.42e01f", codedHeight: 360, codedWidth: 640, layoutVersion: 70_000 },
    };
    expect(decodeStreamFrame(encodeStreamFrame(frame))).toEqual(frame);
  });

  it("round-trips a delta frame without setup", () => {
    const frame = { capturedAt: 42, data, setup: null };
    expect(decodeStreamFrame(encodeStreamFrame(frame))).toEqual(frame);
  });

  it("reads a frame that sits at an offset in a larger buffer", () => {
    const encoded = encodeStreamFrame({ capturedAt: 7, data, setup: null });
    const padded = new Uint8Array(encoded.byteLength + 3);
    padded.set(encoded, 3);
    expect(decodeStreamFrame(padded.subarray(3))?.capturedAt).toBe(7);
  });

  it("rejects truncated or malformed frames", () => {
    const key = encodeStreamFrame({
      capturedAt: 1,
      data,
      setup: { codec: "avc1.42e01f", codedHeight: 360, codedWidth: 640, layoutVersion: 70_000 },
    });
    expect(decodeStreamFrame(new Uint8Array(4))).toBeUndefined();
    expect(decodeStreamFrame(key.subarray(0, 16))).toBeUndefined();
    expect(decodeStreamFrame(new Uint8Array([2, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeUndefined();
    const badCodec = encodeStreamFrame({
      capturedAt: 1,
      data,
      setup: { codec: "vp09.00", codedHeight: 360, codedWidth: 640, layoutVersion: 1 },
    });
    expect(decodeStreamFrame(badCodec)).toBeUndefined();
  });
});

describe("audio chunk", () => {
  const left = new Int16Array([0, 1, -1, 32_767, -32_768]);
  const right = new Int16Array([5, 4, 3, 2, 1]);

  it("round-trips both channels and the capture time", () => {
    const decoded = decodeAudioChunk(
      encodeAudioChunk({ capturedAt: 1_765_700_000_020, left, right }),
    );
    expect(decoded?.capturedAt).toBe(1_765_700_000_020);
    expect([...(decoded?.left ?? [])]).toEqual([...left]);
    expect([...(decoded?.right ?? [])]).toEqual([...right]);
  });

  it("reads a chunk that sits at an odd offset in a larger buffer", () => {
    const encoded = encodeAudioChunk({ capturedAt: 7, left, right });
    const padded = new Uint8Array(encoded.byteLength + 1);
    padded.set(encoded, 1);
    expect([...(decodeAudioChunk(padded.subarray(1))?.right ?? [])]).toEqual([...right]);
  });

  it("is told apart from video frames in both directions", () => {
    const audio = encodeAudioChunk({ capturedAt: 1, left, right });
    expect(decodeStreamFrame(audio)).toBeUndefined();
    expect(
      decodeAudioChunk(encodeStreamFrame({ capturedAt: 1, data, setup: null })),
    ).toBeUndefined();
  });

  it("rejects a byte count that does not hold whole stereo samples, or too many samples", () => {
    const audio = encodeAudioChunk({ capturedAt: 1, left, right });
    expect(decodeAudioChunk(audio.subarray(0, audio.byteLength - 2))).toBeUndefined();
    const long = encodeAudioChunk({
      capturedAt: 1,
      left: new Int16Array(4801),
      right: new Int16Array(4801),
    });
    expect(decodeAudioChunk(long)).toBeUndefined();
  });
});
