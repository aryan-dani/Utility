import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { access, rename, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

export const MIN_PREVIEW_PDF_BYTES = 384 * 1024;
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


export type FirstPageInfo = { format: "webp" | "jpg"; width: number; height: number; bytes: number };

/** Keep the original JPEG URL usable for cached catalogs and older clients. */
export async function optimizeFirstPage(root: string, id: string, hash: string): Promise<FirstPageInfo | null> {
  if (!/^[\w-]{1,128}$/.test(id) || !/^[a-f0-9]{32}$/.test(hash)) return null;
  const base = join(root, "r", id, `${hash}-first-v1`);
  const temporary = `${base}-${randomUUID()}.tmp`;
  try {
    const jpeg = await stat(`${base}.jpg`);
    const { stderr } = await render("cwebp", ["-q", "82", `${base}.jpg`, "-o", temporary],
      { timeout: 4000, maxBuffer: 16384, killSignal: "SIGKILL" });
    const dimensions = /Dimension:\s+(\d+) x (\d+)/.exec(stderr);
    if (!dimensions) return null;
    const width = Number(dimensions[1]);
    const height = Number(dimensions[2]);
    const { size } = await stat(temporary);
    if (size > 0 && size < jpeg.size * .9) {
      await rename(temporary, `${base}.webp`);
      return { width, height, bytes: size, format: "webp" };
    }
    return { width, height, bytes: jpeg.size, format: "jpg" };
  } finally {
    await unlink(temporary).catch(() => {});
  }
}


export const MIN_READER_BYTES = 4 * 1024 * 1024;

/** Group page dictionaries in object streams so PDF.js can resolve the page tree in fewer reads.
 * Hash the output independently so original downloads and pins keep their identity. */
export async function prepareReaderPdf(root: string, id: string, hash: string, bytes: number) {
  if (!/^[\w-]{1,128}$/.test(id) || !/^[a-f0-9]{32}$/.test(hash) ||
      !Number.isSafeInteger(bytes) || bytes < MIN_READER_BYTES || bytes > MAX_PDF_BYTES) return null;
  const folder = join(root, "r", id);
  const temporary = join(folder, `.reader-${randomUUID()}.tmp`);
  try {
    await render("prlimit", [`--as=${RENDER_ADDRESS_SPACE}`, `--fsize=${MAX_PDF_BYTES}`, "--",
      "qpdf", "--object-streams=generate", "--deterministic-id",
      join(folder, hash + ".pdf"), temporary],
      { timeout: 30000, killSignal: "SIGKILL", maxBuffer: 64 * 1024 });
    const { size } = await stat(temporary);
    if (!size || size > bytes * 1.1) return null;
    const digest = createHash("sha256");
    for await (const chunk of createReadStream(temporary)) digest.update(chunk);
    const readerHash = digest.digest("hex").slice(0, 32);
    if (readerHash === hash) return null;
    await rename(temporary, join(folder, readerHash + ".pdf"));
    return { hash: readerHash, bytes: size };
  } finally {
    await unlink(temporary).catch(() => {});
  }
}
