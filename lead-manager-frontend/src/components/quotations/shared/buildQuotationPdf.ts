/**
 * @fileoverview Pure Vector jsPDF Builder for Quotations.
 * Generates 100% crisp vector PDFs without html2canvas DOM capture or layout shifting.
 * @module components/portal/shared/quotations/buildQuotationPdf
 */

import type { LeadQuotationRecord, ProductKitItemRecord } from "@/store/api";
import { formatCompanyAddress } from "@/components/portal/shared/pdfCompanyLetterhead";
import {
  resolvePublicAssetUrl,
  LEAD_MANAGER_SERVICE_URL,
  PRODUCT_SERVICE_URL,
} from "@/lib/env";
import { readSessionFromStorage } from "@/utils/authStorage";
import {
  buildKitCompositionMap,
  idFromRef,
  previewKitBuckets,
} from "@/components/portal/shared/lib/kitBucketExpand";
import { numberToIndianWords } from "../quotationLineMath";
import { isNonEmptyRichText } from "./RichTextDisplay";

type JsPDF = InstanceType<(typeof import("jspdf"))["jsPDF"]>;

export type QuotationCompanyInfo = {
  trade_name?: string;
  legal_name?: string;
  logo_url?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  bank_name?: string;
  account_name?: string;
  account_number?: string;
  ifsc_code?: string;
  branch_name?: string;
  account_type?: string;
  upi_id?: string;
  swift_code?: string;
};

export type BuildQuotationPdfInput = {
  quotation: LeadQuotationRecord;
  company?: QuotationCompanyInfo;
  portalLabel?: string;
  downloadedBy?: string;
  kitCompositionByProductId?: Map<string, ProductKitItemRecord>;
};

// Brand Color Palette (RGB)
const NAVY: [number, number, number] = [30, 58, 95];
const BLUE: [number, number, number] = [37, 99, 235];
const DARK: [number, number, number] = [15, 23, 42];
const TEXT: [number, number, number] = [51, 65, 85];
const MUTED: [number, number, number] = [100, 116, 139];
const LINE: [number, number, number] = [203, 213, 225];
const LIGHT_BG: [number, number, number] = [248, 250, 252];
const ACCENT_BG: [number, number, number] = [239, 246, 255];

const PAGE_W = 210;
const PAGE_H = 297;
const M = 10; // 10mm margins
const CONTENT_W = PAGE_W - M * 2; // 190mm

function formatCurrency(amount?: number): string {
  if (amount == null || Number.isNaN(amount)) return "0.00";
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  } catch {
    return dateStr;
  }
}

export type LoadedLogo = {
  dataUrl: string;
  width: number;
  height: number;
  format: string;
};

async function loadLogo(url?: string): Promise<LoadedLogo | null> {
  if (!url) return null;
  if (typeof window === "undefined") return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL("image/png");
        resolve({
          dataUrl,
          width: img.naturalWidth || 100,
          height: img.naturalHeight || 50,
          format: "PNG",
        });
      } catch {
        // Fallback to fetch/blob if canvas tainted
        fetch(url, { mode: "cors" })
          .then((r) => r.blob())
          .then((blob) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = String(reader.result || "");
              resolve({
                dataUrl: res,
                width: img.naturalWidth || 100,
                height: img.naturalHeight || 50,
                format: "PNG",
              });
            };
            reader.readAsDataURL(blob);
          })
          .catch(() => resolve(null));
      }
    };
    img.onerror = () => {
      fetch(url, { mode: "cors" })
        .then((r) => r.blob())
        .then((blob) => {
          const reader = new FileReader();
          reader.onload = () => {
            resolve({
              dataUrl: String(reader.result || ""),
              width: 120,
              height: 48,
              format: "PNG",
            });
          };
          reader.readAsDataURL(blob);
        })
        .catch(() => resolve(null));
    };
    img.src = url;
  });
}

export type StyleState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough?: boolean;
  color: [number, number, number] | null;
};

export type TextRun = StyleState & {
  text: string;
};

export type TableCell = {
  isHeader?: boolean;
  align?: "left" | "center" | "right";
  text: string;
  runs: TextRun[];
};

export type TableRow = {
  cells: TableCell[];
};

export type BlockNode = {
  type: "paragraph" | "list-item" | "divider" | "table" | "empty-line";
  bullet?: string;
  headingLevel?: 1 | 2 | 3;
  runs: TextRun[];
  rows?: TableRow[];
  colWidths?: number[];
};

export function parseColorToRgb(colorStr: string): [number, number, number] | null {
  if (!colorStr) return null;
  const str = colorStr.trim().toLowerCase();
  if (str.startsWith("rgb")) {
    const match = str.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (match) {
      return [parseInt(match[1], 10), parseInt(match[2], 10), parseInt(match[3], 10)];
    }
  }
  if (str.startsWith("#")) {
    let hex = str.slice(1);
    if (hex.length === 3) {
      hex = hex.split("").map((c) => c + c).join("");
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
        return [r, g, b];
      }
    }
  }
  return null;
}

export function extractElementColor(elem: HTMLElement): [number, number, number] | null {
  const colorAttr = elem.getAttribute("color");
  if (colorAttr) {
    const parsed = parseColorToRgb(colorAttr);
    if (parsed) return parsed;
  }
  const styleColor = elem.style.color;
  if (styleColor) {
    const parsed = parseColorToRgb(styleColor);
    if (parsed) return parsed;
  }
  return null;
}

const CONTAINER_BLOCK_TAGS = new Set([
  "DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE"
]);

const LEAF_BLOCK_TAGS = new Set([
  "P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE"
]);

function hasBlockLevelChild(elem: HTMLElement): boolean {
  for (const child of Array.from(elem.children)) {
    const tag = child.tagName.toUpperCase();
    if (CONTAINER_BLOCK_TAGS.has(tag) || LEAF_BLOCK_TAGS.has(tag) || tag === "TABLE" || tag === "UL" || tag === "OL" || tag === "HR") {
      return true;
    }
    if (hasBlockLevelChild(child as HTMLElement)) return true;
  }
  return false;
}

export function parseHtmlToBlocks(htmlString: string): BlockNode[] {
  if (!htmlString || !htmlString.trim()) return [];

  const cleanHtml = htmlString.trim();
  if (!cleanHtml) return [];

  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    const stripped = cleanHtml.replace(/<[^>]*>/g, "").trim();
    return [{ type: "paragraph", runs: [{ text: stripped, bold: false, italic: false, underline: false, color: null }] }];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${cleanHtml}</div>`, "text/html");
  const container = doc.body.firstElementChild || doc.body;

  const blocks: BlockNode[] = [];
  let currentParagraph: BlockNode = { type: "paragraph", runs: [] };

  const flushParagraph = () => {
    if (currentParagraph.runs.length > 0) {
      const hasContent = currentParagraph.runs.some((r) => r.text.trim().length > 0 || r.text === "\n");
      if (hasContent) {
        blocks.push(currentParagraph);
      }
      currentParagraph = { type: "paragraph", runs: [] };
    }
  };

  function processInlineChildren(parent: Node, currentStyle: StyleState, targetBlock: BlockNode) {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        let rawText = child.textContent || "";
        if (!rawText) continue;
        rawText = rawText.replace(/\u00A0/g, " ");
        const text = rawText.replace(/[\r\n\t]+/g, " ");
        if (!text) continue;
        if (targetBlock.runs.length === 0 && text === " ") continue;

        targetBlock.runs.push({
          text,
          bold: currentStyle.bold,
          italic: currentStyle.italic,
          underline: currentStyle.underline,
          strikethrough: currentStyle.strikethrough,
          color: currentStyle.color,
        });
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const elem = child as HTMLElement;
        const tag = elem.tagName.toUpperCase();

        const newStyle: StyleState = {
          bold: currentStyle.bold || tag === "B" || tag === "STRONG" || tag === "TH",
          italic: currentStyle.italic || tag === "I" || tag === "EM",
          underline: currentStyle.underline || tag === "U" || tag === "A",
          strikethrough: currentStyle.strikethrough || tag === "STRIKE" || tag === "S" || tag === "DEL",
          color: extractElementColor(elem) || currentStyle.color,
        };

        if (tag === "BR") {
          targetBlock.runs.push({ text: "\n", ...newStyle });
        } else {
          processInlineChildren(elem, newStyle, targetBlock);
        }
      }
    }
  }

  function traverseNode(node: Node, currentStyle: StyleState) {
    if (node.nodeType === Node.TEXT_NODE) {
      let rawText = node.textContent || "";
      if (!rawText) return;
      rawText = rawText.replace(/\u00A0/g, " ");
      const text = rawText.replace(/[\r\n\t]+/g, " ");
      if (!text) return;
      if (currentParagraph.runs.length === 0 && text === " ") return;

      currentParagraph.runs.push({
        text,
        bold: currentStyle.bold,
        italic: currentStyle.italic,
        underline: currentStyle.underline,
        strikethrough: currentStyle.strikethrough,
        color: currentStyle.color,
      });
      return;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const elem = node as HTMLElement;
      const tag = elem.tagName.toUpperCase();

      const newStyle: StyleState = {
        bold: currentStyle.bold || tag === "B" || tag === "STRONG" || tag === "H1" || tag === "H2" || tag === "H3" || tag === "TH",
        italic: currentStyle.italic || tag === "I" || tag === "EM" || tag === "BLOCKQUOTE",
        underline: currentStyle.underline || tag === "U" || tag === "A",
        strikethrough: currentStyle.strikethrough || tag === "STRIKE" || tag === "S" || tag === "DEL",
        color: extractElementColor(elem) || currentStyle.color,
      };

      if (tag === "BR") {
        currentParagraph.runs.push({ text: "\n", ...newStyle });
        return;
      }

      if (tag === "HR") {
        flushParagraph();
        blocks.push({ type: "divider", runs: [] });
        return;
      }

      if (tag === "TABLE") {
        flushParagraph();
        const trElements = Array.from(elem.querySelectorAll("tr"));
        if (trElements.length > 0) {
          const rows: TableRow[] = [];
          for (const tr of trElements) {
            const cellElements = Array.from(tr.querySelectorAll("th, td"));
            if (cellElements.length === 0) continue;
            const cells: TableCell[] = [];
            for (const cell of cellElements) {
              const htmlCell = cell as HTMLElement;
              const isHeader = cell.tagName.toUpperCase() === "TH";
              const alignAttr = (htmlCell.getAttribute("align") || htmlCell.style?.textAlign || "").toLowerCase();
              const align: "left" | "center" | "right" =
                alignAttr === "center" ? "center" : alignAttr === "right" ? "right" : "left";

              const cellBlock: BlockNode = { type: "paragraph", runs: [] };
              processInlineChildren(
                cell,
                {
                  bold: isHeader || currentStyle.bold,
                  italic: currentStyle.italic,
                  underline: currentStyle.underline,
                  color: currentStyle.color,
                },
                cellBlock
              );

              const cellText = (cell.textContent || "").replace(/\u00A0/g, " ").replace(/[\r\n\t]+/g, " ").replace(/ +/g, " ").trim();
              cells.push({
                isHeader,
                align,
                text: cellText,
                runs: cellBlock.runs,
              });
            }
            if (cells.length > 0) {
              rows.push({ cells });
            }
          }
          if (rows.length > 0) {
            blocks.push({
              type: "table",
              runs: [],
              rows,
            });
          }
        }
        return;
      }

      if (tag === "UL" || tag === "OL") {
        flushParagraph();
        const isOrdered = tag === "OL";
        let itemIdx = 1;
        for (const child of Array.from(elem.childNodes)) {
          if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName.toUpperCase() === "LI") {
            const liBlock: BlockNode = {
              type: "list-item",
              bullet: isOrdered ? `${itemIdx}. ` : "• ",
              runs: [],
            };
            itemIdx++;
            processInlineChildren(child, newStyle, liBlock);
            if (liBlock.runs.length > 0) {
              blocks.push(liBlock);
            }
          }
        }
        return;
      }

      if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4") {
        flushParagraph();
        const headingLevel = tag === "H1" ? 1 : tag === "H2" ? 2 : 3;
        const block: BlockNode = { type: "paragraph", headingLevel, runs: [] };
        processInlineChildren(elem, newStyle, block);
        if (block.runs.length > 0) {
          blocks.push(block);
        }
        return;
      }

      if (CONTAINER_BLOCK_TAGS.has(tag)) {
        if (hasBlockLevelChild(elem)) {
          flushParagraph();
          for (const child of Array.from(elem.childNodes)) {
            traverseNode(child, newStyle);
          }
          flushParagraph();
          return;
        } else {
          flushParagraph();
          const block: BlockNode = { type: "paragraph", runs: [] };
          processInlineChildren(elem, newStyle, block);
          if (block.runs.length > 0) {
            const hasText = block.runs.some((r) => r.text.trim().length > 0);
            if (hasText) {
              blocks.push(block);
            } else if (block.runs.some((r) => r.text === "\n")) {
              blocks.push({ type: "empty-line", runs: [] });
            }
          }
          return;
        }
      }

      if (tag === "P" || tag === "BLOCKQUOTE" || tag === "PRE") {
        if (hasBlockLevelChild(elem)) {
          flushParagraph();
          for (const child of Array.from(elem.childNodes)) {
            traverseNode(child, newStyle);
          }
          flushParagraph();
          return;
        }
        flushParagraph();
        const block: BlockNode = { type: "paragraph", runs: [] };
        processInlineChildren(elem, newStyle, block);
        if (block.runs.length > 0) {
          const hasText = block.runs.some((r) => r.text.trim().length > 0);
          if (hasText) {
            blocks.push(block);
          } else {
            blocks.push({ type: "empty-line", runs: [] });
          }
        } else {
          blocks.push({ type: "empty-line", runs: [] });
        }
        return;
      }

      for (const child of Array.from(elem.childNodes)) {
        traverseNode(child, newStyle);
      }
    }
  }

  for (const child of Array.from(container.childNodes)) {
    traverseNode(child, { bold: false, italic: false, underline: false, color: null });
  }
  flushParagraph();

  return blocks;
}

/**
 * Builds a vector-based jsPDF document for Quotation.
 */
export async function buildQuotationPdf(input: BuildQuotationPdfInput): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const { quotation, company, portalLabel = "Lead Manager", downloadedBy } = input;

  let kitCompositionByProductId = input.kitCompositionByProductId;
  const unitNameById = new Map<string, string>();
  if (typeof window !== "undefined") {
    const hasLinkedProducts = (quotation.items || []).some((it) =>
      Boolean(idFromRef((it as { product?: unknown }).product)),
    );
    if (hasLinkedProducts) {
      try {
        const token = readSessionFromStorage()?.token;
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const [kitRes, metaRes] = await Promise.all([
          !kitCompositionByProductId
            ? fetch(`${PRODUCT_SERVICE_URL}/api/product-kit-items?paginate=false`, {
                headers,
                credentials: "include",
              })
            : Promise.resolve(null),
          fetch(`${PRODUCT_SERVICE_URL}/api/products/meta-options`, {
            headers,
            credentials: "include",
          }),
        ]);
        if (kitRes && kitRes.ok) {
          const json = (await kitRes.json()) as { data?: unknown; items?: unknown };
          kitCompositionByProductId = buildKitCompositionMap(
            json?.data ?? json?.items ?? json,
          );
        }
        if (metaRes.ok) {
          const metaJson = (await metaRes.json()) as {
            data?: { units?: Array<{ _id?: string; name?: string }> };
            units?: Array<{ _id?: string; name?: string }>;
          };
          const units = metaJson?.data?.units ?? metaJson?.units ?? [];
          for (const u of units) {
            if (u?._id && u?.name) unitNameById.set(String(u._id), String(u.name));
          }
        }
      } catch {
        // Non-blocking fallback
      }
    }
  }
  const resolvedKitMap =
    kitCompositionByProductId ?? new Map<string, ProductKitItemRecord>();

  const companyName =
    quotation.company_name ||
    company?.trade_name ||
    company?.legal_name ||
    "";

  const resolvedPortalLabel = portalLabel || "Lead Manager";

  const companyAddress = formatCompanyAddress(company as any, quotation.company_regd_address);

  const companyPhone = quotation.company_phone || company?.phone || "";
  const companyEmail = quotation.company_email || company?.email || "";
  const companyGstin = quotation.company_gstin || company?.gstin || "";

  const contactLine = [
    companyPhone ? `Phone: ${companyPhone}` : "",
    companyEmail ? `Email: ${companyEmail}` : "",
    companyGstin ? `GSTIN: ${companyGstin}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  const customerName = quotation.customer_name
    ? quotation.customer_name.startsWith("M/s")
      ? quotation.customer_name
      : `M/s. ${quotation.customer_name}`
    : "";

  const customerAddress = quotation.address
    ? [
      quotation.address.address_line_1,
      ...[quotation.address.city, quotation.address.district, quotation.address.state].filter(
        (v, idx, arr) =>
          Boolean(v?.trim()) &&
          arr.findIndex((x) => (x || "").trim().toLowerCase() === (v || "").trim().toLowerCase()) === idx
      ),
      quotation.address.pincode,
    ]
      .filter(Boolean)
      .join(", ")
    : "";

  const refNumber = quotation.ref_no || quotation.quotation_no || "";
  const quotationDate = formatDate(quotation.quotation_date);

  const logoRaw = company?.logo_url || (quotation as any)?.company_logo || (quotation as any)?.logo_url || "";
  const logoUrl = logoRaw ? resolvePublicAssetUrl(logoRaw) : "";
  const logoData = await loadLogo(logoUrl);

  let currentY = M;

  // Helper: Draw Header & Brand
  const drawHeader = () => {
    const logoY = currentY;
    const maxLogoW = 44; // increased from 28mm (significantly larger logo)
    const maxLogoH = 18; // increased from 12mm (significantly larger logo)
    let logoW = maxLogoW;
    let logoH = maxLogoH;

    if (logoData && logoData.width && logoData.height) {
      const aspect = logoData.width / logoData.height;
      logoW = maxLogoW;
      logoH = logoW / aspect;
      if (logoH > maxLogoH) {
        logoH = maxLogoH;
        logoW = logoH * aspect;
      }
    }

    if (logoData) {
      try {
        pdf.addImage(logoData.dataUrl, logoData.format, M, logoY, logoW, logoH, undefined, "FAST");
      } catch {
        try {
          pdf.addImage(logoData.dataUrl, M, logoY, logoW, logoH);
        } catch {
          // Fallback gracefully
        }
      }
    }

    let hY = currentY + 3.5;

    // Center content safe area: Page is 210mm wide, M=10.
    // Safe text width prevents long company name from overlapping logo or right edge.
    const maxCenterTextW = 108;

    if (companyName) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(14.0);
      pdf.setTextColor(...NAVY);
      const companyLines = pdf.splitTextToSize(companyName.toUpperCase(), maxCenterTextW);
      companyLines.forEach((line: string) => {
        pdf.text(line, PAGE_W / 2, hY, { align: "center" });
        hY += 5.0;
      });
    }

    if (companyAddress) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.0);
      pdf.setTextColor(...TEXT);
      const fullAddressStr = `Regd. Off: ${companyAddress}`;
      const splitAddr = pdf.splitTextToSize(fullAddressStr, maxCenterTextW + 10);
      splitAddr.forEach((line: string) => {
        pdf.text(line, PAGE_W / 2, hY, { align: "center" });
        hY += 3.8;
      });
    }

    const contactParts = [
      companyPhone ? `Tel: ${companyPhone}` : "",
      companyEmail ? `Email: ${companyEmail}` : "",
      companyGstin ? `GSTIN: ${companyGstin}` : "",
    ].filter(Boolean);

    if (contactParts.length > 0) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.0);
      pdf.setTextColor(...MUTED);
      const contactStr = contactParts.join("  •  ");
      const splitContact = pdf.splitTextToSize(contactStr, maxCenterTextW + 10);
      splitContact.forEach((line: string) => {
        pdf.text(line, PAGE_W / 2, hY, { align: "center" });
        hY += 3.8;
      });
    }

    currentY = Math.max(hY + 2, logoY + logoH + 2, currentY + 16);
    pdf.setDrawColor(...NAVY);
    pdf.setLineWidth(0.5);
    pdf.line(M, currentY, PAGE_W - M, currentY);

    currentY += 4;
  };

  // Helper: Draw Quotation Title & Ref Bar
  const drawTitleBar = () => {
    const docTitle = "QUOTATION";
    const refLabel = "Ref. No. :";

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13.0);
    pdf.setTextColor(...NAVY);
    pdf.text(docTitle, M, currentY + 3);

    pdf.setFontSize(9.0);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(...TEXT);
    pdf.text(refLabel, PAGE_W - M - 30, currentY + 1, { align: "right" });
    pdf.setTextColor(...BLUE);
    pdf.text(refNumber, PAGE_W - M, currentY + 1, { align: "right" });

    if (quotationDate) {
      pdf.setTextColor(...TEXT);
      pdf.text("Date :", PAGE_W - M - 30, currentY + 4.5, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.text(quotationDate, PAGE_W - M, currentY + 4.5, { align: "right" });
    }

    currentY += 7;
    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.3);
    pdf.line(M, currentY, PAGE_W - M, currentY);
    currentY += 3;
  };

  // Helper: Draw Customer & Proposal Box
  const drawCustomerBox = () => {
    const boxX = M;
    const boxW = CONTENT_W;
    const col1W = 105;
    const col2W = boxW - col1W;

    const leftLines: Array<{ label?: string; val: string; bold?: boolean; color?: [number, number, number] }> = [];
    if (customerName) {
      leftLines.push({ val: customerName, bold: true, color: DARK });
    }
    if (customerAddress) {
      leftLines.push({ val: customerAddress, bold: false, color: TEXT });
    }
    if (quotation.customer_ref && quotation.show_customer_ref !== false) {
      leftLines.push({ label: "Cust. Ref. : ", val: quotation.customer_ref, bold: true, color: BLUE });
    }
    if (quotation.gstin && quotation.show_gstin !== false) {
      leftLines.push({ label: "GSTIN: ", val: quotation.gstin });
    }
    if (quotation.phone && quotation.show_phone !== false) {
      leftLines.push({ label: "Tel: ", val: quotation.phone });
    }
    if (quotation.cell && quotation.show_cell !== false) {
      leftLines.push({ label: "Cell: ", val: quotation.cell });
    }
    if (quotation.email && quotation.show_email !== false) {
      leftLines.push({ label: "E-mail: ", val: quotation.email });
    }

    const rightLines: Array<{ label: string; val: string; bold?: boolean; color?: [number, number, number] }> = [];
    if (quotation.kind_attn && quotation.show_kind_attn !== false) {
      rightLines.push({ label: "Kind Attn : ", val: quotation.kind_attn, bold: true });
    }
    if (quotation.subject) {
      rightLines.push({ label: "Sub. : ", val: quotation.subject, bold: true, color: NAVY });
    }

    let leftCalcH = 4;
    for (const line of leftLines) {
      pdf.setFont("helvetica", line.bold ? "bold" : "normal");
      pdf.setFontSize(line.bold ? 9.5 : 8.0);
      const fullText = line.label ? `${line.label}${line.val}` : line.val;
      const wrapped = pdf.splitTextToSize(fullText, col1W - 6);
      leftCalcH += wrapped.length * 3.7;
    }

    let rightCalcH = 4;
    for (const line of rightLines) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      const labelW = pdf.getTextWidth(line.label);
      pdf.setFont("helvetica", line.bold ? "bold" : "normal");
      const wrapped = pdf.splitTextToSize(line.val, col2W - labelW - 6);
      rightCalcH += wrapped.length * 4.0 + 1;
    }

    const boxH = Math.max(leftCalcH + 2, rightCalcH + 2, 20);

    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.3);
    pdf.rect(boxX, currentY, boxW, boxH, "FD");

    pdf.line(boxX + col1W, currentY, boxX + col1W, currentY + boxH);

    let y = currentY + 4;
    for (const line of leftLines) {
      pdf.setFont("helvetica", line.bold ? "bold" : "normal");
      pdf.setFontSize(line.bold ? 9.5 : 8.0);
      pdf.setTextColor(...(line.color || TEXT));
      const fullText = line.label ? `${line.label}${line.val}` : line.val;
      const wrapped = pdf.splitTextToSize(fullText, col1W - 6);
      pdf.text(wrapped, boxX + 3, y);
      y += wrapped.length * 3.7;
    }

    y = currentY + 4;
    for (const line of rightLines) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(...TEXT);
      pdf.text(line.label, boxX + col1W + 3, y);
      const labelW = pdf.getTextWidth(line.label);

      pdf.setFont("helvetica", line.bold ? "bold" : "normal");
      pdf.setTextColor(...(line.color || DARK));
      const wrapped = pdf.splitTextToSize(line.val, col2W - labelW - 6);
      pdf.text(wrapped, boxX + col1W + 3 + labelW, y);
      y += wrapped.length * 4.0 + 1;
    }

    currentY += boxH + 4;
  };

  drawHeader();
  drawTitleBar();
  drawCustomerBox();

  const cols = [
    { key: "sr", label: "Sr.", w: 8, align: "center" as const },
    { key: "desc", label: "Description of Goods", w: 54, align: "left" as const },
    { key: "hsn", label: "HSN/SAC", w: 16, align: "center" as const },
    { key: "qty", label: "QTY", w: 14, align: "center" as const },
    { key: "rate", label: "Rate (Rs.)", w: 20, align: "right" as const },
    { key: "sub", label: "Sub Total", w: 22, align: "right" as const },
    { key: "gstRate", label: "GST %", w: 14, align: "center" as const },
    { key: "gstAmt", label: "GST Amt", w: 18, align: "right" as const },
    { key: "total", label: "Total (Rs.)", w: 24, align: "right" as const },
  ];

  const checkPageBreak = (neededH: number, isTable = false) => {
    if (currentY + neededH > PAGE_H - M - 12) {
      pdf.addPage();
      currentY = M;
      drawHeader();
      if (isTable) {
        drawTableHeaders();
      }
    }
  };

  const drawTableHeaders = () => {
    pdf.setFillColor(...NAVY);
    pdf.rect(M, currentY, CONTENT_W, 6.8, "F");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.0);
    pdf.setTextColor(255, 255, 255);

    let x = M;
    for (const c of cols) {
      const textX = c.align === "center" ? x + c.w / 2 : c.align === "right" ? x + c.w - 1.5 : x + 1.5;
      pdf.text(c.label, textX, currentY + 4.6, { align: c.align });
      x += c.w;
    }
    currentY += 6.8;
  };

  const drawRichTextMessage = (html: string) => {
    const blocks = parseHtmlToBlocks(html);
    if (blocks.length === 0) return;

    for (let bIdx = 0; bIdx < blocks.length; bIdx += 1) {
      const block = blocks[bIdx];

      if (block.type === "empty-line") {
        checkPageBreak(3.5, false);
        currentY += 3.5;
        continue;
      }

      if (block.type === "divider") {
        checkPageBreak(3.5, false);
        pdf.setDrawColor(203, 213, 225);
        pdf.setLineWidth(0.2);
        pdf.line(M + 1, currentY, M + CONTENT_W - 2, currentY);
        currentY += 3.5;
        continue;
      }

      if (block.type === "table" && block.rows && block.rows.length > 0) {
        const rows = block.rows;
        let maxCols = 1;
        for (const r of rows) {
          if (r.cells.length > maxCols) maxCols = r.cells.length;
        }
        if (maxCols === 0) continue;

        const tableX = M + 1;
        const tableW = CONTENT_W - 2;

        // Smart column width calculation based on content
        const colMaxLens = new Array(maxCols).fill(1);
        for (const r of rows) {
          for (let i = 0; i < maxCols; i++) {
            const cell = r.cells[i];
            if (cell && cell.text) {
              const len = cell.text.trim().length;
              if (len > colMaxLens[i]) colMaxLens[i] = len;
            }
          }
        }
        const totalLen = colMaxLens.reduce((a, b) => a + b, 0);
        const minColW = Math.min(18, tableW / maxCols);
        const variableW = Math.max(0, tableW - minColW * maxCols);
        let colWidths = colMaxLens.map((len) => {
          const weight = totalLen > 0 ? len / totalLen : 1 / maxCols;
          return minColW + variableW * weight;
        });
        const currentSum = colWidths.reduce((a, b) => a + b, 0);
        if (currentSum > 0) {
          colWidths = colWidths.map((w) => (w / currentSum) * tableW);
        }

        for (const row of rows) {
          const cellData = row.cells.map((cell, cIdx) => {
            const isHeader = cell.isHeader;
            const fontSize = isHeader ? 8.0 : 7.2;
            const isBold = isHeader || cell.runs.some((r) => r.bold);
            pdf.setFont("helvetica", isBold ? "bold" : "normal");
            pdf.setFontSize(fontSize);

            const thisColW = colWidths[cIdx] || (tableW / maxCols);
            const splitLines: string[] = pdf.splitTextToSize(cell.text || "", Math.max(thisColW - 3, 8));
            return {
              cell,
              isHeader,
              isBold,
              fontSize,
              splitLines: splitLines.length > 0 ? splitLines : [""],
            };
          });

          let maxLines = 1;
          for (const cd of cellData) {
            if (cd.splitLines.length > maxLines) {
              maxLines = cd.splitLines.length;
            }
          }
          const lineStep = 3.6;
          const rowH = Math.max(6.0, maxLines * lineStep + 2.0);

          checkPageBreak(rowH + 1, false);

          let curCellX = tableX;
          for (let cIdx = 0; cIdx < maxCols; cIdx++) {
            const thisColW = colWidths[cIdx] || (tableW / maxCols);
            const cd = cellData[cIdx];
            const isHeader = cd ? cd.isHeader : false;

            pdf.setDrawColor(203, 213, 225);
            pdf.setLineWidth(0.18);
            if (isHeader) {
              pdf.setFillColor(241, 245, 249);
              pdf.rect(curCellX, currentY, thisColW, rowH, "FD");
            } else {
              pdf.setFillColor(255, 255, 255);
              pdf.rect(curCellX, currentY, thisColW, rowH, "FD");
            }

            if (cd) {
              pdf.setFont("helvetica", cd.isBold ? "bold" : "normal");
              pdf.setFontSize(cd.fontSize);
              pdf.setTextColor(...(isHeader ? NAVY : TEXT));

              for (let l = 0; l < cd.splitLines.length; l++) {
                const lineText = cd.splitLines[l];
                if (!lineText) continue;
                const lineY = currentY + 3.4 + l * lineStep;

                if (cd.cell.align === "center") {
                  pdf.text(lineText, curCellX + thisColW / 2, lineY, { align: "center" });
                } else if (cd.cell.align === "right") {
                  pdf.text(lineText, curCellX + thisColW - 1.5, lineY, { align: "right" });
                } else {
                  pdf.text(lineText, curCellX + 1.5, lineY);
                }
              }
            }

            curCellX += thisColW;
          }

          currentY += rowH;
        }

        currentY += 2.5;
        continue;
      }

      const isH1 = block.headingLevel === 1;
      const isH2 = block.headingLevel === 2;
      const isH3 = block.headingLevel === 3;
      const baseFontSize = isH1 ? 11.5 : isH2 ? 10.0 : isH3 ? 9.0 : 8.0;
      const stepLineHeight = isH1 ? 5.5 : isH2 ? 5.0 : isH3 ? 4.5 : 3.8;

      const tokens: TextRun[] = [];
      for (const run of block.runs) {
        if (run.text.includes("\n")) {
          const parts = run.text.split("\n");
          for (let p = 0; p < parts.length; p++) {
            if (p > 0) tokens.push({ ...run, text: "\n" });
            if (parts[p]) {
              const words = parts[p].match(/\S+|\s+/g) || [parts[p]];
              for (const w of words) tokens.push({ ...run, text: w });
            }
          }
        } else {
          const words = run.text.match(/\S+|\s+/g) || [run.text];
          for (const w of words) tokens.push({ ...run, text: w });
        }
      }

      if (tokens.length === 0) continue;

      let bulletWidth = 0;
      if (block.type === "list-item" && block.bullet) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(baseFontSize);
        bulletWidth = pdf.getTextWidth(block.bullet);
      }

      const indentLeft = block.type === "list-item" ? bulletWidth + 2 : 0;
      const maxLineWidth = CONTENT_W - 2 - indentLeft;

      const linesOfTokens: TextRun[][] = [];
      let currentLine: TextRun[] = [];
      let currentLineWidth = 0;

      for (const token of tokens) {
        if (token.text === "\n") {
          linesOfTokens.push(currentLine);
          currentLine = [];
          currentLineWidth = 0;
          continue;
        }

        // Avoid leading whitespace indent on line start
        if (currentLine.length === 0 && !token.text.trim()) {
          continue;
        }

        const isBold = isH1 || isH2 || isH3 || token.bold;
        pdf.setFont("helvetica", isBold && token.italic ? "bolditalic" : isBold ? "bold" : token.italic ? "italic" : "normal");
        pdf.setFontSize(baseFontSize);
        const tw = pdf.getTextWidth(token.text);

        if (currentLineWidth + tw > maxLineWidth && currentLine.length > 0) {
          linesOfTokens.push(currentLine);
          currentLine = token.text.trim() ? [token] : [];
          currentLineWidth = token.text.trim() ? tw : 0;
        } else {
          currentLine.push(token);
          currentLineWidth += tw;
        }
      }
      if (currentLine.length > 0) {
        linesOfTokens.push(currentLine);
      }

      for (let lIdx = 0; lIdx < linesOfTokens.length; lIdx += 1) {
        const line = linesOfTokens[lIdx];
        checkPageBreak(stepLineHeight + 1, false);

        if (line.length === 0) {
          currentY += stepLineHeight;
          continue;
        }

        let x = M + 1;

        if (block.type === "list-item" && block.bullet) {
          if (lIdx === 0) {
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(baseFontSize);
            pdf.setTextColor(...NAVY);
            pdf.text(block.bullet, x, currentY);
          }
          x += bulletWidth + 2;
        }

        for (const token of line) {
          const isBold = isH1 || isH2 || isH3 || token.bold;
          pdf.setFont("helvetica", isBold && token.italic ? "bolditalic" : isBold ? "bold" : token.italic ? "italic" : "normal");
          pdf.setFontSize(baseFontSize);
          pdf.setTextColor(...(token.color || (isH1 || isH2 ? NAVY : TEXT)));
          pdf.text(token.text, x, currentY);

          const tw = pdf.getTextWidth(token.text);
          if (token.underline) {
            pdf.setDrawColor(...(token.color || TEXT));
            pdf.setLineWidth(0.15);
            pdf.line(x, currentY + 0.3, x + tw, currentY + 0.3);
          }

          if (token.strikethrough) {
            pdf.setDrawColor(...(token.color || TEXT));
            pdf.setLineWidth(0.15);
            pdf.line(x, currentY - 0.8, x + tw, currentY - 0.8);
          }

          x += tw;
        }

        currentY += stepLineHeight;
      }

      currentY += isH1 ? 2.2 : isH2 ? 1.8 : 1.2;
    }
    currentY += 1.5;
  };

  const rawMsg = quotation.message || (quotation as any).quotation_message;
  if (isNonEmptyRichText(rawMsg)) {
    drawRichTextMessage(rawMsg!);
  }

  drawTableHeaders();

  const items = quotation.items || [];
  let rowIndex = 0;

  for (const it of items) {
    rowIndex += 1;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    const titleLines = pdf.splitTextToSize(it.product_name || "Item", 51);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    const cleanDesc = it.description
      ? it.description
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>/gi, "\n")
        .replace(/<\/li>/gi, "\n")
        .replace(/<li[^>]*>/gi, "• ")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/gi, " ")
        .trim()
      : "";
    const descLines = cleanDesc ? pdf.splitTextToSize(cleanDesc, 51) : [];
    if (quotation.show_mrp && (it.mrp || 0) > 0) {
      descLines.unshift(`MRP: Rs. ${formatCurrency(it.mrp || 0)}`);
    }
    if (it.discount_percent && it.discount_percent > 0) {
      descLines.unshift(`Disc: ${it.discount_percent}% (-Rs. ${formatCurrency(it.discount_amount || 0)})`);
    }
    const prodId = idFromRef((it as { product?: unknown }).product);
    const kitBuckets = prodId
      ? previewKitBuckets(
          prodId,
          Math.abs(Number(it.quantity) || 0),
          0,
          resolvedKitMap,
          unitNameById,
        )
      : [];
    if (kitBuckets.length > 0) {
      descLines.push("Included Kit Items:");
    }

    const isItemGstUnticked = quotation.gst_enabled === false || it.gst_enabled === false;
    const itemGstCustomText = isItemGstUnticked
      ? String((it as any).gst_text || "").trim() ||
        (quotation.gst_enabled === false ? String((quotation as any).gst_text || "").trim() : "")
      : "";
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    const gstTextLines = itemGstCustomText
      ? pdf.splitTextToSize(itemGstCustomText, cols[6].w + cols[7].w - 3)
      : [];

    const totalTextLines = Math.max(titleLines.length + descLines.length, gstTextLines.length);
    const rHeight = Math.max(totalTextLines * 3.6 + 3.5, 7.5);

    checkPageBreak(rHeight, true);

    if (rowIndex % 2 === 0) {
      pdf.setFillColor(...LIGHT_BG);
      pdf.rect(M, currentY, CONTENT_W, rHeight, "F");
    }

    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.2);
    pdf.rect(M, currentY, CONTENT_W, rHeight, "S");

    let x = M;
    for (let cIdx = 0; cIdx < cols.length; cIdx += 1) {
      const c = cols[cIdx];
      // Merge GST % and GST Amt columns cleanly when custom unticked GST text (e.g. "Tax Included") is displayed
      if (!(cIdx === 6 && isItemGstUnticked && itemGstCustomText)) {
        pdf.line(x + c.w, currentY, x + c.w, currentY + rHeight);
      }
      x += c.w;
    }

    x = M;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.0);
    pdf.setTextColor(...MUTED);
    pdf.text(String(rowIndex), x + cols[0].w / 2, currentY + 4.5, { align: "center" });
    x += cols[0].w;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...DARK);
    let descY = currentY + 4.0;
    for (const tl of titleLines) {
      pdf.text(tl, x + 1.5, descY);
      descY += 3.5;
    }
    if (descLines.length > 0) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...MUTED);
      for (const dl of descLines) {
        pdf.text(dl, x + 1.5, descY);
        descY += 3.0;
      }
    }
    x += cols[1].w;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.0);
    pdf.setTextColor(...TEXT);
    pdf.text(it.hsn_code || "—", x + cols[2].w / 2, currentY + 4.5, { align: "center" });
    x += cols[2].w;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.0);
    pdf.text(`${it.quantity} ${it.unit || ""}`.trim(), x + cols[3].w / 2, currentY + 4.5, { align: "center" });
    x += cols[3].w;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.0);
    pdf.text(formatCurrency(it.rate), x + cols[4].w - 1.5, currentY + 4.5, { align: "right" });
    x += cols[4].w;

    pdf.text(formatCurrency(it.taxable_amount), x + cols[5].w - 1.5, currentY + 4.5, { align: "right" });
    x += cols[5].w;

    if (isItemGstUnticked && itemGstCustomText) {
      const combinedW = cols[6].w + cols[7].w;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...MUTED);
      const startGstY = currentY + Math.max(4.5, (rHeight - (gstTextLines.length - 1) * 3.2) / 2 + 1.0);
      gstTextLines.forEach((lineStr: string, lIdx: number) => {
        pdf.text(lineStr, x + combinedW / 2, startGstY + lIdx * 3.2, { align: "center" });
      });
      x += combinedW;
    } else {
      const isItemGstOff = isItemGstUnticked || !it.gst_rate;
      const gstRateText = isItemGstOff ? "" : `${it.gst_rate}%`;
      pdf.text(gstRateText, x + cols[6].w / 2, currentY + 4.5, { align: "center" });
      x += cols[6].w;

      const gstAmtVal = isItemGstOff ? 0 : Number(it.total_gst_amount || 0);
      const gstAmtText = isItemGstOff || !gstAmtVal ? "" : formatCurrency(gstAmtVal);
      pdf.text(gstAmtText, x + cols[7].w - 1.5, currentY + 4.5, { align: "right" });
      x += cols[7].w;
    }

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.0);
    pdf.setTextColor(...DARK);
    pdf.text(formatCurrency(it.line_total), x + cols[8].w - 1.5, currentY + 4.5, { align: "right" });

    currentY += rHeight;

    for (const b of kitBuckets) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      const kitLabel = `• ${b.name}${b.sku ? ` (${b.sku})` : ""}`;
      const kitLines = pdf.splitTextToSize(kitLabel, cols[1].w - 4);
      const kitRowH = Math.max(kitLines.length * 3.0 + 3.0, 6.0);

      checkPageBreak(kitRowH, true);

      pdf.setFillColor(...LIGHT_BG);
      pdf.rect(M, currentY, CONTENT_W, kitRowH, "F");

      pdf.setDrawColor(...LINE);
      pdf.setLineWidth(0.2);
      pdf.rect(M, currentY, CONTENT_W, kitRowH, "S");

      let kx = M;
      for (let cIdx = 0; cIdx < cols.length; cIdx += 1) {
        const c = cols[cIdx];
        pdf.line(kx + c.w, currentY, kx + c.w, currentY + kitRowH);
        kx += c.w;
      }

      kx = M + cols[0].w;

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...TEXT);
      let kitDescY = currentY + 3.8;
      for (const kl of kitLines) {
        pdf.text(kl, kx + 2.5, kitDescY);
        kitDescY += 3.0;
      }
      kx += cols[1].w;

      pdf.text(b.hsn_code || "—", kx + cols[2].w / 2, currentY + 3.8, { align: "center" });
      kx += cols[2].w;

      pdf.setFont("helvetica", "bold");
      pdf.text(`${b.quantity}${b.unit ? ` ${b.unit}` : ""}`, kx + cols[3].w / 2, currentY + 3.8, { align: "center" });
      kx += cols[3].w;

      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(...MUTED);
      pdf.text("—", kx + cols[4].w - 1.5, currentY + 3.8, { align: "right" });
      kx += cols[4].w;

      pdf.text("—", kx + cols[5].w - 1.5, currentY + 3.8, { align: "right" });
      kx += cols[5].w;

      pdf.text("—", kx + cols[6].w / 2, currentY + 3.8, { align: "center" });
      kx += cols[6].w;

      pdf.text("—", kx + cols[7].w - 1.5, currentY + 3.8, { align: "right" });
      kx += cols[7].w;

      pdf.text("—", kx + cols[8].w - 1.5, currentY + 3.8, { align: "right" });

      currentY += kitRowH;
    }
  }

  const hasDiscount = Boolean(quotation.total_discount && quotation.total_discount > 0);
  const hasRoundOff = quotation.round_off !== undefined && quotation.round_off !== 0;
  const standardRowCount = (hasDiscount ? 3 : 1) + 1 + (hasRoundOff ? 1 : 0);
  const summaryH = standardRowCount * 5.5 + 7.5;
  checkPageBreak(summaryH + 4, false);

  const leftW = 112;
  const rightW = CONTENT_W - leftW;

  pdf.setDrawColor(...LINE);
  pdf.setLineWidth(0.3);
  pdf.rect(M, currentY, CONTENT_W, summaryH, "S");
  pdf.line(M + leftW, currentY, M + leftW, currentY + summaryH);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(...MUTED);
  pdf.text("AMOUNT CHARGEABLE (IN WORDS):", M + 3, currentY + 4.5);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.setTextColor(...NAVY);
  const words = (quotation.amount_in_words && quotation.amount_in_words.trim()) || numberToIndianWords(quotation.grand_total) || "Zero Rupees Only";
  const wrappedWords = pdf.splitTextToSize(words, leftW - 6);
  pdf.text(wrappedWords, M + 3, currentY + 9.0);

  let rightY = currentY;
  const renderSummaryRow = (label: string, val: string, isGrand = false) => {
    if (isGrand) {
      pdf.setFillColor(...ACCENT_BG);
      pdf.rect(M + leftW, rightY, rightW, 7.5, "F");
      pdf.setDrawColor(...LINE);
      pdf.line(M + leftW, rightY, M + CONTENT_W, rightY);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10.0);
      pdf.setTextColor(...NAVY);
      pdf.text(label, M + leftW + 3, rightY + 5.0);
      pdf.text(val, PAGE_W - M - 2, rightY + 5.0, { align: "right" });
      rightY += 7.5;
    } else {
      pdf.setDrawColor(...LINE);
      pdf.line(M + leftW, rightY + 5.5, M + CONTENT_W, rightY + 5.5);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(...TEXT);
      pdf.text(label, M + leftW + 3, rightY + 4.0);
      pdf.setFont("helvetica", "bold");
      pdf.text(val, PAGE_W - M - 2, rightY + 4.0, { align: "right" });
      rightY += 5.5;
    }
  };

  if (hasDiscount) {
    renderSummaryRow("Gross Total:", `Rs. ${formatCurrency((quotation.subtotal || 0) + (quotation.total_discount || 0))}`);
    renderSummaryRow("Total Discount:", `-Rs. ${formatCurrency(quotation.total_discount)}`);
    renderSummaryRow("Sub Total (Taxable):", `Rs. ${formatCurrency(quotation.subtotal)}`);
  } else {
    renderSummaryRow("Sub Total (Taxable):", `Rs. ${formatCurrency(quotation.subtotal)}`);
  }
  renderSummaryRow(
    "Total GST:",
    quotation.gst_enabled === false
      ? String((quotation as any).gst_text || "").trim()
      : !quotation.total_gst
        ? ""
        : `Rs. ${formatCurrency(quotation.total_gst)}`
  );
  if (hasRoundOff) {
    renderSummaryRow("Round Off:", `Rs. ${formatCurrency(quotation.round_off)}`);
  }
  renderSummaryRow("Grand Total (INR):", `Rs. ${formatCurrency(quotation.grand_total)}`, true);

  currentY += summaryH + 4;

  const terms = quotation.terms_and_conditions || [];
  if (terms.length > 0) {
    checkPageBreak(12, false);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.0);
    pdf.setTextColor(...NAVY);
    pdf.text("GENERAL TERMS & CONDITIONS", M, currentY + 3);

    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.3);
    pdf.line(M, currentY + 4.5, PAGE_W - M, currentY + 4.5);
    currentY += 6.5;

    for (let i = 0; i < terms.length; i += 1) {
      const rawTerm = terms[i];
      if (!rawTerm || !rawTerm.trim()) continue;

      const blocks = parseHtmlToBlocks(rawTerm);
      if (blocks.length === 0) continue;

      const termNumStr = `${i + 1}) `;

      for (let bIdx = 0; bIdx < blocks.length; bIdx += 1) {
        const block = blocks[bIdx];
        const isFirstBlockInTerm = bIdx === 0;

        const tokens: TextRun[] = [];
        for (const run of block.runs) {
          if (run.text.includes("\n")) {
            const parts = run.text.split("\n");
            for (let p = 0; p < parts.length; p++) {
              if (p > 0) tokens.push({ ...run, text: "\n" });
              if (parts[p]) {
                const words = parts[p].match(/\S+|\s+/g) || [parts[p]];
                for (const w of words) tokens.push({ ...run, text: w });
              }
            }
          } else {
            const words = run.text.match(/\S+|\s+/g) || [run.text];
            for (const w of words) tokens.push({ ...run, text: w });
          }
        }

        if (tokens.length === 0) continue;

        let prefixWidth = 0;
        if (isFirstBlockInTerm) {
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(8.0);
          prefixWidth = pdf.getTextWidth(termNumStr);
        }

        let bulletWidth = 0;
        if (block.type === "list-item" && block.bullet) {
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(8.0);
          bulletWidth = pdf.getTextWidth(block.bullet);
        }

        const indentLeft = (isFirstBlockInTerm ? prefixWidth : 0) + (block.type === "list-item" ? bulletWidth + 2 : 0);
        const maxLineWidth = CONTENT_W - 2 - indentLeft;

        const linesOfTokens: TextRun[][] = [];
        let currentLine: TextRun[] = [];
        let currentLineWidth = 0;

        for (const token of tokens) {
          if (token.text === "\n") {
            if (currentLine.length > 0) linesOfTokens.push(currentLine);
            currentLine = [];
            currentLineWidth = 0;
            continue;
          }

          if (currentLine.length === 0 && !token.text.trim()) {
            continue;
          }

          pdf.setFont("helvetica", token.bold && token.italic ? "bolditalic" : token.bold ? "bold" : token.italic ? "italic" : "normal");
          pdf.setFontSize(7.8);
          const tw = pdf.getTextWidth(token.text);

          if (currentLineWidth + tw > maxLineWidth && currentLine.length > 0) {
            linesOfTokens.push(currentLine);
            currentLine = token.text.trim() ? [token] : [];
            currentLineWidth = token.text.trim() ? tw : 0;
          } else {
            currentLine.push(token);
            currentLineWidth += tw;
          }
        }
        if (currentLine.length > 0) {
          linesOfTokens.push(currentLine);
        }

        for (let lIdx = 0; lIdx < linesOfTokens.length; lIdx += 1) {
          checkPageBreak(3.8, false);

          const line = linesOfTokens[lIdx];
          let x = M + 1;

          if (isFirstBlockInTerm && lIdx === 0) {
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(8.0);
            pdf.setTextColor(...NAVY);
            pdf.text(termNumStr, x, currentY);
            x += prefixWidth;
          } else if (isFirstBlockInTerm) {
            x += prefixWidth;
          }

          if (block.type === "list-item" && block.bullet) {
            if (lIdx === 0) {
              pdf.setFont("helvetica", "bold");
              pdf.setFontSize(8.0);
              pdf.setTextColor(...NAVY);
              pdf.text(block.bullet, x, currentY);
            }
            x += bulletWidth + 2;
          }

          for (const token of line) {
            pdf.setFont("helvetica", token.bold && token.italic ? "bolditalic" : token.bold ? "bold" : token.italic ? "italic" : "normal");
            pdf.setFontSize(7.8);
            pdf.setTextColor(...(token.color || TEXT));
            pdf.text(token.text, x, currentY);

            const tw = pdf.getTextWidth(token.text);
            if (token.underline) {
              pdf.setDrawColor(...(token.color || TEXT));
              pdf.setLineWidth(0.15);
              pdf.line(x, currentY + 0.3, x + tw, currentY + 0.3);
            }

            x += tw;
          }

          currentY += 3.6;
        }
      }
      currentY += 1.5;
    }
    currentY += 3;
    currentY += 3;
  }

  // COMPANY BANK DETAILS
  const bankName = quotation.bank_name || (company?.bank_name as string) || "";
  const accountNumber = quotation.account_number || (company?.account_number as string) || "";
  const ifscCode = quotation.ifsc_code || (company?.ifsc_code as string) || "";
  const accountName = quotation.account_name || (company?.account_name as string) || companyName || "";
  const branchName = quotation.branch_name || (company?.branch_name as string) || "";
  const accountType = quotation.account_type || (company?.account_type as string) || "";

  if (bankName || accountNumber || ifscCode) {
    checkPageBreak(18, false);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(...NAVY);
    pdf.text("COMPANY BANK DETAILS", M, currentY + 3);

    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.3);
    pdf.line(M, currentY + 4.5, PAGE_W - M, currentY + 4.5);
    currentY += 6.5;

    pdf.setFillColor(...LIGHT_BG);
    pdf.rect(M, currentY, CONTENT_W, 10, "F");
    pdf.setDrawColor(...LINE);
    pdf.rect(M, currentY, CONTENT_W, 10, "S");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.0);
    pdf.setTextColor(...TEXT);

    const bankItems = [
      bankName ? `Bank Name: ${bankName}` : "",
      accountName ? `A/c Name: ${accountName}` : "",
      accountNumber ? `A/c No: ${accountNumber}` : "",
      ifscCode ? `IFSC: ${ifscCode}` : "",
      branchName ? `Branch: ${branchName}` : "",
      accountType ? `Type: ${accountType}` : "",
    ].filter(Boolean);

    const bankStr = bankItems.join("  |  ");
    const wrappedBank = pdf.splitTextToSize(bankStr, CONTENT_W - 4);
    pdf.text(wrappedBank, M + 2, currentY + 4);

    currentY += 14;
  }

  checkPageBreak(24, false);
  pdf.setDrawColor(...LINE);
  pdf.setLineWidth(0.4);
  pdf.setLineDashPattern([2, 2], 0);
  pdf.line(M, currentY, PAGE_W - M, currentY);
  pdf.setLineDashPattern([], 0);

  currentY += 4;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...NAVY);
  pdf.text("Thanks and Regards,", M, currentY + 2);
  pdf.setTextColor(...DARK);
  pdf.text(`For ${companyName}`, M, currentY + 5.5);

  const sigName = quotation.signatory_name || "Authorized Signatory";
  const sigDesig = quotation.signatory_designation || "";
  const sigContacts = [quotation.signatory_phone || companyPhone, quotation.signatory_email || companyEmail]
    .filter(Boolean)
    .join(" | ");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.0);
  pdf.text(sigName, M, currentY + 16);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.8);
  pdf.setTextColor(...MUTED);
  if (sigDesig) {
    pdf.text(sigDesig, M, currentY + 19);
  }
  if (sigContacts) {
    pdf.text(sigContacts, M, currentY + 22);
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...NAVY);
  pdf.text("Order Acceptance", PAGE_W - M, currentY + 2, { align: "right" });

  if (customerName) {
    pdf.setTextColor(...DARK);
    pdf.setFontSize(9.0);
    pdf.text(customerName, PAGE_W - M, currentY + 5.5, { align: "right" });
  }

  pdf.setDrawColor(...MUTED);
  pdf.setLineWidth(0.3);
  pdf.line(PAGE_W - M - 55, currentY + 16, PAGE_W - M, currentY + 16);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.8);
  pdf.setTextColor(...MUTED);
  pdf.text("( Authorized Signatory / Company Seal )", PAGE_W - M, currentY + 19.5, { align: "right" });

  const totalPages = pdf.getNumberOfPages();
  const now = new Date();
  const timestampStr = `${now.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })} ${now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })}`;
  const userLabel = downloadedBy && downloadedBy.trim() ? downloadedBy.trim() : "User";
  const auditRight = `Generated By: ${userLabel} • ${timestampStr}`;

  for (let p = 1; p <= totalPages; p += 1) {
    pdf.setPage(p);

    // Top continuation indicator on later pages (only if multi-page)
    if (totalPages > 1 && p > 1) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.0);
      pdf.setTextColor(...NAVY);
      pdf.text(`Ref: ${refNumber}  (Page ${p} of ${totalPages})`, PAGE_W - M, M - 1.5, { align: "right" });
    }

    // System-generated notice above footer line
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(6.8);
    pdf.setTextColor(...MUTED);
    pdf.text("* This is a system-generated quotation; physical signature is not required. *", PAGE_W / 2, PAGE_H - M - 4.5, { align: "center" });

    // Footer border line
    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.2);
    pdf.line(M, PAGE_H - M - 3, PAGE_W - M, PAGE_H - M - 3);

    // Left: Ref & Portal
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.2);
    pdf.setTextColor(...MUTED);
    pdf.text(`Ref: ${refNumber} • Generated via ${resolvedPortalLabel}`, M, PAGE_H - M);

    // Center: Page count (Only printed if totalPages > 1)
    if (totalPages > 1) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(...DARK);
      pdf.text(`Page ${p} of ${totalPages}`, PAGE_W / 2, PAGE_H - M, { align: "center" });
    }

    // Right: Generated By with Timestamp
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.2);
    pdf.setTextColor(...MUTED);
    pdf.text(auditRight, PAGE_W - M, PAGE_H - M, { align: "right" });
  }

  const attachedCatalogs = (quotation.catalogs || []).filter(Boolean);
  if (attachedCatalogs.length === 0) {
    return pdf;
  }

  // Merge attached catalog PDF documents & images directly into the quotation PDF
  try {
    const { PDFDocument } = await import("pdf-lib");
    const quotationArrayBuffer = pdf.output("arraybuffer");
    const mergedDoc = await PDFDocument.load(quotationArrayBuffer);

    for (const catalogItem of attachedCatalogs) {
      const cat = typeof catalogItem === "object" ? (catalogItem as any) : null;
      if (!cat) continue;

      // Try multiple source URLs: backend fresh file endpoint, download_url, or url
      const targetUrls: string[] = [];
      if (cat._id) {
        targetUrls.push(`${LEAD_MANAGER_SERVICE_URL}/api/catalogs/${cat._id}/file`);
        targetUrls.push(`/api/catalogs/${cat._id}/file`);
      }
      if (cat.download_url) {
        targetUrls.push(cat.download_url);
      }
      if (cat.url) {
        targetUrls.push(cat.url);
      }

      let fileBuffer: ArrayBuffer | null = null;
      for (const u of targetUrls) {
        try {
          const res = await fetch(u);
          if (res.ok) {
            fileBuffer = await res.arrayBuffer();
            if (fileBuffer && fileBuffer.byteLength > 0) {
              break;
            }
          }
        } catch {
          // try next URL
        }
      }

      if (!fileBuffer) {
        console.warn(`[buildQuotationPdf] Unable to fetch file bytes for catalog: ${cat.title || cat._id}`);
        continue;
      }

      const isPdf =
        cat.mime_type?.includes("pdf") ||
        cat.filename?.toLowerCase().endsWith(".pdf") ||
        cat.original_name?.toLowerCase().endsWith(".pdf");

      if (isPdf) {
        try {
          const catalogPdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
          const pages = await mergedDoc.copyPages(catalogPdf, catalogPdf.getPageIndices());
          for (const page of pages) {
            mergedDoc.addPage(page);
          }
        } catch (pdfErr) {
          console.warn(`[buildQuotationPdf] Failed to parse and append PDF catalog ${cat.title}:`, pdfErr);
        }
      } else {
        // Image document
        try {
          let embeddedImg;
          const isPng = cat.mime_type?.includes("png") || cat.filename?.toLowerCase().endsWith(".png");
          if (isPng) {
            embeddedImg = await mergedDoc.embedPng(fileBuffer);
          } else {
            embeddedImg = await mergedDoc.embedJpg(fileBuffer);
          }
          // A4 dimensions in points: 595.28 x 841.89
          const page = mergedDoc.addPage([595.28, 841.89]);
          const { width, height } = embeddedImg.scaleToFit(555, 800);
          page.drawImage(embeddedImg, {
            x: (595.28 - width) / 2,
            y: (841.89 - height) / 2,
            width,
            height,
          });
        } catch (imgErr) {
          console.warn(`[buildQuotationPdf] Failed to embed image catalog ${cat.title}:`, imgErr);
        }
      }
    }

    const mergedBytes = await mergedDoc.save();
    const mergedBlob = new Blob([mergedBytes as unknown as BlobPart], { type: "application/pdf" });

    function uint8ArrayToBase64(bytes: Uint8Array): string {
      let binary = "";
      const len = bytes.byteLength;
      const chunkSize = 8192;
      for (let i = 0; i < len; i += chunkSize) {
        const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
        binary += String.fromCharCode.apply(null, Array.from(chunk));
      }
      return btoa(binary);
    }

    const proxyPdf = new Proxy(pdf, {
      get(target, prop, receiver) {
        if (prop === "save") {
          return (filename: string = "Quotation.pdf") => {
            const blobUrl = URL.createObjectURL(mergedBlob);
            const a = document.createElement("a");
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
              if (document.body.contains(a)) document.body.removeChild(a);
              URL.revokeObjectURL(blobUrl);
            }, 2000);
            return target;
          };
        }
        if (prop === "output") {
          return (type?: string, options?: any) => {
            if (type === "datauristring" || type === "dataurlstring") {
              const base64 = uint8ArrayToBase64(mergedBytes);
              return `data:application/pdf;base64,${base64}`;
            }
            if (type === "blob") {
              return mergedBlob;
            }
            if (type === "arraybuffer") {
              return mergedBytes.buffer;
            }
            return target.output(type as any, options);
          };
        }
        if (prop === "getNumberOfPages") {
          return () => mergedDoc.getPageCount();
        }
        return Reflect.get(target, prop, receiver);
      },
    });

    return proxyPdf as JsPDF;
  } catch (mergeError) {
    console.error("[buildQuotationPdf] Failed to merge catalog PDFs, returning quotation-only PDF:", mergeError);
    return pdf;
  }
}
