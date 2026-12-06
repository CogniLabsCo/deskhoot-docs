/* DeskHoot docs: small page behaviours. Mintlify loads this file on every page.

   1. The welcome page's search box opens the docs search.

      Its row of icon tiles slides one tile to the left every 1.2 seconds, as on the website.

   2. The top bar always shows every section (Guides, Developers) as links, in place of the
      theme's dropdown.

   3. On wide screens the question for the Assistant is typed in a field in the top bar, with three
      questions to try for the part of the docs being read. The question is handed to the theme's
      own Assistant, which then opens as a dialog under the field (styles: "Ask a question" in
      style.css). Where the site has no Assistant, such as a local preview, nothing is added.

   4. A reader who is signed in to DeskHoot in this browser sees their own details where a page
      asks for them: their project ID in the examples in place of YOUR_PROJECT_ID, and their email
      in "Account created with email: ...". (In a local preview, links to the app also open the
      local app.)

      Writing a page:
        <span data-dh-signed-out>...</span>   shown to readers who are not signed in
        <span data-dh-signed-in>...</span>    shown to readers who are
        <a href="..." data-dh-email></a>      filled with the reader's email (any element works)

      How that stays private:
      - The docs ask the app (GET /api/v1/docs/context). The app answers only this site's address,
        only a signed-in browser, and only with the reader's own email, their project names and
        their public project IDs (the same IDs that sit in the page source of the customer's own
        website). No keys or secrets, and nothing about anyone else.
      - The sign-in cookie belongs to the app and scripts cannot read it. The docs never hold it.
      - Nothing the app returns is stored. It lives in this page's memory and is asked for again on
        the next visit. Only the reader's choice of project (a public ID) is remembered, for the tab.
      - Signed out, on another domain, or if anything fails: the examples keep their sample values.
      - A "Your project" line sits above each example that shows the ID, with a dropdown in the
        app's own style to pick between projects.
      - Values are written as plain text into the examples, never as markup. */
(() => {
  "use strict";

  // ---- 1. Search box on the welcome page -------------------------------------------------
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-dh-search]")) return;
    (document.querySelector("#search-bar-entry") || document.querySelector('button[aria-label="Open search"]'))?.click();
  });

  // The icon row above the welcome page's title (styles: .dh-tile in style.css). Each tile's place is
  // its data-s. The row is looked up on every tick because moving between pages rebuilds it. Still when
  // the reader asks for less motion or the tab is hidden.
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let tileRow = null;
  let tileOffset = 0;
  setInterval(() => {
    const row = document.querySelector(".dh-tiles");
    if (!row || lessMotion.matches || document.hidden) return;
    if (row !== tileRow) [tileRow, tileOffset] = [row, 0];
    const tiles = [...row.children];
    const n = tiles.length;
    tileOffset = (tileOffset + 1) % n;
    tiles.forEach((tile, i) => {
      const slot = (i - tileOffset + n) % n;
      const wasOut = tile.dataset.s === "out";
      tile.dataset.s = slot < 4 ? String(slot) : slot === n - 1 ? "out" : wasOut ? "jump" : "";
    });
  }, 1200);

  // ---- 2. Every section in the top bar ---------------------------------------------------
  // Keep in step with the tabs in docs.json: [name, first page, is this address inside it].
  const inDevelopers = (path) => /^\/(sdk|api-reference)(\/|$)/.test(path);
  const SECTIONS = [
    ["Guides", "/", (path) => !inDevelopers(path)],
    ["Developers", "/sdk/overview", inDevelopers],
  ];
  function showSections() {
    const names = SECTIONS.map(([name]) => name);
    for (const button of document.querySelectorAll("#navbar button")) {
      // The theme's section dropdown is the button that reads as one of the section names.
      if (!names.includes(button.textContent.trim())) continue;
      let bar = button.nextElementSibling;
      if (!bar || !bar.classList.contains("dh-sections")) {
        bar = document.createElement("nav");
        bar.className = "dh-sections";
        bar.setAttribute("aria-label", "Sections");
        for (const [name, href] of SECTIONS) {
          const link = document.createElement("a");
          link.href = href;
          link.textContent = name;
          bar.append(link);
        }
        button.after(bar);
      }
      [...bar.children].forEach((link, i) => {
        const here = SECTIONS[i][2](location.pathname);
        if (here) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    }
  }
  const sectionsSoon = () => requestAnimationFrame(showSections);
  const watchSections = () => {
    showSections();
    new MutationObserver(sectionsSoon).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "complete") setTimeout(watchSections, 200);
  else window.addEventListener("load", () => setTimeout(watchSections, 200));

  // ---- 3. Ask a question from the top bar ------------------------------------------------
  // Three questions to try for each part of the docs, chosen by the first part of the address.
  const ASK = {
    "": ["How do I add chat to my website?", "How does AutoPilot answer customers?", "How do I invite my team?"],
    install: ["Where do I paste the code?", "The chat button isn't showing", "How do I install on Shopify?"],
    widgets: ["How do I change the widget's colour?", "How do chats reach the right inbox?", "Which websites can show my widget?"],
    email: ["How do I add a support email address?", "How do I connect my own domain?", "How do I forward my existing address?"],
    conversations: ["How do I assign a conversation?", "How do quick replies work?", "What happens when I go Away?"],
    team: ["How do I invite a teammate?", "What can each role do?", "How are conversations assigned?"],
    autopilot: ["How do I turn AutoPilot on?", "What can AutoPilot learn from?", "When does AutoPilot hand off to a person?"],
    tools: ["How do I connect Stripe?", "How do approvals work?", "How do I set up a webhook?"],
    customers: ["How do I block a customer?", "What is a verified customer?", "How do I export my customers?"],
    analytics: ["What do the Analytics numbers mean?", "How is response time measured?", "How do I export my customers?"],
    account: ["How does billing work?", "How do I create an API key?", "How do I add another project?"],
    sdk: ["How do I open the chat from my own button?", "How do I verify my users?", "Which events can I listen to?"],
    "api-reference": ["How do I make my first API request?", "How do I check a request's signature?", "How does pagination work?"],
  };
  const askList = () => ASK[location.pathname.split("/")[1]] || ASK[""];
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const askWide = matchMedia("(min-width: 1025px)");
  const askOn = () => askWide.matches && document.documentElement.classList.contains("dh-ask-on");
  const sheet = () => document.querySelector("#chat-assistant-sheet");
  const panelOpen = () => sheet()?.getAttribute("aria-hidden") === "false";
  const closePanel = () => sheet()?.querySelector(".chat-assistant-sheet-header button:last-child")?.click();

  // Hand a question to the theme's Assistant: put it in its box and press its send button.
  function sendQuestion(text) {
    text = text.trim();
    const panel = sheet();
    const box = (panelOpen() && panel.querySelector("textarea")) || document.querySelector(".chat-assistant-floating-input textarea") || panel?.querySelector("textarea");
    if (!text || !box) return;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
    // The send button switches on once the Assistant has drawn the new text.
    let tries = 0;
    const press = () => {
      const button = (box.closest(".chat-assistant-floating-input") || panel)?.querySelector(".chat-assistant-send-button:not([disabled])");
      if (button) button.click();
      else if (++tries < 20) setTimeout(press, 50);
    };
    setTimeout(press, 30);
  }

  // The questions to try, as buttons. Shown under the field and in the empty dialog.
  function questions(list, onPick) {
    list.replaceChildren(
      ...askList().map((text, i) => {
        const row = make("button", "dh-ask-q", text);
        row.type = "button";
        row.id = `${list.id}-${i}`;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", "false");
        return row;
      }),
    );
    if (list.dataset.wired) return;
    list.dataset.wired = "1";
    // Keep the typing place where it is while a question is clicked.
    list.addEventListener("pointerdown", (event) => event.preventDefault());
    list.addEventListener("click", (event) => {
      const row = event.target.closest(".dh-ask-q");
      if (row) onPick(row.textContent);
    });
  }

  let askBar = null; // { root, input, list, path } once the field is built
  function buildAsk() {
    const root = make("div", "dh-ask");
    root.setAttribute("role", "search");
    const field = make("label", "dh-ask-field");
    const input = make("input", "dh-ask-input");
    input.type = "text";
    input.placeholder = "Ask a question";
    input.autocomplete = "off";
    input.enterKeyHint = "send";
    input.setAttribute("aria-label", "Ask a question");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", "dh-ask-list");
    const key = make("kbd", "", /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘I" : "Ctrl I");
    const send = make("button", "dh-ask-send");
    send.type = "button";
    send.setAttribute("aria-label", "Send");
    const mark = make("i", "dh-ask-mark");
    mark.setAttribute("aria-hidden", "true");
    field.append(mark, input, key, send);
    const menu = make("div", "dh-ask-menu");
    const list = make("div");
    list.id = "dh-ask-list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "Try asking");
    menu.append(make("small", "", "Try asking"), list);
    root.append(field, menu);

    const rows = () => [...list.children];
    const picked = () => rows().find((row) => row.getAttribute("aria-selected") === "true");
    const pick = (row) => {
      rows().forEach((r) => r.setAttribute("aria-selected", String(r === row)));
      if (row) input.setAttribute("aria-activedescendant", row.id);
      else input.removeAttribute("aria-activedescendant");
    };
    const typed = () => input.value.trim() !== "";
    const state = () => {
      const focused = document.activeElement === input;
      root.toggleAttribute("data-open", focused);
      root.toggleAttribute("data-typed", typed());
      input.setAttribute("aria-expanded", String(focused && !typed()));
      if (!focused || typed()) pick(null);
    };
    const go = (text) => {
      sendQuestion(text);
      input.value = "";
      input.blur();
      state();
    };
    input.addEventListener("focus", state);
    input.addEventListener("blur", state);
    input.addEventListener("input", state);
    input.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (event.key === "Enter") {
        const text = typed() ? input.value : picked()?.textContent;
        if (!text) return;
        event.preventDefault();
        go(text);
      } else if (event.key === "Escape") {
        input.blur();
      } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !typed()) {
        event.preventDefault();
        const all = rows();
        const at = all.indexOf(picked());
        const to = event.key === "ArrowDown" ? (at + 1) % all.length : (at < 0 ? all.length : at) - 1;
        pick(all[(to + all.length) % all.length]);
      }
    });
    send.addEventListener("click", () => typed() && go(input.value));
    questions(list, go);
    return { root, input, list, path: location.pathname };
  }

  // The Assistant's own box grows from two lines; in the dialog it starts at one.
  const fitting = new WeakSet();
  function fit(box) {
    if (fitting.has(box) || !askOn() || !panelOpen()) return;
    fitting.add(box);
    box.style.setProperty("height", "0px", "important");
    const height = Math.max(32, Math.min(box.scrollHeight, 152));
    box.style.setProperty("height", height + "px", "important");
    queueMicrotask(() => fitting.delete(box));
  }
  const fitted = new WeakSet();
  function tidyPanel() {
    const panel = sheet();
    const column = panel?.firstElementChild;
    const foot = column?.lastElementChild;
    if (!foot) return;
    // The questions to try, for the dialog before its first question.
    let block = column.querySelector(":scope > .dh-ask-try");
    if (!block) {
      block = make("div", "dh-ask-try");
      const list = make("div");
      list.id = "dh-ask-try-list";
      list.setAttribute("role", "listbox");
      list.setAttribute("aria-label", "Try asking");
      block.append(make("small", "", "Try asking"), list);
      foot.before(block);
    }
    const list = block.lastElementChild;
    if (list.dataset.path !== location.pathname) {
      list.dataset.path = location.pathname;
      questions(list, sendQuestion);
    }
    const box = panel.querySelector("textarea");
    if (box && !fitted.has(box)) {
      fitted.add(box);
      new MutationObserver(() => fit(box)).observe(box, { attributes: true, attributeFilter: ["style"] });
      box.addEventListener("input", () => fit(box));
    }
    if (!fitted.has(panel)) {
      fitted.add(panel);
      // Opening the dialog gives the box its real width; measure it again then.
      new MutationObserver(() => requestAnimationFrame(() => panel.querySelectorAll("textarea").forEach(fit))).observe(panel, { attributes: true, attributeFilter: ["aria-hidden"] });
    }
    if (box) fit(box);
  }

  function placeAsk() {
    // The theme's "Ask Assistant" link in the top bar marks where the Assistant exists.
    const entry = [...document.querySelectorAll("#navbar #assistant-entry-mobile")].find((button) => button.textContent.trim());
    const right = entry?.parentElement;
    const on = Boolean(right?.parentElement && sheet());
    document.documentElement.classList.toggle("dh-ask-on", on);
    if (!on) {
      askBar?.root.remove();
      return;
    }
    if (!askBar) askBar = buildAsk();
    if (askBar.root.nextElementSibling !== right) right.before(askBar.root);
    if (askBar.path !== location.pathname) {
      askBar.path = location.pathname;
      questions(askBar.list, () => {});
    }
    if (!document.querySelector("body > .dh-ask-dim")) {
      const dim = make("div", "dh-ask-dim");
      dim.addEventListener("click", closePanel);
      document.body.append(dim);
    }
    tidyPanel();
  }
  let askQueued = false;
  const askSoon = () => {
    if (askQueued) return;
    askQueued = true;
    requestAnimationFrame(() => {
      askQueued = false;
      placeAsk();
    });
  };
  const watchAsk = () => {
    placeAsk();
    new MutationObserver(askSoon).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "complete") setTimeout(watchAsk, 200);
  else window.addEventListener("load", () => setTimeout(watchAsk, 200));

  // The shortcut on the field's keycap puts the typing place in the field. With the dialog open it
  // is left to the theme, which closes it. Escape closes the dialog too.
  window.addEventListener(
    "keydown",
    (event) => {
      if (!askOn() || !askBar) return;
      if (event.key === "Escape" && panelOpen() && document.activeElement !== askBar.input) return closePanel();
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "i" || panelOpen()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      askBar.input.focus();
    },
    true,
  );

  // ---- 4. Your own details on the page ---------------------------------------------------
  const host = location.hostname;
  const local = host === "localhost" || host === "127.0.0.1" || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host);
  // The app sits beside the docs. Anywhere else (a preview address, a copy of the site) asks nothing.
  const APP = local ? `${location.protocol}//${host}:5090` : host.endsWith(".deskhoot.com") ? "https://app.deskhoot.com" : "";
  if (!APP) return;

  const SAMPLE_ID = "YOUR_PROJECT_ID";
  const SAMPLE_HOST = "https://widget.deskhoot.com";
  const CHOICE = "dh-docs-project";
  const PROJECT_ID = /^prj_[A-Za-z0-9_-]{8,64}$/;
  const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}$/;

  let details = null; // { email, projects: [{ name, id }], widgetHost } while signed in, otherwise null
  let asked = 0;
  let asking = false;
  const seen = new WeakMap(); // text node -> { sample, shown }

  // Keep only what has exactly the expected shape; anything else reads as signed out.
  function accept(body) {
    if (!body || body.signed_in !== true || !Array.isArray(body.projects)) return null;
    const projects = body.projects
      .filter((p) => p && typeof p.name === "string" && typeof p.project_id === "string" && PROJECT_ID.test(p.project_id))
      .slice(0, 50)
      .map((p) => ({ name: p.name.slice(0, 120), id: p.project_id }));
    const email = typeof body.email === "string" && EMAIL.test(body.email) ? body.email : "";
    if (!projects.length && !email) return null;
    let widgetHost = SAMPLE_HOST;
    try {
      const url = new URL(body.widget_url);
      if (url.protocol === "https:" || (local && url.protocol === "http:")) widgetHost = url.origin;
    } catch {}
    return { email, projects, widgetHost };
  }

  async function ask() {
    if (asking) return;
    asking = true;
    asked = Date.now();
    let next = null;
    try {
      const response = await fetch(APP + "/api/v1/docs/context", { credentials: "include", cache: "no-store", mode: "cors", referrerPolicy: "no-referrer" });
      if (response.ok) next = accept(await response.json());
    } catch {}
    asking = false;
    details = next;
    show();
  }

  // Ask again when the reader comes back to the tab, so signing in or out elsewhere shows here.
  const askIfStale = (after) => Date.now() - asked > after && ask();

  function chosen() {
    if (!details) return null;
    let id = "";
    try {
      id = sessionStorage.getItem(CHOICE) || "";
    } catch {}
    return details.projects.find((p) => p.id === id) || details.projects[0] || null;
  }

  // Signed-in and signed-out wording is both on the page; style.css shows the one that applies.
  function showAccount() {
    const state = details ? "in" : "out";
    if (document.documentElement.dataset.dhSigned !== state) document.documentElement.dataset.dhSigned = state;
    const email = details ? details.email : "";
    for (const slot of document.querySelectorAll("[data-dh-email]")) if (slot.textContent !== email) slot.textContent = email;
  }

  function personal(sample, project) {
    let text = sample.split(SAMPLE_ID).join(project.id);
    if (details.widgetHost !== SAMPLE_HOST) text = text.split(SAMPLE_HOST).join(details.widgetHost);
    return text;
  }

  // Swap sample values for the reader's own in every example on the page. Returns the examples
  // (whole code blocks) that show a project ID, so each can carry its own project picker.
  function fill() {
    const project = chosen();
    const examples = new Set();
    for (const block of document.querySelectorAll("#content pre, #content code")) {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        let record = seen.get(node);
        // The page put new text in this node (a tab switch, a re-render): start from that.
        if (record && node.nodeValue !== record.shown && node.nodeValue !== record.sample) record = null;
        const sample = record ? record.sample : node.nodeValue;
        const hasId = sample.includes(SAMPLE_ID);
        if (!hasId && !sample.includes(SAMPLE_HOST)) continue;
        const example = hasId && (block.closest(".code-group") || block.closest(".code-block"));
        if (example) examples.add(example);
        const shown = project ? personal(sample, project) : sample;
        seen.set(node, { sample, shown });
        if (node.nodeValue !== shown) node.nodeValue = shown;
      }
    }
    return examples;
  }

  // ---- The picker above each example ------------------------------------------------------
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const icon = (d) => {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
    return svg;
  };
  const CHEVRON = "m6 9 6 6 6-6";
  const CHECK = "M20 6 9 17l-5-5";
  let dropdowns = 0;

  // The list opens in the browser's top layer (the Popover API), so nothing on the page can clip it
  // or sit on top of it. It is placed under its button, or above when there is no room below.
  const topLayer = typeof HTMLElement.prototype.showPopover === "function";
  let opened = null;

  function place() {
    if (!opened || !topLayer) return;
    const panel = opened.querySelector(".dh-dd-panel");
    const box = opened.querySelector(".dh-dd-trigger").getBoundingClientRect();
    panel.style.minWidth = box.width + "px";
    const height = panel.offsetHeight;
    const below = innerHeight - box.bottom - 14;
    const up = height > below && box.top - 14 > below;
    panel.style.left = Math.max(8, Math.min(box.left, innerWidth - panel.offsetWidth - 8)) + "px";
    panel.style.top = (up ? box.top - 6 - height : box.bottom + 6) + "px";
  }

  function close(dropdown, refocus) {
    if (!dropdown) return;
    const trigger = dropdown.querySelector(".dh-dd-trigger");
    const panel = dropdown.querySelector(".dh-dd-panel");
    if (topLayer && panel.matches(":popover-open")) panel.hidePopover();
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (opened === dropdown) opened = null;
    if (refocus) trigger.focus();
  }
  const closeAll = (except) => document.querySelectorAll(".dh-dd").forEach((d) => d !== except && close(d));

  function open(dropdown) {
    closeAll(dropdown);
    const panel = dropdown.querySelector(".dh-dd-panel");
    panel.hidden = false;
    if (topLayer) panel.showPopover();
    dropdown.querySelector(".dh-dd-trigger").setAttribute("aria-expanded", "true");
    opened = dropdown;
    place();
    (panel.querySelector('[aria-selected="true"]') || panel.querySelector('[role="option"]'))?.focus({ preventScroll: true });
  }
  addEventListener("scroll", place, { capture: true, passive: true });
  addEventListener("resize", place);

  function choose(id) {
    try {
      sessionStorage.setItem(CHOICE, id);
    } catch {}
    show();
  }

  // A dropdown in the app's own style: a button, and a list of options that opens under it.
  function dropdown(projects) {
    const id = "dh-dd-" + ++dropdowns;
    const root = el("div", "dh-dd");
    const trigger = el("button", "dh-dd-trigger");
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", id);
    trigger.setAttribute("aria-label", "Project used in the examples");
    trigger.append(el("span", "dh-dd-value"), icon(CHEVRON));
    const panel = el("div", "dh-dd-panel");
    panel.hidden = true;
    if (topLayer) panel.setAttribute("popover", "manual");
    const list = el("div", "dh-dd-list");
    list.id = id;
    list.setAttribute("role", "listbox");
    for (const project of projects) {
      const option = el("button");
      option.type = "button";
      option.setAttribute("role", "option");
      option.dataset.id = project.id;
      const mark = el("span", "dh-dd-mark");
      mark.append(icon(CHECK));
      option.append(el("span", "", project.name), mark);
      list.append(option);
    }
    panel.append(list);
    root.append(trigger, panel);

    const options = () => [...list.querySelectorAll('[role="option"]')];
    trigger.addEventListener("click", () => (panel.hidden ? open(root) : close(root)));
    trigger.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      open(root);
    });
    list.addEventListener("click", (event) => {
      const option = event.target.closest('[role="option"]');
      if (!option) return;
      close(root, true);
      choose(option.dataset.id);
    });
    list.addEventListener("keydown", (event) => {
      const all = options();
      const at = all.indexOf(document.activeElement);
      let to = -1;
      if (event.key === "ArrowDown") to = Math.min(at + 1, all.length - 1);
      else if (event.key === "ArrowUp") to = Math.max(at - 1, 0);
      else if (event.key === "Home") to = 0;
      else if (event.key === "End") to = all.length - 1;
      else if (event.key === "Escape") close(root, true);
      else if (event.key === "Tab") close(root);
      else if (event.key.length === 1 && /\S/.test(event.key)) {
        // Type a letter to jump to the next project that starts with it.
        const letter = event.key.toLowerCase();
        const order = [...all.slice(at + 1), ...all.slice(0, at + 1)];
        to = all.indexOf(order.find((o) => o.textContent.trim().toLowerCase().startsWith(letter)));
      }
      if (event.key === "Escape") event.stopPropagation();
      if (to < 0) return;
      event.preventDefault();
      all[to].focus();
    });
    return root;
  }
  document.addEventListener("pointerdown", (event) => !event.target.closest?.(".dh-dd") && closeAll(), true);

  // Put a picker above every example that shows a project ID, and take away the ones left over.
  function showPickers(examples) {
    const project = chosen();
    // Signed in but in no project yet: there is no ID to offer, so no picker.
    if (details && !project) examples = new Set();
    const kind = !project ? "out" : details.projects.length === 1 ? "one" : "many:" + details.projects.map((p) => p.id).join(",");
    for (const picker of document.querySelectorAll(".dh-you")) if (!examples.has(picker.nextElementSibling)) picker.remove();
    for (const example of examples) {
      let picker = example.previousElementSibling;
      if (!picker || !picker.classList.contains("dh-you")) {
        picker = el("div", "dh-you not-prose");
        example.before(picker);
      }
      if (picker.dataset.kind !== kind) {
        // Build once per state, so an open list is never rebuilt under the reader.
        picker.dataset.kind = kind;
        picker.classList.toggle("dh-you-out", !project);
        const parts = [el("span", "dh-you-dot")];
        if (!project) {
          const link = el("a", "", "Sign in");
          link.href = APP + "/login";
          link.target = "_blank";
          link.rel = "noopener";
          const text = el("span");
          text.append(link, " to see your own project ID here");
          parts.push(text);
        } else if (details.projects.length === 1) {
          const text = el("span");
          text.append("Your project ", el("b", "dh-you-name"));
          parts.push(text);
        } else {
          parts.push(el("span", "", "Your project"), dropdown(details.projects));
        }
        picker.replaceChildren(...parts);
      }
      if (!project) continue;
      const name = picker.querySelector(".dh-you-name, .dh-dd-value");
      if (name && name.textContent !== project.name) name.textContent = project.name;
      for (const option of picker.querySelectorAll('[role="option"]')) {
        const selected = String(option.dataset.id === project.id);
        if (option.getAttribute("aria-selected") !== selected) option.setAttribute("aria-selected", selected);
      }
    }
  }

  // Pages link to places in the app at its public address. In a local preview, open the local app.
  const PUBLIC_APP = "https://app.deskhoot.com";
  function pointAtLocalApp() {
    if (!local) return;
    for (const link of document.querySelectorAll(`a[href^="${PUBLIC_APP}"]`)) link.href = APP + link.getAttribute("href").slice(PUBLIC_APP.length);
  }

  let queued = false;
  function show() {
    queued = false;
    pointAtLocalApp();
    showAccount();
    showPickers(fill());
  }
  const showSoon = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(show);
  };

  // Copy buttons copy the example as written; when it shows the reader's ID, copy what they see.
  document.addEventListener(
    "click",
    (event) => {
      const button = event.target.closest?.(".code-block button");
      if (!button || !details || !String(button.className).includes("copy-button")) return;
      const pre = button.closest(".code-block")?.querySelector("pre");
      const project = chosen();
      if (!pre || !project || !pre.textContent.includes(project.id)) return;
      const text = pre.textContent.replace(/\n$/, "");
      setTimeout(() => navigator.clipboard?.writeText(text).catch(() => {}), 0);
    },
    true,
  );

  function start() {
    new MutationObserver(showSoon).observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && askIfStale(5000));
    window.addEventListener("focus", () => askIfStale(5000));
    window.addEventListener("pageshow", (event) => event.persisted && ask());
    show();
    ask();
  }
  // Wait for the page to finish building itself before touching its text.
  if (document.readyState === "complete") setTimeout(start, 300);
  else window.addEventListener("load", () => setTimeout(start, 300));
})();
