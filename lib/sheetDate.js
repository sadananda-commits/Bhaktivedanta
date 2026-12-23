// Google Sheets turns a 'yyyy-mm-dd' cell into a date at local midnight, which reaches us as a
// UTC timestamp (2026-12-25 in Denmark -> '2026-12-24T23:00:00.000Z'). Adding 12 hours before
// taking the day gives the date in the sheet again, for sheet time zones from UTC-11 to UTC+12.
export const sheetDay = v => /^\d{4}-\d\d-\d\dT/.test(v)
  ? new Date(Date.parse(v) + 12 * 3600 * 1000).toISOString().slice(0, 10)
  : v;

export const withSheetDates = rows => rows.map(r => ({ ...r, AssignedDate: sheetDay(r.AssignedDate) }));
