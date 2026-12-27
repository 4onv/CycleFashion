"""Run against a disposable local server without a provider key. All identities are fictional."""
import os
from playwright.sync_api import sync_playwright
import smoke
from smoke import page, ready, action, click, audit


def story():
    for w, h, reduce in [(1366, 768, False), (375, 667, False), (390, 844, True),
                         (844, 390, True), (320, 568, True), (667, 375, True)]:
        t = page(w)
        t.emulate_media(reduced_motion="reduce" if reduce else "no-preference")
        t.set_viewport_size(dict(width=w, height=h))
        t.locator(".runway-index button").first.focus()
        for i, name in enumerate(["Start", "Denim", "Stripes", "Fleece", "Circle"]):
            if i:
                t.keyboard.press("ArrowRight")
            ready(t, f'.runway-index [data-id="{i}"][aria-current=step]:focus')
            assert t.locator('.chapter[aria-hidden=false]').count() == 1
            assert t.locator(".chapter").nth(i).get_attribute("aria-hidden") == "false"
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if reduce:
                assert t.evaluate("scrollY===0 && document.getAnimations().length===0"), (w, i)
            assert t.evaluate("""()=>[...document.querySelectorAll('.cta button,.runway-index button')].every(b=>{
              const r=b.getBoundingClientRect();
              return r.top>=0 && r.bottom<=innerHeight && r.height>=44 &&
                b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            })"""), (w, i)
            if w in (390, 1366) and i in (0, 2, 4):
                audit(t, f"story-{w}-{i}")
        t.keyboard.press("Home")
        ready(t, ".controls:not([inert])")
        t.keyboard.press("End")
        t.keyboard.press("ArrowLeft")
        ready(t, '.runway-index [data-id="3"][aria-current=step]:focus')
        t.locator('.runway-index button').first.click()
        ready(t, ".controls:not([inert])")
        t.close()
        print("Five chapters and actions passed", w, h, reduce, flush=True)


def fixture(t, action_name, **data):
    # Setup through authenticated loopback endpoints. Keep login keys and
    # invitation codes inside these temporary profiles and out of screenshots.
    return t.evaluate("""async body=>{
      const s=await (await fetch('/api/room')).json();
      const res=await fetch('/api/room',{method:'POST',
        headers:{'Content-Type':'application/json',...(s.viewTag?{'X-Cycle-View':s.viewTag}:{})},
        body:JSON.stringify({...body,version:s.version,as:s.who})});
      const value=await res.json();
      if(!res.ok)throw Error(value.error);
      return value.invitation || value.items.at(-1)?.id;
    }""", dict(action=action_name, **data))


def exchange():
    names = ["Ada", "Bo", "Cia", "Dev", "Eve", "Finn"]
    garments = [
        ("Mulberry fleece", "hood", "#75254c"), ("Sunset stripe", "stripe", "#a8481a"),
        ("Lake chore coat", "coat", "#334e64"), ("Pine varsity", "varsity", "#295640"),
        ("Oat cardigan", "cardi", "#c59354"), ("Berry rugby", "rugby", "#86283d"),
    ]
    members = [page(w) for w in (1280, 1366, 390, 375, 1024, 1280)]
    a, b, c, d, e, f = members
    for t in members:
        t.set_default_timeout(12000)
    c.set_viewport_size(dict(width=390, height=844))
    d.set_viewport_size(dict(width=375, height=667))
    ids = []
    for t, who, (name, style, color) in zip(members, names, garments):
        if t == a:
            fixture(a, "create", name=who)
        else:
            fixture(t, "join", name=who, code=fixture(a, "invite"))
        fixture(t, "policy", minimum=4, batch=True)
        ids.append(fixture(t, "list", name=name, style=style, color=color, chest=104,
                           length=65, note="Cotton", size="M", condition="Good"))
    spare = fixture(b, "list", name="Night stripe", style="stripe", color="#244750",
                    chest=108, length=66, note="Cotton", size="L", condition="Good")
    for t, item, score in [(a, spare, 4), (a, ids[1], 4), (a, ids[3], 3), (b, ids[0], 5),
                           (b, ids[2], 4), (c, ids[3], 5), (d, ids[0], 5),
                           (e, ids[5], 5), (f, ids[4], 5)]:
        fixture(t, "rate", id=item, score=score)
    for t in members:
        t.reload(wait_until="networkidle")
        action(t, "Circles")
    assert "+2 places" in a.inner_text(".chalk").lower(), a.inner_text(".chalk")
    assert a.locator(".proposal").count() == 2
    assert "Another 2 could swap" in a.locator(".proposal").first.inner_text()
    assert "2 fewer people" in a.locator(".proposal").last.inner_text()
    assert "Night stripe" not in a.inner_text("#choices")
    click(a, ".explain summary")
    assert [row.inner_text().split()[-3:] for row in a.locator("tbody tr").all()] == [
        ["4", "4/5", "19"], ["6", "4/5", "28"]]
    audit(a, "six-plan")
    action(a, "batch")
    ready(a, ".ticket cycle-textile canvas")
    ticket = a.inner_text(".ticket")
    for cue in ("Mulberry fleece", "to Dev", "Sunset stripe", "from Bo", "4/5"):
        assert cue in ticket, ticket
    audit(a, "six-ticket")
    # A guest is in a dialog, another focused on a stale reserve button.
    action(b, "policy")
    c.locator("[data-a=reserve]").first.focus()
    action(a, "batchGo")
    ready(a, "#clock")
    for t in (c, d, e, f):
        t.locator("#clock").wait_for(timeout=20000)
        assert not t.locator("[data-a=confirm]:focus").count()
    assert b.locator("dialog[open] form").count() == 1
    b.keyboard.press("Escape")
    b.locator("#clock").wait_for(timeout=20000)
    for i, t in enumerate(members):
        target = [1, 2, 3, 0, 5, 4][i]
        receiver = [3, 0, 1, 2, 5, 4][i]
        assert f"Give {garments[i][0]} to {names[receiver]}" in t.inner_text(".signature")
        assert f"Receive {garments[target][0]} from {names[target]}" in t.inner_text(".signature")
    c.locator('[data-step="2"]').press("Enter")
    for votes, t in enumerate([a, b, d], 1):
        t.locator("[data-a=confirm]").press("Enter")
        t.get_by_text("Waiting for others.", exact=False).wait_for()
        for guest in [a, b, c, d]:
            guest.locator(".signature small").filter(has_text=f"{votes} of 4 confirmed").wait_for(timeout=20000)
    assert c.locator('[data-step="2"]:focus[aria-pressed=true]').count() == 1
    c.evaluate("scrollTo(0,0)")
    c.locator("#message:empty").wait_for(state="attached", timeout=12000)
    audit(c, "six-votes")
    # The other two members have their own vote and cancellation boundary.
    e.reload(wait_until="networkidle")
    action(e, "Circles")
    ready(e, "#clock")
    action(e, "cancel")
    action(e, "release")
    ready(e, "#rate")
    f.get_by_text("Hold cancelled.", exact=False).wait_for(timeout=20000)
    c.reload(wait_until="networkidle")
    action(c, "Circles")
    ready(c, "#clock")
    c.locator("[data-a=confirm]").press("Enter")
    ready(c, "#rate")
    assert "You received Pine varsity and gave Lake chore coat." in c.inner_text(".receipt")
    c.locator("#message:empty").wait_for(state="attached", timeout=12000)
    assert c.locator(".receipt").evaluate("""el=>Math.abs(el.offsetWidth-el.parentElement.clientWidth)<2""")
    audit(c, "six-complete")
    for t, target in zip(members, [1, 2, 3, 0, 4, 5]):
        t.reload(wait_until="networkidle")
        action(t, "Closet")
        assert garments[target][0] in t.inner_text("main")
        assert t.locator(".inventory button.line").count() == (2 if t == b else 1)
        state = t.evaluate("async()=>{const s=await(await fetch('/api/room')).json();return s.swaps.map(r=>[r.status,r.yes.length,r.joint])}")
        assert state == [["cancelled", 0, True] if t in (e, f) else ["completed", 4, True]]
        t.close()
    print("Six profiles passed. Four transfers, two original owners, one separate untraded offer.")


if __name__ == "__main__":
    with sync_playwright() as pw:
        smoke.browser = pw.chromium.launch(executable_path=os.getenv("CHROME"), args=["--disable-gpu"])
        story()
        exchange()
        smoke.browser.close()
    assert not smoke.errors and not smoke.audits, (smoke.errors, smoke.audits)
