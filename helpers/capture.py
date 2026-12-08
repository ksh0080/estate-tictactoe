import os
from pathlib import Path
import sys

mode = sys.argv[1]
out = Path(os.environ['EVIDENCE_OUT'])
if mode == 'gp7':
    path = Path('tests/gp7_r4_browser.py')
    source = path.read_text()
    for marker, state in [
        ("        expect(card.locator('svg')).to_be_visible()", 'expanded'),
        ("        expect(card.locator('svg')).to_have_css('color', 'rgb(146, 158, 136)')", 'restricted'),
        ("        expect(card.locator('.gp7-available')).to_have_css('color', 'rgb(48, 78, 60)')", 'recovered'),
    ]:
        assert source.count(marker) == 1
        source = source.replace(marker, marker + f"\n        page.screenshot(path=out / f'gp7-{{size[0]}}x{{size[1]}}-{state}.png', full_page=True)")
else:
    path = Path('tests/gp8_browser.py')
    source = path.read_text()
    marker = "            expect(body).to_contain_text('요약 영수증')"
    assert source.count(marker) == 1
    source = source.replace(marker, marker + "\n            page.screenshot(path=out / f'gp8-{\"developer\" if dev else \"normal\"}-{view}-receipt.png')")
exec(compile(source,str(path),'exec'))
