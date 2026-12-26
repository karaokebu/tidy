export const youtubeVideoId = (link: string) => {
  const url = URL.parse(link.trim());
  if (!url) {
    return null;
  }
  const host = url.hostname.replace(/^(?:www|m|music)\./, "");
  const [, first, second] = url.pathname.split("/");
  const id =
    host === "youtu.be"
      ? first
      : host === "youtube.com" || host === "youtube-nocookie.com"
        ? first === "watch"
          ? url.searchParams.get("v")
          : first === "shorts" || first === "embed" || first === "live"
            ? second
            : null
        : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
};
