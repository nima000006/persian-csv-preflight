import { strToU8, zipSync } from 'fflate';

export const MAX_BYTES = 2_000_000;
export const MAX_ROWS = 5_000;
export const MAX_COLS = 100;
export const sample = 'نام,شناسه سفارش,شماره تماس,تعداد,یادداشت\r\nسارا احمدی,000217,09120001234,2,"تحویل حضوری، تهران"\r\nامیر رضایی,001045,09350002345,1,"ارسال در دو نوبت"\r\nنگار مرادی,000008,09010000789,4,"پیگیری بعد از ظهر"';

export function decodeCsv(bytes: Uint8Array) {
  if (bytes.byteLength > MAX_BYTES) throw new Error('حجم فایل باید کمتر از ۲ مگابایت باشد.');
  try {
    let encoding = 'utf-8';
    if (bytes[0] === 255 && bytes[1] === 254) encoding = 'utf-16le';
    if (bytes[0] === 254 && bytes[1] === 255) encoding = 'utf-16be';
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw new Error('رمزگذاری فایل قابل خواندن نیست. فایل را با قالب CSV UTF-8 ذخیره کنید.');
  }
}
function detect(text: string) {
  const separators = [',', ';', '\t'] as const;
  const count = [0, 0, 0];
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === '\r' || c === '\n') break;
    const i = separators.indexOf(c as typeof separators[number]);
    if (i !== -1) count[i]++;
  }
  return separators[count.indexOf(Math.max(...count))];
}
export function parseCsv(value: string) {
  const text = value.replace(/^\uFEFF/, '');
  const separator = detect(text);
  const rows: string[][] = [];
  let row: string[] = [], cell = '', mode = 0, started = false;
  const pushCell = () => {
    if (cell.length > 32_767) throw new Error('متن یک خانه از حد مجاز اکسل طولانی‌تر است.');
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(cell)) throw new Error('فایل نویسهٔ کنترلی ناسازگار با اکسل دارد.');
    row.push(cell);
    cell = '';
    if (row.length > MAX_COLS) throw new Error('نسخهٔ فعلی حداکثر ۱۰۰ ستون را می‌پذیرد.');
  };
  const pushRow = () => {
    pushCell();
    if (started || row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
    mode = 0;
    started = false;
    if (rows.length > MAX_ROWS + 1) throw new Error('نسخهٔ فعلی تا ۵۰۰۰ ردیف داده را می‌پذیرد.');
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (mode === 1) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else mode = 2;
      continue;
    }
    if (c === separator) { pushCell(); mode = 0; started = true; continue; }
    if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      pushRow();
      continue;
    }
    if (c === '"' && mode === 0 && !cell) { mode = 1; started = true; continue; }
    if (mode === 2 || c === '"') throw new Error('ساختار نقل‌قول در یکی از خانه‌ها درست نیست.');
    cell += c;
    started = true;
  }
  if (mode === 1) throw new Error('یکی از خانه‌های نقل‌قول‌دار بسته نشده است.');
  if (row.length || started || cell) pushRow();
  if (!rows.length) throw new Error('فایل خالی است.');
  if (rows.some(r => r.length !== rows[0].length)) throw new Error('تعداد ستون‌های یکی از ردیف‌ها با سطر عنوان برابر نیست.');
  return { headers: rows[0], records: rows.slice(1), separator };
}
export function suggestTextColumns(headers: string[], records: string[][]) {
  return headers.flatMap((header, i) => /شناسه|کد|شماره|تلفن|موبایل|(^|[_ -])(id|code|phone|mobile|zip)([_ -]|$)/i.test(header) || records.some(row => /^(?:0|۰|٠)[0-9۰-۹٠-٩]+$/.test(row[i])) ? [i] : []);
}
const x = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\r','&#13;').replace(/_x[\dA-F]{4}_/gi, m => '_x005F_' + m.slice(1));
const NC = 'http://schemas.openxmlformats.org';
const CT = NC + '/package/2006/content-types';
const PR = NC + '/package/2006/relationships';
const OR = NC + '/officeDocument/2006/relationships';
const SS = NC + '/spreadsheetml/2006/main';
const xml = (s: string) => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s);
const columnName = (n: number): string => n < 26 ? String.fromCharCode(65 + n) : columnName(Math.floor(n / 26) - 1) + columnName(n % 26);
export function createWorkbook(headers: string[], rows: string[][], textColumns: ReadonlySet<number>) {
  const cellXml = (value: string, c: number, r: number) => {
    const ref = columnName(c) + (r + 1);
    // Only canonical small integers are converted; everything else, including formula-like input, is a literal string.
    if (r > 0 && !textColumns.has(c) && /^(?:0|-?[1-9]\d{0,14})$/.test(value)) return `<c r="${ref}"><v>${value}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${x(value)}</t></is></c>`;
  };
  const data = [headers, ...rows].map((row, r) => `<row r="${r+1}">${row.map((v, c) => cellXml(v, c, r)).join('')}</row>`).join('');
  return zipSync({
    '[Content_Types].xml': xml(`<Types xmlns="${CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    '_rels/.rels': xml(`<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${OR}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': xml(`<workbook xmlns="${SS}" xmlns:r="${OR}"><bookViews><workbookView/></bookViews><sheets><sheet name="داده‌ها" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': xml(`<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${OR}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml': xml(`<worksheet xmlns="${SS}"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><sheetData>${data}</sheetData></worksheet>`),
  }, { level: 3 });
}
