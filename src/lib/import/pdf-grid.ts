import type { RawCell } from "./sheet-parse";

/**
 * A PDF schedule as a plain grid of cells for `parseSheet` (§9) — the same
 * shape an .xlsx or .docx gives.
 *
 * A PDF has no table, only pieces of text at positions on a page, so the grid
 * is rebuilt from the layout every schedule sheet shares:
 *
 * - the row whose first cell says **WEEK** fixes the columns: each time label
 *   on it is one column, and a column's band runs halfway to its neighbours;
 * - the line just above it is the day row. A day written once over two
 *   columns (a merged cell) belongs to the first column it covers, and the
 *   next column reads as covered — exactly how a merged Excel cell reads;
 * - each "Week N" below it is a row, and every name goes to the nearest week
 *   row by height, so it works whether the cells were top- or centre-aligned;
 * - the nearest line above the day row is the table's title.
 *
 * A scanned PDF (a photo of a sheet) has no text at all, and reads as empty.
 */

export interface PdfTextItem {
  str: string;
  /** Left edge, in PDF points. */
  x: number;
  /** Baseline, in PDF points from the bottom of the page. */
  y: number;
  width: number;
  height: number;
  /** Some PDFs report a zero height; the font size stands in. */
  fontSize?: number;
}

/** Pieces of text close enough on one line to be one cell's words. */
interface Phrase {
  text: string;
  x0: number;
  x1: number;
  /** Distance from the top of the page, so "below" means larger. */
  top: number;
  size: number;
}

const norm = (text: string) => text.replace(/\s+/g, " ").trim();
const centre = (p: Phrase) => (p.x0 + p.x1) / 2;

/** Groups a page's items into lines (same baseline), then into phrases (small gaps). */
function phrasesOf(items: PdfTextItem[]): Phrase[][] {
  const pieces = items
    .filter((item) => norm(item.str))
    .map((item) => ({ text: item.str, x0: item.x, x1: item.x + item.width, top: -item.y, size: Math.max(item.height || item.fontSize || 0, 1) }))
    .sort((a, b) => a.top - b.top || a.x0 - b.x0);

  const lines: (typeof pieces)[] = [];
  for (const piece of pieces) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0].top - piece.top) <= Math.min(line[0].size, piece.size) * 0.45) line.push(piece);
    else lines.push([piece]);
  }

  return lines.map((line) => {
    const sorted = [...line].sort((a, b) => a.x0 - b.x0);
    const phrases: Phrase[] = [];
    for (const piece of sorted) {
      const last = phrases.at(-1);
      // A gap under ~0.6em is a space between words; anything wider is the next cell.
      if (last && piece.x0 - last.x1 <= Math.max(last.size, piece.size) * 0.6) {
        const gap = piece.x0 - last.x1 > 0.1 * piece.size && !last.text.endsWith(" ") && !piece.text.startsWith(" ") ? " " : "";
        last.text += gap + piece.text;
        last.x1 = Math.max(last.x1, piece.x1);
        last.size = Math.max(last.size, piece.size);
      } else {
        phrases.push({ ...piece });
      }
    }
    return phrases.map((p) => ({ ...p, text: norm(p.text) }));
  });
}

const isWeekHeader = (p: Phrase) => p.text.toUpperCase() === "WEEK";
const weekRow = (p: Phrase) => /^week\s*\d+/i.test(p.text);

/** One page's tables, as grid rows. */
export function pageToGrid(items: PdfTextItem[]): RawCell[][] {
  const lines = phrasesOf(items);
  const cell = (text: string, covered = false): RawCell => ({ text, covered, fill: null });
  const grid: RawCell[][] = [];

  if (!lines.some((line) => line.some(isWeekHeader))) return [];

  lines.forEach((line, l) => {
    line.forEach((header, h) => {
      if (!isWeekHeader(header)) return;
      // Side-by-side tables: this one runs to the next WEEK on the same line.
      const right = line.slice(h + 1).find(isWeekHeader)?.x0 ?? Number.POSITIVE_INFINITY;
      const within = (p: Phrase) => p.x1 > header.x0 - header.size && p.x0 < right;

      const times = line.slice(h + 1).filter((p) => p.x0 < right);
      if (times.length === 0) return;
      const centres = [centre(header), ...times.map(centre)];
      const bands = centres.map((c, i) => ({
        from: i === 0 ? Number.NEGATIVE_INFINITY : (centres[i - 1] + c) / 2,
        to: i === centres.length - 1 ? right : (c + centres[i + 1]) / 2,
      }));
      const columnOf = (p: Phrase) => bands.findIndex((b) => centre(p) >= b.from && centre(p) < b.to);
      // Data column edges (1-based), halfway between neighbouring time labels, which sit centred in their cells.
      const n = times.length;
      const half = (n >= 2 ? centres[2] - centres[1] : centres[1] - centres[0]) / 2;
      const left = (j: number) => (j === 1 ? centres[1] - half : (centres[j - 1] + centres[j]) / 2);
      const rightEdge = (j: number) => (j === n ? centres[n] + (centres[n] - left(n)) : (centres[j] + centres[j + 1]) / 2);

      // The rows of this table: everything below the header that is inside its columns,
      // up to the next table's header or title.
      const below: Phrase[][] = [];
      for (let k = l + 1; k < lines.length; k += 1) {
        const mine = lines[k].filter(within);
        if (mine.some(isWeekHeader)) break;
        below.push(mine);
      }
      const labels = below.flatMap((line) => line.filter((p) => columnOf(p) === 0 && weekRow(p)));
      const gaps = labels.slice(1).map((p, i) => p.top - labels[i].top);
      const rowGap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : header.size * 4;
      const end = (labels.at(-1)?.top ?? header.top) + rowGap * 0.6;

      // A table's title and day rows sit just above it: the next table's title must not be read as names.
      const nextHeaderLine = lines.findIndex((line, k) => k > l && line.some((p) => isWeekHeader(p) && within(p)));
      const nextTop = nextHeaderLine >= 0 ? (lines[nextHeaderLine - 2]?.find(within)?.top ?? lines[nextHeaderLine][0].top) : Number.POSITIVE_INFINITY;

      const cells = labels.map(() => times.map(() => [] as Phrase[]));
      for (const line of below) {
        for (const p of line) {
          const c = columnOf(p);
          if (c <= 0 || p.top > end || p.top >= nextTop - 0.1) continue;
          // The nearest week row by height.
          let best = -1;
          let distance = Number.POSITIVE_INFINITY;
          labels.forEach((label, r) => {
            const d = Math.abs(label.top - p.top);
            if (d < distance) [best, distance] = [r, d];
          });
          if (best >= 0 && p.top >= labels[best].top - rowGap * 0.6) cells[best][c - 1].push(p);
        }
      }

      // A blocked session written once across several cells — "Circuit Assembly" over a whole
      // week, "Special Campaign" over Friday to Saturday — is centred over the empty cells it
      // covers. It goes to the first of them and the rest read as covered, like a merged cell.
      const covered = labels.map(() => times.map(() => false));
      cells.forEach((row, r) => {
        for (let c = 0; c < n; c += 1) {
          if (row[c].length === 0 || covered[r][c]) continue;
          const emptyAt = (k: number) => k >= 0 && k < n && row[k].length === 0 && !covered[r][k];
          if (!emptyAt(c - 1) && !emptyAt(c + 1)) continue;
          const mid = row[c].reduce((sum, p) => sum + centre(p), 0) / row[c].length;
          let lo = c;
          while (emptyAt(lo - 1)) lo -= 1;
          let hi = c;
          while (emptyAt(hi + 1)) hi += 1;
          // Columns here are 0-based; the edges are 1-based.
          const error = (a: number, b: number) => Math.abs((left(a + 1) + rightEdge(b + 1)) / 2 - mid);
          // The run of cells it is best centred over. It must beat its own cell by a few
          // points, so a pair of names centred in its own cell stays put.
          const own = error(c, c);
          let [from, to] = [c, c];
          let best = own - Math.max(2, half * 0.05);
          for (let a = lo; a <= c; a += 1) {
            for (let b = c; b <= hi; b += 1) {
              if (a === b) continue;
              const e = error(a, b);
              if (e < best || (e === best && b - a < to - from)) [from, to, best] = [a, b, e];
            }
          }
          if (from === to) continue;
          row[from] = row[c];
          if (from !== c) row[c] = [];
          for (let k = from + 1; k <= to; k += 1) covered[r][k] = true;
        }
      });

      // Day row: the line just above the header. Title: the line above that.
      const above = lines
        .slice(0, l)
        .map((line) => line.filter(within))
        .filter((line) => line.length > 0);
      const dayLine = above.at(-1) ?? [];
      const dayIsTitle = dayLine.length === 1 && columnOf(dayLine[0]) <= 0;
      const days: RawCell[] = times.map(() => cell("", true));
      if (!dayIsTitle) {
        // A day written once over several columns sits at the centre of the columns it
        // covers. So each day takes the run of columns, starting after the last day's,
        // whose midpoint is closest to it — Friday centred over three columns gets all three.
        const labels = [...dayLine].sort((a, b) => a.x0 - b.x0).filter((d) => centre(d) > left(1) - header.size);
        let next = 1;
        labels.forEach((day, k) => {
          if (next > n) return;
          const last = n - (labels.length - k - 1);
          let best = next;
          let error = Number.POSITIVE_INFINITY;
          for (let b = next; b <= Math.max(next, last); b += 1) {
            const e = Math.abs((left(next) + rightEdge(b)) / 2 - centre(day));
            if (e < error) [best, error] = [b, e];
          }
          days[next - 1] = cell(day.text);
          next = best + 1;
        });
        // A day row that starts with a blank first column has nothing "covering" it.
        if (days[0].covered) days[0] = cell("");
      }
      const titleLine = dayIsTitle ? dayLine : (above.at(-2) ?? []);

      grid.push([cell(titleLine.map((p) => p.text).join(" "))]);
      grid.push([cell(""), ...days]);
      grid.push([cell("WEEK"), ...times.map((t) => cell(t.text))]);
      labels.forEach((label, r) => {
        grid.push([
          cell(label.text),
          ...cells[r].map((phrases, c) =>
            covered[r][c] ? cell("", true) : cell(
              // Same line → one name's words; a new line → the next name.
              phrases
                .sort((a, b) => a.top - b.top || a.x0 - b.x0)
                .reduce<Phrase[][]>((rows, p) => {
                  const row = rows.at(-1);
                  if (row && Math.abs(row[0].top - p.top) <= p.size * 0.45) row.push(p);
                  else rows.push([p]);
                  return rows;
                }, [])
                .map((row) => row.map((p) => p.text).join(" "))
                .join("\n")
            )
          ),
        ]);
      });
      grid.push([]);
    });
  });

  return grid;
}

/** Every page of the PDF, read in order. Runs on the server only. */
export async function readPdfGrid(data: ArrayBuffer): Promise<RawCell[][]> {
  // The legacy build runs on Node 20. Loading the worker module here lets
  // PDF.js run it in-process instead of looking for a worker file on disk.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const g = globalThis as { pdfjsWorker?: unknown };
  g.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise;
  try {
    const grid: RawCell[][] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 20); n += 1) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const [a, b, , , x, y] = item.transform as number[];
        items.push({ str: item.str, x, y, width: item.width, height: item.height, fontSize: Math.hypot(a, b) });
      }
      grid.push(...pageToGrid(items));
    }
    return grid;
  } finally {
    await pdf.destroy();
  }
}
