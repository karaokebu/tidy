export type Platform = "iPhone" | "iPad" | "Android" | "PC";

export const platformOf = ({
  userAgent,
  maxTouchPoints,
}: {
  userAgent: string;
  maxTouchPoints: number;
}): Platform => {
  if (/iPhone|iPod/.test(userAgent)) {
    return "iPhone";
  }
  if (userAgent.includes("iPad") || (userAgent.includes("Macintosh") && maxTouchPoints > 1)) {
    return "iPad";
  }
  return userAgent.includes("Android") ? "Android" : "PC";
};
