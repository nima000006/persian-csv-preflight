import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { createWorkbook, decodeCsv, parseCsv, sample, suggestTextColumns } from './core.ts';

test('sample marks identifiers as text', () => {
  const {headers,records} = parseCsv(sample);
  assert.equal(records.length,3);
  assert.deepEqual(suggestTextColumns(headers, records), [1,2]);
  assert.equal(records[0][1],'000217');
});
test('handles UTF-8 BOM, semicolons, escaped quotes, CRLF and embedded newline', () => {
  const utf8 = new TextEncoder().encode('\uFEFFنام;شرح\r\n"نگار";"الف ""ب""\r\nج"\r\n');
  const p = parseCsv(decodeCsv(utf8));
  assert.equal(p.separator, ';');
  assert.deepEqual(p.records, [['نگار','الف "ب"\r\nج']]);
});
test('handles tab and UTF-16LE BOM', () => {
  const p = parseCsv(decodeCsv(new Uint8Array(Buffer.from('\uFEFFنام\tکد\nآوا\t001', 'utf16le'))));
  assert.equal(p.separator, '\t');
  assert.deepEqual(p.records, [['آوا','001']]);
});
test('rejects invalid UTF-8, broken rows, controls and unterminated quotes', () => {
  assert.throws(() => decodeCsv(Uint8Array.from([0xc3, 0x28])), /رمزگذاری/);
  assert.throws(() => parseCsv('a,b\n1'), /تعداد ستون/);
  assert.throws(() => parseCsv('a\n"b'), /بسته نشده/);
  assert.throws(() => parseCsv('a\nxx\u0000'), /کنترلی/);
});
test('writes string IDs, numeric quantities, and literal formula-looking text', () => {
  const bytes = createWorkbook(['id','count','note','raw'], [['123','2','=1+1','001']], new Set([0]));
  const files = unzipSync(bytes);
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
  assert.match(sheet, /A2" t="inlineStr"><is><t xml:space="preserve">123</);
  assert.match(sheet, /B2"><v>2</);
  assert.match(sheet, />=1\+1</);
  assert.match(sheet, />001</);
  assert.doesNotMatch(sheet, /<f[ >]/);
});
