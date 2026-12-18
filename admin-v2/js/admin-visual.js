/* Admin V2 visual layer. Native equivalents of Glass Folder Cards and the
 * Radial Orbital Timeline, adapted to the existing authenticated dashboard.
 * No queries, writes, publication actions or alternate session handling. */
(function () {
  "use strict";
  const $ = (root, selector) => root.querySelector(selector);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  function icon(name) {
    const node = el("i", "fa-solid " + name);
    node.setAttribute("aria-hidden", "true");
    return node;
  }
  function button(label, className) {
    const node = el("button", className, label);
    node.type = "button";
    return node;
  }
  function init(hub, registrations) {
    if (!hub || hub.dataset.visualReady === "1") return false;
    const overview = $(hub, '[data-admin-hub-panel="overview"]');
    const sidebar = $(hub, ".admin-hub-sidebar");
    const nav = sidebar && $(sidebar, "nav");
    if (!overview || !nav) return false;
    hub.dataset.visualReady = "1";

    const brand = $(sidebar, ".admin-hub-brand");
    if (brand) {
      const mark = el("span", "as-admin-mark");
      mark.append(icon("fa-fingerprint"));
      const words = el("div", "as-admin-brand-words");
      words.append(el("strong", "", "Arquivo Sombrio"), el("small", "", "Administração"));
      brand.replaceChildren(mark, words);
    }
    const input = $(sidebar, ".admin-v2-easy-find input");
    if (input) {
      input.placeholder = "Buscar função…";
      const label = $(sidebar, ".admin-v2-easy-find label");
      if (label) label.textContent = "Buscar função";
    }
    // Keep only daily tools in the permanent menu. Secondary and legacy
    // controls remain accessible on demand, including through the existing search.
    const primaryViews = new Set(["overview", "content", "schedule", "voiceStudio"]);
    const primaryLinks = new Set(["./editorial/", "./campanhas.html"]);
    const secondary = el("details", "as-secondary-nav");
    const secondarySummary = el("summary", "as-secondary-summary");
    secondarySummary.append(icon("fa-ellipsis"), el("span", "", "Mais funções"), icon("fa-chevron-down"));
    const secondaryBody = el("div", "as-secondary-links");
    secondary.append(secondarySummary, secondaryBody);
    Array.from(nav.querySelectorAll(":scope > button[data-admin-hub-view]")).forEach(node => {
      if (!primaryViews.has(node.dataset.adminHubView)) secondaryBody.append(node);
    });
    const extras = $(nav, ".admin-v2-extra-nav");
    if (extras) {
      const secondaryExtras = el("div", "admin-v2-extra-nav");
      Array.from(extras.querySelectorAll("a,button")).forEach(node => {
        if (!primaryLinks.has(node.getAttribute("href"))) secondaryExtras.append(node);
      });
      if (secondaryExtras.childElementCount) secondaryBody.append(secondaryExtras);
      if (!extras.childElementCount) extras.remove();
    }
    nav.append(secondary);
    let beforeSearch = null;
    function syncSecondarySearch() {
      const searching = Boolean(input?.value.trim());
      if (searching) {
        if (beforeSearch === null) beforeSearch = secondary.open;
        // The existing search filters the moved controls before this listener.
        const matches = Array.from(secondaryBody.querySelectorAll("button[data-admin-hub-view],a,button")).some(node => !node.hidden);
        secondary.hidden = !matches;
        secondary.open = matches;
      } else {
        secondary.hidden = false;
        if (beforeSearch !== null) { secondary.open = beforeSearch; beforeSearch = null; }
      }
    }
    if (input) {
      input.addEventListener("input", syncSecondarySearch);
      input.addEventListener("keydown", event => { if (event.key === "Escape") syncSecondarySearch(); });
    }
    let legacyNarration;

    // On mobile the existing drawer still opens/closes through its original
    // toggle. Add a dismiss surface and avoid trapping invisible tab stops.
    const toggle = $(hub, ".admin-hub-menu-toggle");
    const scrim = button("", "as-admin-scrim");
    scrim.setAttribute("aria-label", "Fechar menu");
    scrim.hidden = true;
    sidebar.after(scrim);
    const mobile = matchMedia("(max-width: 980px)");
    function syncDrawer() {
      const open = hub.classList.contains("admin-hub-menu-open");
      scrim.hidden = !mobile.matches || !open;
      if (toggle) toggle.setAttribute("aria-expanded", String(mobile.matches && open));
      sidebar.inert = mobile.matches && !open;
    }
    scrim.onclick = () => { hub.classList.remove("admin-hub-menu-open"); syncDrawer(); toggle?.focus(); };
    hub.addEventListener("keydown", event => {
      if (event.key === "Escape" && mobile.matches && hub.classList.contains("admin-hub-menu-open")) scrim.click();
    });
    new MutationObserver(syncDrawer).observe(hub, {attributes:true, attributeFilter:["class"]});
    mobile.addEventListener?.("change", syncDrawer);
    syncDrawer();
    const scroller = $(hub, ".admin-hub-panels");
    if (scroller) {
      let active = $(scroller, "[data-admin-hub-panel]:not([hidden])");
      const panelChanges = new MutationObserver(() => {
        const next = $(scroller, "[data-admin-hub-panel]:not([hidden])");
        if (next !== active) { active = next; scroller.scrollTop = 0; }
      });
      Array.from(scroller.querySelectorAll(":scope > [data-admin-hub-panel]")).forEach(panel => {
        panelChanges.observe(panel, {attributes:true, attributeFilter:["hidden"]});
      });
    }

    // Existing tabs and sidebar controls remain the single navigation source.
    function go(key, feature) {
      const navButton = $(nav, '[data-admin-hub-view="' + key + '"]');
      if (navButton && secondary.contains(navButton)) secondary.open = true;
      (navButton || feature)?.click();
    }
    function category(key) {
      const tab = $(hub, '[data-admin-tab="' + key + '"]');
      if (!tab) return;
      go("content");
      tab.click();
    }

    function makeFolder(spec) {
      const root = el("article", "as-glass-folder as-folder-" + spec.tone);
      const tray = el("div", "as-folder-tray");
      const back = el("div", "as-folder-back");
      const art = el("span", "as-folder-art");
      back.append(art);
      const stack = el("div", "as-folder-stack");
      stack.id = "as-folder-" + spec.tone;
      const files = spec.files.map((file, index) => {
        const item = button("", "as-folder-file");
        item.style.setProperty("--index", index);
        item.style.setProperty("--fan", index - (spec.files.length - 1) / 2);
        item.append(icon(file.icon), el("span", "", file.label), icon("fa-arrow-up-right-from-square"));
        item.onclick = file.open;
        item.tabIndex = -1;
        item.setAttribute("aria-hidden", "true");
        stack.append(item);
        return item;
      });
      const front = button("", "as-folder-front");
      front.setAttribute("aria-controls", stack.id);
      front.setAttribute("aria-expanded", "false");
      front.setAttribute("aria-label", "Abrir pasta " + spec.label);
      const text = el("span", "as-folder-front-text");
      text.append(el("strong", "", spec.label), el("small", "", spec.files.length + " acessos"));
      const arrow = el("span", "as-folder-chevron");
      arrow.append(icon("fa-chevron-up"));
      front.append(text, arrow);
      tray.append(back, stack, front);
      root.append(tray);
      function setOpen(open) {
        root.classList.toggle("is-open", open);
        front.setAttribute("aria-expanded", String(open));
        front.setAttribute("aria-label", (open ? "Fechar" : "Abrir") + " pasta " + spec.label);
        files.forEach(file => {
          file.tabIndex = open ? 0 : -1;
          if (open) file.removeAttribute("aria-hidden"); else file.setAttribute("aria-hidden", "true");
        });
      }
      front.onclick = () => {
        const open = !root.classList.contains("is-open");
        const siblings = root.parentElement?.querySelectorAll(".as-glass-folder.is-open") || [];
        siblings.forEach(other => { if (other !== root) $(other, ".as-folder-front").click(); });
        setOpen(open);
        if (open) files[0]?.focus({preventScroll:true});
      };
      root.addEventListener("keydown", event => {
        if (event.key === "Escape" && root.classList.contains("is-open")) {
          event.stopPropagation(); setOpen(false); front.focus();
        }
      });
      return root;
    }

    function makeOrbit(metrics) {
      const card = el("section", "as-orbit-card");
      card.append(el("h3", "as-section-title", "Fluxo editorial"));
      const layout = el("div", "as-orbit-layout");
      const display = el("div", "as-orbit-map");
      display.setAttribute("aria-label", "Mapa de navegação editorial");
      const rings = el("div", "as-orbit-rings");
      const core = el("div", "as-orbit-core");
      core.append(icon("fa-fingerprint"));
      rings.append(core);
      display.append(rings);
      const detail = el("div", "as-orbit-detail");
      const nodes = [
        {key:"content",label:"Acervo",icon:"fa-folder-open",tone:"red",title:"Conteúdos e edição",description:"Localize e edite os arquivos das editorias."},
        {key:"schedule",label:"Agenda",icon:"fa-calendar-check",tone:"yellow",title:"Agendamentos",description:"Acompanhe as publicações programadas.",metric:"schedule",unit:"publicações agendadas"},
        {key:"feature",label:"Destaque",icon:"fa-star",tone:"ice",title:"Destaque da Home",description:"Organize os conteúdos que aparecem em destaque."},
        {key:"voiceStudio",label:"Voz",icon:"fa-wave-square",tone:"ice",title:"Arquivo Voz",description:"Acompanhe o fluxo de produção de áudio."}
      ].filter(node => $(nav, '[data-admin-hub-view="' + node.key + '"]'));
      if (!nodes.length) return null;
      const buttons = [];
      function select(index) {
        buttons.forEach((node, i) => {
          node.setAttribute("aria-pressed", String(i === index));
        });
        const item = nodes[index];
        detail.dataset.tone = item.tone;
        const heading = el("h4", "", item.title);
        const description = el("p", "", item.description);
        const action = button("", "as-orbit-action");
        action.append(el("span", "", "Abrir módulo"), icon("fa-arrow-right"));
        action.onclick = () => go(item.key, metrics[item.key]);
        const children = [heading];
        if (item.metric && metrics[item.metric]) {
          const count = $(metrics[item.metric], "span")?.textContent;
          if (count != null) {
            const value = el("div", "as-orbit-value");
            value.append(el("strong", "", count), el("span", "", item.unit));
            children.push(value);
          }
        }
        children.push(description, action);
        detail.replaceChildren(...children);
      }
      nodes.forEach((node, index) => {
        const b = button("", "as-orbit-node");
        b.dataset.tone = node.tone;
        b.style.setProperty("--angle", (index * 360 / nodes.length - 90) + "deg");
        b.setAttribute("aria-pressed", "false");
        const bubble = el("span", "as-orbit-bubble");
        bubble.append(icon(node.icon));
        b.append(bubble, el("span", "as-orbit-label", node.label));
        b.onclick = () => select(index);
        buttons.push(b); display.append(b);
      });
      select(0);
      layout.append(display, detail);
      card.append(layout);
      return card;
    }

    function render() {
      const original = $(overview, ".admin-hub-metrics");
      const grid = $(overview, ".admin-hub-grid");
      if (!original || !grid) return; // loading or error: preserve it
      if (original.dataset.visualized === "1") return;
      original.dataset.visualized = "1";
      const metrics = Object.fromEntries(Array.from(original.querySelectorAll("[data-go]")).map(b => [b.dataset.go, b]));
      // The old manual recorder was intentionally absent from the permanent
      // sidebar. Retain access only inside the folded secondary tools.
      if (metrics.narration) {
        if (!legacyNarration) {
          legacyNarration = button("", "as-legacy-narration");
          legacyNarration.dataset.adminHubView = "narration";
          legacyNarration.append(icon("fa-microphone-lines"), el("span", "", "Narração antiga"));
          secondaryBody.append(legacyNarration);
          if (input?.value.trim()) input.dispatchEvent(new Event("input", {bubbles:true}));
        }
        legacyNarration.onclick = () => metrics.narration.click();
      }
      const intro = $(overview, ".admin-hub-intro");
      if (intro) intro.remove(); // the topbar already identifies the page
      const folders = el("section", "as-folder-section");
      folders.append(el("h3", "as-section-title", "Editorias"));
      const folderGrid = el("div", "as-folder-grid");
      const file = (label, iconName, open) => ({label, icon:iconName, open});
      const tabFile = (key, label, iconName) => $(hub, '[data-admin-tab="' + key + '"]') && file(label, iconName, () => category(key));
      const groups = [
        {label:"Acervo criminal",tone:"red",files:[tabFile("dossies","Dossiês","fa-folder-open"),tabFile("diarios","Garimpo Sombrio","fa-newspaper"),tabFile("especiais","Especiais","fa-moon")]},
        {label:"Pesquisa e biblioteca",tone:"ice",files:[tabFile("pericias","Perícia","fa-microscope"),tabFile("livros","Livros","fa-book-open"),tabFile("novels","Novels","fa-feather-pointed")]}
      ];
      groups.forEach(group => {
        group.files = group.files.filter(Boolean);
        if (group.files.length) folderGrid.append(makeFolder(group));
      });
      folders.append(folderGrid);
      const orbit = makeOrbit(metrics);
      // Show just the two actionable indicators. All other modules already
      // have navigation, so their metric shortcuts need not occupy a second row.
      if (folderGrid.childElementCount) original.after(folders);
      ["users", "community", "content", "narration"].forEach(key => {
        // Keep a fallback if the corresponding navigation could not be mounted.
        const accessible = key === "narration" ? legacyNarration : $(nav, '[data-admin-hub-view="' + key + '"]');
        if (accessible) metrics[key]?.remove();
      });

      const more = el("details", "as-overview-details");
      const summary = el("summary", "as-overview-summary");
      summary.append(icon("fa-chevron-down"), el("span", "", "Informações complementares"));
      const detailsBody = el("div", "as-overview-details-body");
      more.append(summary, detailsBody);
      const work = $(grid, ".admin-hub-card:not(.admin-hub-privacy-card)");
      const privacy = $(grid, ".admin-hub-privacy-card");
      // The previously requested orbital effect remains available, but it no
      // longer repeats the daily menu in the default overview.
      if (orbit && work) {
        const row = el("div", "as-overview-row");
        row.append(orbit, work);
        detailsBody.append(row);
      } else {
        if (orbit) detailsBody.append(orbit);
        if (work) detailsBody.append(work);
      }
      if (privacy) {
        const disclosure = el("details", "as-privacy-disclosure");
        const label = el("summary", "", "Limite de privacidade");
        label.prepend(icon("fa-user-lock"));
        const body = el("div", "as-privacy-copy");
        Array.from(privacy.querySelectorAll("p")).forEach(p => body.append(p));
        disclosure.append(label, body);
        detailsBody.append(disclosure);
        privacy.remove();
      }
      if (registrations && registrations.parentElement !== detailsBody) detailsBody.append(registrations);
      if (registrations) {
        const heading = $(registrations, "h2");
        if (heading) heading.textContent = "Cadastros de leitores";
      }
      grid.before(more);
      if (!grid.childElementCount) grid.remove();
    }
    const observer = new MutationObserver(render);
    observer.observe(overview, {childList:true});
    render();
    return true;
  }
  window.ArquivoAdminVisual = { init };
})();
