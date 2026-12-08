"""Browser smoke test and independent Workbook check; run after npm run build."""
from pathlib import Path
import os, tempfile
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright

root = Path(__file__).parent.resolve()
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    fixture = Path(tmp)/'edge-orders.csv'
    fixture.write_text('نام,کد کالا,تعداد,یادداشت\nرها,0007,12,"آزمایش، تهران"\nنگار,567,2,=1+1\n', encoding='utf-8-sig')
    bad = Path(tmp)/'bad.csv'
    bad.write_text('a,b\n1\n', encoding='utf-8')
    launch = dict(args=['--no-sandbox'])
    if os.environ.get('CHROMIUM_BIN'):
        launch['executable_path'] = os.environ['CHROMIUM_BIN']
    browser = pw.chromium.launch(**launch)
    context = browser.new_context(offline=True, viewport={'width': 390,'height': 820}, accept_downloads=True)
    page = context.new_page()
    errors, network = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: network.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.goto((root/'dist'/'Persian-CSV-Preflight.html').as_uri())
    page.get_by_role('button', name='امتحان با نمونه').click()
    assert page.get_by_text('000217', exact=True).is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#file').set_input_files(fixture)
    page.get_by_text('0007', exact=True).wait_for(state='visible')
    assert page.get_by_role('checkbox', name='کد کالا').is_checked()
    with page.expect_download() as download:
        page.get_by_role('button', name='دانلود فایل XLSX').click()
    path = Path(tmp)/'result.xlsx'
    download.value.save_as(path)
    book = load_workbook(path)
    sheet = book.active
    assert sheet.sheet_view.rightToLeft and sheet['A2'].value == 'رها'
    assert sheet['B2'].value == '0007' and sheet['B2'].data_type == 's'
    assert sheet['B3'].value == '567' and sheet['B3'].data_type == 's'
    assert sheet['C2'].value == 12 and sheet['C2'].data_type == 'n'
    assert sheet['D3'].value == '=1+1' and sheet['D3'].data_type == 's'
    page.get_by_role('checkbox', name='کد کالا').uncheck()
    with page.expect_download() as download:
        page.get_by_role('button', name='دانلود فایل XLSX').click()
    download.value.save_as(path)
    assert load_workbook(path).active['B3'].value == 567
    assert load_workbook(path).active['B2'].value == '0007'
    page.locator('#file').set_input_files(bad)
    page.get_by_role('alert').wait_for(state='visible')
    assert not page.get_by_role('button', name='دانلود فایل XLSX').is_visible()
    assert not network, network
    assert not errors, errors
    print('PASS: offline Chromium 390 px, demo/load/check/export/reject, zero HTTP requests, independent openpyxl')
