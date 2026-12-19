import { PUZZLE_LIMITS } from "websocket-contract";
import { z } from "zod";

const imageMetaSchema = z.object({
  chunks: z.number().int().positive(),
  type: z.string(),
  version: z.number().int().positive(),
});

export const readImageMeta = (kv: SyncKvStorage) =>
  imageMetaSchema.safeParse(kv.get("imageMeta")).data;

export const readImage = (kv: SyncKvStorage) => {
  const meta = readImageMeta(kv);
  const chunks = Array.from({ length: meta?.chunks ?? 0 }, (_, i) =>
    kv.get<ArrayBuffer>(`image:${i}`),
  ).filter((chunk) => chunk !== undefined);
  return meta && chunks.length === meta.chunks ? new Blob(chunks, { type: meta.type }) : null;
};

export const writeImage = (
  kv: SyncKvStorage,
  { bytes, type }: { bytes: ArrayBuffer; type: string },
) => {
  const previous = readImageMeta(kv);
  const chunks = Math.ceil(bytes.byteLength / PUZZLE_LIMITS.mediaChunkBytes);
  for (let i = 0; i < chunks; i++) {
    const offset = i * PUZZLE_LIMITS.mediaChunkBytes;
    kv.put(`image:${i}`, bytes.slice(offset, offset + PUZZLE_LIMITS.mediaChunkBytes));
  }
  for (let i = chunks; i < (previous?.chunks ?? 0); i++) {
    kv.delete(`image:${i}`);
  }
  const version = (previous?.version ?? 0) + 1;
  kv.put("imageMeta", { chunks, type, version });
  return version;
};
