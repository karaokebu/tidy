import { z } from "zod";

export const verifyInteraction = async ({
  body,
  publicKey,
  signature,
  timestamp,
}: {
  body: string;
  publicKey: string;
  signature: string;
  timestamp: string;
}) => {
  if (
    !/^[\da-f]{128}$/iu.test(signature) ||
    !/^[\da-f]{64}$/iu.test(publicKey) ||
    !(Math.abs(Date.now() / 1000 - Number(timestamp)) <= 300)
  ) {
    return false;
  }
  const key = await crypto.subtle.importKey(
    "raw",
    Uint8Array.fromHex(publicKey),
    { name: "Ed25519" },
    false,
    ["verify"],
  );
  const verified = await crypto.subtle.verify(
    "Ed25519",
    key,
    Uint8Array.fromHex(signature),
    new TextEncoder().encode(timestamp + body),
  );
  return verified;
};

const commandOption = z.object({ name: z.string(), value: z.unknown() });
const commandData = z.object({
  name: z.string(),
  options: z.array(commandOption).max(25).optional(),
});
const interactionUser = z.object({ global_name: z.string().nullish(), username: z.string() });

export const interactionSchema = z.object({
  channel_id: z.string().optional(),
  data: commandData.optional(),
  guild_id: z.string().optional(),
  member: z.object({ user: interactionUser }).optional(),
  type: z.number(),
});
