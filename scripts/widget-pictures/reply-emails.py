"""The Notification page's picture of the two emails a customer can get.

    python3 scripts/widget-pictures/reply-emails.py out/      # reads emails.json, writes out/mail-light.png and mail-dark.png

emails.json holds the real email bodies as {"full": html, "notice": html}. Make it inside the API
container by calling render() and render_notice() from app.domains.email_replies with sample text.
Nothing is sent. The sender line and subject above each body are drawn here, with the same words the
real emails use.
"""
import asyncio, json, html, sys
from playwright.async_api import async_playwright
d = json.load(open("emails.json"))
def card(label, sender, subject, body, h):
    return f"""<div class="col"><div class="label">{label}</div><div class="mail">
  <div class="head"><span class="ava">{sender[0]}</span><div><div class="from"><b>{sender}</b> <span>&lt;support@help.deskhoot.com&gt;</span></div><div class="to">to maya@example.com</div></div></div>
  <div class="subject">{subject}</div>
  <iframe srcdoc="{html.escape(body, quote=True)}" style="height:{h}px"></iframe></div></div>"""
def page(theme):
    bg, ink = ("#f3f5f9", "#5b6474") if theme == "light" else ("#15171c", "#a3acbb")
    return f"""<!doctype html><meta charset=utf-8><style>
@font-face{{font-family:"Plus Jakarta Sans";src:url(http://127.0.0.1:5090/static/fonts/PlusJakartaSans-latin.woff2) format("woff2");font-weight:200 800}}
body{{margin:0;background:{bg};font-family:"Plus Jakarta Sans",-apple-system,sans-serif}}
#stage{{display:flex;gap:20px;padding:24px;width:860px;box-sizing:border-box;align-items:flex-start}}
.col{{flex:1;min-width:0}}.label{{font-size:13px;font-weight:600;color:{ink};margin:0 0 10px 2px}}
.mail{{background:#fff;border:1px solid #e3e7ee;border-radius:14px;box-shadow:0 10px 30px -18px rgba(20,30,60,.35);overflow:hidden}}
.head{{display:flex;gap:12px;align-items:center;padding:16px 18px 0}}
.ava{{flex:none;width:34px;height:34px;border-radius:50%;background:#1749d3;color:#fff;display:grid;place-items:center;font-weight:700;font-size:14px}}
.from{{font-size:13.5px;color:#111827}}.from span{{color:#6b7280;font-weight:400}}.to{{font-size:12px;color:#6b7280;margin-top:2px}}
.subject{{font-size:16px;font-weight:700;color:#111827;padding:14px 18px 12px;border-bottom:1px solid #eef1f5}}
iframe{{display:block;width:100%;border:0}}
</style><div id="stage">{card("Full email conversations", "Sam from Acme", "Re: Refund for order #4821", d["full"], H[0])}{card("Notifications only", "Acme", "New reply from Acme", d["notice"], H[1])}</div>"""
H = [300, 300]
async def main():
    global H
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for theme in ("light", "dark"):
            pg = await b.new_page(viewport={"width": 860, "height": 900}, device_scale_factor=2)
            H = [300, 300]
            await pg.set_content(page(theme)); await pg.wait_for_timeout(800)
            hs = [await f.evaluate("() => document.documentElement.scrollHeight") for f in pg.frames[1:]]
            H = [max(hs)] * 2
            await pg.set_content(page(theme)); await pg.wait_for_timeout(1200)
            await (await pg.query_selector("#stage")).screenshot(path=f"{sys.argv[1]}mail-{theme}.png")
            print(theme, hs); await pg.close()
        await b.close()
asyncio.run(main())
