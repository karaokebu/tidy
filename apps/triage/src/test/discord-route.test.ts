import { Buffer } from "node:buffer";
import { generateKeyPair as generateKeyPairCallback, sign } from "node:crypto";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

import { discordRoute } from "#/routes/discord/index.ts";

const generateKeyPair = promisify(generateKeyPairCallback);

describe("POST /interactions", () => {
  it("answers Discord's ping only when the signature is valid", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ed25519");
    const env = {
      DISCORD_PUBLIC_KEY: publicKey
        .export({ format: "der", type: "spki" })
        .subarray(-32)
        .toString("hex"),
    };
    const body = JSON.stringify({ token: "interaction-token", type: 1 });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const send = async (signature: string) => {
      const res = await discordRoute.request(
        "/interactions",
        {
          body,
          headers: { "X-Signature-Ed25519": signature, "X-Signature-Timestamp": timestamp },
          method: "POST",
        },
        env,
      );
      return res;
    };

    const signed = await send(
      sign(null, Buffer.from(timestamp + body), privateKey).toString("hex"),
    );
    expect(signed.status).toBe(200);
    await expect(signed.json()).resolves.toEqual({ type: 1 });

    const forged = await send("0".repeat(128));
    expect(forged.status).toBe(401);
  });
});
