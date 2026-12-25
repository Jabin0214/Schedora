import dayjs, { type Dayjs } from 'dayjs';
import { EXTERNAL_LINKS } from '../../config/api';
import type { InspectionRecordDto, TaskTypeConfig } from '../../types/api';
import { countNzWorkingDays, getNzHolidaysInRange } from '../../utils/nzWorkingDays';

const PARKING_RECEIPTS_URL = EXTERNAL_LINKS.parkingReceipts;

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const getDefaultWorkUnits = (type: number): number =>
  type === 0 || type === 1 ? 2 : 1;

export const getRecordWorkUnits = (record: InspectionRecordDto): number =>
  record.workUnits ?? getDefaultWorkUnits(record.type);

export function summarizeRecords(records: InspectionRecordDto[], start: Dayjs, end: Dayjs) {
  return {
    workdays: countNzWorkingDays(start, end),
    holidays: getNzHolidaysInRange(start, end),
    workUnits: records.reduce((sum, r) => sum + getRecordWorkUnits(r), 0),
    totalParking: records.reduce((sum, r) => sum + (r.parkingFee ?? 0), 0),
  };
}

/** Opens the work report in a new window, ready to print or save as PDF. False when the browser blocks it. */
export function openWorkReport(
  records: InspectionRecordDto[],
  types: TaskTypeConfig[],
  [start, end]: [Dayjs, Dayjs],
): boolean {
  const periodLabel = `${start.format('D MMM YYYY')} – ${end.format('D MMM YYYY')}`;
  const generatedAt = dayjs().format('D MMM YYYY, HH:mm');

  const typeName = (id: number) => types.find(t => t.id === id)?.name ?? String(id);

  const countByType: Record<string, number> = {};
  for (const r of records) {
    const name = typeName(r.type);
    countByType[name] = (countByType[name] ?? 0) + 1;
  }

  const { workdays, holidays, workUnits, totalParking } = summarizeRecords(records, start, end);
  const workDaysSub = holidays.length > 0
    ? `Mon–Fri, excl. ${holidays.map(h => `${h.name} (${dayjs(h.date).format('D MMM')})`).join(', ')}`
    : 'Mon–Fri, no NZ public holidays';

  const rows = records
    .slice()
    .sort((a, b) => dayjs(a.executionDate).valueOf() - dayjs(b.executionDate).valueOf())
    .map((r, i) => `
      <tr>
        <td class="num">${i + 1}</td>
        <td class="mono">${dayjs(r.executionDate).format('DD MMM YYYY')}</td>
        <td class="mono dim">${dayjs(r.executionDate).format('HH:mm')}</td>
        <td>${escapeHtml(r.propertyAddress ?? '-')}</td>
        <td class="center">${escapeHtml(typeName(r.type))}</td>
        <td class="center">${r.isCharged ? 'Charged' : 'Free'}</td>
        <td class="center">${getRecordWorkUnits(r)}x</td>
        <td class="center">${r.parkingFee != null && r.parkingFee > 0 ? '$' + r.parkingFee.toFixed(2) : '—'}</td>
      </tr>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Work Report – ${periodLabel}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #000; background: #fff; padding: 32px 40px; }
    h1 { font-size: 16px; font-weight: bold; margin-bottom: 2px; }
    .meta { font-size: 11px; color: #444; margin-bottom: 20px; }

    /* Summary boxes */
    .summary-grid { display: flex; gap: 16px; margin-bottom: 24px; }
    .stat-box { flex: 1; border: 1px solid #ccc; border-radius: 4px; padding: 10px 14px; }
    .stat-label { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: #666; margin-bottom: 4px; }
    .stat-value { font-size: 20px; font-weight: bold; }
    .stat-sub { font-size: 9px; color: #888; margin-top: 2px; }

    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th { font-size: 10px; font-weight: bold; text-align: left; padding: 5px 8px;
         border-top: 2px solid #000; border-bottom: 1px solid #000; }
    td { padding: 5px 8px; border-bottom: 1px solid #ccc; font-size: 11px; vertical-align: top; }
    .num { width: 28px; text-align: right; color: #666; }
    .center { text-align: center; }
    .mono { font-family: monospace; }
    .dim { color: #666; }

    .receipts { margin-bottom: 16px; font-size: 10px; color: #555; padding: 7px 10px; border: 1px solid #ccc; border-left: 3px solid #555; border-radius: 2px; }
    .footer { margin-top: 24px; font-size: 10px; color: #888; border-top: 1px solid #ccc; padding-top: 8px; }
    @media print { @page { size: A4; margin: 15mm; } }
  </style>
</head>
<body>
  <h1>Work Report</h1>
  <div class="meta">Period: ${periodLabel} &nbsp;&nbsp; Generated: ${generatedAt}</div>

  ${totalParking > 0 ? `<div class="receipts">Parking receipts (Google Drive): <a href="${PARKING_RECEIPTS_URL}">${PARKING_RECEIPTS_URL}</a></div>` : ''}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${records.length}</div>
      <div class="stat-sub">Work units: ${workUnits} · ${Object.entries(countByType).map(([n, c]) => `${escapeHtml(n)}: ${c}`).join(' · ')}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${workdays} ${workdays === 1 ? 'day' : 'days'}</div>
      <div class="stat-sub">${workDaysSub}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Parking Fees</div>
      <div class="stat-value">${totalParking > 0 ? '$' + totalParking.toFixed(2) : '—'}</div>
      <div class="stat-sub">${totalParking > 0 ? 'Receipts in Google Drive' : 'No parking charges'}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="num">#</th>
        <th>Date</th>
        <th>Time</th>
        <th>Property Address</th>
        <th class="center">Type</th>
        <th class="center">Charge</th>
        <th class="center">Units</th>
        <th class="center">Parking</th>
      </tr>
    </thead>
    <tbody>
      ${rows || '<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${periodLabel} &nbsp;|&nbsp; Inspections: ${records.length} &nbsp;|&nbsp; Work units: ${workUnits} &nbsp;|&nbsp; Work days: ${workdays}${totalParking > 0 ? ` &nbsp;|&nbsp; Parking: $${totalParking.toFixed(2)}` : ''}</div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    return false;
  }
  win.document.write(html);
  win.document.close();
  // Printed from here: the window inherits the site's content security policy, which blocks inline scripts.
  win.focus();
  win.print();
  return true;
}
