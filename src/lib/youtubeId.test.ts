import { describe, expect, it } from "vitest";
import { parseYouTubeId } from "./youtubeId";

const ID = "dQw4w9WgxcQ";

describe("parseYouTubeId", () => {
  it("accepts the same URL shapes the home server accepts", () => {
    expect(parseYouTubeId(`https://www.youtube.com/watch?v=${ID}&t=12`)).toBe(ID);
    expect(parseYouTubeId(`https://youtu.be/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/shorts/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube-nocookie.com/embed/${ID}`)).toBe(ID);
    expect(parseYouTubeId("https://www.youtube.com/playlist?list=PLxxxxxxxx")).toBeNull();
    expect(parseYouTubeId("javascript:alert(1)")).toBeNull();
  });
});
