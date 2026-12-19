export type ConnectionStatus =
  | "connecting"
  | "open"
  | "reconnecting"
  | "replaced"
  | "rejected"
  | "full"
  | "removed"
  | "closed";

export type RealtimeSocket<Out> = {
  send: (message: Out) => void;
  dispose: () => void;
};

export const createRealtimeSocket = <In, Out>({
  url,
  parse,
  closeCodes,
  onOpen,
  onMessage,
  onStatus,
}: {
  url: () => URL;
  parse: (raw: string) => In | undefined;
  closeCodes: { replaced: number; rejected: number; full: number; removed: number; closed: number };
  onOpen: () => void;
  onMessage: (message: In) => void;
  onStatus: (status: ConnectionStatus) => void;
}): RealtimeSocket<Out> => {
  let socket: WebSocket | null = null;
  let disposed = false;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    onStatus(attempt === 0 ? "connecting" : "reconnecting");
    const target = url();
    target.protocol = target.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(target);
    socket = ws;
    ws.addEventListener("open", () => {
      attempt = 0;
      onStatus("open");
      onOpen();
    });
    ws.addEventListener("message", (event) => {
      const message = typeof event.data === "string" ? parse(event.data) : undefined;
      if (message !== undefined) {
        onMessage(message);
      }
    });
    ws.addEventListener("close", (event) => {
      if (disposed || socket !== ws) {
        return;
      }
      const ended = (["replaced", "rejected", "full", "removed", "closed"] as const).find(
        (status) => closeCodes[status] === event.code,
      );
      if (ended) {
        onStatus(ended);
        return;
      }
      attempt++;
      onStatus("reconnecting");
      retryTimer = setTimeout(connect, Math.min(500 * 2 ** attempt, 8000));
    });
  };

  connect();

  return {
    dispose: () => {
      disposed = true;
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
      }
      socket?.close(1000, "bye");
    },
    send: (message) => {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
      }
    },
  };
};

export type ClockSample = { sentAt: number; receivedAt: number; serverTime: number };

export const estimateClockOffset = (samples: readonly ClockSample[]): number | null => {
  const best = samples
    .toSorted((a, b) => a.receivedAt - a.sentAt - (b.receivedAt - b.sentAt))
    .at(0);
  return best ? best.serverTime - (best.sentAt + best.receivedAt) / 2 : null;
};

const CLOCK_BURST = 5;

// Date.now() は OS の時計の補正で跳ぶので、単調に進む performance.now() を基準にする
const localNow = () => performance.timeOrigin + performance.now();

// サーバー (Durable Object) の時計に合わせる。ping を数発まとめて打ち、往復が最短の計測を使う。
// 回線の遅延が揺れても (Starlink の衛星の切り替えなど)、まとめて打てば揺れていない計測が残りやすい
export const createServerClock = () => {
  let samples: ClockSample[] = [];
  let offset = 0;
  let ping: ((t0: number) => void) | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const sendPing = () => {
    ping?.(localNow());
  };

  const burst = () => {
    for (let i = 0; i < CLOCK_BURST; i++) {
      const timer = setTimeout(() => {
        timers.delete(timer);
        sendPing();
      }, i * 120);
      timers.add(timer);
    }
  };

  return {
    // 接続が開いたときに呼ぶ
    burst,
    now: () => localNow() + offset,
    receive: ({ t0, serverTime }: { t0: number; serverTime: number }) => {
      samples = [...samples, { receivedAt: localNow(), sentAt: t0, serverTime }].slice(
        -CLOCK_BURST * 2,
      );
      offset = estimateClockOffset(samples) ?? offset;
    },
    start: (send: (t0: number) => void) => {
      ping = send;
      const resync = setInterval(burst, 15_000);
      // スリープ中は performance.now() が止まることがあるので、復帰したら前の計測を捨てて測り直す
      const onVisibilityChange = () => {
        if (document.visibilityState === "visible") {
          samples = [];
          burst();
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      return () => {
        ping = null;
        clearInterval(resync);
        for (const timer of timers) {
          clearTimeout(timer);
        }
        timers.clear();
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
    },
    stats: () => ({
      now: localNow() + offset,
      offsetMs: offset,
      rttMs: samples.length > 0 ? Math.min(...samples.map((s) => s.receivedAt - s.sentAt)) : null,
    }),
  };
};
