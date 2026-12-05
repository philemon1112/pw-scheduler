import JSZip from "jszip";

import type { PrintSettings } from "@/db/queries/print";

import type { CellRole, LaidOutSheet, SheetCell } from "./sheet";

/**
 * The sheet as a Word document (§11): the heading, a table per location with
 * the same merges, fills, fonts and column proportions as the PDF, and the
 * notes, on an A4 page with the print settings' orientation and margins. It
 * is built by hand from WordprocessingML: a sheet needs only paragraphs and
 * tables, and the import reads the result straight back.
 */

/** Word measures in twentieths of a point; a CSS pixel is 0.75pt. */
const twips = (px: number) => Math.round(px * 15);
const A4 = { w: 11906, h: 16838 };
const MARGIN = { normal: 720, narrow: 360 };

const NAVY = "1F3864";
const BLUE = "2E75B6";
const GREY = "595959";
const BORDER = "BFBFBF";
const BOLD = new Set<CellRole>(["title", "subtitle", "bar", "day", "time", "week"]);

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface RunStyle {
  bold?: boolean;
  italic?: boolean;
  color?: string;
  /** In points. */
  size: number;
}

/** A run of text; "\n" becomes a line break inside the same paragraph. */
function run(text: string, style: RunStyle): string {
  const props = [
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>',
    style.bold ? "<w:b/>" : "",
    style.italic ? "<w:i/>" : "",
    style.color ? `<w:color w:val="${style.color}"/>` : "",
    `<w:sz w:val="${Math.round(style.size * 2)}"/><w:szCs w:val="${Math.round(style.size * 2)}"/>`,
  ].join("");
  const parts = text.split("\n").map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`);
  return `<w:r><w:rPr>${props}</w:rPr>${parts.join("<w:br/>")}</w:r>`;
}

function styleFor(role: CellRole, size: number): RunStyle {
  const style: RunStyle = { size, bold: BOLD.has(role) };
  switch (role) {
    case "title":
      return { ...style, size: Math.round(size * 1.45), color: NAVY };
    case "subtitle":
      return { ...style, size: Math.round(size * 1.18), color: BLUE };
    case "bar":
      return { ...style, size: size + 0.5 };
    case "cancelled":
      return { ...style, italic: true, color: GREY };
    case "note":
      return { ...style, italic: true, size: size - 1 };
    default:
      return style;
  }
}

const paragraph = (runs: string, align: "center" | "left", after = 0) =>
  `<w:p><w:pPr><w:spacing w:before="0" w:after="${after}" w:line="240" w:lineRule="auto"/><w:jc w:val="${align}"/></w:pPr>${runs}</w:p>`;

function cellXml(cell: SheetCell, span: number, width: number, size: number): string {
  const runs =
    cell.role === "week" && cell.text.includes("\n")
      ? (() => {
          const [label, ...rest] = cell.text.split("\n");
          return run(label, { size, bold: true }) + run(`\n${rest.join("\n")}`, { size: size - 2, color: "404040" });
        })()
      : run(cell.text, styleFor(cell.role, size));
  const props = [
    `<w:tcW w:w="${width}" w:type="dxa"/>`,
    span > 1 ? `<w:gridSpan w:val="${span}"/>` : "",
    cell.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${cell.fill.replace("#", "").toUpperCase()}"/>` : "",
    '<w:vAlign w:val="center"/>',
  ].join("");
  return `<w:tc><w:tcPr>${props}</w:tcPr>${paragraph(runs, "center")}</w:tc>`;
}

export function sheetToDocumentXml(sheet: LaidOutSheet, settings: PrintSettings): string {
  const page = settings.orientation === "landscape" ? { w: A4.h, h: A4.w } : A4;
  const margin = MARGIN[settings.margins];
  const usable = page.w - margin * 2;
  const size = settings.fontSize;
  const body: string[] = [];

  for (const section of sheet.sections) {
    const rows = sheet.rows.slice(section.from, section.to + 1);
    if (section.kind !== "table") {
      rows.forEach((row, i) => {
        const cell = row[0];
        const last = i === rows.length - 1;
        body.push(paragraph(run(cell.text, styleFor(cell.role, size)), section.kind === "heading" ? "center" : "left", last ? 160 : 0));
      });
      continue;
    }

    const widths = sheet.widths.slice(0, section.cols);
    const total = widths.reduce((a, b) => a + b, 0);
    // "Shrink to fit page width" stretches the table to the page, as the PDF does.
    const scale = settings.fitToWidth ? usable / twips(total) : 1;
    const cols = widths.map((w) => Math.round(twips(w) * scale));
    const border = `w:val="single" w:sz="6" w:space="0" w:color="${BORDER}"`;
    const out = [
      "<w:tbl>",
      "<w:tblPr>",
      `<w:tblW w:w="${cols.reduce((a, b) => a + b, 0)}" w:type="dxa"/>`,
      '<w:jc w:val="center"/>',
      `<w:tblBorders><w:top ${border}/><w:left ${border}/><w:bottom ${border}/><w:right ${border}/><w:insideH ${border}/><w:insideV ${border}/></w:tblBorders>`,
      '<w:tblLayout w:type="fixed"/>',
      '<w:tblCellMar><w:left w:w="75" w:type="dxa"/><w:right w:w="75" w:type="dxa"/></w:tblCellMar>',
      "</w:tblPr>",
      `<w:tblGrid>${cols.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`,
    ];
    rows.forEach((row, i) => {
      out.push(`<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${twips(sheet.heights[section.from + i])}" w:hRule="atLeast"/></w:trPr>`);
      row.slice(0, section.cols).forEach((cell, c) => {
        if (cell.covered) return;
        const span = Math.min(cell.colSpan, section.cols - c);
        out.push(cellXml(cell, span, cols.slice(c, c + span).reduce((a, b) => a + b, 0), size));
      });
      out.push("</w:tr>");
    });
    out.push("</w:tbl>");
    body.push(out.join(""));
    // Word needs a paragraph between tables; it is also the gap under each one.
    body.push(paragraph("", "left", 0));
  }

  const sectPr = [
    "<w:sectPr>",
    `<w:pgSz w:w="${page.w}" w:h="${page.h}"${settings.orientation === "landscape" ? ' w:orient="landscape"' : ""}/>`,
    `<w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="284" w:footer="284" w:gutter="0"/>`,
    "</w:sectPr>",
  ].join("");

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<w:body>${body.join("")}${sectPr}</w:body></w:document>`
  );
}

const CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
  "</Types>";

const ROOT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
  "</Relationships>";

const DOCUMENT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  "</Relationships>";

const STYLES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault>' +
  '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
  '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
  "</w:styles>";

const core = (title: string) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
  `<dc:title>${escapeXml(title)}</dc:title><dc:creator>PW Scheduler</dc:creator>` +
  "</cp:coreProperties>";

/** The .docx file. */
export async function sheetToDocx(sheet: LaidOutSheet, settings: PrintSettings, title: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES);
  zip.file("_rels/.rels", ROOT_RELS);
  zip.file("docProps/core.xml", core(title));
  zip.file("word/_rels/document.xml.rels", DOCUMENT_RELS);
  zip.file("word/styles.xml", STYLES);
  zip.file("word/document.xml", sheetToDocumentXml(sheet, settings));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
