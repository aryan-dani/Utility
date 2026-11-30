/**
 * Converts LaTeX math delimiters (`\(...\)` and `\[...\]`) into `$...$` and `$$...$$`
 * so `remark-math` + `rehype-katex` can render them. Leaves fenced and inline code
 * blocks untouched.
 */
export function normalizeMathDelimiters(markdown: string): string {
  if (!markdown || (!markdown.includes("\\(") && !markdown.includes("\\["))) {
    return markdown;
  }

  // Split out fenced code blocks (```...```) and inline code spans (`...`) so we never
  // rewrite LaTeX-looking syntax inside code examples.
  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]*`)/g);

  return segments
    .map((segment, index) => {
      // Odd indices are captured code segments.
      if (index % 2 === 1) return segment;

      // Display math: \[ ... \] -> $$...$$
      const withDisplay = segment.replace(
        /\\\[([\s\S]+?)\\\]/g,
        (_match, inner: string) => {
          const trimmed = inner.trim();
          return trimmed ? `\n$$\n${trimmed}\n$$\n` : _match;
        },
      );

      // Inline math: \( ... \) -> $...$
      return withDisplay.replace(
        /\\\(([\s\S]+?)\\\)/g,
        (_match, inner: string) => {
          const trimmed = inner.trim();
          return trimmed ? `$${trimmed}$` : _match;
        },
      );
    })
    .join("");
}
