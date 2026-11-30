#!/usr/bin/env python3
"""Make the welcome page's card pictures (images/home/<card>-light.png and -dark.png).

Each picture is one whole piece of the real app, cut out on a transparent background and centred on a
280x150 canvas (saved at 3x). The dotted backdrop behind it is CSS (`.dh-card-img` in style.css).

    python3 scripts/home-pictures.py --project <project uuid> --cookies /tmp/3d/deskhoot-cookies.json
    python3 scripts/home-pictures.py ... widgets email        # only these cards

Needs the app running (default http://127.0.0.1:5090), a signed-in session as a JSON list of
{name, value} cookies, and Python with Playwright and Pillow. Writes are blocked, so nothing in the
project changes. To change what a card shows, edit PAGES (what to cut out) and CARDS (how it sits).
"""
import argparse
import asyncio
import base64
import json
import tempfile
from pathlib import Path

from playwright.async_api import async_playwright

OUT = Path(__file__).resolve().parent.parent / "images" / "home"
W, H, SCALE = 280, 150, 3

# What to cut out of the app. Per piece: "sels" are the elements to keep (a selector, or [selector, index or
# indexes]); "css" and "js" tidy the page first; "pad" adds room around it; "h" cuts it off at that height.
PAGES = [
    {"url": "/app/channels?project=$P&tab=widgets&page=customize", "pieces": {
        "launcher": {"sels": [".ca-ln.wc-ln"], "pad": 30, "css": ".wc-fr-site,.wc-spotline{width:600px!important;max-width:none!important;overflow:visible!important;padding-right:80px!important;padding-bottom:80px!important}.wc-col,.wc-board,.wc-fr,.wc-site{overflow:visible!important}.wc-ln{max-width:none!important;width:auto!important;flex:none!important;outline:0!important}.wc-ed{max-width:none!important;overflow:visible!important;outline:0!important;border-color:transparent!important;background:transparent!important;box-shadow:none!important}"},
        "widget": {"sels": [[".wc-col .ca-w", 1]], "h": 215, "css": ".wc-ed,.wc-ed *{outline:0!important;border-color:transparent!important;background:transparent!important;box-shadow:none!important}"}}},
    {"url": "/app/channels?project=$P&tab=widgets&page=install", "pieces": {
        "code": {"sels": [".ib-code"], "pad": 2, "css": ".ib-steps{width:480px!important}.ib-foot{display:none!important}",
                 "js": "() => { document.querySelectorAll('#ib-code .ib-s')[0].textContent = '\"https://widget.deskhoot.com/widget/v1.js\"'; }"}}},
    {"url": "/app/channels?project=$P&tab=widgets&page=autopilot", "pieces": {
        "ap-head": {"sels": [".ap-card-head"], "pad": 4, "css": ".ap-form{width:330px!important}"}}},
    {"url": "/app/channels?project=$P&tab=emails", "pieces": {
        # The picture never shows the test project's real address: it is swapped for a DeskHoot one first.
        "email-addr": {"sels": [[".ea-row .ea-name", 0], [".ea-row .ea-at", 0]], "pad": 4,
                       "js": "() => { const at = document.querySelector('.ea-row .ea-at .ea-mono'); if (at) at.innerHTML = '<span>support</span><em>@help.deskhoot.com</em>'; }"}}},
    {"url": "/app/conversations?project=$P", "click": ["button.conversation-row"], "pieces": {
        "convo-rows": {"sels": [["button.conversation-row", [3, 4]]]},
        "messages": {"sels": [["article.message.th-msg", [0, 1]]], "hide": [".ck-time"], "pad": 4,
                     "css": ".thread-area{max-width:440px!important}.ix-v-line,.message-footer{display:none!important}"}}},
    {"url": "/app/inboxes?project=$P", "pieces": {
        "inboxes": {"sels": [["article.ix-row .ix-tile", [0, 1, 2]], ["article.ix-row .ix-main", [0, 1, 2]]], "hide": [".wg-tag"], "pad": 8,
                    "css": ".ix-row{padding-top:6px!important;padding-bottom:6px!important;min-height:0!important}.ix-main p{display:none!important}"}}},
    {"url": "/app/ai?project=$P&tab=try", "pieces": {
        "ai-preview": {"sels": [".ai-preview"], "h": 210}}},
    {"url": "/app/integrations?project=$P&tab=integrations", "pieces": {
        "logo-0": {"sels": [[".ig-foot .sc-logo", 0]], "pad": 2},
        "logo-1": {"sels": [[".ig-foot .sc-logo", 1]], "pad": 2},
        "logo-2": {"sels": [[".ig-foot .sc-logo", 2]], "pad": 2}}},
    {"url": "/app/customers?project=$P", "pieces": {
        "customer": {"sels": [["table.customers-table tbody tr td:first-child .row", 0], ["table.customers-table tbody tr .chip", 0]], "pad": 8,
                     "css": "table.customers-table td:first-child{width:200px!important}"}}},
    {"url": "/app/analytics?project=$P", "vw": 560, "pieces": {
        "chart": {"sels": ["#overview-sessions-chart"], "pad": 10}}},
    {"url": "/app/billing?project=$P", "pieces": {
        "plan": {"sels": [".billing-plan .billing-card-head", ".billing-plan h2", ".billing-plan .billing-price"], "pad": 6,
                 "css": ".billing-plan{width:320px!important;max-width:320px!important}.billing-hero{display:block!important}"}}},
    {"url": "/app/settings?project=$P&tab=identity", "pieces": {
        "key-row": {"sels": [".integration-row"], "pad": 4, "css": ".settings-layout .stack{width:340px!important}"}}},
]

# How each card shows its piece: ("piece", name, scale), ("plate", name, scale, padding) for a piece on a
# small card, ("rise", name, scale, class) for a tall piece coming up from the bottom edge, ("row", names,
# scale) for several side by side, ("html", markup).
CARDS = {
    "quickstart": ("piece", "launcher", 1.0),
    "answer": ("piece", "messages", 0.58),
    "autopilot-start": ("plate", "ap-head", 0.74, "4px 6px"),
    "install": ("piece", "code", 0.58, "sh"),
    "widgets": ("rise", "widget", 0.74, "white"),
    "email": ("plate", "email-addr", 1.0, "10px 16px"),
    "conversations": ("plate", "convo-rows", 0.7, "0"),
    "team": ("piece", "inboxes", 0.7),
    "autopilot": ("rise", "ai-preview", 0.62, "card"),
    "tools": ("row", ["logo-0", "logo-1", "logo-2"], 1.25),
    "customers": ("plate", "customer", 0.68, "6px 8px"),
    "analytics": ("piece", "chart", 0.5),
    "billing": ("plate", "plan", 0.72, "8px 12px"),
    "sdk": ("html", '<span class="plate code"><i>window</i>.DeskHoot.<b>open</b>()</span>'),
    "api": ("plate", "key-row", 0.7, "2px 6px"),
}

ISOLATE = """*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}
html,body{background:transparent!important}
body *{visibility:hidden!important}
.dhk,.dhk *{visibility:visible!important}
.dhx,.dhx *{visibility:hidden!important}"""
MARK = """([sels, hide]) => { const els = []; for (const s of sels) { const [sel, idx] = Array.isArray(s) ? s : [s, null]; const all = [...document.querySelectorAll(sel)]; const pick = idx === null ? all : (Array.isArray(idx) ? idx.map(i => all[i]) : [all[idx]]); pick.filter(Boolean).forEach(e => els.push(e)); } if (!els.length) return 0; (hide || []).forEach(h => els.forEach(e => e.querySelectorAll(h).forEach(x => x.classList.add('dhx')))); els.forEach(e => e.classList.add('dhk')); els[0].scrollIntoView({block: 'center', inline: 'nearest'}); return els.length; }"""
RECT = """() => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; document.querySelectorAll('.dhk').forEach(e => { const r = e.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }); return [x0, y0, x1, y1]; }"""
THEME = {
    "light": {"card": "#fff", "line": "#e7e8eb", "ink": "#172033", "muted": "#6b7280", "blue": "#1749d3",
              "plate": "0 10px 24px -14px rgba(20,30,60,.35)", "drop": "0 10px 14px rgba(20,30,60,.16)", "rise": "0 0 24px -6px rgba(20,30,60,.3)"},
    "dark": {"card": "#17171a", "line": "#26262c", "ink": "#ececef", "muted": "#94949c", "blue": "#8cadff",
             "plate": "0 10px 24px -12px #000", "drop": "0 10px 14px #0009", "rise": "0 0 24px -6px #000"},
}
STAGE = """<!doctype html><meta charset="utf-8"><style>
html,body{{margin:0;background:transparent}}
.stage{{width:{W}px;height:{H}px;display:grid;place-items:center;overflow:hidden}}
img{{display:block}}
.plate{{display:block;background:{card};border:1px solid {line};border-radius:12px;box-shadow:{plate};overflow:hidden}}
.sh{{filter:drop-shadow({drop})}}
.rise{{align-self:end;height:128px;overflow:hidden;padding:0 20px}}
.rise span{{display:block;overflow:hidden;box-shadow:0 0 0 1px {line},{rise}}}
.white{{background:#fff;border-radius:13px 13px 0 0}}
.card{{background:{card};border-radius:10px 10px 0 0}}
.row{{display:flex;gap:14px}}
.code{{padding:12px 16px;font:500 13.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:{ink}}}
.code i{{font-style:normal;color:{muted}}}.code b{{font-weight:600;color:{blue}}}
</style><div class="stage">{body}</div>"""


async def cut_pieces(browser, args, tmp, wanted):
    cookies = json.loads(Path(args.cookies).read_text())
    sizes = {}

    async def one(theme, page_spec):
        pieces = {n: p for n, p in page_spec["pieces"].items() if n in wanted}
        if not pieces:
            return
        ctx = await browser.new_context(viewport={"width": page_spec.get("vw", 1280), "height": 900}, device_scale_factor=SCALE,
                                        color_scheme=theme, bypass_csp=True)
        await ctx.add_cookies([{"name": c["name"], "value": c["value"], "url": args.base} for c in cookies])

        async def guard(route):
            await (route.continue_() if route.request.method in ("GET", "HEAD", "OPTIONS") else route.abort())
        await ctx.route("**/*", guard)
        pg = await ctx.new_page()
        await pg.goto(args.base + page_spec["url"].replace("$P", args.project))
        await pg.wait_for_timeout(6000)
        await pg.evaluate(f"document.documentElement.dataset.theme='{theme}'")
        for sel in page_spec.get("click", []):
            await pg.locator(sel).first.click(timeout=15000)
            await pg.wait_for_timeout(2000)
        for name, pc in pieces.items():
            await pg.evaluate("() => document.querySelectorAll('.dhk,.dhx').forEach(e => e.classList.remove('dhk','dhx'))")
            style = await pg.add_style_tag(content=ISOLATE + pc.get("css", ""))
            if pc.get("js"):
                await pg.evaluate(pc["js"])
            found = 0
            for _ in range(6):  # the page may still be loading
                found = await pg.evaluate(MARK, [pc["sels"], pc.get("hide")])
                if found:
                    break
                await pg.wait_for_timeout(2500)
            if not found:
                raise SystemExit(f"{name}: nothing matched {pc['sels']} on {page_spec['url']}")
            await pg.wait_for_timeout(400)
            x0, y0, x1, y1 = await pg.evaluate(RECT)
            pad = pc.get("pad", 0)
            x0, y0, x1, y1 = x0 - pad, y0 - pad, x1 + pad, y1 + pad
            if pc.get("h"):
                y1 = min(y1, y0 + pc["h"])
            await pg.screenshot(path=str(tmp / f"{name}-{theme}.png"), omit_background=True,
                                clip={"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0})
            sizes[name] = round(x1 - x0)
            await style.evaluate("e => e.remove()")
        await ctx.close()

    await asyncio.gather(*[one(t, p) for t in THEME for p in PAGES])
    return sizes


def card_html(spec, theme, tmp, sizes):
    def img(name, scale):
        data = base64.b64encode((tmp / f"{name}-{theme}.png").read_bytes()).decode()
        return f'<img style="width:{round(sizes[name] * scale)}px" src="data:image/png;base64,{data}">'
    kind = spec[0]
    if kind == "html":
        return spec[1]
    if kind == "row":
        return '<span class="row">' + "".join(img(n, spec[2]) for n in spec[1]) + "</span>"
    if kind == "plate":
        return f'<span class="plate" style="padding:{spec[3]}">{img(spec[1], spec[2])}</span>'
    if kind == "rise":
        return f'<span class="rise"><span class="{spec[3]}">{img(spec[1], spec[2])}</span></span>'
    cls = spec[3] if len(spec) > 3 else ""
    return f'<span class="{cls}">{img(spec[1], spec[2])}</span>'


def piece_names(spec):
    return [] if spec[0] == "html" else (spec[1] if spec[0] == "row" else [spec[1]])


async def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("cards", nargs="*", help="cards to make (default: all)")
    ap.add_argument("--base", default="http://127.0.0.1:5090")
    ap.add_argument("--project", required=True)
    ap.add_argument("--cookies", required=True)
    args = ap.parse_args()
    cards = {n: CARDS[n] for n in (args.cards or CARDS)}
    wanted = {p for spec in cards.values() for p in piece_names(spec)}
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            sizes = await cut_pieces(browser, args, tmp, wanted)
            ctx = await browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=SCALE)
            pg = await ctx.new_page()
            for name, spec in cards.items():
                for theme, colours in THEME.items():
                    await pg.set_content(STAGE.format(W=W, H=H, body=card_html(spec, theme, tmp, sizes), **colours))
                    await pg.wait_for_timeout(150)
                    await pg.screenshot(path=str(OUT / f"{name}-{theme}.png"), omit_background=True)
                print(name, flush=True)
            await browser.close()


asyncio.run(main())
