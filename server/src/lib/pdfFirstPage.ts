import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, rename, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

export const MIN_PREVIEW_PDF_BYTES = 1024 * 1024;
const MAX_PDF_BYTES = 160 * 1024 * 1024;
const MAX_PREVIEW_BYTES = 96 * 1024;
const RENDER_ADDRESS_SPACE = 768 * 1024 * 1024;
const render = promisify(execFile);

/** Publishes a versioned image atomically beside the immutable PDF. */
export async function ensurePdfFirstPage(root: string, id: string, hash: string, bytes: number): Promise<boolean> {
  if (!/^[\w-]{1,128}$/.test(id) || !/^[a-f0-9]{32}$/.test(hash) ||
      !Number.isSafeInteger(bytes) || bytes < MIN_PREVIEW_PDF_BYTES || bytes > MAX_PDF_BYTES) return false;
  const base = join(root, "r", id, hash);
  const destination = `${base}-first-v1.jpg`;
  if (await access(destination).then(() => true, () => false)) return true;

  const temporary = join(root, "r", id, `.first-page-${randomUUID()}`);
  const image = `${temporary}.jpg`;
  try {
    for (const settings of [{ size: "960", quality: "66" }, { size: "720", quality: "48" }]) {
      await render("prlimit", [`--as=${RENDER_ADDRESS_SPACE}`, "--", "pdftoppm",
        "-f", "1", "-l", "1", "-singlefile", "-scale-to", settings.size,
        "-jpeg", "-jpegopt", `quality=${settings.quality},optimize=y`, `${base}.pdf`, temporary], {
        timeout: 8_000, killSignal: "SIGKILL", maxBuffer: 64 * 1024,
      });
      const { size } = await stat(image);
      if (size > 0 && size <= MAX_PREVIEW_BYTES) {
        await rename(image, destination);
        return true;
      }
    }
    return false;
  } finally {
    await unlink(image).catch(() => {});
  }
}
