"use client";

import { useMemo, useState, useDeferredValue } from "react";

const PREVIEW_ROWS = 30;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\r") {
      /* skip */
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export default function CsvPreview({ content }: { content: string }) {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const query = useDeferredValue(search.trim().toLowerCase());
  const rows = useMemo(() => parseCsv(content), [content]);
  const headers = rows[0] ?? [];
  const results = useMemo(() => rows.slice(1).filter((row) =>
    !query || row.some((cell) => cell.toLowerCase().includes(query))), [rows, query]);
  const totalRows = results.length;
  const body = results.slice(offset, offset + PREVIEW_ROWS);

  if (headers.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-muted">
        Empty or unreadable CSV.
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col bg-background">
      <div className="sticky top-0 z-[1] border-b border-border bg-card/95 backdrop-blur px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">Dataset preview</p>
          <p className="text-[11px] text-muted mt-0.5">
            {totalRows ? offset + 1 : 0}–{Math.min(offset + PREVIEW_ROWS, totalRows)} of {totalRows} rows ·{" "}
            {headers.length} columns
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3 p-3 text-sm">
        <input className="min-w-0 flex-1 rounded-lg p-2 bg-surface" type="search" aria-label="Search rows" placeholder="Search rows"
          value={search} onChange={(event) => { setSearch(event.target.value); setOffset(0); }} />
        <button disabled={!offset} onClick={() => setOffset(offset - PREVIEW_ROWS)}>Previous</button>
        <button disabled={offset + PREVIEW_ROWS >= totalRows} onClick={() => setOffset(offset + PREVIEW_ROWS)}>Next</button>
      </div>
      <div key={offset} className="px-3 overflow-auto">
        <table className="min-w-full border-collapse text-left text-[12px]">
          <thead className="sticky top-0 bg-card">
            <tr>
              {headers.map((h, i) => (
                <th
                  key={i}
                  className="sticky top-[57px] bg-surface border border-border px-2.5 py-2 font-semibold text-foreground whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, ri) => (
              <tr key={ri} className="odd:bg-card even:bg-surface/40">
                {headers.map((_, ci) => (
                  <td
                    key={ci}
                    className="border border-border px-2.5 py-1.5 text-foreground/90 whitespace-nowrap max-w-[14rem] truncate"
                    title={row[ci] ?? ""}
                  >
                    {row[ci] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
