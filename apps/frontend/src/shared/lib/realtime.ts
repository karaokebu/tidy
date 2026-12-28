import { backoffMs } from "#/shared/lib/backoff.ts";

const ENDED = ["replaced", "rejected", "full", "removed", "closed"] as const;

export type ConnectionStatus = "connecting" | "open" | "reconnecting" | (typeof ENDED)[number];

export type RealtimeSocket<Out> = {
  send: (message: Out) => void;
  dispose: () => void;
};

export const createRealtimeSocket = <In, Out>({
  url,
  parse,
  closeCodes,
  onlyActiveTab = false,
  onOpen,
  onMessage,
  onStatus,
}: {
  url: () => URL;
  parse: (raw: string) => In | undefined;
  closeCodes: Record<(typeof ENDED)[number], number>;
  onlyActiveTab?: boolean;
  onOpen: () => void;
  onMessage: (message: In) => void;
  onStatus: (status: ConnectionStatus) => void;
}): RealtimeSocket<Out> => {
  let socket: WebSocket | null = null;
  let disposed = false;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let waitingForActive = false;

  const connect = () => {
    onStatus(attempt === 0 ? "connecting" : "reconnecting");
    waitingForActive = onlyActiveTab && document.visibilityState === "hidden";
    if (waitingForActive) {
      return;
    }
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
      const ended = ENDED.find((status) => closeCodes[status] === event.code);
      if (ended) {
        waitingForActive = onlyActiveTab && ended === "replaced";
        onStatus(ended);
        return;
      }
      attempt++;
      onStatus("reconnecting");
      retryTimer = setTimeout(connect, backoffMs(attempt, 8000));
    });
  };

  const connectIfActive = () => {
    if (waitingForActive && document.visibilityState === "visible") {
      connect();
    }
  };

  if (onlyActiveTab) {
    document.addEventListener("visibilitychange", connectIfActive);
    window.addEventListener("focus", connectIfActive);
  }
  connect();

  return {
    dispose: () => {
      disposed = true;
      if (onlyActiveTab) {
        document.removeEventListener("visibilitychange", connectIfActive);
        window.removeEventListener("focus", connectIfActive);
      }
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

const localNow = () => performance.timeOrigin + performance.now();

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
      pongAt: samples.at(-1)?.receivedAt ?? null,
      rttMs: samples.length > 0 ? Math.min(...samples.map((s) => s.receivedAt - s.sentAt)) : null,
    }),
  };
};
