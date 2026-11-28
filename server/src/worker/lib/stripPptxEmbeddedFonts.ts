/**
 * Strips PowerPoint-embedded EOT/MTX font files (`ppt/fonts/*`) and their XML
 * references from `.pptx` archives before LibreOffice/Gotenberg PDF conversion.
 *
 * Why: PowerPoint embeds fonts as MicroType Express-compressed EOT streams
 * (`TTEMBED_TTCOMPRESSED`). LibreOffice's `libeot` decompression drops the
 * 2-byte `numInstr` length prefix on composite glyphs with hinting instructions
 * (`WE_HAVE_INSTRUCTIONS`), producing corrupt PDF TrueType subsets that
 * Chromium's OpenType Sanitizer rejects (rendering body text as tofu boxes).
 * Removing the embedded fonts makes LibreOffice use clean system TTFs instead.
 */
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

const SIG_LFH = 0x04034b50;
const SIG_CDH = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const FLAG_DATA_DESCRIPTOR = 0x0008;

const EMBEDDED_FONT_PATH_RE = /^ppt\/fonts\//i;
const PRESENTATION_XML = "ppt/presentation.xml";
const PRESENTATION_RELS = "ppt/_rels/presentation.xml.rels";
const CONTENT_TYPES_XML = "[Content_Types].xml";

interface CentralEntry {
  versionMadeBy: number;
  versionNeeded: number;
  flags: number;
  method: number;
  modTime: number;
  modDate: number;
  crc32: number;
  compSize: number;
  uncompSize: number;
  intAttr: number;
  extAttr: number;
  localHeaderOffset: number;
  nameBytes: Buffer;
  name: string;
  extra: Buffer;
  comment: Buffer;
}

function findEocdOffset(buf: Buffer): number {
  const minOffset = Math.max(0, buf.length - 22 - 0xffff);
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === SIG_EOCD) {
      const commentLen = buf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === buf.length) {
        return i;
      }
    }
  }
  return -1;
}

function parseCentralDirectory(buf: Buffer): {
  entries: CentralEntry[];
  zipComment: Buffer;
} | null {
  if (buf.length < 22) return null;
  const eocdOffset = findEocdOffset(buf);
  if (eocdOffset === -1) return null;

  const diskNum = buf.readUInt16LE(eocdOffset + 4);
  const cdDisk = buf.readUInt16LE(eocdOffset + 6);
  const entryCount = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const zipCommentLen = buf.readUInt16LE(eocdOffset + 20);

  // Bail cleanly on multi-disk archives or ZIP64 sentinels.
  if (
    diskNum !== 0 ||
    cdDisk !== 0 ||
    entryCount === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff ||
    cdOffset + cdSize > eocdOffset
  ) {
    return null;
  }

  const entries: CentralEntry[] = [];
  let pos = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    if (pos + 46 > cdOffset + cdSize) return null;
    if (buf.readUInt32LE(pos) !== SIG_CDH) return null;

    const versionMadeBy = buf.readUInt16LE(pos + 4);
    const versionNeeded = buf.readUInt16LE(pos + 6);
    const flags = buf.readUInt16LE(pos + 8);
    const method = buf.readUInt16LE(pos + 10);
    const modTime = buf.readUInt16LE(pos + 12);
    const modDate = buf.readUInt16LE(pos + 14);
    const entryCrc = buf.readUInt32LE(pos + 16);
    const compSize = buf.readUInt32LE(pos + 20);
    const uncompSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const intAttr = buf.readUInt16LE(pos + 36);
    const extAttr = buf.readUInt32LE(pos + 38);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);

    if (
      compSize === 0xffffffff ||
      uncompSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      return null;
    }

    const nameStart = pos + 46;
    const extraStart = nameStart + nameLen;
    const commentStart = extraStart + extraLen;
    const nextPos = commentStart + commentLen;
    if (nextPos > cdOffset + cdSize) return null;

    const nameBytes = buf.subarray(nameStart, extraStart);
    entries.push({
      versionMadeBy,
      versionNeeded,
      flags,
      method,
      modTime,
      modDate,
      crc32: entryCrc,
      compSize,
      uncompSize,
      intAttr,
      extAttr,
      localHeaderOffset,
      nameBytes,
      name: nameBytes.toString("utf8"),
      extra: buf.subarray(extraStart, commentStart),
      comment: buf.subarray(commentStart, nextPos),
    });
    pos = nextPos;
  }

  return {
    entries,
    zipComment: buf.subarray(eocdOffset + 22, eocdOffset + 22 + zipCommentLen),
  };
}

function readLocalEntry(
  buf: Buffer,
  entry: CentralEntry,
): { localExtra: Buffer; compressed: Buffer } | null {
  const off = entry.localHeaderOffset;
  if (off + 30 > buf.length || buf.readUInt32LE(off) !== SIG_LFH) return null;
  const lfhNameLen = buf.readUInt16LE(off + 26);
  const lfhExtraLen = buf.readUInt16LE(off + 28);
  const extraStart = off + 30 + lfhNameLen;
  const dataStart = extraStart + lfhExtraLen;
  const dataEnd = dataStart + entry.compSize;
  if (dataEnd > buf.length) return null;
  return {
    localExtra: buf.subarray(extraStart, dataStart),
    compressed: buf.subarray(dataStart, dataEnd),
  };
}

function stripXmlReferences(name: string, xml: string): string {
  const lower = name.toLowerCase();
  if (lower === PRESENTATION_XML) {
    return xml.replace(
      /<(?:\w+:)?embeddedFontLst\b[^>]*>[\s\S]*?<\/(?:\w+:)?embeddedFontLst>|<(?:\w+:)?embeddedFontLst\b[^>]*\/>/g,
      "",
    );
  }
  if (lower === PRESENTATION_RELS) {
    return xml.replace(/<Relationship\b[^>]*\/>/g, (tag) => {
      if (
        /Type="[^"]*\/relationships\/font"/i.test(tag) ||
        /Target="(?:\.\/|\/ppt\/)?fonts\//i.test(tag)
      ) {
        return "";
      }
      return tag;
    });
  }
  if (lower === CONTENT_TYPES_XML.toLowerCase()) {
    return xml.replace(
      /<Override\b[^>]*PartName="\/ppt\/fonts\/[^"]*"[^>]*\/>/gi,
      "",
    );
  }
  return xml;
}

export function stripPptxEmbeddedFonts(buf: Buffer): Buffer {
  try {
    const parsed = parseCentralDirectory(buf);
    if (!parsed) return buf;

    const hasEmbeddedFonts = parsed.entries.some((e) =>
      EMBEDDED_FONT_PATH_RE.test(e.name),
    );
    if (!hasEmbeddedFonts) return buf;

    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let currentOffset = 0;
    let keptCount = 0;

    for (const entry of parsed.entries) {
      if (EMBEDDED_FONT_PATH_RE.test(entry.name)) {
        continue;
      }

      const local = readLocalEntry(buf, entry);
      if (!local) return buf;

      let flags = entry.flags & ~FLAG_DATA_DESCRIPTOR;
      let method = entry.method;
      let entryCrc = entry.crc32;
      let compSize = entry.compSize;
      let uncompSize = entry.uncompSize;
      let compressed = local.compressed;
      let localExtra = local.localExtra;
      let centralExtra = entry.extra;

      const lower = entry.name.toLowerCase();
      const needsXmlStrip =
        lower === PRESENTATION_XML ||
        lower === PRESENTATION_RELS ||
        lower === CONTENT_TYPES_XML.toLowerCase();

      if (needsXmlStrip && (method === 0 || method === 8)) {
        const raw = method === 8 ? inflateRawSync(compressed) : compressed;
        const xml = raw.toString("utf8");
        const cleaned = stripXmlReferences(entry.name, xml);
        if (cleaned !== xml) {
          const updatedRaw = Buffer.from(cleaned, "utf8");
          compressed =
            method === 8 ? deflateRawSync(updatedRaw) : updatedRaw;
          entryCrc = crc32(updatedRaw) >>> 0;
          compSize = compressed.length;
          uncompSize = updatedRaw.length;
          localExtra = Buffer.alloc(0);
          centralExtra = Buffer.alloc(0);
          flags = flags & ~FLAG_DATA_DESCRIPTOR;
        }
      }

      const lfh = Buffer.alloc(30);
      lfh.writeUInt32LE(SIG_LFH, 0);
      lfh.writeUInt16LE(entry.versionNeeded, 4);
      lfh.writeUInt16LE(flags, 6);
      lfh.writeUInt16LE(method, 8);
      lfh.writeUInt16LE(entry.modTime, 10);
      lfh.writeUInt16LE(entry.modDate, 12);
      lfh.writeUInt32LE(entryCrc >>> 0, 14);
      lfh.writeUInt32LE(compSize >>> 0, 18);
      lfh.writeUInt32LE(uncompSize >>> 0, 22);
      lfh.writeUInt16LE(entry.nameBytes.length, 26);
      lfh.writeUInt16LE(localExtra.length, 28);

      const entryLocalOffset = currentOffset;
      localParts.push(lfh, entry.nameBytes, localExtra, compressed);
      currentOffset +=
        lfh.length + entry.nameBytes.length + localExtra.length + compressed.length;

      const cdh = Buffer.alloc(46);
      cdh.writeUInt32LE(SIG_CDH, 0);
      cdh.writeUInt16LE(entry.versionMadeBy, 4);
      cdh.writeUInt16LE(entry.versionNeeded, 6);
      cdh.writeUInt16LE(flags, 8);
      cdh.writeUInt16LE(method, 10);
      cdh.writeUInt16LE(entry.modTime, 12);
      cdh.writeUInt16LE(entry.modDate, 14);
      cdh.writeUInt32LE(entryCrc >>> 0, 16);
      cdh.writeUInt32LE(compSize >>> 0, 20);
      cdh.writeUInt32LE(uncompSize >>> 0, 24);
      cdh.writeUInt16LE(entry.nameBytes.length, 28);
      cdh.writeUInt16LE(centralExtra.length, 30);
      cdh.writeUInt16LE(entry.comment.length, 32);
      cdh.writeUInt16LE(0, 34);
      cdh.writeUInt16LE(entry.intAttr, 36);
      cdh.writeUInt32LE(entry.extAttr >>> 0, 38);
      cdh.writeUInt32LE(entryLocalOffset >>> 0, 42);

      centralParts.push(cdh, entry.nameBytes, centralExtra, entry.comment);
      keptCount += 1;
    }

    const centralBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(SIG_EOCD, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(keptCount, 8);
    eocd.writeUInt16LE(keptCount, 10);
    eocd.writeUInt32LE(centralBuf.length >>> 0, 12);
    eocd.writeUInt32LE(currentOffset >>> 0, 16);
    eocd.writeUInt16LE(parsed.zipComment.length, 20);

    return Buffer.concat([...localParts, centralBuf, eocd, parsed.zipComment]);
  } catch (err) {
    console.warn("stripPptxEmbeddedFonts failed; using original buffer", err);
    return buf;
  }
}
