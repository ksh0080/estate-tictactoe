"""Verify GP-7 selection and reading position after existing document round trips."""
import os
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright, expect

BASE = os.getenv('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')


def context(page):
    return page.evaluate("""() => {
      const deed=document.querySelector('#deed');
      return {selected:UIState.selected, action:UIState.action, target:UIState.actionTarget,
        tab:deed.querySelector('[aria-pressed=true][data-deed-tab]')?.dataset.deedTab,
        expanded:deed.querySelector('.gp3-expand').open, y:scrollY, deedScroll:deed.scrollTop,
        rightScroll:document.querySelector('.landscape-right')?.scrollTop ?? 0,
        game:JSON.stringify(Game), save:localStorage.getItem('estate-tictactoe.play.normal')};
    }""")

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width,height,mobile,view in [(390,600,True,'portrait'),(844,390,True,'landscape'),
                                     (1280,540,False,'desktop'),(1366,768,False,'desktop')]:
        page=browser.new_page(viewport={'width':width,'height':height},is_mobile=mobile,has_touch=mobile,reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(urljoin(BASE,'game/?new=1'))
        expect(page.locator('#play')).to_have_attribute('data-view',view)
        for sel in ['#confirmReport','#plan','[data-select-action="buy"]','[data-tile="4"]',
                    '.gp3-expand summary','[data-deed-tab="2"]']:
            page.click(sel)
        expect(page.locator('#actionBody')).to_contain_text('토지 매입: 5번 부동산 선택')
        for name,tab,closer in [('ledger','[data-ac="1"]','#drawerClose'),
                                ('invest','[data-iv="1"]','#drawerClose'),
                                ('status',None,'[data-management="close"]')]:
            button=page.locator(f'[data-system="{name}"]')
            button.scroll_into_view_if_needed()
            before=context(page)
            if view=='portrait':
                assert before['y']>0
            button.click()
            if tab:
                page.click(tab)
                expect(page.locator(tab)).to_have_attribute('aria-pressed','true')
                page.locator('#drawer .scroll, #drawer .content').first.evaluate('e=>e.scrollTop=e.scrollHeight')
            page.click(closer)
            after=context(page)
            differences={key:[value,after[key]] for key,value in before.items() if after[key]!=value}
            print(width,height,view,name,'offsets', {k:before[k] for k in ('y','deedScroll','rightScroll')},
                  'differences',differences,flush=True)
            assert not differences
        assert not errors,errors
        page.close()
    browser.close()
