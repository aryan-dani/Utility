export type ThumbSource = { src: string; srcSet?: string };

/**
 * Candidates in fallback order. Cards are about 360 CSS px wide, so 1x screens
 * need hqdefault (480px), 2x need sddefault (640px), and only 3x screens fetch
 * maxresdefault (1280px). hqdefault exists for every public video.
 */
export function thumbSources(youtubeId: string, fallback: string): ThumbSource[] {
  const at = (name: string) => `https://i.ytimg.com/vi/${youtubeId}/${name}.jpg`;
  const hq = at("hqdefault");
  const sd = at("sddefault");
  return [
    { src: hq, srcSet: `${hq} 1x, ${sd} 2x, ${at("maxresdefault")} 3x` },
    { src: hq, srcSet: `${hq} 1x, ${sd} 2x` },
    { src: hq },
    { src: fallback || at("mqdefault") },
  ];
}
