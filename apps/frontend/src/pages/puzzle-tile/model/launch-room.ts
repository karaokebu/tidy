import { roomIdSchema } from "websocket-contract";

const COOKIE_NAME = "karaokebu-launch-room";
const MAX_AGE_SECONDS = 24 * 60 * 60;

export const FORGET_LAUNCH_ROOM = `${COOKIE_NAME}=; Path=/; Max-Age=0`;

export const launchRoomOf = (cookies: string) => {
  const prefix = `${COOKIE_NAME}=`;
  const pair = cookies.split("; ").find((entry) => entry.startsWith(prefix));
  return roomIdSchema.safeParse(pair?.slice(prefix.length)).data ?? null;
};

const isInstalledApp = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true ||
  window.matchMedia("(display-mode: standalone)").matches;

export const holdLaunchRoom = (roomId: string) => {
  if (isInstalledApp()) {
    return () => {};
  }
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  // oxlint-disable-next-line unicorn/no-document-cookie -- Cookie Store API は iOS 18.4 以降でしか使えない
  document.cookie = `${COOKIE_NAME}=${roomId}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  return () => {
    // oxlint-disable-next-line unicorn/no-document-cookie -- Cookie Store API は iOS 18.4 以降でしか使えない
    document.cookie = FORGET_LAUNCH_ROOM;
  };
};
