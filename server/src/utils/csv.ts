/*
Minimal RFC 4180 CSV support: quoted fields, escaped quotes (""), commas and
line breaks inside quotes, CRLF or LF line endings and a UTF-8 BOM. Quotes in
the middle of unquoted fields are accepted literally.
*/

export class CsvParseError extends Error {}

export const parseCsv = (input: string): string[][] => {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          // eslint-disable-next-line no-continue
          continue;
        }
        inQuotes = false;
      } else {
        field += char;
      }
      i += 1;
      // eslint-disable-next-line no-continue
      continue;
    }

    if (char === '"' && field.length === 0) {
      inQuotes = true;
    } else if (char === '"') {
      // A quote inside an unquoted field is kept literally (lenient, like
      // spreadsheet applications)
      field += char;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      if (char === '\r' && text[i + 1] === '\n') i += 1;
    } else {
      field += char;
    }
    i += 1;
  }

  if (inQuotes) throw new CsvParseError('A quoted field is not closed');
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Ignore completely empty lines
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
};

/**
 * Prevents spreadsheet formula injection: cells starting with =, +, -, @,
 * tab or carriage return are prefixed with an apostrophe so Excel/Sheets
 * treat them as text.
 */
export const neutralizeFormula = (value: string) => {
  if (!/^[=+\-@\t\r]/.test(value)) return value;
  return `'${value}`;
};

const escapeCell = (value: string) => {
  const safe = neutralizeFormula(value);
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const cellText = (cell: string | number | null | undefined) => {
  if (cell === null || cell === undefined) return '';
  return String(cell);
};

export const toCsv = (rows: (string | number | null | undefined)[][]) =>
  rows
    .map((row) => row.map((cell) => escapeCell(cellText(cell))).join(','))
    .join('\r\n');
