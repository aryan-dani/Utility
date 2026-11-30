import { describe, expect, it } from "vitest";
import { normalizeMathDelimiters } from "./markdownMath";

describe("normalizeMathDelimiters", () => {
  it("converts inline \\(...\\) expressions to $...$", () => {
    const input =
      "Solve \\(\\displaystyle \\frac{dy}{dx}=x^{2}+y\\) with \\(y(0)=1\\) (step size \\(h=0.05\\)).";
    expect(normalizeMathDelimiters(input)).toBe(
      "Solve $\\displaystyle \\frac{dy}{dx}=x^{2}+y$ with $y(0)=1$ (step size $h=0.05$).",
    );
  });

  it("converts display \\[...\\] blocks to $$...$$", () => {
    const input = "Formula:\n\\[\ny_{n+1} = y_n + h f(x_n, y_n)\n\\]";
    expect(normalizeMathDelimiters(input)).toBe(
      "Formula:\n\n$$\ny_{n+1} = y_n + h f(x_n, y_n)\n$$\n",
    );
  });

  it("preserves fenced code blocks and inline code spans", () => {
    const input =
      "Use `\\(x+1\\)` in LaTeX:\n```tex\n\\[a^2 + b^2 = c^2\\]\n```\nReal math: \\(x^2\\)";
    expect(normalizeMathDelimiters(input)).toBe(
      "Use `\\(x+1\\)` in LaTeX:\n```tex\n\\[a^2 + b^2 = c^2\\]\n```\nReal math: $x^2$",
    );
  });

  it("leaves plain text and existing dollar math untouched", () => {
    const input = "Plain (parentheses) and $x^2 + y^2 = r^2$ stay the same.";
    expect(normalizeMathDelimiters(input)).toBe(input);
  });
});
