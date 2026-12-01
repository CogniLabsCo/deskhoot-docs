"""The Routing page's picture of a menu, as a customer sees it: the real chat, opened on a blank page.

    python3 scripts/widget-pictures/menu.py out/      # writes out/menu-1-light.png, menu-2-light.png and the dark pair

Needs the app running locally and Playwright. It loads a local project's chat and changes the settings
on their way to the browser (a menu, a tidy name), so nothing is saved and no message is sent. The two
pictures of a theme are then pasted side by side into images/widgets/menu-<theme>.png.

It also sets the gap above the options: the chat itself draws them 8px over the message bubble.
"""
import asyncio, json, sys
from playwright.async_api import async_playwright
PRJ = "prj_-LjBRBWcwzGeArvvIlmzU9Zm"
PATCH = {"title": "Acme Support", "start_mode": "menu", "start_button_label": "Start a conversation",
         "start_message": "What can we help you with today?", "accent_color": "#1749d3", "logo_url": "",
         "welcome_message": "Hi! How can we help?", "offline_message": "We usually reply in a few minutes.",
         "start_options": [{"id": "o1", "label": "Billing question", "reply": "Thanks! Tell us what happened and we'll look into it."},
                           {"id": "o2", "label": "Technical help", "reply": ""},
                           {"id": "o3", "label": "Sales", "reply": ""},
                           {"id": "o4", "label": "Something else", "reply": ""}]}
def page_html(bg):
    return f"""<!doctype html><html><head><meta charset=utf-8><style>html,body{{margin:0;height:100%;background:{bg}}}</style>
<script async src="http://localhost:5092/widget/v1.js" data-project="{PRJ}"></script></head><body></body></html>"""
async def shot(b, theme, out, stage):
    ctx = await b.new_context(viewport={"width": 980, "height": 740}, device_scale_factor=2, color_scheme=theme, bypass_csp=True)
    pg = await ctx.new_page()
    bg = "#f3f5f9" if theme == "light" else "#15171c"
    await pg.route("http://localhost:5090/docs-shot", lambda r: r.fulfill(status=200, content_type="text/html", body=page_html(bg)))
    async def patch(route):
        resp = await route.fetch()
        try: data = await resp.json()
        except Exception: return await route.fulfill(response=resp)
        cfg = dict(PATCH, theme=theme)
        if isinstance(data.get("config"), dict): data["config"].update(cfg)
        for k in cfg:
            if k in data: data[k] = cfg[k]
        await route.fulfill(response=resp, body=json.dumps(data), headers={**resp.headers, "content-type": "application/json"})
    await pg.route("**/widget/v1/config/**", patch)
    await pg.route("**/widget/v1/session", patch)
    posts = []
    pg.on("request", lambda r: posts.append(r.url.split("/widget/v1")[-1]) if r.method != "GET" and "/widget/v1" in r.url else None)
    await pg.goto("http://localhost:5090/docs-shot")
    await pg.wait_for_function("() => window.DeskHoot && typeof window.DeskHoot.open === 'function'", timeout=15000)
    await pg.evaluate("() => window.DeskHoot.open()")
    await pg.wait_for_timeout(2500)
    fr = next(f for f in pg.frames if "/widget" in f.url and f != pg.main_frame)
    print("frame", fr.url[:90])
    await fr.wait_for_selector("#widget-start", timeout=10000)
    if stage >= 1:
        await fr.click("#widget-start"); await fr.wait_for_selector(".widget-start-options")
    if stage >= 2:
        await fr.click("[data-start-option='o1']"); await fr.wait_for_timeout(900)
    await fr.add_style_tag(content=".widget-start-options{margin-top:8px!important}")
    await pg.wait_for_timeout(2200)
    await fr.evaluate("() => document.activeElement && document.activeElement.blur()")
    await pg.wait_for_timeout(300)
    el = await fr.frame_element(); bb = await el.bounding_box()
    m = 44
    await pg.screenshot(path=out, clip={"x": bb["x"] - m, "y": bb["y"] - m, "width": bb["width"] + 2 * m, "height": bb["height"] + 2 * m})
    print(theme, stage, bb, "non-GET:", posts)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights"])
        for theme in ("light", "dark"):
            for stage in (1, 2):
                await shot(b, theme, f"{sys.argv[1]}menu-{stage}-{theme}.png", stage)
        await b.close()
asyncio.run(main())
