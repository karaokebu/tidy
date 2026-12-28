import { platformOf } from "#/shared/lib/platform.ts";

const CREATED_ROOM_KEY = "karaokebu:puzzle-admin:created";

export const markRoomCreated = (roomId: string) => {
  sessionStorage.setItem(CREATED_ROOM_KEY, roomId);
};

export const takePhoneHostWarning = (roomId: string) => {
  const created = sessionStorage.getItem(CREATED_ROOM_KEY) === roomId;
  if (created) {
    sessionStorage.removeItem(CREATED_ROOM_KEY);
  }
  const platform = platformOf(navigator);
  return (
    created &&
    (platform === "iPhone" || (platform === "Android" && navigator.userAgent.includes("Mobile")))
  );
};
