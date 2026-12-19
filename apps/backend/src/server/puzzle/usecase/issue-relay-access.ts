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

type RelayConfig = {
  pem: string | undefined;
  audience: string | undefined;
  roomId: string | undefined;
  publishToken: string | undefined;
  subscribeToken: string | undefined;
};

export class IssueRelayAccessUsecase {
  private readonly config: () => RelayConfig;
  private key: Promise<CryptoKey> | null = null;
  private readonly cats = new Map<RelayRole, { cat: Promise<string | null>; refreshAt: number }>();

  public constructor(config: () => RelayConfig) {
    this.config = config;
  }

  public async execute(role: RelayRole) {
    const { publishToken, subscribeToken } = this.config();
    const token = role === "publisher" ? publishToken : subscribeToken;
    const now = Date.now();
    let cached = this.cats.get(role);
    if (!cached || now >= cached.refreshAt) {
      cached = { cat: this.mint(role, now), refreshAt: now + (CAT_TTL_SECONDS * 1000) / 2 };
      this.cats.set(role, cached);
    }
    return {
      relayCat: await cached.cat,
      relayUrl: token ? `${MOQ_RELAY_URL}/${encodeURIComponent(token)}` : null,
    };
  }

  private async mint(role: RelayRole, issuedAt: number) {
    const { pem, audience, roomId } = this.config();
    if (!pem || !audience || !roomId) {
      return null;
    }
    try {
      this.key ??= importEs256PrivateKey(pem);
      const token = await mintMoqtCat({
        audience,
        expiresIn: CAT_TTL_SECONDS,
        issuedAt: new Date(issuedAt),
        issuer: "https://tidy.stream",
        key: await this.key,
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
      this.key = null;
      this.cats.delete(role);
      return null;
    }
  }
}
