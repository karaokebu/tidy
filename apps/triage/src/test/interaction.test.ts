import { Buffer } from "node:buffer";
import { generateKeyPair as generateKeyPairCallback, sign } from "node:crypto";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

import { verifyInteraction } from "#/routes/discord/interaction.ts";

const generateKeyPair = promisify(generateKeyPairCallback);

describe("verifyInteraction", () => {
  it("accepts a request signed with the application key and rejects a tampered one", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ed25519");
    const body = JSON.stringify({ type: 1 });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = sign(null, Buffer.from(timestamp + body), privateKey).toString("hex");
    const request = {
      publicKey: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex"),
      signature,
      timestamp,
    };
    await expect(verifyInteraction({ ...request, body })).resolves.toBe(true);
    await expect(verifyInteraction({ ...request, body: `${body} ` })).resolves.toBe(false);
    await expect(verifyInteraction({ ...request, body, signature: "" })).resolves.toBe(false);
    const stale = String(Math.floor(Date.now() / 1000) - 600);
    const staleSignature = sign(null, Buffer.from(stale + body), privateKey).toString("hex");
    await expect(
      verifyInteraction({ ...request, body, signature: staleSignature, timestamp: stale }),
    ).resolves.toBe(false);
  });
});
