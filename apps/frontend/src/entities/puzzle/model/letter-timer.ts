export const createLetterTimer = (onChange: (patch: { lettersShown: boolean }) => void) => {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    stop,
    sync: (remainingMs: number) => {
      stop();
      onChange({ lettersShown: remainingMs > 0 });
      if (remainingMs > 0) {
        timer = setTimeout(() => {
          onChange({ lettersShown: false });
        }, remainingMs);
      }
    },
  };
};
