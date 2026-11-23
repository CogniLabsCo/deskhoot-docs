/* DeskHoot docs: two small page behaviours. Mintlify loads this file on every page.

   1. The welcome page's search box opens the docs search.

   2. A reader who is signed in to DeskHoot in this browser sees their own project ID in the
      examples, in place of YOUR_PROJECT_ID. (In a local preview, links to the app also open the
      local app.)

      How that stays private:
      - The docs ask the app (GET /api/v1/docs/context). The app answers only this site's address,
        only a signed-in browser, and only with project names and public project IDs, which are the
        same IDs that sit in the page source of the customer's own website. No keys, no emails.
      - The sign-in cookie belongs to the app and scripts cannot read it. The docs never hold it.
      - Nothing the app returns is stored. It lives in this page's memory and is asked for again on
        the next visit. Only the reader's choice of project (a public ID) is remembered, for the tab.
      - Signed out, on another domain, or if anything fails: the examples keep their sample values.
      - Values are written as plain text into the examples, never as markup. */
(() => {
  "use strict";

  // ---- 1. Search box on the welcome page -------------------------------------------------
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-dh-search]")) return;
    (document.querySelector("#search-bar-entry") || document.querySelector('button[aria-label="Open search"]'))?.click();
  });

  // ---- 2. Your project in the examples ---------------------------------------------------
  const host = location.hostname;
  const local = host === "localhost" || host === "127.0.0.1" || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host);
  // The app sits beside the docs. Anywhere else (a preview address, a copy of the site) asks nothing.
  const APP = local ? `${location.protocol}//${host}:5090` : host.endsWith(".deskhoot.com") ? "https://app.deskhoot.com" : "";
  if (!APP) return;

  const SAMPLE_ID = "YOUR_PROJECT_ID";
  const SAMPLE_HOST = "https://widget.deskhoot.com";
  const CHOICE = "dh-docs-project";
  const PROJECT_ID = /^prj_[A-Za-z0-9_-]{8,64}$/;

  let details = null; // { projects: [{ name, id }], widgetHost } while signed in, otherwise null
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
    if (!projects.length) return null;
    let widgetHost = SAMPLE_HOST;
    try {
      const url = new URL(body.widget_url);
      if (url.protocol === "https:" || (local && url.protocol === "http:")) widgetHost = url.origin;
    } catch {}
    return { projects, widgetHost };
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
    return details.projects.find((p) => p.id === id) || details.projects[0];
  }

  function personal(sample, project) {
    let text = sample.split(SAMPLE_ID).join(project.id);
    if (details.widgetHost !== SAMPLE_HOST) text = text.split(SAMPLE_HOST).join(details.widgetHost);
    return text;
  }

  // Swap sample values for the reader's own in every example on the page. Returns whether the page has any.
  function fill() {
    const project = chosen();
    let any = false;
    for (const block of document.querySelectorAll("#content pre, #content code")) {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        let record = seen.get(node);
        // The page put new text in this node (a tab switch, a re-render): start from that.
        if (record && node.nodeValue !== record.shown && node.nodeValue !== record.sample) record = null;
        const sample = record ? record.sample : node.nodeValue;
        const hasId = sample.includes(SAMPLE_ID);
        if (!hasId && !sample.includes(SAMPLE_HOST)) continue;
        any = any || hasId;
        const shown = project ? personal(sample, project) : sample;
        seen.set(node, { sample, shown });
        if (node.nodeValue !== shown) node.nodeValue = shown;
      }
    }
    return any;
  }

  // The note in the corner. It is added to <body>, outside the page's own markup.
  let note = null;
  function showNote(any) {
    if (!note) {
      note = document.createElement("div");
      note.className = "dh-you";
      note.setAttribute("role", "status");
      document.body.append(note);
    }
    note.hidden = !any;
    if (!any) return;
    const project = chosen();
    const key = project ? "in:" + project.id + ":" + details.projects.length : "out";
    if (note.dataset.state === key) return;
    note.dataset.state = key;
    note.classList.toggle("dh-you-out", !project);
    const dot = document.createElement("span");
    dot.className = "dh-you-dot";
    const parts = [dot];
    if (!project) {
      const link = document.createElement("a");
      link.href = APP + "/login";
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Sign in";
      const text = document.createElement("span");
      text.append(link, " to see your own project ID in the examples");
      parts.push(text);
    } else if (details.projects.length === 1) {
      const text = document.createElement("span");
      const name = document.createElement("b");
      name.textContent = project.name;
      text.append("Examples use ", name);
      parts.push(text);
    } else {
      const label = document.createElement("label");
      label.htmlFor = "dh-you-project";
      label.textContent = "Examples use";
      const select = document.createElement("select");
      select.id = "dh-you-project";
      for (const p of details.projects) {
        const option = document.createElement("option");
        option.value = p.id;
        option.textContent = p.name;
        option.selected = p.id === project.id;
        select.append(option);
      }
      select.addEventListener("change", () => {
        try {
          sessionStorage.setItem(CHOICE, select.value);
        } catch {}
        show();
      });
      parts.push(label, select);
    }
    note.replaceChildren(...parts);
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
    showNote(fill());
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
