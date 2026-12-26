import { describe, expect, it } from "vitest";

import { youtubeVideoId } from "#/pages/puzzle-admin/model/youtube.ts";

describe("youtubeVideoId", () => {
  it.each([
    "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    "https://youtu.be/aqz-KE-bpKQ?t=12",
    "https://m.youtube.com/watch?list=PL1&v=aqz-KE-bpKQ",
    "https://www.youtube.com/shorts/aqz-KE-bpKQ",
    "https://www.youtube.com/embed/aqz-KE-bpKQ",
    "https://www.youtube.com/live/aqz-KE-bpKQ",
    "  https://youtu.be/aqz-KE-bpKQ  ",
  ])("reads the video from %s", (link) => {
    expect(youtubeVideoId(link)).toBe("aqz-KE-bpKQ");
  });

  it.each([
    "",
    "aqz-KE-bpKQ",
    "https://example.com/watch?v=aqz-KE-bpKQ",
    "https://youtube.com.example.com/watch?v=aqz-KE-bpKQ",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=aqz-KE-bpKQ%22%3E",
    "https://www.youtube.com/channel/aqz-KE-bpKQ",
  ])("refuses %j", (link) => {
    expect(youtubeVideoId(link)).toBeNull();
  });
});
