export const CONNECTION_FAILED = "Couldn't connect. Try again.";

type StartAttempt = { connecting: boolean; fromFile: boolean };

export const startFailure = (error: unknown, { connecting, fromFile }: StartAttempt) => {
  if (connecting) {
    return CONNECTION_FAILED;
  }
  return fromFile && error instanceof DOMException && error.name === "NotSupportedError"
    ? "This device can't play it. Try another one."
    : "Couldn't start the stream";
};
