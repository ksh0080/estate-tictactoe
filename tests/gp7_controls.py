"""Open an existing GP-7 card before operating its execution control."""
import re


def expand_action(page, selector):
    if '#actionBody' not in selector:
        return
    match = re.search(r'''data-property-action=["']?([a-z]+)''', selector)
    if match:
        toggle = page.locator(f'#actionBody [data-action-card="{match[1]}"]')
        if toggle.count() and toggle.get_attribute('aria-expanded') == 'false':
            toggle.click()
