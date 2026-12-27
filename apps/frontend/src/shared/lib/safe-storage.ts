export const createSafeStorage = (kind: "localStorage" | "sessionStorage") => {
  const memory = new Map<string, string>();
  return {
    get: (key: string) => {
      try {
        return memory.get(key) ?? window[kind].getItem(key);
      } catch {
        return null;
      }
    },
    set: (key: string, value: string) => {
      try {
        window[kind].setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
  };
};
