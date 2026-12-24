export const createWakeLock = () => {
  let wakeLock: WakeLockSentinel | null = null;

  return {
    acquire: () => {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") {
        return;
      }
      navigator.wakeLock.request("screen").then(
        (lock) => {
          wakeLock = lock;
        },
        (error: unknown) => {
          console.warn("Screen Wake Lock request failed", error);
        },
      );
    },
    release: () => {
      wakeLock?.release().catch(() => {});
    },
  };
};
