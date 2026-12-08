from pathlib import Path
source=Path('tests/rulebook_browser.py').read_text()
needle="            reader.locator('.reader-tools').get_by_role('link', name='빠른 시작', exact=True).click()"
assert source.count(needle)==1
source=source.replace(needle, """            reader.screenshot(path=Path(CAPTURES) / f'{mode}-{view}-turns.png', full_page=True)
"""+needle)
exec(compile(source,'tests/rulebook_browser.py (turns capture)','exec'))
