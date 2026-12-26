import { loadImage } from "#/entities/puzzle/index.ts";
import { createStore } from "#/shared/lib/store.ts";

const drawBadgedIcon = async (url: string) => {
  const image = await loadImage(url);
  const size = image.naturalWidth;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("failed to draw the icon");
  }
  const colors = getComputedStyle(document.documentElement);
  context.drawImage(image, 0, 0, size, size);
  context.beginPath();
  context.arc(size * 0.72, size * 0.28, size * 0.24, 0, Math.PI * 2);
  context.fillStyle = colors.getPropertyValue("--color-danger");
  context.fill();
  context.lineWidth = size * 0.06;
  context.strokeStyle = colors.getPropertyValue("--color-surface");
  context.stroke();
  return canvas.toDataURL("image/png");
};

const TITLE_MARK = "● ";

const store = createStore<{ returnedAt: number | null }>({ returnedAt: null });

export const backgroundAlert = {
  getSnapshot: store.getSnapshot,
  subscribe: store.subscribeWith(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const original = icon?.href ?? "";
    let badged = "";
    if (icon) {
      drawBadgedIcon(original).then(
        (url) => {
          badged = url;
        },
        (error: unknown) => {
          console.warn("Failed to draw the background icon", error);
        },
      );
    }
    let left = false;
    const onVisibilityChange = () => {
      const hidden = document.visibilityState === "hidden";
      if (icon && badged !== "") {
        icon.href = hidden ? badged : original;
      }
      const title = document.title.replace(TITLE_MARK, "");
      document.title = hidden ? `${TITLE_MARK}${title}` : title;
      if ("setAppBadge" in navigator) {
        (hidden ? navigator.setAppBadge() : navigator.clearAppBadge()).catch((error: unknown) => {
          console.warn("Failed to update the app badge", error);
        });
      }
      if (hidden) {
        left = true;
      } else if (left) {
        left = false;
        store.update({ returnedAt: Date.now() });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (icon) {
        icon.href = original;
      }
      document.title = document.title.replace(TITLE_MARK, "");
      if ("clearAppBadge" in navigator) {
        navigator.clearAppBadge().catch((error: unknown) => {
          console.warn("Failed to update the app badge", error);
        });
      }
      store.update({ returnedAt: null });
    };
  }),
};
