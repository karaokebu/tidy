export type DecoderSetup = {
  codec: string;
  codedWidth: number;
  codedHeight: number;
};

export type StreamFrame = {
  capturedAt: number;
  layoutVersion: number;
  data: Uint8Array;
  setup: DecoderSetup | null;
};

export type AudioChunk = { capturedAt: number; data: Uint8Array };

export const STREAM_AUDIO = {
  bitrate: 64_000,
  channels: 2,
  chunkMs: 20,
  codec: "opus",
  maxPacketBytes: 1275,
  sampleRate: 24_000,
} as const;

export const RELAY_VERSIONS = ["moq-transport-18"];

export const relayTokens = (relayCat: string | null) => (relayCat ? [`cat:${relayCat}`] : []);

const KEY_FLAG = 1;
const AUDIO_FLAG = 4;
const HEADER_BYTES = 9;
const FRAME_HEADER_BYTES = 13;
const KEY_HEADER_BYTES = 18;

export const encodeStreamFrame = ({
  capturedAt,
  layoutVersion,
  data,
  setup,
}: StreamFrame): Uint8Array => {
  const codec = new TextEncoder().encode(setup?.codec ?? "");
  const headerLength = setup ? KEY_HEADER_BYTES + codec.byteLength : FRAME_HEADER_BYTES;
  const bytes = new Uint8Array(headerLength + data.byteLength);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, setup ? KEY_FLAG : 0);
  view.setFloat64(1, capturedAt);
  view.setUint32(9, layoutVersion);
  if (setup) {
    view.setUint16(13, setup.codedWidth);
    view.setUint16(15, setup.codedHeight);
    view.setUint8(17, codec.byteLength);
    bytes.set(codec, KEY_HEADER_BYTES);
  }
  bytes.set(data, headerLength);
  return bytes;
};

export const decodeStreamFrame = (bytes: Uint8Array): StreamFrame | undefined => {
  if (bytes.byteLength < FRAME_HEADER_BYTES) {
    return undefined;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = view.getUint8(0);
  const capturedAt = view.getFloat64(1);
  if (!Number.isFinite(capturedAt) || flags > KEY_FLAG) {
    return undefined;
  }
  const layoutVersion = view.getUint32(9);
  if (flags !== KEY_FLAG) {
    return { capturedAt, data: bytes.subarray(FRAME_HEADER_BYTES), layoutVersion, setup: null };
  }
  if (bytes.byteLength < KEY_HEADER_BYTES) {
    return undefined;
  }
  const codedWidth = view.getUint16(13);
  const codedHeight = view.getUint16(15);
  const codecEnd = KEY_HEADER_BYTES + view.getUint8(17);
  const codec = new TextDecoder().decode(bytes.subarray(KEY_HEADER_BYTES, codecEnd));
  const validSize = [codedWidth, codedHeight].every((n) => n > 0 && n <= 4096);
  if (
    bytes.byteLength < codecEnd ||
    !validSize ||
    !/^(?:avc1\.[0-9a-f]{6}|hvc1(?:\.[0-9a-z]{1,8}){3,10})$/i.test(codec)
  ) {
    return undefined;
  }
  return {
    capturedAt,
    data: bytes.subarray(codecEnd),
    layoutVersion,
    setup: { codec, codedHeight, codedWidth },
  };
};

export const encodeAudioChunk = ({ capturedAt, data }: AudioChunk): Uint8Array => {
  const bytes = new Uint8Array(HEADER_BYTES + data.byteLength);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, AUDIO_FLAG);
  view.setFloat64(1, capturedAt);
  bytes.set(data, HEADER_BYTES);
  return bytes;
};

export const decodeAudioChunk = (bytes: Uint8Array): AudioChunk | undefined => {
  if (bytes.byteLength <= HEADER_BYTES || bytes[0] !== AUDIO_FLAG) {
    return undefined;
  }
  const capturedAt = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat64(1);
  if (
    !Number.isFinite(capturedAt) ||
    bytes.byteLength - HEADER_BYTES > STREAM_AUDIO.maxPacketBytes
  ) {
    return undefined;
  }
  return { capturedAt, data: bytes.subarray(HEADER_BYTES) };
};
