import { describe, expect, it } from "vitest";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import { stripPptxEmbeddedFonts } from "./stripPptxEmbeddedFonts.js";

interface TestZipEntry {
  name: string;
  content: Buffer | string;
  method?: 0 | 8;
  useDataDescriptor?: boolean;
}

function buildZip(entries: TestZipEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const item of entries) {
    const raw =
      typeof item.content === "string"
        ? Buffer.from(item.content, "utf8")
        : item.content;
    const method = item.method ?? 8;
    const compressed = method === 8 ? deflateRawSync(raw) : raw;
    const entryCrc = crc32(raw) >>> 0;
    const nameBytes = Buffer.from(item.name, "utf8");
    const flags = item.useDataDescriptor ? 0x0008 : 0;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(flags, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(item.useDataDescriptor ? 0 : entryCrc, 14);
    lfh.writeUInt32LE(item.useDataDescriptor ? 0 : compressed.length, 18);
    lfh.writeUInt32LE(item.useDataDescriptor ? 0 : raw.length, 22);
    lfh.writeUInt16LE(nameBytes.length, 26);
    lfh.writeUInt16LE(0, 28);

    const entryOffset = offset;
    locals.push(lfh, nameBytes, compressed);
    offset += lfh.length + nameBytes.length + compressed.length;

    if (item.useDataDescriptor) {
      const dd = Buffer.alloc(16);
      dd.writeUInt32LE(0x08074b50, 0);
      dd.writeUInt32LE(entryCrc, 4);
      dd.writeUInt32LE(compressed.length, 8);
      dd.writeUInt32LE(raw.length, 12);
      locals.push(dd);
      offset += dd.length;
    }

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(flags, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt32LE(entryCrc, 16);
    cdh.writeUInt32LE(compressed.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBytes.length, 28);
    cdh.writeUInt32LE(entryOffset, 42);
    centrals.push(cdh, nameBytes);
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, centralBuf, eocd]);
}

function readZip(buf: Buffer): Map<string, Buffer> {
  const eocdOffset = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(eocdOffset).toBeGreaterThanOrEqual(0);
  const count = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const out = new Map<string, Buffer>();
  let pos = cdOffset;
  for (let i = 0; i < count; i += 1) {
    expect(buf.readUInt32LE(pos)).toBe(0x02014b50);
    const method = buf.readUInt16LE(pos + 10);
    const expectedCrc = buf.readUInt32LE(pos + 16);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const lfhOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;

    expect(buf.readUInt32LE(lfhOffset)).toBe(0x04034b50);
    const lfhNameLen = buf.readUInt16LE(lfhOffset + 26);
    const lfhExtraLen = buf.readUInt16LE(lfhOffset + 28);
    const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    const raw = method === 8 ? inflateRawSync(comp) : comp;
    expect(crc32(raw) >>> 0).toBe(expectedCrc);
    out.set(name, raw);
  }
  return out;
}

describe("stripPptxEmbeddedFonts", () => {
  it("returns the original buffer unchanged when no embedded fonts exist", () => {
    const zip = buildZip([
      {
        name: "ppt/presentation.xml",
        content: "<p:presentation><p:sldIdLst/></p:presentation>",
      },
      { name: "ppt/slides/slide1.xml", content: "<p:sld>Hello</p:sld>" },
    ]);
    const out = stripPptxEmbeddedFonts(zip);
    expect(out).toBe(zip);
  });

  it("removes ppt/fonts/* entries and embedded font XML references while preserving slides and media", () => {
    const slideXml = "<p:sld><a:t>DBSCAN Clustering</a:t></p:sld>";
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const zip = buildZip([
      {
        name: "[Content_Types].xml",
        content:
          '<?xml version="1.0"?><Types>' +
          '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
          '<Override PartName="/ppt/fonts/Roboto-regular.fntdata" ContentType="application/x-fontdata"/>' +
          '<Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>' +
          "</Types>",
        useDataDescriptor: true,
      },
      {
        name: "ppt/presentation.xml",
        content:
          '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
          "<p:sldIdLst><p:sldId id=\"256\" r:id=\"rId2\"/></p:sldIdLst>" +
          '<p:embeddedFontLst><p:embeddedFont><p:font typeface="Roboto"/><p:regular r:id="rId9"/></p:embeddedFont></p:embeddedFontLst>' +
          "</p:presentation>",
        useDataDescriptor: true,
      },
      {
        name: "ppt/_rels/presentation.xml.rels",
        content:
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>' +
          '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/Roboto-regular.fntdata"/>' +
          "</Relationships>",
      },
      {
        name: "ppt/fonts/Roboto-regular.fntdata",
        content: Buffer.from("fake-eot-mtx-font-bytes"),
      },
      {
        name: "ppt/fonts/Roboto-bold.fntdata",
        content: Buffer.from("fake-eot-bold-bytes"),
      },
      {
        name: "ppt/slides/slide1.xml",
        content: slideXml,
        useDataDescriptor: true,
      },
      {
        name: "ppt/media/image1.png",
        content: pngBytes,
        method: 0,
      },
    ]);

    const stripped = stripPptxEmbeddedFonts(zip);
    expect(stripped).not.toBe(zip);

    const files = readZip(stripped);
    expect(Array.from(files.keys()).sort()).toEqual([
      "[Content_Types].xml",
      "ppt/_rels/presentation.xml.rels",
      "ppt/media/image1.png",
      "ppt/presentation.xml",
      "ppt/slides/slide1.xml",
    ]);

    const presXml = files.get("ppt/presentation.xml")!.toString("utf8");
    expect(presXml).not.toContain("embeddedFontLst");
    expect(presXml).toContain("sldIdLst");

    const relsXml = files.get("ppt/_rels/presentation.xml.rels")!.toString("utf8");
    expect(relsXml).not.toContain("relationships/font");
    expect(relsXml).not.toContain("fonts/Roboto-regular.fntdata");
    expect(relsXml).toContain("slides/slide1.xml");

    const ctXml = files.get("[Content_Types].xml")!.toString("utf8");
    expect(ctXml).not.toContain("/ppt/fonts/");
    expect(ctXml).toContain("/ppt/slides/slide1.xml");

    expect(files.get("ppt/slides/slide1.xml")!.toString("utf8")).toBe(slideXml);
    expect(files.get("ppt/media/image1.png")).toEqual(pngBytes);
  });

  it("returns non-ZIP buffers untouched without throwing", () => {
    const garbage = Buffer.from("not a zip archive at all");
    expect(stripPptxEmbeddedFonts(garbage)).toBe(garbage);
  });
});
