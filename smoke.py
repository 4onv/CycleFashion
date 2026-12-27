from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROME"),args=["--disable-gpu"])
    for w,url in [(1300,"http://127.0.0.1:4178"),(375,"http://127.0.0.1:4178"),(360,Path("offline.html").resolve().as_uri())]:
        page=browser.new_page(viewport={"width":w,"height":850})
        errors=[]
        page.on('pageerror',lambda exc: errors.append(str(exc)))
        page.set_default_timeout(2500)
        page.goto(url)
        def click(selector):
            page.locator(selector).first.click()
        def check():
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert not errors, errors
        check()
        if os.getenv("CAPTURE") and w==1300:page.screenshot(path='rack.png')
        click('[data-do=tour]')
        if os.getenv("CAPTURE") and w==375:page.screenshot(path='mobile.png')
        page.select_option('#build','1.12')
        assert 'Clothsy AI unavailable' in page.inner_text('dialog')
        check()
        click('[data-do=want]')
        assert '3-WAY' in page.inner_text('dialog')
        for _ in range(3):click('#confirm')
        assert 'Circle complete' in page.inner_text('dialog')
        page.reload()
        click('[data-tab=Swaps]')
        assert 'Confirmed swap' in page.inner_text('#rack')
        click('#reset');click('[data-do=clear]')
        click('[data-v=Knits]')
        page.select_option('#size','XL')
        assert 'No pieces' in page.inner_text('#rack')
        click('[data-do=browse]')
        click('#offer');click('[data-v="9"]')
        click('[data-do=detail]');click('[data-do=want]')
        assert '2-WAY' in page.inner_text('dialog')
        page.keyboard.press('Escape')
        click('[data-tab=Saved]')
        assert page.locator('article').count()==1
        click('.heart')
        assert page.locator('article').count()==0
        check()
        print(w,url,'PASS')
        if w==1300:
            page.route('**/api/status',lambda route: route.fulfill(json={'enabled':True}))
            page.route('**/api/try',lambda route: route.fulfill(status=503,json={'error':'Unavailable'}))
            page.reload(wait_until='networkidle')
            click('[data-do=tour]');click('[data-do=ai]')
            page.set_input_files('input[type=file]', 'public/CycleFashion.png')
            click('form button')
            assert page.inner_text('[role=status]')==''
            page.check('input[type=checkbox]')
            with page.expect_request('**/api/try'):
                click('form button')
            page.get_by_text('Preview unavailable',exact=False).wait_for()
            click('dialog [data-do=detail]')
            check()
            print('Simulated outage recovery PASS')
        page.close()
    browser.close()

