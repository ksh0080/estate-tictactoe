from pathlib import Path
source = Path('tests/gp8_browser.py').read_text()
needle = "            expect(body).to_contain_text('보유 부동산 장부 원가')"
source = source.replace(needle, needle + """
            name = ('developer' if dev else 'normal') + '-' + view
            page.screenshot(path=f'/workspace/shared/ui-imp-03-r4/4d01018/trade/{name}.png')
""")
exec(compile(source, 'tests/gp8_browser.py (capture)', 'exec'))
