import { STREAM_AUDIO, type AudioChunk } from "#/shared/lib/moq/index.ts";

const CAPTURE = {
  chunkFrames: (STREAM_AUDIO.sampleRate * STREAM_AUDIO.chunkMs) / 1000,
  maxSeconds: 600,
  readBytes: 16 * 1024 * 1024,
  resyncFrames: (STREAM_AUDIO.sampleRate * 40) / 1000,
  tickMs: 10,
} as const;

export const openAudioCapture = async (
  {
    file,
    media,
    onProgress,
  }: {
    file: File;
    media: HTMLMediaElement;
    onProgress: (ratio: number | null) => void;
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
    const loaded = offset + chunk.byteLength;
    onProgress(loaded < file.size ? loaded / file.size : null);
  }
  const decoder = new OfflineAudioContext(2, 1, STREAM_AUDIO.sampleRate);
  const decoded = await decoder.decodeAudioData(bytes.buffer);
  const left = decoded.getChannelData(0);
  const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : left;
  const take = (channel: Float32Array, start: number) =>
    Int16Array.from({ length: CAPTURE.chunkFrames }, (_, i) =>
      Math.round(Math.min(1, Math.max(-1, channel[(start + i) % channel.length] ?? 0)) * 32_767),
    );

  let next: { capturedAt: number; frame: number } | null = null;
  const timer = setInterval(() => {
    if (media.paused) {
      next = null;
      return;
    }
    const capturedNow = now();
    const frameNow = media.currentTime * STREAM_AUDIO.sampleRate;
    const drift = next
      ? next.frame - (frameNow - ((capturedNow - next.capturedAt) * STREAM_AUDIO.sampleRate) / 1000)
      : Infinity;
    let cursor =
      next && Math.abs(drift) <= CAPTURE.resyncFrames
        ? next
        : { capturedAt: capturedNow, frame: Math.round(frameNow) };
    while (cursor.capturedAt + STREAM_AUDIO.chunkMs <= capturedNow) {
      onBlock({
        capturedAt: cursor.capturedAt,
        left: take(left, cursor.frame),
        right: take(right, cursor.frame),
      });
      cursor = {
        capturedAt: cursor.capturedAt + STREAM_AUDIO.chunkMs,
        frame: cursor.frame + CAPTURE.chunkFrames,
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
