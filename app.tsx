import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createWorkbook, decodeCsv, MAX_BYTES, parseCsv, sample, suggestTextColumns } from './core.ts';

type Dataset = ReturnType<typeof parseCsv> & { name: string };
const fa = (n: number) => new Intl.NumberFormat('fa-IR').format(n);
function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [columns, setColumns] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const parse = (source: string, name: string) => {
    const next = parseCsv(source);
    setData({ ...next, name });
    setColumns(new Set(suggestTextColumns(next.headers, next.records)));
    setStatus(`پیش‌نمایش ${fa(next.records.length)} ردیف آماده است.`);
  };
  const clean = () => { setError(''); setStatus(''); setData(null); setColumns(new Set()); };
  const reset = () => { clean(); if (input.current) input.current.value = ''; };
  const failure = (err: unknown) => setError(err instanceof Error ? err.message : 'خواندن فایل ممکن نبود.');
  const loadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    clean();
    setBusy(true);
    try {
      if (f.size > MAX_BYTES) throw new Error('حجم فایل باید کمتر از ۲ مگابایت باشد.');
      parse(decodeCsv(new Uint8Array(await f.arrayBuffer())), f.name);
    } catch (err) { failure(err); }
    finally { setBusy(false); }
  };
  const loadSample = () => { clean(); try { parse(sample, 'نمونهٔ سفارش‌ها'); } catch (err) { failure(err); } };
  const download = () => {
    if (!data) return;
    try {
      setError('');
      const bytes = createWorkbook(data.headers, data.records, columns);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${data.name.replace(/\.csv$/i, '')}-excel.xlsx`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
      setStatus('فایل اکسل ساخته شد.');
    } catch (err) { failure(err); }
  };
  return <main className="shell">
    <header className="site-head"><span className="wordmark"><span aria-hidden="true" className="glyph">▤</span> پیش‌پرواز داده</span><span className="pill"><span aria-hidden="true">●</span> پردازش محلی</span></header>
    <section className="hero" aria-labelledby="headline">
      <p className="eyebrow">ابزار آماده‌سازی فایل برای اکسل</p>
      <h1 id="headline">CSV سالم فارسی</h1>
      <p>قبل از باز کردن فایل در اکسل، متن فارسی و شناسه‌ها را بررسی کنید. خروجی اکسل، شماره‌ها و کدهای انتخابی را به‌صورت متن نگه می‌دارد.</p>
    </section>
    <section className="panel" aria-labelledby="choose-heading">
      <div className="section-head"><span className="step">۱</span><div><h2 id="choose-heading">فایل را انتخاب کنید</h2><p>CSV با عنوان ستون‌ها، حداکثر ۲ مگابایت و ۵۰۰۰ ردیف داده.</p></div></div>
      <input ref={input} type="file" id="file" accept=".csv,text/csv,text/plain" hidden onChange={loadFile}/>
      <div className="actions"><button type="button" className="primary" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'در حال خواندن…' : 'انتخاب فایل CSV'}</button><button type="button" disabled={busy} onClick={loadSample}>امتحان با نمونه</button>{data && <button type="button" className="text-btn" onClick={reset}>پاک‌کردن فایل</button>}</div>
      <p className="privacy">فایل به سرور ارسال نمی‌شود و با بستن صفحه از حافظهٔ ابزار پاک می‌شود.</p>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
    <p aria-live="polite" className="sr-only">{status}</p>
    {data && <>
      <section className="panel" aria-labelledby="format-heading">
        <div className="section-head"><span className="step">۲</span><div><h2 id="format-heading">ستون‌های متنی را مشخص کنید</h2><p>ستون‌های احتمالیِ کد و شماره از قبل انتخاب شده‌اند. ستون انتخابی همیشه متنی می‌ماند؛ در سایر ستون‌ها فقط اعداد صحیح ساده و کوتاه عدد می‌شوند.</p></div></div>
        <fieldset><legend>ستون‌هایی که باید متن بمانند</legend><div className="chips">{data.headers.map((h, i) => <label key={i}><input type="checkbox" checked={columns.has(i)} onChange={(e) => {const checked = e.target.checked; setColumns(old => {const next = new Set(old); if (checked) next.add(i); else next.delete(i); return next;});}}/><bdi>{h || `ستون ${fa(i + 1)}`}</bdi></label>)}</div></fieldset>
      </section>
      <section className="panel" aria-labelledby="preview-heading">
        <div className="section-head"><span className="step">۳</span><div><h2 id="preview-heading">پیش‌نمایش و خروجی</h2><p><bdi>{data.name}</bdi> · {fa(data.records.length)} ردیف · {fa(data.headers.length)} ستون{data.records.length > 10 && ' · نمایش ۱۰ ردیف اول'}</p></div></div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="پیش‌نمایش داده‌ها"><table><thead><tr>{data.headers.map((h, i) => <th key={i} scope="col"><bdi>{h || `ستون ${fa(i + 1)}`}</bdi></th>)}</tr></thead><tbody>{data.records.slice(0, 10).map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j} className={columns.has(j) ? 'preserved' : undefined}><bdi>{v}</bdi></td>)}</tr>)}</tbody></table></div>
        <div className="actions export"><button type="button" className="primary" onClick={download} disabled={!data.records.length}>دانلود فایل XLSX</button>{!data.records.length && <span>این فایل ردیف داده ندارد.</span>}{status === 'فایل اکسل ساخته شد.' && <span>{status}</span>}</div>
      </section>
    </>}
    <footer>UTF-8 و UTF-16 با نشانگر · جداکنندهٔ ویرگول، نقطه‌ویرگول یا تب</footer>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
