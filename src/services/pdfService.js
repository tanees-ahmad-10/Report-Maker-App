import { jsPDF } from 'jspdf';
const notoNaskhArabicUrl = `${import.meta.env.BASE_URL}fonts/NotoNaskhArabic.ttf`;

let arabicFontBase64Promise;
const hasArabic = value => /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(String(value || ''));
async function addArabicFont(pdf) {
  if (!arabicFontBase64Promise) arabicFontBase64Promise = fetch(notoNaskhArabicUrl).then(response => {
    if (!response.ok) throw new Error('Could not load the bundled Urdu PDF font.');
    return response.arrayBuffer();
  }).then(buffer => {
    const bytes = new Uint8Array(buffer); let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    return btoa(binary);
  });
  pdf.addFileToVFS('NotoNaskhArabic.ttf', await arabicFontBase64Promise);
  pdf.addFont('NotoNaskhArabic.ttf', 'NotoNaskhArabic', 'normal');
}
function setContentFont(pdf, value, bold = false) {
  pdf.setFont(hasArabic(value) ? 'NotoNaskhArabic' : 'helvetica', hasArabic(value) ? 'normal' : (bold ? 'bold' : 'normal'));
}
function drawLine(pdf, line, x, y, width) {
  if (hasArabic(line)) {
    const shaped = typeof pdf.processArabic === 'function' ? pdf.processArabic(line) : line;
    // processArabic already converts logical Urdu into joined visual glyph order. Do not
    // ask jsPDF to reorder it a second time (isInputRtl caused the reversed output).
    pdf.text(shaped, x + width, y, { align: 'right' });
  } else pdf.text(line, x, y);
}

function addWrappedText(pdf, text, x, y, width, lineHeight, bottom = 276) {
  const paragraphs = String(text || '').replace(/\r/g, '').split('\n');
  for (const paragraph of paragraphs) {
    setContentFont(pdf, paragraph);
    const lines = paragraph ? pdf.splitTextToSize(paragraph, width) : [''];
    for (const line of lines) {
      if (y > bottom) {
        pdf.addPage();
        y = 20;
      }
      if (line) drawLine(pdf, line, x, y, width);
      y += lineHeight;
    }
  }
  return y;
}

export async function createPdf(document) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 20;
  const usableWidth = pageWidth - margin * 2;
  await addArabicFont(pdf);
  const date = document.date || new Date().toISOString().slice(0, 10);
  const title = document.name || 'Daily Work Report';
  const employees = document.employees?.length
    ? document.employees
    : [{ name: 'Report', report: document.content || '' }];

  pdf.setProperties({ title, subject: `${title} - ${date}`, creator: 'HR Daily Report Manager' });

  // Header appears on the first page; subsequent pages retain the same margins and page numbering.
  setContentFont(pdf, `Date: ${date}`);
  pdf.setFontSize(10);
  pdf.setTextColor(85);
  drawLine(pdf, `Date: ${date}`, margin, 18, usableWidth);

  setContentFont(pdf, title, true);
  pdf.setFontSize(16);
  pdf.setTextColor(25);
  const titleLines = pdf.splitTextToSize(title, usableWidth);
  titleLines.forEach((line, index) => drawLine(pdf, line, margin, 29 + index * 7, usableWidth));

  let y = 29 + titleLines.length * 7 + 5;
  pdf.setDrawColor(125);
  pdf.setLineWidth(0.35);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 12;

  employees.forEach((employee, index) => {
    setContentFont(pdf, employee.name || `Person ${index + 1}`, true);
    pdf.setFontSize(13);
    pdf.setTextColor(25);
    const nameLines = pdf.splitTextToSize(employee.name || `Person ${index + 1}`, usableWidth);
    if (y + nameLines.length * 7 + 10 > 276) {
      pdf.addPage();
      y = 20;
    }
    nameLines.forEach((line, lineIndex) => drawLine(pdf, line, margin, y + lineIndex * 7, usableWidth));
    y += nameLines.length * 7 + 2;

    setContentFont(pdf, employee.report || '');
    pdf.setFontSize(11);
    pdf.setTextColor(40);
    y = addWrappedText(pdf, employee.report || '', margin, y, usableWidth, 6, 276);
    y += 5;

    if (index < employees.length - 1) {
      if (y > 276) {
        pdf.addPage();
        y = 20;
      }
      pdf.setDrawColor(155);
      pdf.setLineWidth(0.25);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 10;
    }
  });

  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(130);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, 287, { align: 'right' });
  }
  return pdf.output('blob');
}


export async function createPeriodPdf(document) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 20;
  const usableWidth = pageWidth - margin * 2;
  await addArabicFont(pdf);
  const title = document.name || 'Employee Period Report';
  const entries = document.periodEntries || [];
  pdf.setProperties({ title, subject: `${title} - ${document.dateStart} to ${document.dateEnd}`, creator: 'HR Daily Report Manager' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(85);
  drawLine(pdf, `Period: ${document.dateStart} to ${document.dateEnd}`, margin, 18, usableWidth);
  setContentFont(pdf, title, true);
  pdf.setFontSize(16);
  pdf.setTextColor(25);
  const titleLines = pdf.splitTextToSize(title, usableWidth);
  titleLines.forEach((line, index) => drawLine(pdf, line, margin, 29 + index * 7, usableWidth));
  let y = 29 + titleLines.length * 7 + 5;
  pdf.setDrawColor(125);
  pdf.setLineWidth(0.35);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 11;

  entries.forEach((person, personIndex) => {
    setContentFont(pdf, person.name || `Person ${personIndex + 1}`, true);
    const nameLines = pdf.splitTextToSize(person.name || `Person ${personIndex + 1}`, usableWidth);
    if (y + nameLines.length * 7 + 15 > 276) { pdf.addPage(); y = 20; }
    setContentFont(pdf, person.name || `Person ${personIndex + 1}`, true);
    pdf.setFontSize(13);
    pdf.setTextColor(25);
    nameLines.forEach((line, lineIndex) => drawLine(pdf, line, margin, y + lineIndex * 7, usableWidth));
    y += nameLines.length * 7 + 3;

    (person.reports || []).forEach((entry, entryIndex) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(75);
      if (y > 272) { pdf.addPage(); y = 20; }
      drawLine(pdf, `Date: ${entry.date || 'Undated'}`, margin, y, usableWidth);
      y += 5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10.5);
      pdf.setTextColor(40);
      y = addWrappedText(pdf, entry.report || '', margin, y, usableWidth, 5.5, 276);
      y += 4;
      if (entryIndex < person.reports.length - 1) {
        if (y > 276) { pdf.addPage(); y = 20; }
        pdf.setDrawColor(215);
        pdf.setLineWidth(0.2);
        pdf.line(margin, y, pageWidth - margin, y);
        y += 7;
      }
    });
    if (personIndex < entries.length - 1) {
      if (y > 270) { pdf.addPage(); y = 20; }
      pdf.setDrawColor(135);
      pdf.setLineWidth(0.3);
      pdf.line(margin, y + 2, pageWidth - margin, y + 2);
      y += 12;
    }
  });

  if (!entries.length) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.text('No daily reports were found for this period.', margin, y);
  }
  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(130);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, 287, { align: 'right' });
  }
  return pdf.output('blob');
}

export async function openPdf(blob, filename = 'daily-work-report.pdf') {
  // Native Android: hand the generated PDF to the Android share/print sheet.
  if (window.Capacitor?.isNativePlatform?.()) {
    try {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share')
      ]);
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      const saved = await Filesystem.writeFile({ path: filename, data: base64, directory: Directory.Cache });
      await Share.share({ title: filename, text: 'Generated by HR Daily Report Manager', url: saved.uri, dialogTitle: 'Open or print report' });
      return;
    } catch (error) {
      console.error('Native PDF sharing failed; falling back to browser download.', error);
    }
  }
  const url = URL.createObjectURL(blob);
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}


export function createCollectionPdf(collection, submissions, documentStatus = 'draft') {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 20;
  const usableWidth = pageWidth - margin * 2;
  const members = (collection.members || []).filter(member => member.status !== 'removed');
  const submissionByMember = new Map(submissions.map(item => [item.memberId, item]));
  const pending = members.filter(member => !submissionByMember.has(member.id));
  const received = members.filter(member => submissionByMember.has(member.id));
  const title = collection.title || 'Daily Work Report';
  const date = collection.reportDate || '';
  const isDraft = documentStatus !== 'final';
  pdf.setProperties({ title, subject: `${title} - ${date}`, creator: 'HR Daily Report Manager' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(85);
  pdf.text(`Date: ${date}`, margin, 18);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(25);
  const titleLines = pdf.splitTextToSize(title, usableWidth);
  pdf.text(titleLines, margin, 29);
  let y = 29 + titleLines.length * 7 + 4;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(isDraft ? 180 : 40, isDraft ? 105 : 120, 35);
  const statusText = isDraft ? 'DRAFT — INCOMPLETE' : 'FINAL REPORT';
  pdf.text(statusText, margin, y);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(90);
  pdf.text(`Received: ${received.length} / ${members.length}    Pending: ${pending.length}`, margin, y);
  y += 7;
  pdf.setDrawColor(125);
  pdf.setLineWidth(0.35);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 10;

  received.forEach((member, index) => {
    const submission = submissionByMember.get(member.id);
    const nameLines = pdf.splitTextToSize(member.employeeNameSnapshot || 'Employee', usableWidth);
    if (y + nameLines.length * 7 + 10 > 276) { pdf.addPage(); y = 20; }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.setTextColor(25);
    pdf.text(nameLines, margin, y);
    y += nameLines.length * 7 + 2;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.setTextColor(40);
    y = addWrappedText(pdf, submission.reportText || '', margin, y, usableWidth, 6, 276);
    y += 5;
    if (index < received.length - 1 || pending.length) {
      if (y > 276) { pdf.addPage(); y = 20; }
      pdf.setDrawColor(155);
      pdf.setLineWidth(0.25);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 9;
    }
  });

  if (pending.length) {
    if (y > 250) { pdf.addPage(); y = 20; }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(150, 90, 30);
    pdf.text('Pending Employees', margin, y);
    y += 8;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(70);
    pending.forEach(member => {
      if (y > 276) { pdf.addPage(); y = 20; }
      pdf.text(`- ${member.employeeNameSnapshot}`, margin, y);
      y += 6;
    });
  }
  if (!received.length && !pending.length) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.text('No employees are assigned to this collection.', margin, y);
  }

  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(130);
    pdf.text(`Generated: ${new Date().toLocaleString()}`, margin, 287);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, 287, { align: 'right' });
  }
  return pdf.output('blob');
}
