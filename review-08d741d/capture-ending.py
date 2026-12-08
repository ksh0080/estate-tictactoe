from pathlib import Path
source = Path('tests/rulebook_browser.py').read_text()
needle = "            expect(reader.locator('#ending')).not_to_contain_text('무승부')"
assert source.count(needle) == 1
source = source.replace(needle, needle + """
            page_name = f'{mode}-{view}-ending.png'
            reader.screenshot(path=Path(CAPTURES) / page_name, full_page=True)
""")
exec(compile(source, 'tests/rulebook_browser.py (ending capture)', 'exec'))
