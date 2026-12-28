/**
 * @fileoverview Vector PDF generators (Plan Details & Day-End Report) with company letterhead for Web.
 */
import {
  cleanPdfText,
  formatCurrencyForPdf,
} from "@/components/workPlanner/shared/exportPdfReport";
import {
  companyInfoToLetterhead,
  DEFAULT_COMPANY_LETTERHEAD,
  type PdfCompanyLetterhead,
} from "@/components/workPlanner/shared/pdfCompanyLetterhead";
import { publicWorkPlannerApiOrigin } from "@/lib/env";
import type { WorkPlanRecord } from "@/types/workPlanner";

async function loadLogoDataUrl(
  url?: string
): Promise<{ dataUrl: string; format: "PNG" | "JPEG" | "WEBP" } | null> {
  if (!url) return null;
  if (url.startsWith("data:image/png")) return { dataUrl: url, format: "PNG" };
  if (url.startsWith("data:image/jpeg") || url.startsWith("data:image/jpg"))
    return { dataUrl: url, format: "JPEG" };
  if (url.startsWith("data:image/webp")) return { dataUrl: url, format: "WEBP" };

  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
    if (!dataUrl) return null;
    const format =
      blob.type.includes("jpeg") || blob.type.includes("jpg")
        ? "JPEG"
        : blob.type.includes("webp")
        ? "WEBP"
        : "PNG";
    return { dataUrl, format };
  } catch {
    return null;
  }
}

async function resolveActiveLetterhead(
  letterhead?: PdfCompanyLetterhead
): Promise<PdfCompanyLetterhead> {
  let active: PdfCompanyLetterhead = {
    ...DEFAULT_COMPANY_LETTERHEAD,
    ...(letterhead || {}),
  };
  if (!active.logoUrl) {
    try {
      const origin = publicWorkPlannerApiOrigin().replace(/\/+$/, "");
      const res = await fetch(`${origin}/api/company-info`);
      if (res.ok) {
        const json = await res.json();
        const comp = json?.data || json;
        if (comp) {
          const fresh = companyInfoToLetterhead(comp);
          active = {
            ...active,
            ...fresh,
            logoUrl: fresh.logoUrl || active.logoUrl,
          };
        }
      }
    } catch {
      // ignore
    }
  }
  return active;
}

function formatPlanDate(dateStr?: string): string {
  if (!dateStr) return "N/A";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getExecutiveName(plan: WorkPlanRecord): string {
  if (typeof plan.sales_user === "object" && plan.sales_user) {
    return (plan.sales_user as any).name || (plan.sales_user as any).email || "Executive";
  }
  return (plan as any).executive_name || "Executive";
}

function formatVisitChecklistText(v: any, effectiveVisitQuestions?: any[]): string {
  const customAnswers = Array.isArray(v.custom_question_answers) ? v.custom_question_answers : [];
  if (customAnswers.length > 0) {
    return customAnswers
      .map((qa: any) => {
        const label = cleanPdfText(qa.label || "Question");
        const raw = qa.answer;
        const norm = String(raw ?? "").trim().toLowerCase();
        const isBool =
          qa.input_type === "boolean" ||
          typeof raw === "boolean" ||
          norm === "yes" ||
          norm === "no" ||
          norm === "true" ||
          norm === "false";
        if (isBool) {
          if (raw === null || raw === undefined || norm === "") return `${label}: —`;
          const isYes = raw === true || raw === 1 || norm === "yes" || norm === "true" || norm === "1";
          return `${label}: ${isYes ? "Yes" : "No"}`;
        }
        return `${label}: ${raw !== undefined && raw !== null && String(raw).trim() !== "" ? cleanPdfText(raw) : "—"}`;
      })
      .join(" | ");
  }

  if (Array.isArray(effectiveVisitQuestions) && effectiveVisitQuestions.length > 0) {
    return effectiveVisitQuestions
      .map((q: any) => {
        const label = cleanPdfText(q.label || "Question");
        const qId = String(q._id || q.id || "");
        let val: unknown = qId && (v as any)[qId] !== undefined ? (v as any)[qId] : undefined;
        if (val === undefined) {
          const lbl = String(q.label || "").toLowerCase();
          if (lbl.includes("doctor")) val = v.meeting_with_doctor;
          else if (lbl.includes("purchase")) val = v.meeting_with_purchase;
          else if (lbl.includes("finance")) val = v.meeting_with_finance;
          else if (lbl.includes("engineer")) val = v.meeting_with_engineer;
          else if (lbl.includes("new product") || lbl.includes("product")) val = v.new_product_introduced;
          else if (lbl.includes("order")) val = v.order_received;
        }
        if (q.input_type === "boolean") {
          if (val === undefined || val === null) return `${label}: —`;
          return `${label}: ${Boolean(val) ? "Yes" : "No"}`;
        }
        return `${label}: ${val !== undefined && val !== null && String(val).trim() !== "" ? cleanPdfText(val) : "—"}`;
      })
      .join(" | ");
  }

  return "";
}

type TableCol = {
  header: string;
  weight: number;
  align?: "left" | "right" | "center";
};

async function createLetterheadPdfBase(
  letterheadInput: PdfCompanyLetterhead | undefined,
  reportTitle: string,
  reportSubtitle: string
) {
  const { jsPDF } = await import("jspdf");
  const letterhead = await resolveActiveLetterhead(letterheadInput);
  const logoObj = await loadLogoDataUrl(letterhead.logoUrl);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 10;
  const usableWidth = pageWidth - marginX * 2;
  let y = 9;

  // Company Letterhead Header
  let textStartX = marginX;
  if (logoObj) {
    try {
      doc.addImage(logoObj.dataUrl, logoObj.format, marginX, y, 24, 14, undefined, "FAST");
      textStartX = marginX + 28;
    } catch {
      textStartX = marginX;
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(cleanPdfText(letterhead.companyName || "Company"), textStartX, y + 4.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  if (letterhead.addressLine) {
    doc.text(cleanPdfText(letterhead.addressLine), textStartX, y + 9, {
      maxWidth: pageWidth - marginX - textStartX,
    });
  }
  if (letterhead.contactLine) {
    doc.text(cleanPdfText(letterhead.contactLine), textStartX, y + 13, {
      maxWidth: pageWidth - marginX - textStartX,
    });
  }

  y += 17;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(cleanPdfText(reportTitle), marginX, y);
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(cleanPdfText(reportSubtitle), marginX, y);
  y += 5.5;

  const ensureSpace = (neededMm: number): boolean => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 12;
      return true;
    }
    return false;
  };

  const drawSectionHeading = (label: string) => {
    ensureSpace(12);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, usableWidth, 6.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(cleanPdfText(label), marginX + 2.5, y + 4.4);
    y += 8.5;
  };

  const drawKeyValueRow = (label: string, value: string) => {
    const labelWidth = 42;
    const valX = marginX + labelWidth + 4;
    const valWidth = usableWidth - labelWidth - 6;
    const labelLines = doc.splitTextToSize(cleanPdfText(label), labelWidth);
    const valLines = doc.splitTextToSize(cleanPdfText(value || "—"), valWidth);
    const lineCount = Math.max(labelLines.length, valLines.length);
    ensureSpace(lineCount * 4 + 2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(labelLines, marginX + 1, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(valLines, valX, y);
    y += lineCount * 4 + 1.5;
  };

  const drawTable = (cols: TableCol[], rows: string[][]) => {
    const totalWeight = cols.reduce((s, c) => s + c.weight, 0);
    const colWidths = cols.map((c) => (c.weight / totalWeight) * usableWidth);

    const drawHeader = () => {
      ensureSpace(9);
      doc.setFillColor(15, 23, 42);
      doc.rect(marginX, y, usableWidth, 7, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      let x = marginX;
      cols.forEach((col, i) => {
        const w = colWidths[i];
        const textX = col.align === "right" ? x + w - 2 : col.align === "center" ? x + w / 2 : x + 2;
        doc.text(cleanPdfText(col.header), textX, y + 4.7, {
          align: col.align || "left",
        });
        x += w;
      });
      y += 7;
    };

    drawHeader();

    rows.forEach((row, rowIdx) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const cellLines = cols.map((_, i) =>
        doc.splitTextToSize(cleanPdfText(row[i] ?? "—"), Math.max(8, colWidths[i] - 4))
      );
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      const rowHeight = Math.max(6.5, maxLines * 3.8 + 3);

      if (ensureSpace(rowHeight + 1)) {
        drawHeader();
      }

      if (rowIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, usableWidth, rowHeight, "F");
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      let x = marginX;
      cols.forEach((col, i) => {
        const w = colWidths[i];
        doc.rect(x, y, w, rowHeight);
        doc.setTextColor(15, 23, 42);
        const textX = col.align === "right" ? x + w - 2 : col.align === "center" ? x + w / 2 : x + 2;
        doc.text(cellLines[i], textX, y + 4, {
          align: col.align || "left",
        });
        x += w;
      });

      y += rowHeight;
    });

    y += 3;
  };

  const finalizeFooters = (filename: string) => {
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      const leftText = cleanPdfText(
        letterhead.footerNote || letterhead.companyName || "Generated Report"
      );
      doc.text(leftText, marginX, pageHeight - 7.5);
      doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, {
        align: "right",
      });
    }
    doc.save(filename);
  };

  return {
    doc,
    marginX,
    usableWidth,
    getY: () => y,
    setY: (next: number) => {
      y = next;
    },
    ensureSpace,
    drawSectionHeading,
    drawKeyValueRow,
    drawTable,
    finalizeFooters,
  };
}

export async function downloadPlanDetailsPdf(
  plan: WorkPlanRecord,
  letterhead?: PdfCompanyLetterhead,
  effectiveVisitQuestions?: any[]
): Promise<void> {
  const execName = getExecutiveName(plan);
  const dateStr = formatPlanDate(plan.plan_date);
  const visits = plan.visits || [];
  const works = plan.works || [];
  const expenses = plan.expenses || [];
  const totalExp = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const pdf = await createLetterheadPdfBase(
    letterhead,
    `Work Plan Details — ${execName}`,
    `Plan Date: ${dateStr} | Type: ${plan.plan_type || "Visits"} | Status: ${String(
      plan.status || "draft"
    ).toUpperCase()}`
  );

  pdf.drawSectionHeading("Plan Overview");
  pdf.drawKeyValueRow("Executive:", execName);
  pdf.drawKeyValueRow("Plan Date:", dateStr);
  pdf.drawKeyValueRow("Plan Type:", plan.plan_type || "Visits");
  pdf.drawKeyValueRow("Status:", String(plan.status || "draft").toUpperCase());
  if (plan.location) pdf.drawKeyValueRow("Location:", plan.location);
  if (plan.remarks) pdf.drawKeyValueRow("Remarks:", plan.remarks);
  pdf.drawKeyValueRow("Total Expenses:", formatCurrencyForPdf(totalExp));
  pdf.setY(pdf.getY() + 2);

  pdf.drawSectionHeading(`Field Visits (${visits.length})`);
  if (visits.length === 0) {
    pdf.drawKeyValueRow("Visits:", "No field visits scheduled.");
  } else {
    pdf.drawTable(
      [
        { header: "#", weight: 0.5, align: "center" },
        { header: "Party / Client", weight: 2.5 },
        { header: "Purpose", weight: 2 },
        { header: "Status", weight: 1.3, align: "center" },
        { header: "Outcome & Checklist", weight: 4.5 },
      ],
      visits.map((v: any, idx: number) => {
        const party =
          (typeof v.party === "object" && v.party ? v.party.party_name : null) ||
          v.party_name ||
          v.contact_person ||
          "N/A";
        const status = String(v.status || "pending").replace(/_/g, " ").toUpperCase();
        const checklist = formatVisitChecklistText(v, effectiveVisitQuestions);
        const remarks = v.outcome || v.in_progress_remarks || v.pending_remarks || "";
        const outcomeAndChecklist = [
          remarks,
          checklist ? `Checklist: ${checklist}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        return [
          String(idx + 1),
          party,
          v.purpose || "—",
          status,
          outcomeAndChecklist || "—",
        ];
      })
    );
  }

  pdf.drawSectionHeading(`Work Tasks (${works.length})`);
  if (works.length === 0) {
    pdf.drawKeyValueRow("Tasks:", "No work tasks recorded.");
  } else {
    pdf.drawTable(
      [
        { header: "#", weight: 0.5, align: "center" },
        { header: "Task Title", weight: 2.5 },
        { header: "Description", weight: 2.5 },
        { header: "Status", weight: 1.3, align: "center" },
        { header: "Remarks", weight: 3.5 },
      ],
      works.map((w: any, idx: number) => {
        const status = String(w.status || "pending").replace(/_/g, " ").toUpperCase();
        const rem =
          w.completion_remarks || w.outcome || w.in_progress_remarks || w.pending_remarks || "—";
        return [
          String(idx + 1),
          w.title || "Task",
          w.description || "—",
          status,
          rem,
        ];
      })
    );
  }

  pdf.drawSectionHeading(`Expenses (${expenses.length})`);
  if (expenses.length === 0) {
    pdf.drawKeyValueRow("Expenses:", "No expenses logged.");
  } else {
    pdf.drawTable(
      [
        { header: "#", weight: 0.5, align: "center" },
        { header: "Category", weight: 2 },
        { header: "Description", weight: 4 },
        { header: "Status", weight: 1.3, align: "center" },
        { header: "Amount", weight: 1.5, align: "right" },
      ],
      expenses.map((e: any, idx: number) => [
        String(idx + 1),
        e.category || e.expense_type || "Expense",
        e.description || e.remarks || "—",
        String(e.status || "draft").toUpperCase(),
        formatCurrencyForPdf(e.amount || 0),
      ])
    );
  }

  const safeDate = dateStr.replace(/\s+/g, "-");
  pdf.finalizeFooters(`Work-Plan-${safeDate}.pdf`);
}

export async function downloadDayEndReportPdf(
  plan: WorkPlanRecord,
  letterhead?: PdfCompanyLetterhead,
  effectiveVisitQuestions?: any[]
): Promise<void> {
  const execName = getExecutiveName(plan);
  const dateStr = formatPlanDate(plan.plan_date);
  const dayEnd = plan.day_end;
  const visits = plan.visits || [];
  const works = plan.works || [];
  const expenses = plan.expenses || [];
  const totalExp = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const completedStr = dayEnd?.completed_at
    ? new Date(dayEnd.completed_at).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "N/A";

  const pdf = await createLetterheadPdfBase(
    letterhead,
    `Day-End Report — ${execName}`,
    `Plan Date: ${dateStr} | Submitted: ${completedStr}${
      dayEnd?.is_late_day_end ? " (Late Day-End)" : ""
    }`
  );

  pdf.drawSectionHeading("Day-End Dispatch Details");
  pdf.drawKeyValueRow("Subject:", dayEnd?.subject || `Day End Report — ${execName}`);
  pdf.drawKeyValueRow("From:", dayEnd?.from_email || execName);
  pdf.drawKeyValueRow("To:", dayEnd?.to_email || "Manager");
  if (Array.isArray(dayEnd?.cc_emails) && dayEnd.cc_emails.length > 0) {
    pdf.drawKeyValueRow("CC:", dayEnd.cc_emails.join(", "));
  }
  pdf.drawKeyValueRow("Completed At:", completedStr);
  pdf.drawKeyValueRow("Total Expenses:", formatCurrencyForPdf(totalExp));
  pdf.setY(pdf.getY() + 2);

  pdf.drawSectionHeading(`Field Visits & Checklist (${visits.length})`);
  if (visits.length === 0) {
    pdf.drawKeyValueRow("Visits:", "No visits recorded.");
  } else {
    pdf.drawTable(
      [
        { header: "#", weight: 0.5, align: "center" },
        { header: "Party / Client", weight: 2.5 },
        { header: "Status", weight: 1.3, align: "center" },
        { header: "Outcome & Checklist", weight: 5 },
      ],
      visits.map((v: any, idx: number) => {
        const party =
          (typeof v.party === "object" && v.party ? v.party.party_name : null) ||
          v.party_name ||
          v.contact_person ||
          "N/A";
        const status = String(v.status || "pending").replace(/_/g, " ").toUpperCase();
        const checklist = formatVisitChecklistText(v, effectiveVisitQuestions);
        const remarks = v.outcome || v.in_progress_remarks || v.pending_remarks || "";
        const outcomeAndChecklist = [
          remarks,
          checklist ? `Checklist: ${checklist}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        return [String(idx + 1), party, status, outcomeAndChecklist || "—"];
      })
    );
  }

  pdf.drawSectionHeading(`Work Tasks (${works.length})`);
  if (works.length === 0) {
    pdf.drawKeyValueRow("Tasks:", "No work tasks recorded.");
  } else {
    pdf.drawTable(
      [
        { header: "#", weight: 0.5, align: "center" },
        { header: "Task Title", weight: 3 },
        { header: "Status", weight: 1.3, align: "center" },
        { header: "Remarks", weight: 4 },
      ],
      works.map((w: any, idx: number) => {
        const status = String(w.status || "pending").replace(/_/g, " ").toUpperCase();
        const rem =
          w.completion_remarks || w.outcome || w.in_progress_remarks || w.pending_remarks || "—";
        return [String(idx + 1), w.title || "Task", status, rem];
      })
    );
  }

  if (Array.isArray(dayEnd?.attachments) && dayEnd.attachments.length > 0) {
    pdf.drawKeyValueRow(
      "Attachments:",
      dayEnd.attachments.map((a) => a.original_name || a.file_name || "File").join(", ")
    );
  }

  const safeDate = dateStr.replace(/\s+/g, "-");
  pdf.finalizeFooters(`Day-End-Report-${safeDate}.pdf`);
}
