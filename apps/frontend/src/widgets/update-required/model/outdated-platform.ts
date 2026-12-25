import { platformOf } from "#/shared/lib/platform.ts";

export const outdatedPlatform = () =>
  typeof WebTransport === "undefined" ? platformOf(navigator) : null;
