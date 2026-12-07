import { describe, expect, it } from "vitest";
import { parseYouTubeId, sameVideoUrlChange } from "./youtubeUrl.js";

const ID = "dQw4w9WgxcQ";

describe("parseYouTubeId", () => {
  it("accepts watch, short, embed, live, and nocookie URLs", () => {
    expect(parseYouTubeId(`https://www.youtube.com/watch?v=${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://youtube.com/watch?v=${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://m.youtube.com/watch?v=${ID}&t=42`)).toBe(ID);
    expect(parseYouTubeId(`https://youtu.be/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://youtu.be/${ID}?si=abc&t=12`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/embed/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/shorts/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/live/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/v/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube-nocookie.com/embed/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`http://youtube-nocookie.com/embed/${ID}?rel=0`)).toBe(ID);
  });

  it("keeps the video id when extra params include a playlist", () => {
    expect(
      parseYouTubeId(`https://www.youtube.com/watch?v=${ID}&list=PLxxxxxxxx&feature=share`),
    ).toBe(ID);
  });

  it("rejects channels, playlists, results, and non-YouTube URLs", () => {
    expect(parseYouTubeId("https://www.youtube.com/channel/UC1234567890123456789012")).toBeNull();
    expect(parseYouTubeId("https://www.youtube.com/@aryandani")).toBeNull();
    expect(parseYouTubeId("https://www.youtube.com/playlist?list=PLxxxxxxxx")).toBeNull();
    expect(parseYouTubeId("https://www.youtube.com/results?search_query=dbms")).toBeNull();
    expect(parseYouTubeId("javascript:alert(1)")).toBeNull();
    expect(parseYouTubeId("https://example.com/watch?v=" + ID)).toBeNull();
    expect(parseYouTubeId("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(parseYouTubeId("not a url")).toBeNull();
  });

  it("allows an edit only when the link is the same video", () => {
    expect(sameVideoUrlChange(ID, `https://youtu.be/${ID}`)).toBe("same");
    expect(sameVideoUrlChange(ID, "https://www.youtube.com/watch?v=abcdefghijk")).toBe("different");
    expect(sameVideoUrlChange(ID, "https://www.youtube.com/playlist?list=PLxxxxxxxx")).toBe("bad");
  });
});
