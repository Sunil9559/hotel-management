import { Injectable, inject } from '@angular/core';
import type { Workbook, Worksheet } from 'exceljs';
import { AppSettings, FinancialDataset, revenueRulesFrom } from '../models';
import { formatDate, formatDateTime, isInRange } from '../../shared/utilities/date.utils';
import { downloadBlob, fileStamp, slugify } from '../../shared/utilities/download.utils';
import { formatAmountPlain, formatPercent } from '../../shared/utilities/money.utils';
import { FinancialCalculationService } from './financial-calculation.service';
import { CellKind, ReportCell, ReportDocument, ReportTable } from './report.service';

const NAVY: [number, number, number] = [15, 31, 61];
const EXCEL_MONEY = '#,##,##0.00';

/**
 * PDF (jsPDF + autotable) and Excel (ExcelJS) exports.
 * Both libraries are loaded on demand so they don't weigh down app start-up.
 */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly calc = inject(FinancialCalculationService);

  // ─────────────────────────── PDF ───────────────────────────

  async exportReportPdf(doc: ReportDocument, settings: AppSettings): Promise<void> {
    const { jsPDF } = await import('jspdf');
    const autoTable = (await import('jspdf-autotable')).default;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 36;
    const currencyNote = `Amounts in ${settings.currency}`;

    // Header band
    pdf.setFillColor(...NAVY);
    pdf.rect(0, 0, pageWidth, 78, 'F');
    let textX = margin;
    if (settings.logoDataUrl) {
      try {
        pdf.addImage(settings.logoDataUrl, margin, 16, 46, 46);
        textX = margin + 58;
      } catch {
        /* unsupported image: skip the logo */
      }
    }
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text(settings.hotelName || 'Hotel', textX, 36);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    const contact = [settings.address, settings.phone, settings.email, settings.gstNumber ? `GSTIN ${settings.gstNumber}` : ''].filter(Boolean).join('  |  ');
    if (contact) pdf.text(contact.slice(0, 120), textX, 54);

    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.text(doc.title, margin, 108);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(90, 100, 120);
    pdf.text(`Period: ${doc.periodLabel}`, margin, 124);
    pdf.text(`Generated: ${formatDateTime(doc.generatedAt, settings.dateFormat)}   ·   ${currencyNote}`, margin, 138);

    // Financial summary (two columns of label/value pairs)
    const pairs = doc.summaryRows.map((r) => [r.label, this.formatSummary(r.value, r.kind)]);
    const half = Math.ceil(pairs.length / 2);
    const summaryBody = pairs.slice(0, half).map((p, i) => [...p, ...(pairs[half + i] ?? ['', ''])]);
    autoTable(pdf, {
      startY: 152,
      head: [['Financial summary', '', '', '']],
      body: summaryBody,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: NAVY, textColor: 255 },
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right' }, 2: { fontStyle: 'bold' }, 3: { halign: 'right' } },
      margin: { left: margin, right: margin },
    });

    for (const table of doc.tables) {
      const lastY = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 160;
      let startY = lastY + 26;
      if (startY > pdf.internal.pageSize.getHeight() - 80) {
        pdf.addPage();
        startY = 50;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.setTextColor(15, 23, 42);
      pdf.text(table.title, margin, startY - 8);
      const statement = doc.type === 'profit-loss' && table.columns.length === 2;
      autoTable(pdf, {
        startY,
        head: [table.columns.map((c) => c.header)],
        body: table.rows.map((row) => row.map((cell, i) => this.formatCell(cell, table.columns[i].kind))),
        foot: table.totals ? [table.totals.map((cell, i) => this.formatCell(cell, table.columns[i].kind))] : undefined,
        theme: 'striped',
        styles: { fontSize: table.columns.length > 7 ? 7 : 8.5, cellPadding: 4, overflow: 'linebreak' },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
        columnStyles: Object.fromEntries(table.columns.map((c, i) => [i, { halign: c.kind === 'text' || c.kind === 'date' ? 'left' : 'right' }])),
        didParseCell: statement
          ? (hook) => {
              const raw = table.rows[hook.row.index]?.[1];
              if (hook.section === 'body' && (raw === null || /^(Net|Total|NET)/.test(String(table.rows[hook.row.index]?.[0])))) {
                hook.cell.styles.fontStyle = 'bold';
              }
            }
          : undefined,
        margin: { left: margin, right: margin },
      });
    }

    // Page numbers
    const pages = pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.setTextColor(120, 130, 150);
      const h = pdf.internal.pageSize.getHeight();
      pdf.text(`${settings.hotelName} · ${doc.title}`, margin, h - 18);
      pdf.text(`Page ${i} of ${pages}`, pageWidth - margin, h - 18, { align: 'right' });
    }

    pdf.save(`${slugify(settings.hotelName)}_${slugify(doc.title)}_${fileStamp()}.pdf`);
  }

  private formatSummary(value: number | null, kind: 'money' | 'number' | 'percent'): string {
    if (kind === 'percent') return formatPercent(value);
    if (kind === 'number') return String(value ?? 0);
    return formatAmountPlain(value ?? 0);
  }

  private formatCell(cell: ReportCell, kind: CellKind): string {
    if (cell === null || cell === undefined) return '';
    switch (kind) {
      case 'money':
        return typeof cell === 'number' ? formatAmountPlain(cell) : String(cell);
      case 'percent':
        return typeof cell === 'number' ? formatPercent(cell) : String(cell);
      case 'date':
        return formatDate(String(cell), 'dd/MM/yyyy');
      default:
        return String(cell);
    }
  }

  // ─────────────────────────── Excel ───────────────────────────

  /**
   * Workbook with Summary, Investments, Sales, Orders, Food Purchases,
   * Other Expenses and Transactions sheets, filtered to the report's range,
   * plus a sheet per report table.
   */
  async exportExcel(doc: ReportDocument, data: FinancialDataset, settings: AppSettings): Promise<void> {
    const mod = await import('exceljs');
    const ExcelJS = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;
    const wb: Workbook = new ExcelJS.Workbook();
    wb.creator = settings.hotelName;
    wb.created = new Date();

    const range = doc.range;
    const rules = revenueRulesFrom(settings);
    const inRange = <T extends { date: string }>(rows: T[]) => rows.filter((r) => isInRange(r.date, range));
    const rupees = (paise: number) => paise / 100;

    // Summary
    const summary = wb.addWorksheet('Summary');
    summary.columns = [{ width: 36 }, { width: 22 }];
    summary.addRow([settings.hotelName]).font = { bold: true, size: 16 };
    summary.addRow([doc.title]).font = { bold: true, size: 13 };
    summary.addRow(['Period', doc.periodLabel]);
    summary.addRow(['Generated', formatDateTime(doc.generatedAt, settings.dateFormat)]);
    summary.addRow(['Currency', settings.currency]);
    summary.addRow([]);
    this.header(summary.addRow(['Measure', 'Value']));
    for (const r of doc.summaryRows) {
      const row = summary.addRow([r.label, r.kind === 'money' ? rupees(r.value ?? 0) : r.kind === 'percent' ? (r.value === null ? '—' : r.value / 100) : r.value]);
      row.getCell(2).numFmt = r.kind === 'money' ? EXCEL_MONEY : r.kind === 'percent' ? '0.00%' : '0';
    }
    summary.addRow([]);
    summary.addRow(['Revenue = completed orders − refunds. Investment is capital and is excluded from profit.']).font = { italic: true, color: { argb: 'FF64748B' } };

    // Investments
    this.sheet(wb, 'Investments', ['ID', 'Date', 'Investor', 'Type', 'Method', 'Status', 'Amount', 'Description', 'Notes'], [6],
      inRange(data.investments).map((i) => [i.id, i.date, i.investorName, i.type, i.paymentMethod, i.status, rupees(i.amount), i.description, i.notes]));

    // Sales (recognized)
    this.sheet(wb, 'Sales', ['Order ID', 'Date', 'Customer', 'Payment status', 'Billed', 'Refund', 'Recognized revenue'], [4, 5, 6],
      inRange(data.orders)
        .filter((o) => this.calc.isRevenueRecognized(o, rules))
        .map((o) => [o.id, o.date, o.customerName || 'Walk-in', o.paymentStatus, rupees(o.total), rupees(o.refundAmount), rupees(this.calc.orderRevenue(o, rules))]));

    // Orders (with items)
    this.sheet(wb, 'Orders', ['Order ID', 'Date', 'Customer', 'Phone', 'Items', 'Status', 'Payment status', 'Method', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Refund', 'Notes'], [8, 9, 10, 11, 12, 13],
      inRange(data.orders).map((o) => [
        o.id, o.date, o.customerName, o.customerPhone,
        o.items.map((i) => `${i.name} x${i.quantity}`).join(', '),
        o.status, o.paymentStatus, o.paymentMethod,
        rupees(o.subtotal), rupees(o.discount), rupees(o.taxAmount), rupees(o.total), rupees(o.amountPaid), rupees(o.refundAmount), o.notes,
      ]));

    // Food purchases
    this.sheet(wb, 'Food Purchases', ['ID', 'Date', 'Product', 'Category', 'Supplier', 'Quantity', 'Unit', 'Unit price', 'Total', 'Paid', 'Payment status', 'Invoice', 'Status'], [7, 8, 9],
      inRange(data.purchases).map((p) => [p.id, p.date, p.productName, p.category, p.supplierName, p.quantity, p.unit, rupees(p.unitPrice), rupees(p.totalAmount), rupees(p.amountPaid), p.paymentStatus, p.invoiceNumber, p.status]));

    // Other expenses
    this.sheet(wb, 'Other Expenses', ['ID', 'Date', 'Title', 'Category', 'Payee', 'Amount', 'Paid', 'Payment status', 'Method', 'Status'], [5, 6],
      inRange(data.expenses).map((e) => [e.id, e.date, e.title, e.category, e.payee, rupees(e.amount), rupees(e.amountPaid), e.paymentStatus, e.paymentMethod, e.status]));

    // Transactions
    this.sheet(wb, 'Transactions', ['ID', 'Date', 'Type', 'Description', 'Reference', 'Credit', 'Debit', 'Settled', 'Method', 'Status'], [5, 6, 7],
      inRange(data.transactions).map((t) => [t.id, t.date, t.type, t.description, t.sourceId ?? 'Manual', rupees(t.credit), rupees(t.debit), rupees(t.settledAmount), t.paymentMethod, t.paymentStatus]));

    // The report's own tables
    doc.tables.forEach((table, idx) => this.reportTableSheet(wb, table, idx));

    const buffer = await wb.xlsx.writeBuffer();
    downloadBlob(
      new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      `${slugify(settings.hotelName)}_${slugify(doc.title)}_${fileStamp()}.xlsx`,
    );
  }

  private header(row: import('exceljs').Row): void {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1F3D' } };
    });
  }

  private sheet(wb: Workbook, name: string, headers: string[], moneyCols: number[], rows: (string | number | null)[][]): Worksheet {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = headers.map((h) => ({ header: h, width: Math.max(12, h.length + 4) }));
    this.header(ws.getRow(1));
    rows.forEach((r) => ws.addRow(r));
    for (const c of moneyCols) ws.getColumn(c + 1).numFmt = EXCEL_MONEY;
    if (rows.length) {
      const totals = headers.map((_, i) => (moneyCols.includes(i) ? rows.reduce((s, r) => s + (Number(r[i]) || 0), 0) : i === 0 ? 'Total' : null));
      const tr = ws.addRow(totals);
      tr.font = { bold: true };
    }
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    return ws;
  }

  private reportTableSheet(wb: Workbook, table: ReportTable, idx: number): void {
    const name = `R${idx + 1} ${table.title}`.replace(/[\\/?*[\]:]/g, '').slice(0, 31);
    const convert = (cell: ReportCell, kind: CellKind) =>
      cell === null ? null : kind === 'money' && typeof cell === 'number' ? cell / 100 : kind === 'percent' && typeof cell === 'number' ? cell / 100 : cell;
    const ws = wb.addWorksheet(name);
    ws.columns = table.columns.map((c) => ({ header: c.header, width: c.kind === 'text' ? 34 : 16 }));
    this.header(ws.getRow(1));
    table.rows.forEach((r) => ws.addRow(r.map((cell, i) => convert(cell, table.columns[i].kind))));
    if (table.totals) ws.addRow(table.totals.map((cell, i) => convert(cell, table.columns[i].kind))).font = { bold: true };
    table.columns.forEach((c, i) => {
      if (c.kind === 'money') ws.getColumn(i + 1).numFmt = EXCEL_MONEY;
      if (c.kind === 'percent') ws.getColumn(i + 1).numFmt = '0.00%';
    });
  }
}

