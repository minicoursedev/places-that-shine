"""Run after npm run build with Python Playwright and Chromium installed."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(browser, origin, width):
    page = browser.new_page(viewport={"width": width, "height": 850},
                            device_scale_factor=2 if width == 390 else 1,
                            geolocation={"latitude": 22.99, "longitude": 120.2})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def check_map_request(request):
        path = urlsplit(request.url).path
        if "/sprites/" in path or path.endswith(".pbf"):
            errors.append(request.url)

    page.on("request", check_map_request)
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(origin + "/") else route.abort())
    page.set_default_timeout(8000)
    root = origin + "/stores/"
    page.goto(root + "#map/hana-da")
    page.wait_for_selector(".store-sheet .store-hours")
    assert "花田" in page.inner_text("#store-sheet-title")
    assert page.locator(".store-sheet .store-navigation").first.get_attribute("href").startswith(
        "https://www.google.com/maps/dir/")
    page.goto(root + "#map/oh-mo-meow")
    page.locator(".store-sheet .store-gallery-thumb").first.click()
    page.wait_for_selector("#store-photo-viewer[open]")
    assert page.locator(".store-photo-slide").count() == 6
    page.locator(".store-photo-close").click()
    page.goto(root + "events/tainan-vote-count/")
    page.wait_for_selector("[data-event-archive]")
    assert page.url.endswith("/tainan-vote-count/")
    for event in ["", "datong-winter-walk", "taiwan-souvenirs", "xian-zai-tainan"]:
        page.goto(root + ("events/" + event + "/" if event else ""))
        page.wait_for_selector(".store-map.leaflet-container")
        page.wait_for_selector(".store-input:enabled", state="attached")
        video = event == "xian-zai-tainan"
        assert page.locator(".store-filter-toggle").count() == int(not video)
        switch = ".store-independent-mode-toggle" if video else ".store-modes button:first-child"
        page.locator(switch).evaluate("button => button.click()")
        page.wait_for_selector("#stores-content .store-results .store-card", state="attached")
        assert (page.locator(".store-episode-player").count() > 0) == video
        if not event:
            page.locator("input.store-input").evaluate("""input => {
              input.value = '花田 HANA';
              input.dispatchEvent(new Event('input'));
            }""")
            page.wait_for_selector('.store-results [data-click-item="hana-da"] .store-hours', state="attached")
    page.goto(root + "categories/書店/")
    page.wait_for_selector("input.store-input:enabled", state="attached")
    assert "書店" in page.title()
    page.locator(".store-category-directory a").filter(has_text="咖啡廳").first.evaluate("a=>a.click()")
    page.wait_for_function("document.title.includes('咖啡廳')")
    page.go_back()
    page.wait_for_function("document.title.includes('書店')")
    page.context.grant_permissions(["geolocation"])
    page.add_init_script("""navigator.geolocation.getCurrentPosition = success =>
        queueMicrotask(() => success({coords:{latitude:22.99, longitude:120.2}}))""")
    page.goto(root)
    page.wait_for_selector(".store-user-location", state="attached")
    assert not errors, errors
    print(width, "passed")
    page.close()


if __name__ == "__main__":
    assert Path("build/stores/index.html").exists()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory="build")) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=which("chromium"))
            for width in [1280, 390]:
                exercise(browser, "http://127.0.0.1:" + str(server.server_port), width)
            browser.close()
        server.shutdown()
