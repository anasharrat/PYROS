"""Manual integration test. From the repository root run python tests/browser.py."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM") or None,
                                args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(45000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(Path(os.getenv("DEMO", "index.html")).resolve().as_uri())
    page.wait_for_function("document.querySelector('#area').innerText==='1,366.25'")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(500)
    output = os.getenv("CAPTURE")
    if output:
        page.screenshot(path=output+"/desktop.png")
    print("3D active", page.inner_text("#view3d"), flush=True)
    page.click("#compare")
    assert "905.25" in page.inner_text("#body")
    page.click("#close")
    page.click("#export")
    for control in ["json", "csv", "grid"]:
        with page.expect_download() as dl:
            page.click("#"+control)
        data = Path(dl.value.path()).read_text()
        if control == "json":
            assert json.loads(data)["minutes"] == 72
        else:
            assert len(data.splitlines()) == (242 if control == "csv" else 57601)
    page.click("#close")
    page.click("#rewind")
    assert page.inner_text("#area") == "0.25"
    page.click("#play")
    page.wait_for_function("Number(document.querySelector('#time').value)>0")
    page.click("#play")
    page.locator("#time").press("End")
    assert page.is_visible("#edge")
    page.select_option("#weather", "31")
    page.locator("#rh").press("Home")
    assert page.inner_text("#source") == "Custom conditions"
    page.select_option("#site", "1")
    page.select_option("#layer", "cover")
    page.click("#view3d")
    assert page.inner_text("#view3d") == "2D"
    prev = page.inner_text("#ignition")
    page.locator("#surface canvas").first.click(position={"x": 548, "y": 321})
    assert page.inner_text("#ignition") != prev
    page.select_option("#site", "2")
    page.select_option("#layer", "elevation")
    page.click("#reset")
    assert page.inner_text("#area") == "929.5"
    page.click('[data-page="lab"]')
    page.click('[data-fold="1"]')
    assert "73.8%" in page.inner_text("#bars")
    assert page.locator("#days button").count() == 122
    assert "Djurdjura" in page.inner_text("#estimateName")
    if output:
        page.screenshot(path=output+"/lab.png", full_page=True)
    page.set_viewport_size({"width":390,"height":844})
    for tab in ["lab","notes","sim"]:
        page.click('[data-page="'+tab+'"]')
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), tab
    page.wait_for_timeout(350)
    if output:
        page.screenshot(path=output+"/phone.png", full_page=True)
    assert not errors, errors
    browser.close()
    print("PASS browser interaction, exports, mobile layout")
