import { STREAM_AUDIO, type AudioChunk } from "#/shared/lib/moq/index.ts";

const CAPTURE = {
  chunkFrames: (STREAM_AUDIO.sampleRate * STREAM_AUDIO.chunkMs) / 1000,
  encodeQueue: 200,
  maxSeconds: 600,
  readBytes: 16 * 1024 * 1024,
  resyncMs: 40,
  tickMs: 10,
} as const;

export const openAudioCapture = async (
  {
    file,
    media,
    signal,
  }: {
    file: File;
    media: HTMLMediaElement;
    signal: AbortSignal;
  },
  now: () => number,
  onBlock: (block: AudioChunk) => void,
) => {
  if (!(media.duration <= CAPTURE.maxSeconds)) {
    throw new Error(`The video is longer than ${CAPTURE.maxSeconds} seconds`);
  }
  const bytes = new Uint8Array(file.size);
  for (let offset = 0; offset < file.size; offset += CAPTURE.readBytes) {
    // oxlint-disable-next-line no-await-in-loop -- 並列に読むと、動画全体がメモリに二重に載る
    const chunk = await file.slice(offset, offset + CAPTURE.readBytes).arrayBuffer();
    bytes.set(new Uint8Array(chunk), offset);
    signal.throwIfAborted();
  }
  const decoded = await new OfflineAudioContext(
    STREAM_AUDIO.channels,
    1,
    STREAM_AUDIO.sampleRate,
  ).decodeAudioData(bytes.buffer);
  signal.throwIfAborted();
  const left = decoded.getChannelData(0);
  const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : left;
  const packetCount = Math.ceil(decoded.length / CAPTURE.chunkFrames);
  const packets = new Map<number, Uint8Array>();
  const encoding: { error: Error | null } = { error: null };
  const encoder = new AudioEncoder({
    error: (error) => {
      encoding.error = error;
    },
    output: (chunk) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      packets.set(Math.round(chunk.timestamp / (STREAM_AUDIO.chunkMs * 1000)), data);
    },
  });
  signal.addEventListener(
    "abort",
    () => {
      if (encoder.state !== "closed") {
        encoder.close();
      }
    },
    { once: true },
  );
  encoder.configure({
    bitrate: STREAM_AUDIO.bitrate,
    codec: STREAM_AUDIO.codec,
    numberOfChannels: STREAM_AUDIO.channels,
    opus: { frameDuration: STREAM_AUDIO.chunkMs * 1000 },
    sampleRate: STREAM_AUDIO.sampleRate,
  });
  for (let packet = 0; packet < packetCount && encoding.error === null; packet++) {
    while (encoder.encodeQueueSize > CAPTURE.encodeQueue) {
      // oxlint-disable-next-line no-await-in-loop -- エンコード待ちが溜まりすぎないよう、減るのを待つ
      await new Promise((resolve) => {
        setTimeout(resolve, CAPTURE.tickMs);
      });
      signal.throwIfAborted();
    }
    const start = packet * CAPTURE.chunkFrames;
    const data = new Float32Array(CAPTURE.chunkFrames * STREAM_AUDIO.channels);
    data.set(left.subarray(start, start + CAPTURE.chunkFrames));
    data.set(right.subarray(start, start + CAPTURE.chunkFrames), CAPTURE.chunkFrames);
    const audio = new AudioData({
      data,
      format: "f32-planar",
      numberOfChannels: STREAM_AUDIO.channels,
      numberOfFrames: CAPTURE.chunkFrames,
      sampleRate: STREAM_AUDIO.sampleRate,
      timestamp: packet * STREAM_AUDIO.chunkMs * 1000,
    });
    encoder.encode(audio);
    audio.close();
  }
  if (encoding.error === null) {
    await encoder.flush();
    encoder.close();
  }
  if (encoding.error !== null) {
    throw new Error("Could not encode the sound as Opus", { cause: encoding.error });
  }
  signal.throwIfAborted();

  let next: { capturedAt: number; packet: number } | null = null;
  const timer = setInterval(() => {
    if (media.paused) {
      next = null;
      return;
    }
    const capturedNow = now();
    const packetNow = (media.currentTime * 1000) / STREAM_AUDIO.chunkMs;
    const driftMs = next
      ? (next.packet - packetNow) * STREAM_AUDIO.chunkMs + (capturedNow - next.capturedAt)
      : Infinity;
    let cursor =
      next && Math.abs(driftMs) <= CAPTURE.resyncMs
        ? next
        : {
            capturedAt: capturedNow - (packetNow % 1) * STREAM_AUDIO.chunkMs,
            packet: Math.floor(packetNow),
          };
    while (cursor.capturedAt + STREAM_AUDIO.chunkMs <= capturedNow) {
      const data = packets.get(cursor.packet % packetCount);
      if (data) {
        onBlock({ capturedAt: cursor.capturedAt, data });
      }
      cursor = {
        capturedAt: cursor.capturedAt + STREAM_AUDIO.chunkMs,
        packet: cursor.packet + 1,
      };
    }
    next = cursor;
  }, CAPTURE.tickMs);

  return {
    close: () => {
      clearInterval(timer);
    },
  };
};
