import {
  importEs256PrivateKey,
  mintMoqtCat,
  PUBLISHER_ACTIONS,
  SUBSCRIBER_ACTIONS,
  toBase64Url,
} from "moqt-cat";
import { broadcastPath, MOQ_RELAY_URL } from "websocket-contract";

const CAT_TTL_SECONDS = 24 * 60 * 60;

type RelayRole = "publisher" | "subscriber";

export const relayUrl = (token: string | undefined) =>
  token ? `${MOQ_RELAY_URL}/${encodeURIComponent(token)}` : null;

export const createRelayCats = (
  config: () => {
    pem: string | undefined;
    audience: string | undefined;
    roomId: string | undefined;
  },
) => {
  let key: Promise<CryptoKey> | null = null;
  const cats = new Map<RelayRole, { cat: Promise<string | null>; refreshAt: number }>();

  const mint = async (role: RelayRole, issuedAt: number) => {
    const { pem, audience, roomId } = config();
    if (!pem || !audience || !roomId) {
      return null;
    }
    try {
      key ??= importEs256PrivateKey(pem);
      const token = await mintMoqtCat({
        audience,
        expiresIn: CAT_TTL_SECONDS,
        issuedAt: new Date(issuedAt),
        issuer: "https://tidy.stream",
        key: await key,
        scopes: [
          {
            actions:
              role === "publisher"
                ? [...PUBLISHER_ACTIONS, ...SUBSCRIBER_ACTIONS]
                : SUBSCRIBER_ACTIONS,
            namespace: broadcastPath(roomId).split("/"),
          },
        ],
      });
      return toBase64Url(token);
    } catch (error) {
      console.error("Failed to mint a relay CAT", error);
      key = null;
      cats.delete(role);
      return null;
    }
  };

  return {
    get: async (role: RelayRole) => {
      const now = Date.now();
      let cached = cats.get(role);
      if (!cached || now >= cached.refreshAt) {
        cached = { cat: mint(role, now), refreshAt: now + (CAT_TTL_SECONDS * 1000) / 2 };
        cats.set(role, cached);
      }
      const cat = await cached.cat;
      return cat;
    },
  };
};
