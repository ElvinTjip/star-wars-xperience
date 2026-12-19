/* Stakeholdermap Star Wars Xperience: bouwt de pagina op uit data.js en documenten.js. */
(function () {
  "use strict";

  const data = window.STAKEHOLDERMAP;
  const byId = (id) => document.getElementById(id);
  const fallback = byId("fallback");

  if (!data) {
    if (fallback) {
      fallback.textContent =
        "De inhoud kon niet geladen worden. Controleer of data.js naast index.html staat en geen typefout bevat.";
    }
    return;
  }
  if (fallback) fallback.remove();

  const teksten = data.teksten;
  const T = teksten.documenten;
  const TT = teksten.team;
  const V = teksten.voortgang;
  const kwadrantById = new Map(data.kwadranten.map((k) => [k.id, k]));
  const teamleden = data.teamleden || [];
  const P = teksten.profiel;
  const B = teksten.beheer;
  const A = teksten.acties;

  /* De stakeholders, de rijen van het plan van aanpak en de acties komen uit stakeholders.js. */
  let stakeholderById = new Map();
  let planById = new Map();
  let acties = [];

  function setStakeholders(waarde) {
    const bron = waarde && typeof waarde === "object" && !Array.isArray(waarde) ? waarde : {};
    const lijst = (sleutel) => (Array.isArray(bron[sleutel]) ? bron[sleutel] : []);
    data.stakeholders = lijst("stakeholders").filter(
      (s) => s && typeof s.id === "string" && s.id && typeof s.naam === "string" && s.naam && kwadrantById.has(s.kwadrant)
    );
    data.plan.rijen = lijst("rijen").filter((r) => r && typeof r.id === "string" && r.id);
    acties = lijst("acties").filter((a) => a && typeof a.id === "string" && a.id && typeof a.tekst === "string" && a.tekst);
    stakeholderById = new Map(data.stakeholders.map((s) => [s.id, s]));
    planById = new Map(data.plan.rijen.map((r) => [r.id, r]));
  }
  setStakeholders(window.STAKEHOLDERMAP_STAKEHOLDERS);

  /* De stakeholders zoals ze nu op de pagina staan, in de vorm van stakeholders.js. */
  const stakeholderState = () => ({ stakeholders: data.stakeholders, rijen: data.plan.rijen, acties });

  /* index.html is voor bezoekers en alleen om te lezen; editor.html is voor het team en kan bewerken. */
  const EDITOR = document.body.dataset.modus === "editor";

  /* De planeten komen uit planeten.js; een planeet heeft minstens een id en een naam. */
  let onderdelen = [];
  let onderdeelById = new Map();

  function setPlaneten(lijst) {
    onderdelen = (Array.isArray(lijst) ? lijst : []).filter(
      (o) => o && typeof o.id === "string" && o.id && typeof o.naam === "string" && o.naam
    );
    onderdeelById = new Map(onderdelen.map((o) => [o.id, o]));
  }
  setPlaneten(window.STAKEHOLDERMAP_PLANETEN);

  const root = document.documentElement;
  const stage = byId("stage");
  const map = byId("map");
  const dialog = byId("detail");
  const detailNaam = byId("detail-naam");
  const detailSub = byId("detail-sub");
  const detailPositie = byId("detail-positie");
  const detailPlan = byId("detail-plan");
  const detailDocs = byId("detail-docs");
  /* Het blok met invloed, belang en afstemming en het blok om te beheren komen uit de code, niet uit de html. */
  const detailProfiel = el("div", { id: "detail-profiel" });
  const detailBeheer = el("div", { id: "detail-beheer", hidden: true });
  /* Alleen in de editor: de balk bovenaan en het venster om met GitHub te verbinden (zie buildEditorShell). */
  let teamDialog = null;
  let teamInhoud = null;
  let teamKnop = null;
  let editorTekst = null;
  const intro = byId("weergave-intro");
  const galaxy = byId("galaxy");
  const planetview = byId("planetview");

  const sheetQuery = window.matchMedia("(max-width: 1023.98px)");
  const wideQuery = window.matchMedia("(min-width: 640px)");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const CLOSE_MS = 240;
  const MAX_BYTES = 25 * 1024 * 1024;
  const TEAM_KEY = "stakeholdermap.team";
  const GITHUB = "https://api.github.com";

  let currentId = null;
  let lastTrigger = null;
  let closeTimer = 0;
  let currentView = null;
  let skyTimer = 0;

  let documenten = Array.isArray(window.STAKEHOLDERMAP_DOCUMENTEN) ? window.STAKEHOLDERMAP_DOCUMENTEN.slice() : [];
  let team = null;
  let docFormOpen = false;
  let docStatus = "";
  let confirmId = null;

  const startVoortgang = window.STAKEHOLDERMAP_VOORTGANG;
  let voortgang = startVoortgang && typeof startVoortgang === "object" && !Array.isArray(startVoortgang) ? startVoortgang : {};
  let currentPlanet = null;
  let jumping = false;
  let stepError = "";
  let currentMoon = null;
  let moonDocFormOpen = false;
  let moonDocStatus = "";
  let moonConfirmId = null;
  let newMoonId = null;
  let arriveTimer = 0;
  let svgCount = 0;

  /* Stakeholders en acties beheren: welk formulier of welke bevestiging open staat, en de melding erna. */
  let stakeTools = null;
  let stakeNieuw = false;
  let stakeEdit = false;
  let stakeConfirm = false;
  let stakeStatus = "";
  let stakeToolsStatus = "";
  let actieSectie = null;
  let actieForm = null;
  let actieConfirm = null;
  let actieStatus = "";

  /* Planeten en manen beheren: welk formulier of welke bevestiging open staat, en de melding erna. */
  let galaxyTools = null;
  let galaxyForm = false;
  let galaxyStatus = "";
  let planetEdit = false;
  let planetConfirm = false;
  let planetStatus = "";
  let planetError = "";
  let moonRemoveId = null;

  /* ---------- Hulpjes ---------- */

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "dataset") Object.assign(node.dataset, value);
        else node.setAttribute(key, value === true ? "" : value);
      }
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child);
    }
    return node;
  }

  function svg(markup) {
    const template = document.createElement("template");
    template.innerHTML = markup.trim();
    return template.content.firstElementChild;
  }

  function fill(text, values) {
    return String(text).replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match));
  }

  const ICONS = {
    document:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 1.75h5.25L12.5 5v9.25H4z M9 1.75V5.25h3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    link:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.75 9.25a3 3 0 0 0 4.25 0l2-2a3 3 0 0 0-4.25-4.25l-.75.75 M9.25 6.75a3 3 0 0 0-4.25 0l-2 2a3 3 0 0 0 4.25 4.25l.75-.75" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    trash:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.75 4.25h10.5 M6.25 4.25V2.5h3.5v1.75 M4.25 4.25l.5 9.25h6.5l.5-9.25 M6.75 7v4 M9.25 7v4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    edit:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.75 13.25 3.5 10 10.75 2.75a1.4 1.4 0 0 1 2 0l.5.5a1.4 1.4 0 0 1 0 2L6 12.5z M9.25 4.25l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    plus:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 3v10 M3 8h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    back:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M9.75 3.25 5 8l4.75 4.75" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m5.25 8.25 2 2 3.5-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    todo:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.5 2.5"/></svg>',
    bezig:
      '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor"/></svg>'
  };

  const icon = (name) => svg(ICONS[name]);

  /* Positieteken: de linkerhelft licht amber op bij veel invloed, de rechterhelft blauw bij veel belang. */
  function mark(kwadrant) {
    const node = svg(
      '<svg class="mark" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
        '<path class="mark__invloed" d="M8 1.75 1.75 8 8 14.25"/>' +
        '<path class="mark__belang" d="M8 1.75 14.25 8 8 14.25"/>' +
        '<circle cx="8" cy="8" r="1.5"/>' +
        "</svg>"
    );
    node.dataset.invloed = kwadrant.invloed;
    node.dataset.belang = kwadrant.belang;
    return node;
  }

  function levels(kwadrant) {
    return el(
      "ul",
      { class: "levels" },
      ["invloed", "belang"].map((as) =>
        el(
          "li",
          { class: "level level--" + as, dataset: { niveau: kwadrant[as] } },
          el("span", { class: "meter", "aria-hidden": "true" }, el("i"), el("i")),
          el("span", { text: teksten.niveaus[as][kwadrant[as]] })
        )
      )
    );
  }

  /* Een plaatje met een uitsnede: alleen het opgegeven deel is zichtbaar. */
  function croppedImage(beeld, alt) {
    const frame = el("span", { class: "crop" });
    const img = el("img", { src: beeld.bestand, alt: alt || "", decoding: "async" });
    if (beeld.uitsnede) {
      const [l, t, r, b] = beeld.uitsnede;
      frame.style.aspectRatio = r - l + " / " + (b - t);
    }
    const place = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) return;
      const [l, t, r, b] = beeld.uitsnede || [0, 0, w, h];
      frame.style.aspectRatio = r - l + " / " + (b - t);
      img.style.width = (w / (r - l)) * 100 + "%";
      img.style.left = (-l / (r - l)) * 100 + "%";
      img.style.top = (-t / (b - t)) * 100 + "%";
      frame.classList.add("is-ready");
      scheduleSky();
    };
    img.addEventListener("load", place);
    img.addEventListener("error", () => frame.remove());
    frame.append(img);
    if (img.complete) place();
    return frame;
  }

  /* ---------- Kop en voet ---------- */

  function renderMasthead() {
    const beelden = data.beelden || {};
    const volledig = data.project.naam;
    const naam = byId("project-naam");
    const logo = beelden.logo;

    if (logo && logo.bestand && logo.vervangt && volledig.startsWith(logo.vervangt)) {
      const frame = croppedImage(logo, logo.vervangt);
      frame.classList.add("lockup__logo");
      frame.querySelector("img").addEventListener("error", () => {
        naam.classList.remove("lockup");
        naam.textContent = volledig;
      });
      naam.classList.add("lockup");
      naam.replaceChildren(
        frame,
        " ",
        el("span", { class: "lockup__rest", text: volledig.slice(logo.vervangt.length).trim() })
      );
    } else {
      naam.textContent = volledig;
    }

    byId("project-ondertitel").textContent = data.project.ondertitel;
    byId("voettekst").textContent = data.project.voettekst;

    const gegevens = byId("project-gegevens");
    for (const item of data.project.gegevens) {
      if (item.waarde !== "vandaag") {
        gegevens.append(el("dt", { text: item.label }), el("dd", { text: item.waarde }));
        continue;
      }
      /* De datum van vandaag; blijft de pagina open, dan springt hij om middernacht mee. */
      const tijd = el("time");
      const zet = () => {
        const iso = today();
        tijd.setAttribute("datetime", iso);
        tijd.textContent = formatDate(iso);
      };
      const wacht = () => {
        const nu = new Date();
        const morgen = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() + 1, 0, 0, 5);
        window.setTimeout(() => {
          zet();
          wacht();
        }, morgen - nu);
      };
      zet();
      wacht();
      gegevens.append(el("dt", { text: item.label }), el("dd", null, tijd));
    }

    if (beelden.kop && beelden.kop.bestand) {
      const holo = croppedImage(beelden.kop, "");
      holo.classList.add("holo", "holo--kop");
      holo.setAttribute("aria-hidden", "true");
      byId("masthead-title").append(holo);
    }
    if (beelden.voet && beelden.voet.bestand) {
      const holo = croppedImage(beelden.voet, "");
      holo.classList.add("holo", "holo--voet");
      holo.setAttribute("aria-hidden", "true");
      byId("colophon").append(holo);
    }
  }

  /* ---------- Schakelaar ---------- */

  const tabs = [];

  function renderTabs() {
    const list = byId("tabs");
    list.setAttribute("aria-label", teksten.weergave);
    for (const weergave of data.weergaven) {
      const tab = el("button", {
        class: "tab",
        type: "button",
        role: "tab",
        id: "tab-" + weergave.id,
        "aria-controls": "weergave-" + weergave.id,
        "aria-selected": "false",
        tabindex: "-1",
        text: weergave.tab,
        dataset: { view: weergave.id }
      });
      tab.addEventListener("click", () => {
        if (weergave.id === "voortgang" && currentView === "voortgang" && currentPlanet) showGalaxy();
        else selectView(weergave.id);
      });
      tabs.push(tab);
      list.append(tab);
    }

    list.addEventListener("keydown", (event) => {
      const index = tabs.indexOf(document.activeElement);
      if (index === -1) return;
      let next = index;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else return;
      event.preventDefault();
      selectView(tabs[next].dataset.view);
      tabs[next].focus();
    });
  }

  function selectView(id, options) {
    const weergave = data.weergaven.find((w) => w.id === id) || data.weergaven[0];
    const updateHash = !options || options.updateHash !== false;
    if (currentView === weergave.id) return;
    currentView = weergave.id;

    if (weergave.id !== "kaart") closeDetail({ instant: true, restoreFocus: false });

    for (const tab of tabs) {
      const selected = tab.dataset.view === weergave.id;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    for (const w of data.weergaven) {
      byId("weergave-" + w.id).hidden = w.id !== weergave.id;
    }
    intro.textContent = weergave.intro;
    if (weergave.id === "voortgang") showGalaxy({ updateHash: false, focus: false });

    if (updateHash) setHash(weergave.id);
    scheduleSky();
  }

  function setHash(value) {
    try {
      history.replaceState(null, "", "#" + value);
    } catch (error) {
      /* Sommige browsers staan dit niet toe op file://; de weergave werkt dan gewoon door. */
    }
    syncEditorLink();
  }

  /* Op de bezoekerspagina: een rustige link in de voet naar de editor, naar dezelfde plek als waar je nu bent.
     Wie de editor opent zonder sleutel met schrijfrechten, kan er niets opslaan. */
  let editorLink = null;

  function syncEditorLink() {
    if (editorLink) editorLink.setAttribute("href", "editor.html" + window.location.hash);
  }

  function buildEditorLink() {
    editorLink = el("a", { class: "linkbtn", id: "editor-link", text: TT.editorLink });
    byId("voettekst").after(editorLink);
    syncEditorLink();
  }

  /* ---------- Kaart ---------- */

  function quadrantOrder(a, b) {
    const rij = (k) => (k.invloed === "hoog" ? 0 : 1);
    const kolom = (k) => (k.belang === "hoog" ? 1 : 0);
    return rij(a) - rij(b) || kolom(a) - kolom(b);
  }

  function axis(naam, as) {
    const eerste = naam === "y" ? as.hoog : as.laag;
    const laatste = naam === "y" ? as.laag : as.hoog;
    return el(
      "div",
      { class: "axis axis--" + naam, "aria-hidden": "true" },
      el("span", { text: eerste }),
      el("span", { class: "axis__naam", text: as.naam }),
      el("span", { text: laatste })
    );
  }

  function renderMap(animate) {
    const plot = el("div", { class: "plot" });
    let nodeIndex = 0;

    [...data.kwadranten].sort(quadrantOrder).forEach((kwadrant, index) => {
      const nodes = el("ul", { class: "nodes" });
      for (const stakeholder of data.stakeholders.filter((s) => s.kwadrant === kwadrant.id)) {
        const button = el(
          "button",
          {
            class: "node",
            type: "button",
            "aria-haspopup": "dialog",
            "aria-expanded": "false",
            "aria-controls": "detail",
            dataset: { id: stakeholder.id },
            style: "--n:" + nodeIndex++
          },
          mark(kwadrant),
          el(
            "span",
            { class: "node__text" },
            el("span", { class: "node__naam", text: stakeholder.naam }),
            stakeholder.toelichting && el("span", { class: "node__sub", text: stakeholder.toelichting }),
            stakeholder.status === "later" && el("span", { class: "node__status", text: P.kort.later })
          ),
          el("span", { class: "node__docs", hidden: true })
        );
        if (stakeholder.status === "later") button.classList.add("node--later");
        button.addEventListener("click", () => toggleDetail(stakeholder.id, button));
        nodes.append(el("li", null, button));
      }

      plot.append(
        el(
          "section",
          {
            class: "quad",
            "aria-labelledby": "kwadrant-" + kwadrant.id,
            dataset: { invloed: kwadrant.invloed, belang: kwadrant.belang },
            style: "--i:" + index
          },
          el(
            "header",
            { class: "quad__head" },
            el("h2", { id: "kwadrant-" + kwadrant.id, text: kwadrant.naam }),
            levels(kwadrant),
            el("p", { class: "quad__aanpak", text: kwadrant.aanpak })
          ),
          nodes
        )
      );
    });

    plot.append(
      svg(
        '<svg class="plot__cross" viewBox="0 0 36 36" aria-hidden="true" focusable="false">' +
          '<circle cx="18" cy="18" r="6" fill="#070d1c" stroke="currentColor" stroke-width="1"/>' +
          '<path d="M18 0v9M18 27v9M0 18h9M27 18h9" stroke="currentColor" stroke-width="1"/>' +
          '<circle cx="18" cy="18" r="1.5" fill="currentColor"/>' +
          "</svg>"
      ),
      el("div", { class: "plot__sweep", "aria-hidden": "true" })
    );

    map.append(axis("y", data.assen.invloed), plot, axis("x", data.assen.belang));

    if (animate === false) return;
    map.classList.add("is-booting");
    window.setTimeout(() => map.classList.remove("is-booting"), 2400);
  }

  /* ---------- Documenten ---------- */

  const docsFor = (stakeholderId) => documenten.filter((d) => d.stakeholder === stakeholderId);
  const docsForMoon = (key) => documenten.filter((d) => d.maan === key);
  const moonKey = (planeet, maan) => planeet + "/" + maan;

  function countLabel(aantal) {
    return aantal === 1 ? T.aantal.een : fill(T.aantal.meer, { aantal });
  }

  function formatDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    return match ? match[3] + "-" + match[2] + "-" + match[1] : "";
  }

  function docHref(doc) {
    if (doc.soort === "link") return /^https?:\/\//i.test(doc.url || "") ? doc.url : null;
    return doc.pad || null;
  }

  function docKind(doc) {
    if (doc.soort === "link") return T.link;
    const ext = /\.([a-z0-9]{1,5})$/i.exec(doc.pad || "");
    return ext ? ext[1].toUpperCase() : T.bestand;
  }

  function docLink(doc, compact) {
    const href = docHref(doc);
    const datum = formatDate(doc.toegevoegd);
    const meta = [docKind(doc), !compact && datum && fill(T.toegevoegd, { datum })].filter(Boolean).join(", ");
    return el(
      href ? "a" : "span",
      {
        class: "doc__link",
        href,
        target: href && "_blank",
        rel: href && "noopener",
        /* Een bestand opent in de pagina zelf (zie openViewer); een gewone klik met Ctrl of Shift opent het nog in een tabblad. */
        dataset: doc.soort === "bestand" && doc.pad ? { viewer: doc.id } : null
      },
      icon(doc.soort === "link" ? "link" : "document"),
      el(
        "span",
        { class: "doc__text" },
        el("span", { class: "doc__titel", text: doc.titel }),
        el("span", { class: "doc__meta", text: meta })
      )
    );
  }

  /* Het aantal documenten op de node, zodat je op de kaart ziet waar iets bij hoort. */
  function renderNodeBadges() {
    for (const node of map.querySelectorAll(".node")) {
      const aantal = docsFor(node.dataset.id).length;
      const badge = node.querySelector(".node__docs");
      badge.hidden = aantal === 0;
      badge.replaceChildren();
      if (aantal) {
        badge.append(icon("document"), el("span", { "aria-hidden": "true", text: String(aantal) }));
        badge.append(el("span", { class: "visually-hidden", text: ", " + countLabel(aantal) }));
      }
    }
  }

  /* ---------- Een bestand bekijken in de pagina zelf ---------- */

  let viewer = null;
  let viewerTrigger = null;
  /* Een open venster (inloggen of bestand) vangt Escape zelf op; de rest van de pagina laat het dan met rust. */
  const modalOpen = () => Boolean((teamDialog && teamDialog.open) || (viewer && viewer.open));

  const BEELD_EXT = ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"];
  const VIDEO_EXT = ["mp4", "webm", "mov", "m4v"];
  const AUDIO_EXT = ["mp3", "wav", "m4a", "ogg"];
  /* Geen html: een geüpload html-bestand zou in de pagina zelf scripts kunnen draaien. */
  const FRAME_EXT = ["pdf", "txt", "md", "csv", "json"];

  function viewerBody(doc) {
    const ext = ((/\.([a-z0-9]{1,5})$/i.exec(doc.pad || "") || [])[1] || "").toLowerCase();
    const src = doc.pad;
    if (BEELD_EXT.includes(ext)) return [el("img", { class: "viewer__beeld", src, alt: doc.titel })];
    if (VIDEO_EXT.includes(ext)) return [el("video", { class: "viewer__video", src, controls: true, preload: "metadata" })];
    if (AUDIO_EXT.includes(ext)) return [el("audio", { class: "viewer__audio", src, controls: true, preload: "metadata" })];
    if (FRAME_EXT.includes(ext)) {
      return [el("iframe", { class: "viewer__frame", src, title: doc.titel }), el("p", { class: "viewer__hint", text: T.viewerHint })];
    }
    return [el("div", { class: "viewer__geen" }, el("p", { text: T.viewerGeen }), el("a", { class: "btn", href: src, download: "", text: T.downloaden }))];
  }

  function buildViewer() {
    viewer = el(
      "dialog",
      { class: "viewer", id: "viewer", "aria-labelledby": "viewer-titel" },
      el(
        "div",
        { class: "viewer__kop" },
        el(
          "div",
          { class: "viewer__tekst" },
          el("h2", { id: "viewer-titel", tabindex: "-1" }),
          el("p", { class: "viewer__meta", id: "viewer-meta" })
        ),
        el(
          "div",
          { class: "viewer__acties" },
          el("a", { class: "btn", id: "viewer-tab", target: "_blank", rel: "noopener", text: T.openTab }),
          el("button", { class: "btn btn--primary", type: "button", dataset: { act: "viewer-close" }, text: T.viewerSluiten })
        )
      ),
      el("div", { class: "viewer__inhoud", id: "viewer-inhoud" })
    );
    document.body.append(viewer);
    viewer.addEventListener("click", (event) => {
      if (event.target.closest('[data-act="viewer-close"]')) viewer.close();
      else if (event.target === viewer) {
        const box = viewer.getBoundingClientRect();
        const binnen = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!binnen) viewer.close();
      }
    });
    /* Bij het sluiten leeg maken, zodat een video of audio stopt, en de focus terug naar de link waar je vandaan kwam. */
    viewer.addEventListener("close", () => {
      byId("viewer-inhoud").replaceChildren();
      if (viewerTrigger && document.contains(viewerTrigger)) viewerTrigger.focus();
      viewerTrigger = null;
    });
  }

  function openViewer(doc, trigger) {
    if (!viewer) buildViewer();
    viewerTrigger = trigger;
    const datum = formatDate(doc.toegevoegd);
    byId("viewer-titel").textContent = doc.titel;
    byId("viewer-meta").textContent = [docKind(doc), datum && fill(T.toegevoegd, { datum })].filter(Boolean).join(", ");
    byId("viewer-tab").setAttribute("href", doc.pad);
    byId("viewer-inhoud").replaceChildren(...viewerBody(doc));
    viewer.showModal();
    byId("viewer-titel").focus();
  }

  function bindViewer() {
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-viewer]");
      /* Met Ctrl, Shift, Alt, Cmd of de middelste knop opent het gewoon in een tabblad. */
      if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const doc = documenten.find((d) => d.id === link.dataset.viewer);
      if (!doc || !doc.pad) return;
      event.preventDefault();
      openViewer(doc, link);
    });
  }

  /* De bediening van een lijst met documenten: dezelfde voor een stakeholder en voor een maan. */
  const STAKE_ACTS = { open: "open-form", close: "close-form", ask: "ask-delete", cancel: "cancel-delete", del: "delete" };
  const MOON_ACTS = {
    open: "maandoc-open-form",
    close: "maandoc-close-form",
    ask: "maandoc-ask-delete",
    cancel: "maandoc-cancel-delete",
    del: "maandoc-delete"
  };

  function docListEl(lijst, confirm, acts) {
    return el(
      "ul",
      { class: "docs" },
      lijst.map((doc) => {
        const item = el("li", { class: "doc" }, docLink(doc));
        if (team && confirm === doc.id) {
          item.append(
            el(
              "div",
              { class: "doc__confirm" },
              el("span", { text: T.zeker }),
              el("button", { class: "btn btn--danger", type: "button", dataset: { act: acts.del, id: doc.id }, text: T.ja }),
              el("button", { class: "btn", type: "button", dataset: { act: acts.cancel }, text: T.annuleren })
            )
          );
        } else if (team) {
          item.append(
            el(
              "button",
              {
                class: "iconbtn iconbtn--small",
                type: "button",
                "aria-label": fill(T.verwijder, { titel: doc.titel }),
                dataset: { act: acts.ask, id: doc.id }
              },
              icon("trash")
            )
          );
        }
        return item;
      })
    );
  }

  function renderDetailDocs(focusTarget) {
    if (!currentId) return;
    const lijst = docsFor(currentId);
    const delen = [];

    if (lijst.length) delen.push(docListEl(lijst, confirmId, STAKE_ACTS));
    else delen.push(el("p", { class: "docs__leeg", text: T.leeg }));

    if (docStatus) delen.push(el("p", { class: "docs__status", role: "status", text: docStatus }));

    if (team && docFormOpen) delen.push(docForm("doc", STAKE_ACTS));
    else if (team) {
      delen.push(
        el("button", { class: "btn", type: "button", dataset: { act: STAKE_ACTS.open } }, icon("plus"), el("span", { text: T.toevoegen }))
      );
    }

    detailDocs.replaceChildren(...delen);

    if (focusTarget) {
      const target = detailDocs.querySelector(focusTarget);
      if (target) target.focus({ preventScroll: false });
    }
  }

  function docForm(prefix, acts) {
    const soort = (value, label, checked) =>
      el(
        "label",
        { class: "seg__item" },
        el("input", { type: "radio", name: "doc-soort", value, checked }),
        el("span", { text: label })
      );

    return el(
      "form",
      { class: "docform", id: prefix + "form", novalidate: true },
      el(
        "div",
        { class: "field" },
        el("label", { for: prefix + "-titel", text: T.veldTitel }),
        el("input", { id: prefix + "-titel", name: "titel", type: "text", maxlength: "80", autocomplete: "off", required: true })
      ),
      el("div", { class: "seg", role: "radiogroup", "aria-label": T.veldSoort }, soort("bestand", T.bestand, true), soort("link", T.link, false)),
      el(
        "div",
        { class: "field", dataset: { soort: "bestand" } },
        el("label", { for: prefix + "-bestand", text: T.veldBestand }),
        el("input", { id: prefix + "-bestand", name: "bestand", type: "file", "aria-describedby": prefix + "-bestand-hulp" }),
        el("p", { class: "hint", id: prefix + "-bestand-hulp", text: T.maximum })
      ),
      el(
        "div",
        { class: "field", dataset: { soort: "link" }, hidden: true },
        el("label", { for: prefix + "-url", text: T.veldLink }),
        el("input", { id: prefix + "-url", name: "url", type: "url", inputmode: "url", placeholder: "https://", autocomplete: "off" })
      ),
      el("p", { class: "formerror", id: prefix + "form-fout", role: "alert", hidden: true }),
      el(
        "div",
        { class: "actions" },
        el("button", { class: "btn btn--primary", type: "submit", text: T.opslaan }),
        el("button", { class: "btn", type: "button", dataset: { act: acts.close }, text: T.annuleren })
      )
    );
  }

  function setBusy(container, busy, label) {
    for (const control of container.querySelectorAll("button, input, select, textarea")) control.disabled = busy;
    const submit = container.querySelector('button[type="submit"], .btn--danger');
    if (submit) {
      if (busy) {
        submit.dataset.label = submit.textContent;
        submit.textContent = label;
      } else if (submit.dataset.label) {
        submit.textContent = submit.dataset.label;
      }
    }
  }

  function showFormError(form, message) {
    const box = form && form.querySelector(".formerror");
    if (!box) return;
    box.textContent = message;
    box.hidden = !message;
  }

  function fieldError(form, field, message) {
    showFormError(form, message);
    field.focus();
  }

  /* Een document toevoegen bij een stakeholder ({ stakeholder }) of bij een maan ({ maan }). */
  async function submitDocForm(form, doel, klaar) {
    const titel = form.elements.titel.value.trim();
    const soort = form.elements["doc-soort"].value;
    const file = form.elements.bestand.files[0];
    const url = form.elements.url.value.trim();

    if (!titel) return fieldError(form, form.elements.titel, T.foutTitel);
    if (soort === "bestand" && !file) return fieldError(form, form.elements.bestand, T.foutBestand);
    if (soort === "bestand" && file.size > MAX_BYTES) return fieldError(form, form.elements.bestand, T.foutGroot);
    if (soort === "link" && !/^https?:\/\/\S+\.\S+/i.test(url)) return fieldError(form, form.elements.url, T.foutLink);

    showFormError(form, "");
    setBusy(form, true, T.bezig);
    try {
      await addDocument({ doel, titel, soort, file, url });
      klaar(soort);
    } catch (error) {
      setBusy(form, false);
      showFormError(form, errorMessage(error));
    }
  }

  function bindDetailDocs() {
    byId("detail-docs-titel").textContent = T.titel;

    detailDocs.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-act]");
      if (!button) return;
      const act = button.dataset.act;

      if (act === STAKE_ACTS.open) {
        docFormOpen = true;
        docStatus = "";
        confirmId = null;
        renderDetailDocs("#doc-titel");
      } else if (act === STAKE_ACTS.close) {
        docFormOpen = false;
        renderDetailDocs('[data-act="open-form"]');
      } else if (act === STAKE_ACTS.ask) {
        confirmId = button.dataset.id;
        docStatus = "";
        renderDetailDocs(".doc__confirm .btn--danger");
      } else if (act === STAKE_ACTS.cancel) {
        const id = confirmId;
        confirmId = null;
        renderDetailDocs('[data-act="ask-delete"][data-id="' + id + '"]');
      } else if (act === STAKE_ACTS.del) {
        const box = button.closest(".doc__confirm");
        setBusy(box, true, T.bezigVerwijderen);
        try {
          await removeDocument(button.dataset.id);
          confirmId = null;
          docStatus = T.verwijderd;
          renderDocuments(team ? '[data-act="open-form"]' : null);
        } catch (error) {
          confirmId = null;
          docStatus = errorMessage(error);
          renderDetailDocs();
        }
      }
    });

    detailDocs.addEventListener("change", (event) => {
      if (event.target.name !== "doc-soort") return;
      for (const field of detailDocs.querySelectorAll(".field[data-soort]")) {
        field.hidden = field.dataset.soort !== event.target.value;
      }
      showFormError(event.target.form, "");
    });

    detailDocs.addEventListener("submit", (event) => {
      event.preventDefault();
      submitDocForm(event.target, { stakeholder: currentId }, (soort) => {
        docFormOpen = false;
        docStatus = soort === "bestand" ? T.klaarBestand : T.klaarLink;
        renderDocuments('[data-act="open-form"]');
      });
    });
  }

  /* Alles wat documenten toont opnieuw opbouwen: nodes, paneel en tabel. */
  function renderDocuments(focusTarget) {
    renderNodeBadges();
    renderPlanDocs();
    renderDetailDocs(focusTarget);
  }

  /* ---------- Detailpaneel ---------- */

  function fillDetail(stakeholder) {
    const kwadrant = kwadrantById.get(stakeholder.kwadrant);
    const rij = planById.get(stakeholder.plan);

    detailNaam.textContent = stakeholder.naam;
    detailSub.textContent = stakeholder.toelichting || "";
    detailSub.hidden = !stakeholder.toelichting;

    const portret = holoPortrait(stakeholder.hologram);
    const positie = [
      el(
        "div",
        { class: "detail__positie-tekst" },
        el("p", { class: "detail__kwadrant" }, mark(kwadrant), el("span", { text: kwadrant.naam })),
        levels(kwadrant),
        el("p", { class: "detail__aanpak", text: kwadrant.aanpak })
      )
    ];
    if (portret) positie.push(portret);
    detailPositie.replaceChildren(...positie);
    fillProfiel(stakeholder);

    if (!rij || rij.open) {
      detailPlan.replaceChildren(
        el(
          "div",
          { class: "openstate" },
          el("strong", { text: teksten.open }),
          el("p", { text: teksten.openUitleg })
        )
      );
      return;
    }

    const delen = [];
    if (rij.stakeholder !== stakeholder.naam) {
      delen.push(
        el("p", { class: "detail__onder" }, teksten.staatOnder + " ", el("strong", { text: rij.stakeholder }), ".")
      );
    }
    delen.push(
      el(
        "dl",
        { class: "plan-dl" },
        data.plan.kolommen.map((kolom) =>
          el("div", null, el("dt", { text: kolom.vraag }), el("dd", { text: rij[kolom.id] || teksten.open }))
        )
      )
    );
    detailPlan.replaceChildren(...delen);
  }

  /* Wat we van de stakeholder weten: invloed, belang, informatiebehoefte, hoe we afstemmen en de status. */
  function fillProfiel(stakeholder) {
    const niveau = (waarde) => P.niveaus[waarde] || teksten.open;
    const rij = (label, inhoud) => el("div", null, el("dt", { text: label }), el("dd", null, inhoud));
    const status = stakeholder.status === "later" ? "later" : "nu";
    detailProfiel.replaceChildren(
      el(
        "dl",
        { class: "plan-dl" },
        rij(P.status, el("span", { class: "statuspil statuspil--" + status, text: P.statussen[status] })),
        rij(P.invloed, niveau(stakeholder.invloed)),
        rij(P.belang, niveau(stakeholder.belang)),
        rij(P.informatie, stakeholder.informatiebehoefte || teksten.open),
        rij(P.afstemmen, stakeholder.afstemmen || teksten.open)
      )
    );
  }

  /* Het hologram van een stakeholder: blauwe figuren boven een straler, zoals een holo-oproep. */
  const FIGUREN = { persoon: [0], duo: [-0.5, 0.5], trio: [-1, 0, 1], groep: [-2, -1, 0, 1, 2] };

  function holoPortrait(soort) {
    let beeld = null;
    if (soort === "logo" && data.beelden && data.beelden.logoHologram) {
      beeld = el("img", { class: "holoportret__logo", src: data.beelden.logoHologram.bestand, alt: "", decoding: "async" });
    } else if (FIGUREN[soort]) {
      const plekken = FIGUREN[soort];
      const stap = soort === "groep" ? 15 : 26;
      const breedte = 40 + (plekken.length - 1) * stap;
      const midden = (plekken.length - 1) / 2;
      /* Buitenste figuren eerst, zodat de middelste vooraan staat. */
      const figuren = plekken
        .map((plek, i) => ({ i, afstand: Math.abs(plek) }))
        .sort((a, b) => b.afstand - a.afstand)
        .map(({ i, afstand }) => {
          const schaal = 1 - afstand * 0.07;
          const x = i * stap + 20 * (1 - schaal);
          const y = 88 * (1 - schaal);
          return (
            '<g transform="translate(' + x.toFixed(1) + " " + y.toFixed(1) + ") scale(" + schaal.toFixed(2) + ')">' +
            '<circle cx="20" cy="13" r="9"/><path d="M5 38c0-9 7-13 15-13s15 4 15 13l-3 48H8z"/>' +
            "</g>"
          );
        })
        .join("");
      beeld = svg(
        '<svg class="holoportret__figuren" viewBox="0 0 ' + breedte + ' 88" focusable="false" data-aantal="' + plekken.length + '" data-midden="' + midden + '">' +
          figuren +
          "</svg>"
      );
    }
    if (!beeld) return null;
    return el(
      "span",
      { class: "holoportret", "aria-hidden": "true", dataset: { soort } },
      el("span", { class: "holoportret__beeld" }, beeld),
      el("span", { class: "holoportret__voet" })
    );
  }

  function setExpanded(id) {
    for (const node of map.querySelectorAll(".node")) {
      node.setAttribute("aria-expanded", String(node.dataset.id === id));
    }
  }

  function cancelClosing() {
    if (!closeTimer) return;
    window.clearTimeout(closeTimer);
    closeTimer = 0;
    dialog.classList.remove("is-closing");
  }

  function openDetail(id, trigger) {
    const stakeholder = stakeholderById.get(id);
    if (!stakeholder) return;

    cancelClosing();
    currentId = id;
    lastTrigger = trigger;
    docFormOpen = false;
    docStatus = "";
    confirmId = null;
    stakeEdit = false;
    stakeConfirm = false;
    stakeStatus = "";
    fillDetail(stakeholder);
    renderDetailDocs();
    renderDetailBeheer();
    setExpanded(id);

    const sheet = sheetQuery.matches;
    if (!dialog.open) {
      dialog.classList.toggle("detail--sheet", sheet);
      if (sheet) {
        dialog.showModal();
        root.classList.add("has-sheet");
      } else {
        dialog.show();
      }
    }
    if (!sheet) stage.classList.add("is-docked");
    fitDetail();
    dialog.scrollTop = 0;
    detailNaam.focus({ preventScroll: true });
  }

  /* Naast de kaart is het paneel nooit hoger dan de kaart zelf, zodat het ook bovenaan de pagina in beeld past. */
  function fitDetail() {
    if (!dialog.open || dialog.classList.contains("detail--sheet")) {
      dialog.style.removeProperty("--detail-max");
      return;
    }
    const plot = map.querySelector(".plot");
    const hoogte = Math.max(360, Math.min(plot ? plot.offsetHeight : map.offsetHeight, window.innerHeight - 48));
    dialog.style.setProperty("--detail-max", hoogte + "px");
  }

  function closeDetail(options) {
    const instant = options && options.instant;
    const restoreFocus = !options || options.restoreFocus !== false;
    if (!dialog.open) return;
    if (closeTimer && !instant) return;
    cancelClosing();

    const trigger = lastTrigger;
    currentId = null;
    setExpanded(null);
    stage.classList.remove("is-docked");

    const finish = () => {
      closeTimer = 0;
      dialog.classList.remove("is-closing");
      dialog.close();
      root.classList.remove("has-sheet");
      if (restoreFocus && trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    };

    if (instant || reduceMotion.matches) {
      finish();
      return;
    }
    dialog.classList.add("is-closing");
    closeTimer = window.setTimeout(finish, CLOSE_MS);
  }

  function toggleDetail(id, trigger) {
    if (currentId === id && dialog.open && !closeTimer) closeDetail();
    else openDetail(id, trigger);
  }

  /* Escape sluit eerst het formulier, dan pas het paneel. */
  function escapeDetail() {
    if (stakeEdit || stakeConfirm) {
      stakeEdit = false;
      stakeConfirm = false;
      renderDetailBeheer();
    } else if (docFormOpen) {
      docFormOpen = false;
      renderDetailDocs('[data-act="open-form"]');
    } else if (confirmId) {
      confirmId = null;
      renderDetailDocs();
    } else {
      closeDetail();
    }
  }

  function bindDetail() {
    dialog.setAttribute("aria-label", teksten.details);
    byId("detail-plan-titel").textContent = data.plan.titel;

    const planSectie = detailPlan.closest(".detail__plan");
    planSectie.before(
      el(
        "section",
        { class: "detail__profiel", "aria-labelledby": "detail-profiel-titel" },
        el("h3", { id: "detail-profiel-titel", text: P.titel }),
        detailProfiel
      )
    );
    const docsSectie = detailDocs.closest(".detail__docs");
    docsSectie.after(el("section", { class: "detail__beheer", "aria-labelledby": "detail-beheer-titel" }, detailBeheer));
    bindStakeForms(detailBeheer);

    const sluiten = byId("detail-sluiten");
    sluiten.setAttribute("aria-label", teksten.sluiten);
    sluiten.addEventListener("click", () => closeDetail());

    /* Escape in de bottom sheet: zelf afhandelen, zodat de animatie en de focus kloppen. */
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      escapeDetail();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !dialog.open || modalOpen()) return;
      if (dialog.matches(":modal")) return;
      escapeDetail();
    });

    /* Sluit de browser het paneel zelf, bijvoorbeeld na twee keer Escape, dan loopt de rest van de pagina mee. */
    dialog.addEventListener("close", () => {
      /* Staat het paneel alweer open, dan hoort deze melding bij een eerdere sluiting. */
      if (dialog.open || !currentId) return;
      const trigger = lastTrigger;
      cancelClosing();
      currentId = null;
      setExpanded(null);
      stage.classList.remove("is-docked");
      root.classList.remove("has-sheet");
      if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    });

    /* Een klik naast de bottom sheet sluit het paneel. */
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog || !dialog.classList.contains("detail--sheet")) return;
      const box = dialog.getBoundingClientRect();
      const inside =
        event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) closeDetail();
    });

    window.addEventListener("resize", fitDetail);
    if ("ResizeObserver" in window) new ResizeObserver(fitDetail).observe(map);

    /* Bij het wisselen tussen smal en breed scherm opent het paneel opnieuw in de passende vorm. */
    sheetQuery.addEventListener("change", () => {
      if (!dialog.open) return;
      const id = currentId;
      const trigger = lastTrigger;
      closeDetail({ instant: true, restoreFocus: false });
      if (id) openDetail(id, trigger);
    });
  }

  /* ---------- Prikbord: alle taken in drie kolommen, met eigenaar en deadline ---------- */

  const PRIK_KOLOMMEN = [
    { status: "open", titel: "Te doen", leeg: "Niets meer te doen." },
    { status: "bezig", titel: "Bezig", leeg: "Er wordt nu aan niets gewerkt." },
    { status: "klaar", titel: "Klaar", leeg: "Nog niets af." }
  ];
  let prikbordFout = "";
  let prikbordBezig = false;

  const kanBewerken = () => EDITOR && !!(team && team.token);

  /* Deadline als tekst: de stand staat in woorden, niet alleen in kleur. */
  function deadlineInfo(maan) {
    if (!maan.deadline) return null;
    const d = new Date(maan.deadline + "T00:00:00");
    if (isNaN(d.getTime())) return null;
    const dagen = Math.round((d - new Date(today() + "T00:00:00")) / 86400000);
    const datum = d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
    if (maan.klaar) return { tekst: "Deadline " + datum, stand: "ok", dagen };
    if (dagen < 0) return { tekst: "Te laat sinds " + datum + " (" + -dagen + (dagen === -1 ? " dag" : " dagen") + ")", stand: "laat", dagen };
    if (dagen === 0) return { tekst: "Deadline vandaag", stand: "nu", dagen };
    return { tekst: "Deadline " + datum + " (nog " + dagen + (dagen === 1 ? " dag" : " dagen") + ")", stand: dagen <= 3 ? "nu" : "ok", dagen };
  }

  async function wijzigPrikbordMaan(planeetId, maanId, verander, bericht, focus) {
    prikbordBezig = true;
    prikbordFout = "";
    renderPrikbord();
    try {
      voortgang = await updateFile(
        FILES.voortgang,
        (current) => {
          const next = Object.assign({}, current);
          const item = Object.assign({}, next[planeetId]);
          const huidige = Array.isArray(item.manen) ? item.manen : Array.isArray(item.stappen) ? item.stappen : [];
          item.manen = huidige.map((m) => (m.id === maanId ? verander(Object.assign({}, m)) : m));
          delete item.stappen;
          next[planeetId] = item;
          return next;
        },
        bericht
      );
    } catch (error) {
      prikbordFout = errorMessage(error);
    }
    prikbordBezig = false;
    renderVoortgang();
    const doel = focus && byId("weergave-prikbord").querySelector(focus);
    if (doel) doel.focus();
  }

  function renderPrikbord() {
    const root = byId("weergave-prikbord");
    if (!root) return;
    const kaarten = [];
    for (const planeet of onderdelen) {
      for (const maan of planetProgress(planeet.id).manen) kaarten.push({ maan, planeet });
    }
    const sorteer = (a, b) => {
      const da = a.maan.deadline || "9999-12-31";
      const db = b.maan.deadline || "9999-12-31";
      return da < db ? -1 : da > db ? 1 : 0;
    };
    const bewerk = kanBewerken();
    const totaal = kaarten.length;
    const klaar = kaarten.filter((k) => k.maan.klaar).length;
    const telaat = kaarten.filter((k) => (deadlineInfo(k.maan) || {}).stand === "laat").length;
    const zonder = kaarten.filter((k) => !k.maan.klaar && !k.maan.deadline).length;

    const samenvatting = el(
      "p",
      { class: "prik__samen" },
      klaar + " van " + totaal + " taken af" +
        (telaat ? " · " + telaat + (telaat === 1 ? " taak is te laat" : " taken zijn te laat") : "") +
        (zonder ? " · " + zonder + (zonder === 1 ? " taak heeft nog geen deadline" : " taken hebben nog geen deadline") : "")
    );
    const fout = prikbordFout ? el("p", { class: "formerror", role: "alert", text: prikbordFout }) : null;

    const kolommen = PRIK_KOLOMMEN.map((kolom) => {
      const lijst = kaarten.filter((k) => maanStatus(k.maan) === kolom.status).sort(sorteer);
      const items = lijst.map(({ maan, planeet }) => {
        const info = deadlineInfo(maan);
        const sleutel = planeet.id + "/" + maan.id;
        return el(
          "li",
          { class: "prik__kaart is-" + kolom.status + (info && info.stand === "laat" ? " is-laat" : ""), dataset: { sleutel } },
          el("span", { class: "prik__planeet", text: planeet.naam }),
          el("strong", { class: "prik__titel", text: maan.titel }),
          crewEl(maan) || el("span", { class: "prik__geen", text: "Nog geen eigenaar" }),
          info
            ? el("span", { class: "prik__deadline is-" + info.stand, text: info.tekst })
            : el("span", { class: "prik__deadline is-geen", text: maan.klaar ? "" : "Nog geen deadline" }),
          bewerk
            ? el(
                "div",
                { class: "prik__tools" },
                el(
                  "label",
                  { class: "prik__veld" },
                  el("span", { text: "Status" }),
                  el(
                    "select",
                    { dataset: { act: "prik-status", planeet: planeet.id, maan: maan.id }, disabled: prikbordBezig },
                    [["open", "Te doen"], ["bezig", "Bezig"], ["klaar", "Klaar"]].map(([waarde, tekst]) =>
                      el("option", { value: waarde, text: tekst, selected: maanStatus(maan) === waarde })
                    )
                  )
                ),
                el(
                  "label",
                  { class: "prik__veld" },
                  el("span", { text: "Deadline" }),
                  el("input", {
                    type: "date",
                    value: maan.deadline || "",
                    dataset: { act: "prik-deadline", planeet: planeet.id, maan: maan.id },
                    disabled: prikbordBezig
                  })
                )
              )
            : null
        );
      });
      return el(
        "section",
        { class: "prik__kolom is-" + kolom.status, "aria-label": kolom.titel },
        el("h3", { class: "prik__kop" }, el("span", { text: kolom.titel }), el("span", { class: "prik__aantal", text: String(lijst.length) })),
        items.length ? el("ul", { class: "prik__lijst" }, items) : el("p", { class: "prik__leeg", text: kolom.leeg })
      );
    });

    root.replaceChildren(
      el("div", { class: "prik" }, samenvatting, fout, !totaal ? el("p", { class: "prik__leeg", text: "Er zijn nog geen taken. Voeg ze toe bij Voortgang." }) : null, el("div", { class: "prik__kolommen" }, kolommen))
    );
  }

  /* Eén luisteraar op het prikbord: status en deadline wijzigen. */
  (function bindPrikbord() {
    const root = byId("weergave-prikbord");
    if (!root) return;
    root.addEventListener("change", (event) => {
      const veld = event.target;
      const act = veld.dataset && veld.dataset.act;
      if (!act || !kanBewerken()) return;
      const { planeet, maan } = veld.dataset;
      const selector = '[data-act="' + act + '"][data-maan="' + maan + '"]';
      if (act === "prik-status") {
        const status = veld.value;
        const woord = { klaar: "afgerond", bezig: "bezig", open: "heropend" }[status];
        wijzigPrikbordMaan(planeet, maan, (m) => metStatus(m, status), "Prikbord bijgewerkt: taak " + woord, selector);
      } else if (act === "prik-deadline") {
        const datum = veld.value;
        wijzigPrikbordMaan(
          planeet,
          maan,
          (m) => {
            if (datum) m.deadline = datum;
            else delete m.deadline;
            return opgeruimd(m);
          },
          "Prikbord bijgewerkt: deadline " + (datum ? "ingesteld" : "gewist"),
          selector
        );
      }
    });
  })();

  /* ---------- Plan van aanpak ---------- */

  function renderPlan() {
    const kolommen = data.plan.kolommen;

    const head = el(
      "tr",
      { role: "row" },
      el("th", { scope: "col", role: "columnheader", text: data.plan.kolomStakeholder }),
      kolommen.map((kolom) => el("th", { scope: "col", role: "columnheader", text: kolom.vraag }))
    );

    const body = data.plan.rijen.map((rij) => {
      const kwadranten = [
        ...new Set(data.stakeholders.filter((s) => s.plan === rij.id).map((s) => s.kwadrant))
      ]
        .map((id) => kwadrantById.get(id))
        .filter(Boolean);

      const gekoppeld = data.stakeholders.filter((s) => s.plan === rij.id);
      const later = gekoppeld.length > 0 && gekoppeld.every((s) => s.status === "later");

      const naam = el(
        "th",
        { scope: "row", role: "rowheader" },
        el("span", { class: "plan__naam", text: rij.stakeholder }),
        kwadranten.map((kwadrant) =>
          el("span", { class: "plan__pos" }, mark(kwadrant), el("span", { text: kwadrant.naam }))
        ),
        later && el("span", { class: "plan__status", text: P.planLater }),
        el("ul", { class: "plan__docs", dataset: { plan: rij.id }, hidden: true })
      );

      if (rij.open) {
        return el(
          "tr",
          { role: "row", class: "is-open" },
          naam,
          el(
            "td",
            { role: "cell", class: "plan__opencel", colspan: String(kolommen.length) },
            el("span", { class: "plan__open", text: teksten.open })
          )
        );
      }

      return el(
        "tr",
        { role: "row" },
        naam,
        kolommen.map((kolom) =>
          el("td", { role: "cell", dataset: { label: kolom.vraag }, text: rij[kolom.id] || teksten.open })
        )
      );
    });

    byId("weergave-plan").replaceChildren(
      el(
        "div",
        { class: "planwrap" },
        el(
          "table",
          { class: "plan", role: "table" },
          el("caption", { class: "visually-hidden", text: data.plan.titel }),
          el("thead", { role: "rowgroup" }, head),
          el("tbody", { role: "rowgroup" }, body)
        )
      )
    );
  }

  /* In de tabel staan de documenten onder de naam van de rij waar hun stakeholder bij hoort. */
  function renderPlanDocs() {
    for (const lijst of document.querySelectorAll(".plan__docs")) {
      const ids = data.stakeholders.filter((s) => s.plan === lijst.dataset.plan).map((s) => s.id);
      const docs = documenten.filter((d) => ids.includes(d.stakeholder));
      lijst.hidden = docs.length === 0;
      lijst.replaceChildren(...docs.map((doc) => el("li", null, docLink(doc, true))));
    }
  }

  /* ---------- Stakeholders en acties beheren (alleen in de editor) ---------- */

  /* Tekent kaart, plan van aanpak, paneel en planeten opnieuw na een wijziging. Een open paneel blijft open. */
  function renderStakeholders() {
    const id = currentId;
    map.replaceChildren();
    renderMap(false);
    renderPlan();
    const stakeholder = id && stakeholderById.get(id);
    if (stakeholder) {
      lastTrigger = map.querySelector('.node[data-id="' + id + '"]');
      setExpanded(id);
      fillDetail(stakeholder);
      renderDetailBeheer();
      fitDetail();
    } else if (id) {
      closeDetail({ instant: true, restoreFocus: false });
    }
    renderDocuments();
    renderActies();
    renderVoortgang();
  }

  /* Gemiddeld telt voor de plek op de kaart als laag; wie het anders wil kiest zelf een plek. */
  function kwadrantVoor(invloed, belang) {
    const niveau = (waarde) => (waarde === "hoog" ? "hoog" : "laag");
    const gevonden = data.kwadranten.find((k) => k.invloed === niveau(invloed) && k.belang === niveau(belang));
    return (gevonden || data.kwadranten[0]).id;
  }

  const tekstVeld = (prefix, naam, label, waarde, max) =>
    el(
      "div",
      { class: "field" },
      el("label", { for: prefix + "-" + naam, text: label }),
      el("input", { id: prefix + "-" + naam, name: naam, type: "text", maxlength: max, autocomplete: "off", value: waarde || null })
    );

  const langVeld = (prefix, naam, label, waarde) =>
    el(
      "div",
      { class: "field" },
      el("label", { for: prefix + "-" + naam, text: label }),
      el("textarea", { id: prefix + "-" + naam, name: naam, rows: "3", maxlength: "300" }, waarde || "")
    );

  const keuzeVeld = (prefix, naam, label, opties, gekozen, hulp) =>
    el(
      "div",
      { class: "field" },
      el("label", { for: prefix + "-" + naam, text: label }),
      el(
        "select",
        { id: prefix + "-" + naam, name: naam, "aria-describedby": hulp ? prefix + "-" + naam + "-hulp" : null },
        opties.map(([waarde, tekst]) => el("option", { value: waarde, selected: waarde === gekozen, text: tekst }))
      ),
      hulp && el("p", { class: "hint", id: prefix + "-" + naam + "-hulp", text: hulp })
    );

  /* Het formulier voor een nieuwe stakeholder (zonder stakeholder) of om een bestaande aan te passen,
     met de rij uit het plan van aanpak erbij. */
  function stakeholderFormEl(stakeholder, prefix) {
    const nieuw = !stakeholder;
    const huidig = stakeholder || { invloed: "hoog", belang: "hoog", status: "nu", hologram: "groep" };
    const rij = (stakeholder && planById.get(stakeholder.plan)) || {};
    const niveaus = Object.entries(P.niveaus).sort((a, b) => ["laag", "gemiddeld", "hoog"].indexOf(a[0]) - ["laag", "gemiddeld", "hoog"].indexOf(b[0]));
    const kwadrant = nieuw ? kwadrantVoor(huidig.invloed, huidig.belang) : huidig.kwadrant;

    return el(
      "form",
      {
        class: "planeetform stakeform",
        id: prefix + "-form",
        novalidate: true,
        dataset: { modus: nieuw ? "nieuw" : "aanpassen", hand: nieuw ? "0" : "1" }
      },
      tekstVeld(prefix, "naam", B.veldNaam, huidig.naam, "60"),
      tekstVeld(prefix, "toelichting", B.veldToelichting, huidig.toelichting, "80"),
      keuzeVeld(prefix, "invloed", B.veldInvloed, niveaus, huidig.invloed),
      keuzeVeld(prefix, "belang", B.veldBelang, niveaus, huidig.belang),
      keuzeVeld(prefix, "kwadrant", B.veldKwadrant, data.kwadranten.map((k) => [k.id, k.naam]), kwadrant, B.kwadrantHulp),
      keuzeVeld(prefix, "status", B.veldStatus, Object.entries(P.statussen), huidig.status === "later" ? "later" : "nu"),
      langVeld(prefix, "informatiebehoefte", B.veldInformatie, huidig.informatiebehoefte),
      langVeld(prefix, "afstemmen", B.veldAfstemmen, huidig.afstemmen),
      keuzeVeld(prefix, "hologram", B.veldHologram, Object.entries(B.hologram), huidig.hologram || ""),
      el(
        "fieldset",
        { class: "picker" },
        el("legend", { text: B.planKop }),
        data.plan.kolommen.map((kolom) => tekstVeld(prefix, "plan-" + kolom.id, kolom.vraag, rij[kolom.id], "200"))
      ),
      el("p", { class: "formerror", id: prefix + "-fout", role: "alert", hidden: true }),
      el(
        "div",
        { class: "actions" },
        el("button", { class: "btn btn--primary", type: "submit", text: nieuw ? B.toevoegen : B.opslaan }),
        el("button", { class: "btn", type: "button", dataset: { act: nieuw ? "stake-nieuw-annuleer" : "stake-annuleer" }, text: B.annuleren })
      )
    );
  }

  /* Het blok onderaan het paneel waar het team de stakeholder aanpast of verwijdert. */
  function renderDetailBeheer() {
    const stakeholder = currentId && stakeholderById.get(currentId);
    detailBeheer.hidden = !team || !stakeholder;
    if (detailBeheer.hidden) {
      detailBeheer.replaceChildren();
      return;
    }
    const delen = [el("h3", { id: "detail-beheer-titel", text: B.titel })];
    if (stakeStatus) delen.push(el("p", { class: "docs__status", role: "status", text: stakeStatus }));
    if (stakeEdit) {
      delen.push(stakeholderFormEl(stakeholder, "stake-edit"));
    } else if (stakeConfirm) {
      delen.push(
        el(
          "div",
          { class: "doc__confirm doc__confirm--blok" },
          el("span", { text: fill(B.zeker, { naam: stakeholder.naam }) + " " + B.verliest }),
          el("button", { class: "btn btn--danger", type: "button", dataset: { act: "stake-verwijder-ja" }, text: B.ja }),
          el("button", { class: "btn", type: "button", dataset: { act: "stake-verwijder-nee" }, text: B.annuleren }),
          el("p", { class: "formerror", role: "alert", hidden: true })
        )
      );
    } else {
      delen.push(
        el(
          "div",
          { class: "actions" },
          el("button", { class: "btn", type: "button", dataset: { act: "stake-aanpassen" } }, icon("edit"), el("span", { text: B.aanpassen })),
          el("button", { class: "btn btn--danger", type: "button", dataset: { act: "stake-verwijder-vraag" } }, icon("trash"), el("span", { text: B.verwijderen }))
        )
      );
    }
    detailBeheer.replaceChildren(...delen);
  }

  /* De plek onder de kaart waar het team een stakeholder toevoegt. */
  function renderStakeTools() {
    if (!stakeTools) return;
    stakeTools.hidden = !team;
    if (stakeTools.hidden) return;
    const delen = [];
    if (stakeToolsStatus) delen.push(el("p", { class: "docs__status", role: "status", text: stakeToolsStatus }));
    if (stakeNieuw) {
      delen.push(el("h3", { id: "stake-nieuw-titel", text: B.toevoegen }), stakeholderFormEl(null, "stake-nieuw"));
    } else {
      delen.push(
        el("button", { class: "btn", type: "button", dataset: { act: "stake-nieuw" } }, icon("plus"), el("span", { text: B.toevoegen }))
      );
    }
    stakeTools.replaceChildren(...delen);
  }

  function bindStakeForms(container) {
    const focusIn = (selector) => {
      const doel = container.querySelector(selector);
      if (doel) doel.focus();
    };

    container.addEventListener("change", (event) => {
      const form = event.target.closest("form.stakeform");
      if (!form) return;
      if (event.target.name === "kwadrant") {
        form.dataset.hand = "1";
      } else if ((event.target.name === "invloed" || event.target.name === "belang") && form.dataset.hand !== "1") {
        form.elements.kwadrant.value = kwadrantVoor(form.elements.invloed.value, form.elements.belang.value);
      }
    });

    container.addEventListener("submit", (event) => {
      const form = event.target.closest("form.stakeform");
      if (!form) return;
      event.preventDefault();
      saveStakeholder(form);
    });

    container.addEventListener("click", (event) => {
      const target = event.target.closest("[data-act]");
      if (!target) return;
      const act = target.dataset.act;
      if (act === "stake-nieuw") {
        stakeNieuw = true;
        stakeToolsStatus = "";
        renderStakeTools();
        focusIn("#stake-nieuw-naam");
      } else if (act === "stake-nieuw-annuleer") {
        stakeNieuw = false;
        renderStakeTools();
        focusIn('[data-act="stake-nieuw"]');
      } else if (act === "stake-aanpassen") {
        stakeEdit = true;
        stakeConfirm = false;
        stakeStatus = "";
        renderDetailBeheer();
        focusIn("#stake-edit-naam");
      } else if (act === "stake-annuleer") {
        stakeEdit = false;
        renderDetailBeheer();
        focusIn('[data-act="stake-aanpassen"]');
      } else if (act === "stake-verwijder-vraag") {
        stakeConfirm = true;
        stakeEdit = false;
        stakeStatus = "";
        renderDetailBeheer();
        focusIn(".doc__confirm .btn--danger");
      } else if (act === "stake-verwijder-nee") {
        stakeConfirm = false;
        renderDetailBeheer();
        focusIn('[data-act="stake-verwijder-vraag"]');
      } else if (act === "stake-verwijder-ja") {
        deleteStakeholder(target);
      }
    });
  }

  /* Voegt een stakeholder toe of past hem aan, samen met zijn rij in het plan van aanpak. */
  async function saveStakeholder(form) {
    const nieuw = form.dataset.modus === "nieuw";
    const waarde = (naam) => form.elements[naam].value.trim().replace(/\s+/g, " ");
    const naam = waarde("naam");
    const eigen = nieuw ? null : currentId;
    const slug = nieuw ? slugId(naam) : eigen;

    if (!naam) return fieldError(form, form.elements.naam, B.foutNaam);
    if (!slug) return fieldError(form, form.elements.naam, B.foutLetters);
    const bestaat = (lijst) =>
      lijst.some((s) => s.id !== eigen && (s.id === slugId(naam) || s.naam.toLowerCase() === naam.toLowerCase()));
    if (bestaat(data.stakeholders)) return fieldError(form, form.elements.naam, B.foutStakeholderBestaat);

    const velden = {
      naam,
      toelichting: waarde("toelichting"),
      kwadrant: form.elements.kwadrant.value,
      invloed: form.elements.invloed.value,
      belang: form.elements.belang.value,
      status: form.elements.status.value,
      informatiebehoefte: waarde("informatiebehoefte"),
      afstemmen: waarde("afstemmen")
    };
    const hologram = form.elements.hologram.value;
    const planVelden = {};
    for (const kolom of data.plan.kolommen) {
      const tekst = waarde("plan-" + kolom.id);
      if (tekst) planVelden[kolom.id] = tekst;
    }

    showFormError(form, "");
    setBusy(form, true, B.bezig);
    try {
      const volgende = await updateFile(
        FILES.stakeholders,
        (huidige) => {
          const lijst = huidige.stakeholders || [];
          const rijen = huidige.rijen || [];
          if (bestaat(lijst)) throw coded("foutStakeholderBestaat");
          const oud = nieuw ? null : lijst.find((s) => s.id === slug);
          if (!nieuw && !oud) throw coded("foutStakeholderWeg");

          let rijId = oud && oud.plan ? oud.plan : slug;
          if (nieuw) while (rijen.some((r) => r.id === rijId)) rijId += "-2";
          const gedeeld = lijst.some((s) => s.id !== slug && s.plan === rijId);
          const oudeRij = rijen.find((r) => r.id === rijId);

          const rij = Object.assign({}, oudeRij, { id: rijId, stakeholder: gedeeld && oudeRij ? oudeRij.stakeholder : naam });
          for (const kolom of data.plan.kolommen) {
            if (planVelden[kolom.id]) rij[kolom.id] = planVelden[kolom.id];
            else delete rij[kolom.id];
          }
          if (Object.keys(planVelden).length) delete rij.open;
          else rij.open = true;

          const entry = Object.assign({}, oud, { id: slug }, velden, { plan: rijId });
          if (hologram) entry.hologram = hologram;
          else delete entry.hologram;

          return Object.assign({}, huidige, {
            stakeholders: nieuw ? lijst.concat(entry) : lijst.map((s) => (s.id === slug ? entry : s)),
            rijen: oudeRij ? rijen.map((r) => (r.id === rijId ? rij : r)) : rijen.concat(rij)
          });
        },
        nieuw ? "Stakeholder toegevoegd: " + naam : "Stakeholder aangepast: " + naam
      );
      setStakeholders(volgende);
    } catch (error) {
      setBusy(form, false);
      showFormError(form, errorMessage(error));
      return;
    }

    if (nieuw) {
      stakeNieuw = false;
      stakeToolsStatus = fill(B.toegevoegd, { naam });
      renderStakeholders();
      renderStakeTools();
      const knop = map.querySelector('.node[data-id="' + slug + '"]');
      if (knop) {
        knop.scrollIntoView({ block: "center" });
        knop.focus({ preventScroll: true });
      }
    } else {
      stakeEdit = false;
      stakeStatus = B.opgeslagen;
      renderStakeholders();
      detailNaam.focus({ preventScroll: true });
    }
  }

  /* Een stakeholder verwijderen: zijn documenten, zijn plek bij de planeten, en als laatste hijzelf met zijn rij in het plan. */
  async function deleteStakeholder(knop) {
    const stakeholder = currentId && stakeholderById.get(currentId);
    if (!stakeholder) return;
    const id = stakeholder.id;
    const box = knop.closest(".doc__confirm");
    setBusy(box, true, B.bezig);
    try {
      await removeDocumentsWhere((d) => d.stakeholder === id, "Documenten van " + stakeholder.naam + " verwijderd");
      setPlaneten(
        await updateFile(
          FILES.planeten,
          (lijst) =>
            lijst.map((o) =>
              Array.isArray(o.stakeholders) && o.stakeholders.includes(id)
                ? Object.assign({}, o, { stakeholders: o.stakeholders.filter((x) => x !== id) })
                : o
            ),
          "Planeten bijgewerkt: " + stakeholder.naam + " verwijderd"
        )
      );
      const volgende = await updateFile(
        FILES.stakeholders,
        (huidige) => {
          const rest = (huidige.stakeholders || []).filter((s) => s.id !== id);
          const rijen = huidige.rijen || [];
          return Object.assign({}, huidige, {
            stakeholders: rest,
            rijen: rest.some((s) => s.plan === stakeholder.plan) ? rijen : rijen.filter((r) => r.id !== stakeholder.plan)
          });
        },
        "Stakeholder verwijderd: " + stakeholder.naam
      );
      setStakeholders(volgende);
    } catch (error) {
      setBusy(box, false);
      showFormError(box, errorMessage(error));
      return;
    }
    stakeConfirm = false;
    stakeToolsStatus = fill(B.verwijderd, { naam: stakeholder.naam });
    renderStakeholders();
    renderStakeTools();
    const toevoegen = stakeTools && stakeTools.querySelector('[data-act="stake-nieuw"]');
    if (toevoegen) toevoegen.focus();
  }

  /* ---------- Acties ---------- */

  const actieVolgorde = (a, b) =>
    Number(Boolean(a.klaar)) - Number(Boolean(b.klaar)) || String(a.datum || "").localeCompare(String(b.datum || ""));

  function actieFormEl(actie) {
    const nieuw = !actie;
    const prefix = "actie-" + (nieuw ? "nieuw" : actie.id);
    const namen = teamleden.map((lid) => lid.naam);
    if (actie && actie.eigenaar && !namen.includes(actie.eigenaar)) namen.push(actie.eigenaar);
    const week = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const twee = (waarde) => String(waarde).padStart(2, "0");
    const standaard = week.getFullYear() + "-" + twee(week.getMonth() + 1) + "-" + twee(week.getDate());

    return el(
      "form",
      { class: "planeetform actieform", id: prefix + "-form", novalidate: true, dataset: { modus: nieuw ? "nieuw" : "aanpassen" } },
      el(
        "div",
        { class: "field" },
        el("label", { for: prefix + "-tekst", text: A.veldTekst }),
        el("textarea", { id: prefix + "-tekst", name: "tekst", rows: "2", maxlength: "200" }, nieuw ? "" : actie.tekst)
      ),
      keuzeVeld(prefix, "eigenaar", A.veldEigenaar, [["", "Kies een naam"]].concat(namen.map((naam) => [naam, naam])), nieuw ? "" : actie.eigenaar),
      el(
        "div",
        { class: "field" },
        el("label", { for: prefix + "-datum", text: A.veldDatum }),
        el("input", { id: prefix + "-datum", name: "datum", type: "date", value: nieuw ? standaard : actie.datum || standaard })
      ),
      el("p", { class: "formerror", role: "alert", hidden: true }),
      el(
        "div",
        { class: "actions" },
        el("button", { class: "btn btn--primary", type: "submit", text: nieuw ? A.toevoegen : A.opslaan }),
        el("button", { class: "btn", type: "button", dataset: { act: "actie-annuleer" }, text: A.annuleren })
      )
    );
  }

  function actieItem(actie) {
    const klaar = Boolean(actie.klaar);
    const li = el("li", { class: "actie" + (klaar ? " is-klaar" : ""), dataset: { id: actie.id } });
    if (team && actieForm === actie.id) {
      li.append(actieFormEl(actie));
      return li;
    }
    const vink = team
      ? el(
          "button",
          {
            class: "actie__vink",
            type: "button",
            "aria-pressed": String(klaar),
            "aria-label": fill(A.afvinken, { tekst: actie.tekst }),
            dataset: { act: "actie-vink", id: actie.id }
          },
          icon(klaar ? "check" : "todo")
        )
      : el("span", { class: "actie__vink actie__vink--stil", "aria-hidden": "true" }, icon(klaar ? "check" : "todo"));

    li.append(
      vink,
      el(
        "div",
        { class: "actie__inhoud" },
        el("p", { class: "actie__tekst", text: actie.tekst }),
        el(
          "p",
          { class: "actie__meta" },
          el("span", { text: A.eigenaar + ": " + actie.eigenaar }),
          actie.datum && el("span", { text: A.datum + " " + formatDate(actie.datum) }),
          klaar && el("span", { class: "actie__klaar", text: A.afgerond })
        )
      )
    );

    if (team && actieConfirm === actie.id) {
      li.append(
        el(
          "div",
          { class: "doc__confirm" },
          el("span", { text: A.zeker }),
          el("button", { class: "btn btn--danger", type: "button", dataset: { act: "actie-ja", id: actie.id }, text: A.ja }),
          el("button", { class: "btn", type: "button", dataset: { act: "actie-nee" }, text: A.annuleren }),
          el("p", { class: "formerror", role: "alert", hidden: true })
        )
      );
    } else if (team) {
      li.append(
        el(
          "div",
          { class: "actie__beheer" },
          el(
            "button",
            { class: "iconbtn iconbtn--small", type: "button", "aria-label": fill(A.aanpassenLabel, { tekst: actie.tekst }), dataset: { act: "actie-bewerk", id: actie.id } },
            icon("edit")
          ),
          el(
            "button",
            { class: "iconbtn iconbtn--small", type: "button", "aria-label": fill(A.verwijderLabel, { tekst: actie.tekst }), dataset: { act: "actie-vraag", id: actie.id } },
            icon("trash")
          )
        )
      );
    }
    return li;
  }

  function renderActies() {
    if (!actieSectie) return;
    /* Zonder acties ziet een bezoeker het blok niet; in de editor blijft het staan om er een toe te voegen. */
    actieSectie.hidden = !team && acties.length === 0;
    const delen = [el("h2", { id: "acties-titel", text: A.titel }), el("p", { class: "acties__intro", text: A.intro })];
    if (actieStatus) delen.push(el("p", { class: "docs__status", role: "status", text: actieStatus }));
    delen.push(
      acties.length
        ? el("ul", { class: "acties__lijst" }, acties.slice().sort(actieVolgorde).map(actieItem))
        : el("p", { class: "docs__leeg", text: A.leeg })
    );
    if (team) {
      if (actieForm === "nieuw") delen.push(el("h3", { text: A.toevoegen }), actieFormEl(null));
      else delen.push(el("button", { class: "btn", type: "button", dataset: { act: "actie-nieuw" } }, icon("plus"), el("span", { text: A.toevoegen })));
    }
    actieSectie.replaceChildren(...delen);
  }

  /* De acties staan onder de kaart; in de editor staat daarboven de plek om een stakeholder toe te voegen. */
  function renderActiesSectie() {
    actieSectie = el("section", { class: "acties", id: "acties", "aria-labelledby": "acties-titel" });
    byId("weergave-kaart").append(...(stakeTools ? [stakeTools] : []), actieSectie);

    const focusIn = (selector) => {
      const doel = actieSectie.querySelector(selector);
      if (doel) doel.focus();
    };

    actieSectie.addEventListener("click", (event) => {
      const target = event.target.closest("[data-act]");
      if (!target) return;
      const act = target.dataset.act;
      const id = target.dataset.id;
      if (act === "actie-nieuw") {
        actieForm = "nieuw";
        actieConfirm = null;
        actieStatus = "";
        renderActies();
        focusIn(".actieform textarea");
      } else if (act === "actie-bewerk") {
        actieForm = id;
        actieConfirm = null;
        actieStatus = "";
        renderActies();
        focusIn(".actieform textarea");
      } else if (act === "actie-annuleer") {
        const was = actieForm;
        actieForm = null;
        renderActies();
        focusIn(was === "nieuw" ? '[data-act="actie-nieuw"]' : '[data-act="actie-bewerk"][data-id="' + was + '"]');
      } else if (act === "actie-vraag") {
        actieConfirm = id;
        actieForm = null;
        actieStatus = "";
        renderActies();
        focusIn(".doc__confirm .btn--danger");
      } else if (act === "actie-nee") {
        const was = actieConfirm;
        actieConfirm = null;
        renderActies();
        focusIn('[data-act="actie-vraag"][data-id="' + was + '"]');
      } else if (act === "actie-ja") {
        deleteActie(id, target);
      } else if (act === "actie-vink") {
        toggleActie(id);
      }
    });

    actieSectie.addEventListener("submit", (event) => {
      event.preventDefault();
      saveActie(event.target);
    });

    renderActies();
    renderStakeTools();
  }

  async function saveActie(form) {
    const nieuw = form.dataset.modus === "nieuw";
    const id = actieForm;
    const tekst = form.elements.tekst.value.trim().replace(/\s+/g, " ");
    const eigenaar = form.elements.eigenaar.value;
    const datum = form.elements.datum.value;
    if (!tekst) return fieldError(form, form.elements.tekst, A.foutTekst);
    if (!eigenaar) return fieldError(form, form.elements.eigenaar, A.foutEigenaar);
    if (!datum) return fieldError(form, form.elements.datum, A.foutDatum);

    showFormError(form, "");
    setBusy(form, true, A.bezig);
    try {
      const volgende = await updateFile(
        FILES.stakeholders,
        (huidige) => {
          const lijst = huidige.acties || [];
          if (nieuw) return Object.assign({}, huidige, { acties: lijst.concat({ id: uid(), tekst, eigenaar, datum, klaar: false }) });
          if (!lijst.some((a) => a.id === id)) throw coded("foutActieWeg");
          return Object.assign({}, huidige, { acties: lijst.map((a) => (a.id === id ? Object.assign({}, a, { tekst, eigenaar, datum }) : a)) });
        },
        nieuw ? "Actie toegevoegd: " + tekst : "Actie aangepast: " + tekst
      );
      setStakeholders(volgende);
    } catch (error) {
      setBusy(form, false);
      showFormError(form, errorMessage(error));
      return;
    }
    actieForm = null;
    actieStatus = nieuw ? A.toegevoegd : A.opgeslagen;
    renderActies();
    const knop = actieSectie.querySelector(nieuw ? '[data-act="actie-nieuw"]' : '[data-act="actie-bewerk"][data-id="' + id + '"]');
    if (knop) knop.focus();
  }

  async function toggleActie(id) {
    const actie = acties.find((a) => a.id === id);
    if (!actie) return;
    try {
      const volgende = await updateFile(
        FILES.stakeholders,
        (huidige) => {
          const lijst = huidige.acties || [];
          if (!lijst.some((a) => a.id === id)) throw coded("foutActieWeg");
          return Object.assign({}, huidige, { acties: lijst.map((a) => (a.id === id ? Object.assign({}, a, { klaar: !a.klaar }) : a)) });
        },
        "Actie bijgewerkt: " + actie.tekst
      );
      setStakeholders(volgende);
      actieStatus = "";
    } catch (error) {
      actieStatus = errorMessage(error);
    }
    renderActies();
    const knop = actieSectie.querySelector('[data-act="actie-vink"][data-id="' + id + '"]');
    if (knop) knop.focus();
  }

  async function deleteActie(id, knop) {
    const actie = acties.find((a) => a.id === id);
    if (!actie) return;
    const box = knop.closest(".doc__confirm");
    setBusy(box, true, A.bezig);
    try {
      const volgende = await updateFile(
        FILES.stakeholders,
        (huidige) => Object.assign({}, huidige, { acties: (huidige.acties || []).filter((a) => a.id !== id) }),
        "Actie verwijderd: " + actie.tekst
      );
      setStakeholders(volgende);
    } catch (error) {
      setBusy(box, false);
      showFormError(box, errorMessage(error));
      return;
    }
    actieConfirm = null;
    actieStatus = A.verwijderd;
    renderActies();
    const nieuwKnop = actieSectie.querySelector('[data-act="actie-nieuw"]');
    if (nieuwKnop) nieuwKnop.focus();
  }

  /* ---------- Voortgang: sterrenkaart met planeten ---------- */

  const PLANET_HUES = [205, 188, 222, 198, 212, 180];
  const PLANET_SIZES = [144, 128, 152, 136, 140, 124];

  /* De manen van een planeet zijn de onderdelen ervan; een afgeronde maan telt mee voor de voortgang. */
  function planetProgress(id) {
    const item = voortgang[id] || {};
    const manen = (item.manen || item.stappen || []).filter((maan) => maan && maan.id && maan.titel);
    return {
      manen,
      klaar: manen.filter((maan) => maan.klaar).length,
      bezig: manen.filter((maan) => !maan.klaar && maan.bezig).length,
      totaal: manen.length
    };
  }

  /* Een planeet is bezig zodra een maan bezig of af is. */
  function statusLabel(p) {
    if (!p.totaal) return V.geenManen;
    if (!p.klaar && !p.bezig) return V.nietGestart;
    return p.klaar === p.totaal ? V.afgerond : V.bezig;
  }

  /* ---------- Status en teamkleuren van een maan ---------- */

  /* Nog te doen (gedimd), bezig (geel) of af (in de kleur van wie eraan werkte). */
  const maanStatus = (maan) => (maan.klaar ? "klaar" : maan.bezig ? "bezig" : "open");
  const statusTekst = (maan) => ({ klaar: V.klaar, bezig: V.bezig, open: V.open })[maanStatus(maan)];
  const maanMensen = (maan) => teamleden.filter((lid) => (maan.mensen || []).includes(lid.id));
  const BEZIG_KLEUR = data.bezigKleur || "#ffe14a";
  document.documentElement.style.setProperty("--bezig", BEZIG_KLEUR);
  /* De groene voortgangslijn op de sterrenkaart; bewust een ander groen dan dat van Coen. */
  document.documentElement.style.setProperty("--af", data.voortgangKleur || "#6cf26a");

  function opsomming(namen) {
    return namen.length < 2 ? namen.join("") : namen.slice(0, -1).join(", ") + " en " + namen[namen.length - 1];
  }

  /* Het teamlid achter de inlognaam: "Stan" of "ElvinTjip" is Stan of Elvin. */
  function eigenTeamlid() {
    const naam = String((team && team.login) || "").toLowerCase();
    return (naam && teamleden.find((lid) => naam.startsWith(lid.naam.toLowerCase()))) || null;
  }

  /* Een maan met een nieuwe status; wie nog niemand opgaf, geeft zichzelf op zodra het onderdeel start. */
  function metStatus(maan, status) {
    const volgende = Object.assign({}, maan, { klaar: status === "klaar", bezig: status === "bezig" });
    const ik = eigenTeamlid();
    if (status !== "open" && ik && !(maan.mensen || []).length) volgende.mensen = [ik.id];
    return opgeruimd(volgende);
  }

  function opgeruimd(maan) {
    if (!maan.bezig) delete maan.bezig;
    if (!maan.mensen || !maan.mensen.length) delete maan.mensen;
    if (!maan.deadline) delete maan.deadline;
    return maan;
  }

  /* De mensen bij een maan: een gekleurd rondje en de naam, want kleur alleen is niet genoeg. */
  function crewEl(maan) {
    const mensen = maanMensen(maan);
    if (!mensen.length) return null;
    return el(
      "span",
      { class: "crew" },
      mensen.map((lid) =>
        el(
          "span",
          { class: "crew__lid" },
          el("span", { class: "crew__dot", style: "background:" + lid.kleur, "aria-hidden": "true" }),
          el("span", { text: lid.naam })
        )
      )
    );
  }

  /* Uitleg van de kleuren onder de lijst met manen. */
  function legendaEl() {
    return el(
      "p",
      { class: "legenda" },
      el("span", { text: V.legenda }),
      el(
        "span",
        { class: "crew" },
        teamleden.map((lid) =>
          el(
            "span",
            { class: "crew__lid" },
            el("span", { class: "crew__dot", style: "background:" + lid.kleur, "aria-hidden": "true" }),
            el("span", { text: lid.naam })
          )
        )
      )
    );
  }

  const PLANET_DIR = "beeld/planeten/";
  const mislukteBeelden = new Set();

  /* Een planeet: het plaatje uit beeld/planeten als dat is opgegeven, anders een getekende draadbol.
     De ring eromheen toont de voortgang. */
  /* Wat van een planeet af is, verdeeld naar wie het deed, zodat te zien is of het eerlijk verdeeld is. Elke afgeronde maan
     telt voor 1; werkten er twee of drie mensen aan, dan krijgt ieder een gelijk deel. Manen zonder opgegeven mensen
     staan ijswit achter de kleuren. Alle delen zijn een percentage van alle manen van de planeet; wat bezig of nog te doen
     is, blijft leeg (bezig staat bij de maan zelf in geel). */
  const IJS_KLEUR = "#eaf4ff";
  function voortgangDelen(p) {
    if (!p.totaal) return [];
    const af = p.manen.filter((maan) => maan.klaar);
    const delen = [];
    for (const lid of teamleden) {
      const aandeel = af.reduce((som, maan) => {
        const mensen = maanMensen(maan);
        return mensen.some((m) => m.id === lid.id) ? som + 1 / mensen.length : som;
      }, 0);
      if (aandeel) delen.push({ lid, kleur: lid.kleur, aandeel, deel: (aandeel / p.totaal) * 100 });
    }
    const zonder = af.filter((maan) => !maanMensen(maan).length).length;
    if (zonder) delen.push({ kleur: IJS_KLEUR, aandeel: zonder, deel: (zonder / p.totaal) * 100 });
    return delen;
  }

  /* Onder de voortgangsbalk: hoeveel ieder heeft afgerond, zodat te zien is dat het eerlijk verdeeld is. */
  function aandeelEl(p) {
    const delen = voortgangDelen(p).filter((deel) => deel.lid);
    if (!delen.length) return null;
    return el(
      "p",
      { class: "legenda legenda--aandeel" },
      el("span", { text: V.aandeel }),
      el(
        "span",
        { class: "crew" },
        delen.map((deel) =>
          el(
            "span",
            { class: "crew__lid" },
            el("span", { class: "crew__dot", style: "background:" + deel.kleur, "aria-hidden": "true" }),
            el("span", { text: deel.lid.naam + " " + deel.aandeel.toLocaleString("nl-NL", { maximumFractionDigits: 1 }) })
          )
        )
      )
    );
  }

  /* Op de sterrenkaart, in geel onder de naam: waaraan nu gewerkt wordt, ook voordat je de planeet opent. */
  function bezigRegel(p) {
    if (!p.bezig) return null;
    return el(
      "span",
      { class: "planet__bezig" },
      icon("bezig"),
      el("span", { text: p.bezig === 1 ? V.bezigEen : fill(V.bezigMeer, { aantal: p.bezig }) })
    );
  }

  /* De ring om een planeet in die delen, met een smalle opening ertussen als er meer dan één kleur is.
     Wat bezig is volgt als een gestippelde gele boog: zo leest het als "onderweg" en niet als "af". */
  function ringSvg(p) {
    const delen = voortgangDelen(p);
    const gat = delen.length > 1 ? 1.2 : 0;
    let start = 0;
    const ringen = delen.map((deel) => {
      const lengte = Math.max(deel.deel - gat, 0.4);
      const circle =
        '<circle class="planet__ring" cx="70" cy="70" r="64" pathLength="100" stroke="' + deel.kleur +
        '" stroke-dasharray="' + lengte.toFixed(2) + ' 100" stroke-dashoffset="' + (-(start + gat / 2)).toFixed(2) +
        '" transform="rotate(-90 70 70)"' + (delen.length === 1 ? ' stroke-linecap="round"' : "") + "/>";
      start += deel.deel;
      return circle;
    });

    /* De bezige manen: even lange streepjes met een gelijk tussenstuk, over het deel van de ring dat bij hen hoort. */
    if (p.bezig && p.totaal) {
      const lengte = (p.bezig / p.totaal) * 100;
      const streep = 1.6;
      const stap = 3;
      const aantal = Math.max(1, Math.floor((lengte - streep) / stap) + 1);
      for (let i = 0; i < aantal; i++) {
        ringen.push(
          '<circle class="planet__ring is-bezig" cx="70" cy="70" r="64" pathLength="100" stroke="' + BEZIG_KLEUR +
          '" stroke-dasharray="' + streep + ' 100" stroke-dashoffset="' + (-(start + (delen.length ? gat : 0) + i * stap)).toFixed(2) +
          '" transform="rotate(-90 70 70)"/>'
        );
      }
    }
    return ringen.join("");
  }

  function planetSvg(index, p, onderdeel) {
    const ring = '<circle class="planet__track" cx="70" cy="70" r="64"/>' + ringSvg(p);
    const naam = onderdeel && onderdeel.planeet;
    if (!naam || mislukteBeelden.has(naam)) return wirePlanet(index, ring);

    const id = "planeet-" + svgCount++;
    const node = svg(
      '<svg class="planet__svg planet__svg--beeld" viewBox="0 0 140 140" aria-hidden="true" focusable="false">' +
        "<defs>" +
        '<clipPath id="' + id + '-rond"><circle cx="70" cy="70" r="46"/></clipPath>' +
        '<pattern id="' + id + '-scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="rgba(214,236,255,0.16)"/></pattern>' +
        "</defs>" +
        ring +
        '<circle cx="70" cy="70" r="46" fill="#060c18"/>' +
        '<image x="24" y="24" width="92" height="92" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + '-rond)"/>' +
        '<circle cx="70" cy="70" r="46" fill="url(#' + id + '-scan)"/>' +
        '<circle class="planet__rim" cx="70" cy="70" r="46"/>' +
        "</svg>"
    );
    const image = node.querySelector("image");
    image.setAttribute("href", PLANET_DIR + encodeURIComponent(naam) + ".png");
    /* Ontbreekt het plaatje, dan valt de planeet terug op de draadbol. */
    image.addEventListener("error", () => {
      if (mislukteBeelden.has(naam)) return;
      mislukteBeelden.add(naam);
      renderVoortgang();
    });
    return node;
  }

  /* De getekende planeet: een draadbol met een eigen kenmerk. */
  function wirePlanet(index, ring) {
    const hue = PLANET_HUES[index % PLANET_HUES.length];
    const line = "hsl(" + hue + " 95% 78%)";
    const id = "planeet-licht-" + svgCount++;
    const kenmerk = index % 4;
    let achter = "";
    let voor = "";

    if (kenmerk === 1) {
      achter =
        '<ellipse cx="70" cy="70" rx="55" ry="12" transform="rotate(-18 70 70)" fill="none" stroke="' + line + '" stroke-opacity=".5" stroke-width="1.25"/>';
      voor =
        '<path d="M15 70A55 12 0 0 0 125 70" transform="rotate(-18 70 70)" fill="none" stroke="' + line + '" stroke-width="1.5"/>';
    } else if (kenmerk === 2) {
      voor =
        '<circle cx="105" cy="34" r="5.5" fill="hsl(' + hue + ' 70% 30% / .7)" stroke="' + line + '" stroke-width="1.25"/>';
    } else if (kenmerk === 3) {
      voor =
        '<circle cx="56" cy="56" r="7" fill="none" stroke="' + line + '" stroke-opacity=".55" stroke-width="1"/>' +
        '<circle cx="86" cy="84" r="4.5" fill="none" stroke="' + line + '" stroke-opacity=".55" stroke-width="1"/>';
    } else {
      voor =
        '<ellipse cx="70" cy="50" rx="37" ry="6" fill="none" stroke="' + line + '" stroke-opacity=".5" stroke-width="1"/>' +
        '<ellipse cx="70" cy="90" rx="37" ry="6" fill="none" stroke="' + line + '" stroke-opacity=".5" stroke-width="1"/>';
    }

    return svg(
      '<svg class="planet__svg" viewBox="0 0 140 140" aria-hidden="true" focusable="false">' +
        '<defs><radialGradient id="' + id + '" cx="34%" cy="30%" r="78%">' +
        '<stop offset="0" stop-color="hsl(' + hue + ' 90% 72% / .6)"/>' +
        '<stop offset=".55" stop-color="hsl(' + hue + ' 75% 42% / .3)"/>' +
        '<stop offset="1" stop-color="hsl(' + hue + ' 70% 18% / .18)"/>' +
        "</radialGradient></defs>" +
        ring +
        achter +
        '<circle cx="70" cy="70" r="42" fill="#060c18"/>' +
        '<circle cx="70" cy="70" r="42" fill="url(#' + id + ')" stroke="' + line + '" stroke-width="1.5"/>' +
        '<g fill="none" stroke="' + line + '" stroke-opacity=".42" stroke-width="1">' +
        '<ellipse cx="70" cy="70" rx="42" ry="13"/><ellipse cx="70" cy="70" rx="15" ry="42"/><ellipse cx="70" cy="70" rx="31" ry="42"/>' +
        "</g>" +
        voor +
        "</svg>"
    );
  }

  /* De route loopt in een vloeiende lijn langs alle planeten en loopt aan beide kanten door tot de rand.
     Hij wordt in stukken gegeven: eerst de lijn tot de eerste planeet, dan van elke planeet naar de volgende, en als
     laatste de lijn na de laatste planeet. Zo kan elk stuk zelf oplichten (zie renderGalaxy). */
  function routeSegmenten(points, wide) {
    if (!points.length) return [];
    const first = points[0];
    const last = points[points.length - 1];
    const all = [wide ? [0, first[1] + 8] : [first[0] + 8, 0]].concat(points, [wide ? [100, last[1] - 8] : [last[0] - 8, 100]]);
    const at = (i) => all[Math.max(0, Math.min(all.length - 1, i))];
    const f = (value) => value.toFixed(2);
    return all.slice(0, -1).map((p1, i) => {
      const p0 = at(i - 1);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      return (
        "M" + f(p1[0]) + " " + f(p1[1]) +
        "C" + f(p1[0] + (p2[0] - p0[0]) / 6) + " " + f(p1[1] + (p2[1] - p0[1]) / 6) +
        " " + f(p2[0] - (p3[0] - p1[0]) / 6) + " " + f(p2[1] - (p3[1] - p1[1]) / 6) +
        " " + f(p2[0]) + " " + f(p2[1])
      );
    });
  }

  /* Een planeet is af als al zijn manen af zijn. */
  const planeetAf = (p) => p.totaal > 0 && p.klaar === p.totaal;

  /* De route als voortgangslijn: het stuk na een planeet licht groen op zodra die planeet helemaal af is (de lijn voor de
     eerste planeet en de lijn na de laatste horen bij de eerste en de laatste planeet). Een groene gloed ligt onder het
     gestippelde stuk, als brede zachte banen, want een filter zou met de uitgerekte tekening meeschalen. */
  function routeSvg(points, laag, af) {
    return routeSegmenten(points, laag === "wide")
      .map((d, k) => {
        const licht = af[Math.max(k - 1, 0)];
        return (
          (licht
            ? '<path class="galaxy__glow galaxy__route--' + laag + '" d="' + d + '"/>' +
              '<path class="galaxy__glow galaxy__glow--kern galaxy__route--' + laag + '" d="' + d + '"/>'
            : "") +
          '<path class="galaxy__route galaxy__route--' + laag + (licht ? " is-af" : "") + '" d="' + d + '"/>'
        );
      })
      .join("");
  }

  function renderGalaxy() {
    const aantal = onderdelen.length;
    const wide = onderdelen.map((o, i) => [((i + 0.5) / aantal) * 100, i % 2 ? 62 : 32]);
    /* De verticale route heeft per planeet een vaste ruimte van 196px, zodat de naam van de laatste planeet nooit wordt afgekapt. */
    const tall = onderdelen.map((o, i) => [i % 2 ? 68 : 32, ((i * 196 + 72) / (aantal * 196 + 56)) * 100]);

    galaxy.style.setProperty("--n", String(aantal));
    galaxy.setAttribute("role", "group");
    galaxy.setAttribute("aria-label", V.kaart);

    const af = onderdelen.map((o) => planeetAf(planetProgress(o.id)));
    const chart = svg(
      '<svg class="galaxy__chart" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
        '<ellipse class="galaxy__orbit" cx="50" cy="50" rx="47" ry="40"/>' +
        '<ellipse class="galaxy__orbit" cx="50" cy="50" rx="30" ry="23"/>' +
        routeSvg(wide, "wide", af) +
        routeSvg(tall, "tall", af) +
        "</svg>"
    );

    const planets = onderdelen.map((onderdeel, i) => {
      const p = planetProgress(onderdeel.id);
      const status = p.totaal ? statusLabel(p) + ", " + fill(V.kort, { klaar: p.klaar, totaal: p.totaal }) : statusLabel(p);
      return el(
        "button",
        {
          class: "planet",
          type: "button",
          dataset: { id: onderdeel.id },
          style:
            "--xw:" + wide[i][0].toFixed(2) + "%;--yw:" + wide[i][1] + "%;--xt:" + tall[i][0] + "%;--yt:" + (i * 196 + 72) +
            "px;--size:" + PLANET_SIZES[i % PLANET_SIZES.length] + "px;--i:" + i
        },
        planetSvg(i, p, onderdeel),
        el(
          "span",
          { class: "planet__label" },
          el("span", { class: "planet__naam", text: onderdeel.naam }),
          el("span", { class: "planet__status", text: status }),
          bezigRegel(p)
        )
      );
    });

    galaxy.classList.toggle("is-leeg", aantal === 0);
    const leeg = aantal ? [] : [el("p", { class: "galaxy__leeg", text: team ? V.geenPlanetenEditor : V.geenPlaneten })];
    galaxy.replaceChildren(chart, ...planets, ...leeg);
    fitGalaxy();
  }

  /* ---------- Planeten toevoegen en aanpassen: alleen in de editor ---------- */

  const beeldNaam = (naam) => {
    const tekst = naam.replace(/-/g, " ");
    return tekst.charAt(0).toUpperCase() + tekst.slice(1);
  };

  /* Een id voor een nieuwe planeet: de naam in kleine letters en met streepjes. */
  function slugId(naam) {
    return naam
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  const manenLabel = (aantal) => (aantal === 1 ? V.maanEen : fill(V.maanMeer, { aantal }));
  const docsOfPlanet = (id) => documenten.filter((d) => d.maan && d.maan.startsWith(id + "/"));

  /* Wat er mee verdwijnt als de planeet of de maan weggaat: de manen en de documenten die eraan hangen. */
  function verliesTekst(manen, docs) {
    const delen = [manen ? manenLabel(manen) : "", docs ? countLabel(docs) : ""].filter(Boolean);
    return delen.length ? " " + fill(V.verliest, { delen: delen.join(" en ") }) : "";
  }

  /* Het formulier voor een nieuwe planeet (zonder onderdeel) of om een bestaande aan te passen. */
  function planetFormEl(onderdeel) {
    const nieuw = !onderdeel;
    const bezet = new Set(
      onderdelen.filter((o) => nieuw || o.id !== onderdeel.id).map((o) => o.planeet).filter(Boolean)
    );
    const vrij = (data.planeetbeelden || []).filter((naam) => !bezet.has(naam));
    const huidig = nieuw ? vrij[0] || "" : onderdeel.planeet || "";
    const gekozen = huidig === "" || vrij.includes(huidig) ? huidig : "";
    const gekoppeld = new Set(nieuw ? [] : onderdeel.stakeholders || []);

    const keuze = (waarde, label, plaatje) =>
      el(
        "label",
        { class: "pick" },
        el("input", { type: "radio", name: "beeld", value: waarde, checked: waarde === gekozen }),
        plaatje,
        el("span", { class: "pick__naam", text: label })
      );
    const beelden = vrij.map((naam) =>
      keuze(
        naam,
        beeldNaam(naam),
        el("img", {
          class: "pick__beeld",
          src: PLANET_DIR + encodeURIComponent(naam) + ".png",
          alt: "",
          width: "44",
          height: "44",
          loading: "lazy",
          decoding: "async"
        })
      )
    );
    beelden.push(keuze("", V.beeldGeen, el("span", { class: "pick__beeld pick__beeld--draad", "aria-hidden": "true" })));

    return el(
      "form",
      { class: "planeetform", id: "planeetform", novalidate: true, dataset: { modus: nieuw ? "nieuw" : "aanpassen" } },
      el(
        "div",
        { class: "field" },
        el("label", { for: "planeet-veld-naam", text: V.veldPlaneetNaam }),
        el("input", {
          id: "planeet-veld-naam",
          name: "naam",
          type: "text",
          maxlength: "40",
          autocomplete: "off",
          required: true,
          value: nieuw ? null : onderdeel.naam
        })
      ),
      el("fieldset", { class: "picker" }, el("legend", { text: V.veldBeeld }), el("div", { class: "picker__rij" }, beelden)),
      el(
        "fieldset",
        { class: "picker", "aria-describedby": "planeet-veld-stake-hulp" },
        el("legend", { text: V.veldStakeholders }),
        el("p", { class: "hint", id: "planeet-veld-stake-hulp", text: V.stakeholdersHulp }),
        el(
          "div",
          { class: "picker__checks" },
          data.stakeholders.map((s) =>
            el(
              "label",
              { class: "check" },
              el("input", { type: "checkbox", name: "stakeholders", value: s.id, checked: gekoppeld.has(s.id) }),
              el("span", { class: "check__box", "aria-hidden": "true" }),
              el("span", { text: s.naam })
            )
          )
        )
      ),
      el("p", { class: "formerror", id: "planeetform-fout", role: "alert", hidden: true }),
      el(
        "div",
        { class: "actions" },
        el("button", { class: "btn btn--primary", type: "submit", text: nieuw ? V.planeetToevoegen : V.planeetOpslaan }),
        el("button", { class: "btn", type: "button", dataset: { act: "planeet-annuleer" }, text: T.annuleren })
      )
    );
  }

  /* De plek onder de sterrenkaart waar het team een planeet toevoegt. */
  function renderGalaxyTools() {
    if (!galaxyTools) return;
    galaxyTools.hidden = !team || galaxy.hidden;
    if (galaxyTools.hidden) return;
    const delen = [];
    if (galaxyStatus) delen.push(el("p", { class: "docs__status", role: "status", text: galaxyStatus }));
    if (galaxyForm) {
      delen.push(el("h3", { id: "planeet-nieuw-titel", text: V.planeetToevoegen }), planetFormEl(null));
    } else {
      delen.push(
        el("button", { class: "btn", type: "button", dataset: { act: "planeet-nieuw" } }, icon("plus"), el("span", { text: V.planeetToevoegen }))
      );
    }
    galaxyTools.replaceChildren(...delen);
  }

  /* Voegt een planeet toe of past hem aan, naar het formulier. De manen en documenten blijven bij het id van de planeet. */
  async function savePlanet(form) {
    const nieuw = form.dataset.modus === "nieuw";
    const naam = form.elements.naam.value.trim().replace(/\s+/g, " ");
    const planeet = form.elements.beeld.value;
    const stakeholders = Array.from(form.querySelectorAll('input[name="stakeholders"]:checked')).map((veld) => veld.value);
    const eigen = nieuw ? null : currentPlanet;
    const slug = nieuw ? slugId(naam) : eigen;

    if (!naam) return fieldError(form, form.elements.naam, V.foutPlaneetNaam);
    if (!slug) return fieldError(form, form.elements.naam, V.foutPlaneetLetters);
    const bestaat = (lijst) =>
      lijst.some((o) => o.id !== eigen && (o.id === slugId(naam) || o.naam.toLowerCase() === naam.toLowerCase()));
    if (bestaat(onderdelen)) return fieldError(form, form.elements.naam, V.foutPlaneetBestaat);

    showFormError(form, "");
    setBusy(form, true, V.bezigOpslaan);
    try {
      const lijst = await updateFile(
        FILES.planeten,
        (huidige) => {
          if (bestaat(huidige)) throw coded("foutPlaneetBestaat");
          if (nieuw) {
            const entry = { id: slug, naam };
            if (planeet) entry.planeet = planeet;
            entry.stakeholders = stakeholders;
            return huidige.concat(entry);
          }
          if (!huidige.some((o) => o.id === slug)) throw coded("foutPlaneetWeg");
          return huidige.map((o) => {
            if (o.id !== slug) return o;
            const volgende = Object.assign({}, o, { naam, stakeholders });
            if (planeet) volgende.planeet = planeet;
            else delete volgende.planeet;
            return volgende;
          });
        },
        nieuw ? "Planeet toegevoegd: " + naam : "Planeet aangepast: " + naam
      );
      setPlaneten(lijst);
    } catch (error) {
      setBusy(form, false);
      showFormError(form, errorMessage(error));
      return;
    }

    if (nieuw) {
      galaxyForm = false;
      galaxyStatus = fill(V.planeetToegevoegd, { naam });
      renderVoortgang();
      const knop = galaxy.querySelector('.planet[data-id="' + slug + '"]');
      if (knop) knop.focus();
    } else {
      planetEdit = false;
      planetStatus = V.planeetOpgeslagen;
      renderVoortgang();
      byId("planeet-naam").focus({ preventScroll: true });
    }
  }

  /* De route van links naar rechts als elke planeet minstens 190px breed krijgt, anders van boven naar beneden. */
  function fitGalaxy() {
    if (galaxy.hidden) return;
    galaxy.classList.toggle("is-wide", onderdelen.length > 0 && galaxy.clientWidth >= onderdelen.length * 190);
  }

  /* De sprong: sterren trekken uit tot strepen vanaf de gekozen planeet. Tijdgestuurd, dus hij eindigt altijd op tijd. */
  function hyperspace(x, y) {
    if (reduceMotion.matches) return Promise.resolve();
    return new Promise((resolve) => {
      const canvas = byId("hyperspace");
      const context = canvas.getContext("2d");
      if (!context) {
        resolve();
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.classList.remove("is-out");
      canvas.hidden = false;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      const random = mulberry32(1977);
      const reach = Math.max(width, height);
      const stars = [];
      for (let i = 0; i < 280; i++) {
        stars.push({
          angle: random() * Math.PI * 2,
          radius: 16 + random() * reach * 0.6,
          weight: 0.6 + random() * 1.4,
          tint: random() < 0.75 ? "214,236,255" : "150,205,255"
        });
      }

      const DURATION = 950;
      const start = performance.now();
      let frame = 0;
      let done = false;

      const draw = (now) => {
        if (done) return;
        const t = Math.min((now - start) / DURATION, 1);
        const pull = t * t * t;
        context.clearRect(0, 0, width, height);
        context.fillStyle = "rgba(3,6,14," + (0.5 + 0.45 * t).toFixed(3) + ")";
        context.fillRect(0, 0, width, height);
        context.lineCap = "round";
        for (const star of stars) {
          const from = star.radius * (1 + pull * 3.2);
          const to = from + 2 + pull * (140 + star.radius * 1.5);
          context.strokeStyle = "rgba(" + star.tint + "," + (0.35 + 0.65 * t).toFixed(3) + ")";
          context.lineWidth = star.weight * (1 + t);
          context.beginPath();
          context.moveTo(x + Math.cos(star.angle) * from, y + Math.sin(star.angle) * from);
          context.lineTo(x + Math.cos(star.angle) * to, y + Math.sin(star.angle) * to);
          context.stroke();
        }
        if (t > 0.84) {
          context.fillStyle = "rgba(214,236,255," + (((t - 0.84) / 0.16) * 0.9).toFixed(3) + ")";
          context.fillRect(0, 0, width, height);
        }
        if (t < 1) frame = window.requestAnimationFrame(draw);
      };

      const finish = () => {
        if (done) return;
        done = true;
        window.cancelAnimationFrame(frame);
        context.clearRect(0, 0, width, height);
        context.fillStyle = "rgba(214,236,255,0.9)";
        context.fillRect(0, 0, width, height);
        canvas.classList.add("is-out");
        window.setTimeout(() => {
          canvas.hidden = true;
          canvas.classList.remove("is-out");
        }, 360);
        resolve();
      };

      frame = window.requestAnimationFrame(draw);
      window.setTimeout(finish, DURATION);
    });
  }

  async function jumpTo(id, button) {
    if (jumping || !onderdeelById.has(id)) return;
    jumping = true;
    const box = button.querySelector(".planet__svg").getBoundingClientRect();
    await hyperspace(box.left + box.width / 2, box.top + box.height / 2);
    jumping = false;
    if (currentView === "voortgang") showPlanet(id, { arrive: true });
  }

  async function jumpToMoon(id, button) {
    if (jumping || !currentPlanet || !findMoon(currentPlanet, id)) return;
    jumping = true;
    const box = button.querySelector(".moon__svg").getBoundingClientRect();
    await hyperspace(box.left + box.width / 2, box.top + box.height / 2);
    jumping = false;
    if (currentView === "voortgang" && currentPlanet) showMoon(currentPlanet, id, { arrive: true });
  }

  /* ---------- Een planeet van dichtbij: het stelsel met een maan per onderdeel ---------- */

  /* De plaatjes voor manen: alle planeetbeelden die niet al een planeet op de sterrenkaart zijn. */
  function moonPool() {
    const bezet = new Set(onderdelen.map((onderdeel) => onderdeel.planeet).filter(Boolean));
    return (data.planeetbeelden || []).filter((naam) => !bezet.has(naam));
  }

  function moonImage(maan, index) {
    if (maan.beeld && (data.planeetbeelden || []).includes(maan.beeld)) return maan.beeld;
    const pool = moonPool();
    return pool.length ? pool[index % pool.length] : null;
  }

  /* Een nieuwe maan krijgt een plaatje dat bij deze planeet nog niet gebruikt is. */
  function nextMoonImage(manen) {
    const pool = moonPool();
    if (!pool.length) return undefined;
    const bezet = new Set(manen.map((maan) => maan.beeld));
    return pool.find((naam) => !bezet.has(naam)) || pool[manen.length % pool.length];
  }

  /* De ring om een maan. Nog te doen: gestippeld. Bezig: geel. Af: in de kleur van wie eraan werkte, bij twee of drie
     personen elk een gelijk deel van de ring; zonder opgegeven personen ijswit. */
  function moonRing(maan) {
    const status = maanStatus(maan);
    const kleuren = status === "klaar" ? maanMensen(maan).map((lid) => lid.kleur) : [];
    if (!kleuren.length) {
      return '<circle class="moon__ring' + (status === "bezig" ? " is-bezig" : "") + '" cx="32" cy="32" r="29.5"/>';
    }
    const stuk = 100 / kleuren.length;
    const gat = kleuren.length > 1 ? 2 : 0;
    return kleuren
      .map(
        (kleur, i) =>
          '<circle class="moon__arc" cx="32" cy="32" r="29.5" pathLength="100" transform="rotate(-90 32 32)" stroke="' + kleur +
          '" stroke-dasharray="' + (stuk - gat).toFixed(2) + ' 100" stroke-dashoffset="' + (-(i * stuk + gat / 2)).toFixed(2) + '"/>'
      )
      .join("");
  }

  /* Wie eraan werkt, zolang de maan nog niet af is: kleine rondjes rechtsonder, waar bij een afgeronde maan het vinkje staat. */
  function moonDots(maan) {
    const mensen = maan.klaar ? [] : maanMensen(maan);
    if (!mensen.length) return "";
    return (
      '<g class="moon__dots">' +
      mensen
        .map((lid, i) => '<circle cx="' + (50 + (i - (mensen.length - 1) / 2) * 7.5).toFixed(1) + '" cy="51" r="3.4" fill="' + lid.kleur + '"/>')
        .join("") +
      "</g>"
    );
  }

  /* Een maan: een kleine planeet die gedimd is zolang het onderdeel niet af is, geel is als het bezig is, en oplicht met
     een vinkje en de kleuren van het team als het af is. */
  function moonSvg(maan, index) {
    const beeld = moonImage(maan, index);
    const id = "maan-" + svgCount++;
    const node = svg(
      '<svg class="moon__svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
        "<defs>" +
        '<clipPath id="' + id + '-rond"><circle cx="32" cy="32" r="23"/></clipPath>' +
        '<pattern id="' + id + '-scan" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="rgba(214,236,255,0.16)"/></pattern>' +
        "</defs>" +
        moonRing(maan) +
        '<circle cx="32" cy="32" r="23" fill="#0b1830"/>' +
        (beeld
          ? '<image class="moon__image" x="9" y="9" width="46" height="46" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + '-rond)"/>'
          : '<g class="moon__image moon__wire"><ellipse cx="32" cy="32" rx="23" ry="7"/><ellipse cx="32" cy="32" rx="8" ry="23"/></g>') +
        '<circle cx="32" cy="32" r="23" fill="url(#' + id + '-scan)"/>' +
        '<circle class="moon__rim" cx="32" cy="32" r="23"/>' +
        (maan.klaar ? '<g class="moon__check"><circle cx="50" cy="50" r="9"/><path d="m45.6 50.2 3 3 5.2-6"/></g>' : "") +
        moonDots(maan) +
        "</svg>"
    );
    if (beeld) node.querySelector("image").setAttribute("href", PLANET_DIR + encodeURIComponent(beeld) + ".png");
    return node;
  }

  /* Voor hulpsoftware: de status en wie eraan werkt, in woorden. */
  function moonSpeech(maan) {
    const namen = maanMensen(maan).map((lid) => lid.naam);
    return statusTekst(maan) + (namen.length ? ", " + fill(V.door, { namen: opsomming(namen) }) : "");
  }

  /* Een naam met een lang woord staat in de smalle snede, zodat het woord heel blijft. */
  function langWoord(titel) {
    return String(titel).split(/[\s-]+/).some((woord) => woord.length >= 13);
  }

  /* De hoeken waarop de manen staan, gelijk verdeeld en met de klok mee vanaf links.
     Recht boven de planeet staat nooit een maan, zodat de baan rustig leest. */
  function moonAngles(aantal) {
    if (aantal === 1) return [(315 * Math.PI) / 180];
    const start = aantal % 2 ? 90 : 90 + 180 / aantal;
    return Array.from({ length: aantal }, (unused, i) => (start + (i * 360) / aantal) % 360)
      .sort((a, b) => ((a + 180) % 360) - ((b + 180) % 360))
      .map((graden) => (graden * Math.PI) / 180);
  }

  /* Op een baan passen zes manen op een smal scherm en acht op een breed scherm; daarboven staan ze in rijen. */
  function moonCapacity() {
    return wideQuery.matches ? 8 : 6;
  }

  function systemStage(onderdeel, index, p) {
    const aantal = p.manen.length;
    const hoeken = moonAngles(aantal);
    const manen = p.manen.map((maan, i) => {
      const cx = Math.cos(hoeken[i]);
      const cy = Math.sin(hoeken[i]);
      return el(
        "li",
        {
          class: "moon" + (cy < -0.01 ? " is-up" : "") + (maan.id === newMoonId ? " is-new" : ""),
          dataset: { id: maan.id, klaar: String(Boolean(maan.klaar)), status: maanStatus(maan) },
          style: "--cx:" + cx.toFixed(4) + ";--cy:" + cy.toFixed(4) + ";--ax:" + Math.abs(cx).toFixed(4) + ";--i:" + i
        },
        el(
          "button",
          {
            class: "moon__btn",
            type: "button",
            dataset: { act: "moon", id: maan.id }
          },
          el("span", { class: "moon__beeld" }, moonSvg(maan, i)),
          el("span", { class: "moon__naam" + (langWoord(maan.titel) ? " is-lang" : ""), text: maan.titel }),
          el("span", { class: "visually-hidden", text: ", " + moonSpeech(maan) })
        )
      );
    });

    const klassen = ["system"];
    if (aantal > moonCapacity()) klassen.push("is-grid");
    else if (aantal > 6) klassen.push("is-compact");
    else if (aantal > 4) klassen.push("is-mid");

    return el(
      "div",
      { class: klassen.join(" "), role: "group", "aria-label": fill(V.stelsel, { naam: onderdeel.naam }) },
      el(
        "div",
        { class: "system__ruimte" },
        el("div", { class: "system__kegel", "aria-hidden": "true" }),
        el("div", { class: "system__baan", "aria-hidden": "true" }),
        el("div", { class: "system__planet", "aria-hidden": "true" }, planetSvg(index, p, onderdeel)),
        el("ul", { class: "moons" }, manen)
      ),
      el("div", { class: "system__voet", "aria-hidden": "true" })
    );
  }

  /* Dezelfde manen als lijst: voor wie leest zonder de kaart, en de plek waar het team afvinkt en verwijdert. */
  function moonRow(maan) {
    const attrs = {
      class: "moonrow",
      dataset: { id: maan.id, klaar: String(Boolean(maan.klaar)), status: maanStatus(maan) }
    };
    if (!team) {
      return el(
        "li",
        attrs,
        icon({ klaar: "check", bezig: "bezig", open: "todo" }[maanStatus(maan)]),
        el("span", { class: "moonrow__titel", text: maan.titel }),
        crewEl(maan),
        el("span", { class: "moonrow__status", text: statusTekst(maan) })
      );
    }
    if (moonRemoveId === maan.id) {
      return el("li", attrs, moonConfirmBox(maan));
    }
    return el(
      "li",
      attrs,
      el(
        "label",
        { class: "check" },
        el("input", { type: "checkbox", checked: Boolean(maan.klaar), dataset: { act: "toggle-moon", id: maan.id } }),
        el("span", { class: "check__box", "aria-hidden": "true" }),
        el("span", { class: "moonrow__titel", text: maan.titel }),
        el("span", { class: "visually-hidden", text: ", " + V.klaar })
      ),
      crewEl(maan),
      statusPil(maan),
      el(
        "button",
        {
          class: "iconbtn iconbtn--small",
          type: "button",
          "aria-label": fill(V.verwijder, { titel: maan.titel }),
          dataset: { act: "remove-moon", id: maan.id }
        },
        icon("trash")
      )
    );
  }

  /* In de lijst, voor het team: alleen als de maan bezig is staat er "Bezig" bij, want het vakje kent maar af of niet af. */
  function statusPil(maan) {
    return maanStatus(maan) === "bezig" ? el("span", { class: "moonrow__status", text: V.bezig }) : null;
  }

  /* Eerst vragen: een maan verwijderen haalt ook de documenten weg die eraan hangen. */
  function moonConfirmBox(maan) {
    const docs = docsForMoon(moonKey(currentPlanet, maan.id)).length;
    return el(
      "div",
      { class: "doc__confirm" },
      el("span", { text: fill(V.maanZeker, { titel: maan.titel }) + verliesTekst(0, docs) }),
      el("button", { class: "btn btn--danger", type: "button", dataset: { act: "remove-moon-yes", id: maan.id }, text: T.ja }),
      el("button", { class: "btn", type: "button", dataset: { act: "remove-moon-no", id: maan.id }, text: T.annuleren })
    );
  }

  /* Onderaan de planeet: aanpassen of verwijderen, alleen voor het team. */
  function planetAdmin(onderdeel, p) {
    const delen = [el("h3", { id: "planeet-beheer", text: V.beheerPlaneet })];
    if (planetEdit) {
      delen.push(planetFormEl(onderdeel));
    } else if (planetConfirm) {
      delen.push(
        el(
          "div",
          { class: "doc__confirm" },
          el("span", { text: fill(V.planeetZeker, { naam: onderdeel.naam }) + verliesTekst(p.totaal, docsOfPlanet(onderdeel.id).length) }),
          el("button", { class: "btn btn--danger", type: "button", dataset: { act: "planeet-verwijder-ja" }, text: T.ja }),
          el("button", { class: "btn", type: "button", dataset: { act: "planeet-verwijder-nee" }, text: T.annuleren })
        )
      );
    } else {
      delen.push(
        el(
          "div",
          { class: "actions" },
          el("button", { class: "btn", type: "button", dataset: { act: "planeet-aanpassen" } }, el("span", { text: V.planeetAanpassen })),
          el("button", { class: "btn", type: "button", dataset: { act: "planeet-verwijderen" } }, icon("trash"), el("span", { text: V.planeetVerwijderen }))
        )
      );
    }
    return el("section", { class: "planetview__beheer", "aria-labelledby": "planeet-beheer" }, delen);
  }

  /* Onderaan de maan: verwijderen, alleen voor het team. */
  function moonAdmin(maan) {
    const delen = [el("h3", { id: "maan-beheer", text: V.beheerMaan })];
    if (moonRemoveId === maan.id) {
      delen.push(moonConfirmBox(maan));
    } else {
      delen.push(
        el(
          "div",
          { class: "actions" },
          el("button", { class: "btn", type: "button", dataset: { act: "maan-verwijderen" } }, icon("trash"), el("span", { text: V.maanVerwijderen }))
        )
      );
    }
    return el("section", { class: "planetview__beheer", "aria-labelledby": "maan-beheer" }, delen);
  }

  function stakeholderLink(stakeholder) {
    const kwadrant = kwadrantById.get(stakeholder.kwadrant);
    return el(
      "li",
      null,
      el(
        "button",
        {
          class: "stakelink",
          type: "button",
          "aria-label": fill(V.toonOpKaart, { naam: stakeholder.naam }),
          dataset: { act: "stakeholder", id: stakeholder.id }
        },
        mark(kwadrant),
        el(
          "span",
          { class: "node__text" },
          el("span", { class: "node__naam", text: stakeholder.naam }),
          el("span", { class: "node__sub", text: kwadrant.naam })
        )
      )
    );
  }

  /* Video's bij een planeet of een maan: pas bij afspelen wordt het bestand opgehaald. */
  function clipsSection(items, id) {
    const media = (items || []).filter((item) => item && item.bestand);
    if (!media.length) return null;
    return el(
      "section",
      { class: "planetview__section", "aria-labelledby": id },
      el("h3", { id, text: V.media }),
      el(
        "div",
        { class: "clips" },
        media.map((item) =>
          el(
            "figure",
            { class: "clip" },
            el("video", {
              controls: true,
              preload: "none",
              playsinline: true,
              poster: item.poster,
              src: item.bestand,
              "aria-label": item.titel
            }),
            el(
              "figcaption",
              null,
              el("span", { class: "clip__titel", text: item.titel }),
              item.duur && el("span", { class: "clip__duur", text: item.duur })
            )
          )
        )
      )
    );
  }

  function renderPlanetView() {
    const onderdeel = onderdeelById.get(currentPlanet);
    if (!onderdeel) return;
    /* Opnieuw tekenen, bijvoorbeeld bij het openen van een formulier, laat de manen niet opnieuw aankomen.
       De aankomst na een sprong zet showPlanet er daarna weer op. */
    planetview.classList.remove("is-arriving");
    const index = onderdelen.indexOf(onderdeel);
    const p = planetProgress(onderdeel.id);
    const gekoppeld = (onderdeel.stakeholders || []).map((id) => stakeholderById.get(id)).filter(Boolean);
    const telling = fill(V.telling, { klaar: p.klaar, totaal: p.totaal });
    if (currentView === "voortgang") intro.textContent = p.totaal ? V.introPlaneet : V.introPlaneetLeeg;

    const kop = [
      el("h2", { id: "planeet-naam", tabindex: "-1", text: onderdeel.naam }),
      el("p", { class: "planetview__status", text: statusLabel(p) })
    ];
    if (planetStatus) kop.push(el("p", { class: "docs__status", role: "status", text: planetStatus }));
    if (planetError) kop.push(el("p", { class: "formerror", role: "alert", text: planetError }));
    if (p.totaal) {
      kop.push(
        el(
          "div",
          {
            class: "progress",
            role: "progressbar",
            "aria-labelledby": "planeet-naam",
            "aria-valuemin": "0",
            "aria-valuemax": String(p.totaal),
            "aria-valuenow": String(p.klaar),
            "aria-valuetext": telling
          },
          voortgangDelen(p)
            .map((deel) => el("span", { class: "progress__fill", style: "width:" + deel.deel.toFixed(2) + "%;background:" + deel.kleur }))
            .concat(p.bezig ? [el("span", { class: "progress__fill is-bezig", style: "width:" + ((p.bezig / p.totaal) * 100).toFixed(2) + "%" })] : [])
        ),
        el("p", { class: "progress__text", text: telling }),
        aandeelEl(p)
      );
    }

    const manenDelen = [el("h3", { id: "planeet-manen", text: V.titel })];
    if (p.totaal) manenDelen.push(el("ul", { class: "moonlist" }, p.manen.map(moonRow)), legendaEl());
    else manenDelen.push(el("p", { class: "docs__leeg", text: V.leeg }));
    if (stepError) manenDelen.push(el("p", { class: "formerror", role: "alert", text: stepError }));
    if (team) {
      manenDelen.push(
        el(
          "form",
          { class: "moonform", id: "moonform", novalidate: true },
          el(
            "div",
            { class: "field" },
            el("label", { for: "maan-titel", text: V.veldMaan }),
            el("input", { id: "maan-titel", name: "titel", type: "text", maxlength: "60", autocomplete: "off" })
          ),
          el("button", { class: "btn", type: "submit" }, icon("plus"), el("span", { text: V.maanToevoegen }))
        )
      );
    }

    const mediaSectie = clipsSection(onderdeel.media, "planeet-media");

    planetview.replaceChildren(
      el("button", { class: "btn btn--back", type: "button", dataset: { act: "back" } }, icon("back"), el("span", { text: V.terug })),
      el(
        "div",
        { class: "planetview__grid" },
        el("header", { class: "planetview__head" }, kop),
        systemStage(onderdeel, index, p),
        el(
          "div",
          { class: "planetview__body" },
          el("section", { class: "planetview__section", "aria-labelledby": "planeet-manen" }, manenDelen)
        )
      ),
      el(
        "div",
        { class: "planetview__extra" },
        mediaSectie,
        el(
          "section",
          { class: "planetview__section", "aria-labelledby": "planeet-invloed" },
          el("h3", { id: "planeet-invloed", text: V.invloed }),
          gekoppeld.length
            ? el("ul", { class: "nodes nodes--links" }, gekoppeld.map(stakeholderLink))
            : el("p", { class: "docs__leeg", text: V.geenInvloed })
        )
      ),
      ...(team ? [planetAdmin(onderdeel, p)] : [])
    );
  }

  /* ---------- Een maan van dichtbij: wat bij dit onderdeel hoort ---------- */

  function findMoon(planeetId, maanId) {
    return planetProgress(planeetId).manen.find((maan) => maan.id === maanId) || null;
  }

  /* De documenten van de maan die open staat; de rest van de weergave blijft staan, ook een video die speelt. */
  function fillMoonDocs() {
    const vak = byId("maan-docs-vak");
    if (!vak || !currentPlanet || !currentMoon) return;
    const lijst = docsForMoon(moonKey(currentPlanet, currentMoon));
    const delen = [];

    if (lijst.length) delen.push(docListEl(lijst, moonConfirmId, MOON_ACTS));
    else delen.push(el("p", { class: "docs__leeg", text: T.leeg }));

    if (moonDocStatus) delen.push(el("p", { class: "docs__status", role: "status", text: moonDocStatus }));

    if (team && moonDocFormOpen) delen.push(docForm("maandoc", MOON_ACTS));
    else if (team) {
      delen.push(
        el("button", { class: "btn", type: "button", dataset: { act: MOON_ACTS.open } }, icon("plus"), el("span", { text: T.toevoegen }))
      );
    }

    vak.replaceChildren(...delen);
  }

  /* Voor het team, bij een maan van dichtbij: de status en wie eraan werkt. */
  function moonControls(maan) {
    const status = maanStatus(maan);
    const keuze = (waarde, label) =>
      el(
        "label",
        { class: "seg__item" },
        el("input", { type: "radio", name: "maan-status", value: waarde, checked: status === waarde, dataset: { act: "moon-status", id: maan.id } }),
        el("span", { text: label })
      );
    return el(
      "div",
      { class: "moonview__beheer" },
      el(
        "fieldset",
        { class: "picker" },
        el("legend", { text: V.statusTitel }),
        el("div", { class: "seg", role: "radiogroup", "aria-label": V.statusTitel }, keuze("open", V.statusOpen), keuze("bezig", V.statusBezig), keuze("klaar", V.statusKlaar))
      ),
      el(
        "fieldset",
        { class: "picker", "aria-describedby": "maan-wie-hulp" },
        el("legend", { text: V.wieTitel }),
        el("p", { class: "hint", id: "maan-wie-hulp", text: V.wieHulp }),
        el(
          "div",
          { class: "picker__checks" },
          teamleden.map((lid) =>
            el(
              "label",
              { class: "check" },
              el("input", { type: "checkbox", checked: (maan.mensen || []).includes(lid.id), dataset: { act: "moon-mensen", id: maan.id, lid: lid.id } }),
              el("span", { class: "check__box", "aria-hidden": "true" }),
              el("span", { class: "crew__dot", style: "background:" + lid.kleur, "aria-hidden": "true" }),
              el("span", { text: lid.naam })
            )
          )
        )
      )
    );
  }

  function renderMoonView() {
    const onderdeel = onderdeelById.get(currentPlanet);
    const p = planetProgress(currentPlanet);
    const index = p.manen.findIndex((maan) => maan.id === currentMoon);
    const maan = p.manen[index];
    if (!onderdeel || !maan) return;
    planetview.classList.remove("is-arriving");

    const kop = [
      el("h2", { id: "maan-naam", tabindex: "-1", text: maan.titel }),
      el("p", { class: "planetview__status", dataset: { status: maanStatus(maan) }, text: statusTekst(maan) }),
      crewEl(maan),
      el("p", { class: "progress__text", text: fill(V.maanVan, { planeet: onderdeel.naam }) })
    ];
    if (team) kop.push(moonControls(maan));
    if (stepError) kop.push(el("p", { class: "formerror", role: "alert", text: stepError }));

    const stage = el(
      "div",
      { class: "system system--maan", role: "group", "aria-label": fill(V.maanStelsel, { titel: maan.titel, planeet: onderdeel.naam }) },
      el(
        "div",
        { class: "system__ruimte" },
        el("div", { class: "system__kegel", "aria-hidden": "true" }),
        el("div", { class: "system__planet", "aria-hidden": "true" }, moonSvg(maan, index))
      ),
      el("div", { class: "system__voet", "aria-hidden": "true" })
    );

    const docs = el(
      "section",
      { class: "planetview__section", "aria-labelledby": "maan-docs" },
      el("h3", { id: "maan-docs", text: T.titel }),
      el("div", { id: "maan-docs-vak" })
    );

    const delen = [
      el(
        "button",
        { class: "btn btn--back", type: "button", dataset: { act: "back-planet" } },
        icon("back"),
        el("span", { text: fill(V.terugNaarPlaneet, { planeet: onderdeel.naam }) })
      ),
      el(
        "div",
        { class: "planetview__grid" },
        el("header", { class: "planetview__head" }, kop),
        stage,
        el("div", { class: "planetview__body" }, docs)
      )
    ];
    const clips = clipsSection(maan.media, "maan-media");
    if (clips) delen.push(el("div", { class: "planetview__extra" }, clips));
    if (team) delen.push(moonAdmin(maan));

    planetview.replaceChildren(...delen);
    fillMoonDocs();
  }

  function showMoon(planetId, moonId, options) {
    if (!onderdeelById.has(planetId)) return;
    if (!findMoon(planetId, moonId)) {
      showPlanet(planetId, options);
      return;
    }
    currentPlanet = planetId;
    currentMoon = moonId;
    moonDocFormOpen = false;
    moonDocStatus = "";
    moonConfirmId = null;
    moonRemoveId = null;
    planetEdit = false;
    planetConfirm = false;
    planetStatus = "";
    planetError = "";
    galaxyStatus = "";
    stepError = "";
    renderMoonView();
    galaxy.hidden = true;
    renderGalaxyTools();
    planetview.hidden = false;
    planetview.classList.toggle("is-arriving", Boolean(options && options.arrive));
    window.clearTimeout(arriveTimer);
    if (options && options.arrive) {
      arriveTimer = window.setTimeout(() => planetview.classList.remove("is-arriving"), 2400);
    }
    intro.textContent = V.introMaan;
    if (!options || options.updateHash !== false) setHash("voortgang/" + moonKey(planetId, moonId));
    if (!options || options.focus !== false) {
      const top = planetview.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.5) planetview.scrollIntoView({ block: "start" });
      byId("maan-naam").focus({ preventScroll: true });
    }
    scheduleSky();
  }

  /* Terug naar de planeet: de manen schieten weer naar hun baan en de focus staat op de maan waar je vandaan komt. */
  function leaveMoon() {
    const vorige = currentMoon;
    if (!currentPlanet) return;
    showPlanet(currentPlanet, { arrive: true });
    const knop = planetview.querySelector('.moon__btn[data-id="' + vorige + '"]');
    if (knop) knop.focus({ preventScroll: true });
  }

  function showPlanet(id, options) {
    if (!onderdeelById.has(id)) return;
    currentPlanet = id;
    currentMoon = null;
    moonDocFormOpen = false;
    moonDocStatus = "";
    moonConfirmId = null;
    moonRemoveId = null;
    planetEdit = false;
    planetConfirm = false;
    planetStatus = "";
    planetError = "";
    galaxyStatus = "";
    stepError = "";
    renderPlanetView();
    galaxy.hidden = true;
    renderGalaxyTools();
    planetview.hidden = false;
    planetview.classList.toggle("is-arriving", Boolean(options && options.arrive));
    /* Na de aankomst gaat de klasse eraf, zodat opnieuw tekenen de aankomst niet herhaalt. */
    window.clearTimeout(arriveTimer);
    if (options && options.arrive) {
      arriveTimer = window.setTimeout(() => planetview.classList.remove("is-arriving"), 2400);
    }
    if (!options || options.updateHash !== false) setHash("voortgang/" + id);
    if (!options || options.focus !== false) {
      const top = planetview.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.5) planetview.scrollIntoView({ block: "start" });
      byId("planeet-naam").focus({ preventScroll: true });
    }
    scheduleSky();
  }

  function showGalaxy(options) {
    window.requestAnimationFrame(fitGalaxy);
    const vorige = currentPlanet;
    currentPlanet = null;
    currentMoon = null;
    moonRemoveId = null;
    planetEdit = false;
    planetConfirm = false;
    planetStatus = "";
    planetError = "";
    planetview.hidden = true;
    planetview.classList.remove("is-arriving");
    planetview.replaceChildren();
    galaxy.hidden = false;
    renderGalaxyTools();
    if (currentView === "voortgang") intro.textContent = data.weergaven.find((w) => w.id === "voortgang").intro;
    if (!options || options.updateHash !== false) setHash("voortgang");
    if (vorige && (!options || options.focus !== false)) {
      const button = galaxy.querySelector('.planet[data-id="' + vorige + '"]');
      if (button) button.focus();
    }
    scheduleSky();
  }

  function renderVoortgang() {
    renderPrikbord();
    /* Is de planeet weg, bijvoorbeeld door een teamgenoot, dan staat de bezoeker weer bij de sterrenkaart. */
    if (currentPlanet && !onderdeelById.has(currentPlanet)) showGalaxy({ focus: false });
    renderGalaxy();
    renderGalaxyTools();
    if (!currentPlanet) return;
    /* Is de maan weg, dan staat de bezoeker weer bij de planeet. */
    if (currentMoon && !findMoon(currentPlanet, currentMoon)) {
      currentMoon = null;
      moonRemoveId = null;
      setHash("voortgang/" + currentPlanet);
    }
    if (currentMoon) renderMoonView();
    else renderPlanetView();
  }

  /* Een teamlid werkt de manen bij; de wijziging gaat direct naar voortgang.js in de repository.
     Met opties: "voor" loopt eerst (documenten van een verwijderde maan opruimen), "klaar" loopt na het slagen. */
  async function changeMoons(change, message, focusSelector, opties) {
    const id = currentPlanet;
    const extra = opties || {};
    setBusy(planetview, true, V.bezigOpslaan);
    try {
      if (extra.voor) await extra.voor();
      voortgang = await updateFile(
        FILES.voortgang,
        (current) => {
          const next = Object.assign({}, current);
          const item = Object.assign({}, next[id]);
          const huidige = Array.isArray(item.manen) ? item.manen : Array.isArray(item.stappen) ? item.stappen : [];
          item.manen = change(huidige.slice());
          delete item.stappen;
          next[id] = item;
          return next;
        },
        message
      );
      stepError = "";
      if (extra.klaar) extra.klaar();
    } catch (error) {
      stepError = errorMessage(error);
      newMoonId = null;
    }
    /* De aankomst is voorbij: alleen een nieuwe maan beweegt nog. */
    planetview.classList.remove("is-arriving");
    renderVoortgang();
    newMoonId = null;
    const target = focusSelector && planetview.querySelector(focusSelector);
    if (target) target.focus();
  }

  /* Een maan weghalen neemt de documenten mee die eraan hangen, ook de bestanden in de repository. */
  async function removeMoon(maanId) {
    const onderdeel = onderdeelById.get(currentPlanet);
    const maan = findMoon(currentPlanet, maanId);
    if (!onderdeel || !maan) return;
    const sleutel = moonKey(currentPlanet, maanId);
    const vanuitMaan = currentMoon === maanId;
    moonRemoveId = null;
    planetStatus = "";
    await changeMoons(
      (manen) => manen.filter((m) => m.id !== maanId),
      "Voortgang bijgewerkt: maan verwijderd bij " + onderdeel.naam,
      vanuitMaan ? "#planeet-naam" : "#maan-titel",
      {
        voor: () => removeDocumentsWhere((d) => d.maan === sleutel, "Documenten van maan " + maan.titel + " verwijderd"),
        klaar: () => {
          planetStatus = fill(V.maanVerwijderd, { titel: maan.titel });
        }
      }
    );
  }

  /* Een planeet weghalen neemt zijn manen en alle documenten van die manen mee. */
  async function deletePlanet(knop) {
    const onderdeel = onderdeelById.get(currentPlanet);
    if (!onderdeel) return;
    setBusy(knop.closest(".doc__confirm"), true, T.bezigVerwijderen);
    try {
      await removePlanetData(onderdeel);
    } catch (error) {
      planetConfirm = false;
      planetError = errorMessage(error);
      renderPlanetView();
      focusPlanetName();
      return;
    }
    planetConfirm = false;
    showGalaxy({ focus: false });
    galaxyStatus = fill(V.planeetVerwijderd, { naam: onderdeel.naam });
    renderGalaxy();
    renderGalaxyTools();
    const doel = galaxyTools && galaxyTools.querySelector('[data-act="planeet-nieuw"]');
    if (doel) doel.focus();
  }

  const focusPlanetName = () => {
    const kop = byId("planeet-naam");
    if (kop) kop.focus({ preventScroll: true });
  };

  function bindVoortgang() {
    const focusIn = (selector) => {
      const doel = selector && planetview.querySelector(selector);
      if (doel) doel.focus();
    };
    const openKnop = '[data-act="' + MOON_ACTS.open + '"]';
    const redrawView = () => (currentMoon ? renderMoonView() : renderPlanetView());

    galaxy.addEventListener("click", (event) => {
      const button = event.target.closest(".planet");
      if (button) jumpTo(button.dataset.id, button);
    });

    if (galaxyTools) {
      const focusTools = (selector) => {
        const doel = galaxyTools.querySelector(selector);
        if (doel) doel.focus();
      };
      galaxyTools.addEventListener("click", (event) => {
        const target = event.target.closest("[data-act]");
        if (!target) return;
        if (target.dataset.act === "planeet-nieuw") {
          galaxyForm = true;
          galaxyStatus = "";
          renderGalaxyTools();
          focusTools("#planeet-veld-naam");
        } else if (target.dataset.act === "planeet-annuleer") {
          galaxyForm = false;
          renderGalaxyTools();
          focusTools('[data-act="planeet-nieuw"]');
        }
      });
      galaxyTools.addEventListener("submit", (event) => {
        event.preventDefault();
        savePlanet(event.target);
      });
    }

    planetview.addEventListener("click", async (event) => {
      const target = event.target.closest("[data-act]");
      if (!target) return;
      const act = target.dataset.act;

      if (act === "back") {
        showGalaxy();
      } else if (act === "back-planet") {
        leaveMoon();
      } else if (act === "moon") {
        jumpToMoon(target.dataset.id, target);
      } else if (act === "stakeholder") {
        const id = target.dataset.id;
        selectView("kaart");
        const node = map.querySelector('.node[data-id="' + id + '"]');
        if (node) {
          node.scrollIntoView({ block: "center" });
          openDetail(id, node);
        }
      } else if (act === "remove-moon" || act === "maan-verwijderen") {
        moonRemoveId = act === "maan-verwijderen" ? currentMoon : target.dataset.id;
        redrawView();
        focusIn(".doc__confirm .btn--danger");
      } else if (act === "remove-moon-no") {
        const id = moonRemoveId;
        moonRemoveId = null;
        redrawView();
        focusIn(currentMoon ? '[data-act="maan-verwijderen"]' : '[data-act="remove-moon"][data-id="' + id + '"]');
      } else if (act === "remove-moon-yes") {
        removeMoon(target.dataset.id);
      } else if (act === "planeet-aanpassen") {
        planetEdit = true;
        planetConfirm = false;
        planetStatus = "";
        planetError = "";
        renderPlanetView();
        focusIn("#planeet-veld-naam");
      } else if (act === "planeet-annuleer") {
        planetEdit = false;
        renderPlanetView();
        focusIn('[data-act="planeet-aanpassen"]');
      } else if (act === "planeet-verwijderen") {
        planetConfirm = true;
        planetEdit = false;
        planetStatus = "";
        planetError = "";
        renderPlanetView();
        focusIn(".planetview__beheer .btn--danger");
      } else if (act === "planeet-verwijder-nee") {
        planetConfirm = false;
        renderPlanetView();
        focusIn('[data-act="planeet-verwijderen"]');
      } else if (act === "planeet-verwijder-ja") {
        deletePlanet(target);
      } else if (act === MOON_ACTS.open) {
        moonDocFormOpen = true;
        moonDocStatus = "";
        moonConfirmId = null;
        fillMoonDocs();
        focusIn("#maandoc-titel");
      } else if (act === MOON_ACTS.close) {
        moonDocFormOpen = false;
        fillMoonDocs();
        focusIn(openKnop);
      } else if (act === MOON_ACTS.ask) {
        moonConfirmId = target.dataset.id;
        moonDocStatus = "";
        fillMoonDocs();
        focusIn(".doc__confirm .btn--danger");
      } else if (act === MOON_ACTS.cancel) {
        const id = moonConfirmId;
        moonConfirmId = null;
        fillMoonDocs();
        focusIn('[data-act="' + MOON_ACTS.ask + '"][data-id="' + id + '"]');
      } else if (act === MOON_ACTS.del) {
        const box = target.closest(".doc__confirm");
        setBusy(box, true, T.bezigVerwijderen);
        try {
          await removeDocument(target.dataset.id);
          moonDocStatus = T.verwijderd;
        } catch (error) {
          moonDocStatus = errorMessage(error);
        }
        moonConfirmId = null;
        fillMoonDocs();
        focusIn(team ? openKnop : null);
      }
    });

    planetview.addEventListener("change", (event) => {
      if (event.target.name === "doc-soort") {
        for (const field of event.target.form.querySelectorAll(".field[data-soort]")) {
          field.hidden = field.dataset.soort !== event.target.value;
        }
        showFormError(event.target.form, "");
        return;
      }
      const act = event.target.dataset.act;
      if (act !== "toggle-moon" && act !== "moon-status" && act !== "moon-mensen") return;
      const naam = onderdeelById.get(currentPlanet).naam;
      const maanId = event.target.dataset.id;

      if (act === "moon-mensen") {
        const lidId = event.target.dataset.lid;
        const aan = event.target.checked;
        changeMoons(
          (manen) =>
            manen.map((maan) => {
              if (maan.id !== maanId) return maan;
              const gekozen = new Set(maan.mensen || []);
              if (aan) gekozen.add(lidId);
              else gekozen.delete(lidId);
              return opgeruimd(Object.assign({}, maan, { mensen: teamleden.map((lid) => lid.id).filter((id) => gekozen.has(id)) }));
            }),
          "Voortgang bijgewerkt: teamleden bij een maan van " + naam,
          '[data-act="moon-mensen"][data-lid="' + lidId + '"]'
        );
        return;
      }

      /* Het vakje in de lijst kent twee standen: af of nog te doen. De keuze in de maanweergave heeft er drie. */
      const status = act === "moon-status" ? event.target.value : event.target.checked ? "klaar" : "open";
      const woord = { klaar: "afgerond", bezig: "bezig", open: "heropend" }[status];
      changeMoons(
        (manen) => manen.map((maan) => (maan.id === maanId ? metStatus(maan, status) : maan)),
        "Voortgang bijgewerkt: maan " + woord + " bij " + naam,
        act === "moon-status" ? '[data-act="moon-status"][value="' + status + '"]' : '[data-act="toggle-moon"][data-id="' + maanId + '"]'
      );
    });

    planetview.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.target;

      if (form.id === "maandocform") {
        submitDocForm(form, { maan: moonKey(currentPlanet, currentMoon) }, (soort) => {
          moonDocFormOpen = false;
          moonDocStatus = soort === "bestand" ? T.klaarBestand : T.klaarLink;
          fillMoonDocs();
          focusIn(openKnop);
        });
        return;
      }

      if (form.id === "planeetform") {
        savePlanet(form);
        return;
      }

      const titel = form.elements.titel.value.trim();
      if (!titel) {
        stepError = V.foutMaan;
        renderPlanetView();
        byId("maan-titel").focus();
        return;
      }
      const naam = onderdeelById.get(currentPlanet).naam;
      const id = uid();
      newMoonId = id;
      changeMoons(
        (manen) => manen.concat({ id, titel, klaar: false, beeld: nextMoonImage(manen) }),
        "Voortgang bijgewerkt: maan toegevoegd bij " + naam,
        "#maan-titel"
      );
    });

    /* Past het aantal manen na het draaien of verkleinen van het scherm niet meer op de baan, dan teken opnieuw. */
    wideQuery.addEventListener("change", () => {
      if (currentPlanet && !currentMoon) renderPlanetView();
    });
    if ("ResizeObserver" in window) new ResizeObserver(fitGalaxy).observe(galaxy);

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || currentView !== "voortgang" || jumping || modalOpen()) return;
      if (!currentPlanet) {
        if (galaxyForm) {
          galaxyForm = false;
          renderGalaxyTools();
          const knop = galaxyTools && galaxyTools.querySelector('[data-act="planeet-nieuw"]');
          if (knop) knop.focus();
        }
        return;
      }
      if (planetEdit || planetConfirm || moonRemoveId) {
        const terug = planetEdit ? "planeet-aanpassen" : planetConfirm ? "planeet-verwijderen" : currentMoon ? "maan-verwijderen" : null;
        planetEdit = false;
        planetConfirm = false;
        moonRemoveId = null;
        redrawView();
        if (terug) focusIn('[data-act="' + terug + '"]');
      } else if (!currentMoon) {
        showGalaxy();
      } else if (moonDocFormOpen) {
        moonDocFormOpen = false;
        fillMoonDocs();
        focusIn(openKnop);
      } else if (moonConfirmId) {
        moonConfirmId = null;
        fillMoonDocs();
      } else {
        leaveMoon();
      }
    });
  }

  /* ---------- Teamtoegang en opslag in GitHub ---------- */

  function detectRepo() {
    const cfg = data.github || {};
    let eigenaar = cfg.eigenaar || "";
    let repository = cfg.repository || "";
    const host = window.location.hostname;
    if ((!eigenaar || !repository) && host.endsWith(".github.io")) {
      const first = window.location.pathname.split("/").filter(Boolean)[0];
      eigenaar = eigenaar || host.slice(0, -".github.io".length);
      repository = repository || (first && !first.includes(".") ? first : host);
    }
    if (!eigenaar || !repository) return null;
    return { eigenaar, repository, branch: cfg.branch || "", map: cfg.map || "" };
  }

  function apiError(status) {
    const error = new Error("GitHub " + status);
    error.status = status;
    return error;
  }

  async function github(path, options, token) {
    const opts = options || {};
    const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    const key = token || (team && team.token);
    if (key) headers.Authorization = "Bearer " + key;
    if (opts.body) headers["Content-Type"] = "application/json";
    /* GitHub laat een gelezen bestand 60 seconden in de browsercache staan. Zonder no-store gebruikt een tweede
       wijziging binnen een minuut een verouderde versie (sha) en mislukt ze. */
    const response = await fetch(GITHUB + path, {
      method: opts.method || "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store"
    });
    if (!response.ok) throw apiError(response.status);
    return response.status === 204 ? null : response.json();
  }

  const encodePath = (pad) => pad.split("/").filter(Boolean).map(encodeURIComponent).join("/");

  function contentsPath(repo, pad) {
    return "/repos/" + encodeURIComponent(repo.eigenaar) + "/" + encodeURIComponent(repo.repository) + "/contents/" + encodePath([repo.map, pad].filter(Boolean).join("/"));
  }

  function errorMessage(error) {
    const tekstVoor = (code) => TT[code] || V[code] || B[code] || A[code];
    if (error && error.code && tekstVoor(error.code)) return tekstVoor(error.code);
    const status = error && error.status;
    if (status === 401) return TT.foutSleutel;
    if (status === 403) return TT.foutRechten;
    if (status === 404) return TT.foutRepository;
    if (status === 409 || status === 422) return TT.foutBezet;
    return TT.foutNetwerk;
  }

  function coded(code) {
    const error = new Error(code);
    error.code = code;
    return error;
  }

  /* Opties: naam (de naam die het teamlid zelf opgaf, bij inloggen met het teamwachtwoord) en via ("sleutel" of "wachtwoord"). */
  async function connect(token, opties) {
    const extra = opties || {};
    const repo = detectRepo();
    if (!repo) throw coded("geenRepository");

    const info = await github("/repos/" + encodeURIComponent(repo.eigenaar) + "/" + encodeURIComponent(repo.repository), null, token);
    /* Meldt GitHub de rechten niet, dan blijkt het bij het eerste schrijven. */
    if (info.permissions && info.permissions.push === false) throw coded("foutRechten");
    const branch = repo.branch || info.default_branch;

    /* Zoek de map in de repository waar de site staat. */
    let map = null;
    for (const kandidaat of repo.map ? [repo.map] : ["", "site", "docs"]) {
      try {
        await github(contentsPath({ ...repo, map: kandidaat }, "data.js") + "?ref=" + encodeURIComponent(branch), null, token);
        map = kandidaat;
        break;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
    if (map === null) throw coded("foutSite");

    /* Met het teamwachtwoord geeft het teamlid zijn eigen naam op; met een eigen sleutel is dat zijn GitHub-naam. */
    let login = extra.naam || "";
    if (!login) {
      try {
        login = (await github("/user", null, token)).login || "";
      } catch (error) {
        /* De naam is alleen voor de weergave; zonder naam werkt alles ook. */
      }
    }

    team = { token, login, eigenaar: repo.eigenaar, repository: repo.repository, branch, map, via: extra.via || "sleutel" };
    try {
      window.localStorage.setItem(TEAM_KEY, JSON.stringify(team));
    } catch (error) {
      /* Zonder opslag blijft de verbinding alleen tot de pagina sluit. */
    }
  }

  function disconnect() {
    team = null;
    docFormOpen = false;
    confirmId = null;
    try {
      window.localStorage.removeItem(TEAM_KEY);
    } catch (error) {
      /* Niets te wissen. */
    }
  }

  function restoreTeam() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(TEAM_KEY) || "null");
      if (saved && saved.token && saved.eigenaar && saved.repository) team = saved;
    } catch (error) {
      team = null;
    }
  }

  /* ---------- Teamwachtwoord: de sleutel versleuteld in de repository ----------
     Een teamlid met een eigen fine-grained sleutel kan die met een wachtwoord versleutelen (PBKDF2 en AES-GCM,
     in de browser) en als toegang.json in de repository zetten. De anderen loggen dan in met hun naam en dat
     wachtwoord; de pagina ontsleutelt de sleutel en gebruikt hem als een eigen sleutel. */

  const TOEGANG_BESTAND = "toegang.json";
  const KDF_ITERATIES = 600000;
  const MIN_WACHTWOORD = 16;
  let toegang; /* undefined: nog niet opgehaald; null: geen teamwachtwoord; anders het versleutelde pakket */

  const cryptoBeschikbaar = () => Boolean(window.crypto && window.crypto.subtle);

  function base64ToBytes(base64) {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  const geldigPakket = (p) =>
    Boolean(p) &&
    p.versie === 1 &&
    Number.isInteger(p.iteraties) &&
    p.iteraties >= 100000 &&
    typeof p.zout === "string" &&
    typeof p.iv === "string" &&
    typeof p.versleuteld === "string";

  const wachtwoordSterkGenoeg = (wachtwoord) => wachtwoord.length >= MIN_WACHTWOORD && new Set(wachtwoord).size >= 8;

  async function afleiden(wachtwoord, zout, iteraties) {
    const basis = await window.crypto.subtle.importKey("raw", new TextEncoder().encode(wachtwoord), "PBKDF2", false, ["deriveKey"]);
    return window.crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt: zout, iterations: iteraties },
      basis,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function versleutel(token, wachtwoord) {
    if (!cryptoBeschikbaar()) throw coded("foutCrypto");
    const zout = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const sleutel = await afleiden(wachtwoord, zout, KDF_ITERATIES);
    const dicht = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, sleutel, new TextEncoder().encode(token));
    return {
      versie: 1,
      kdf: "PBKDF2-SHA256",
      iteraties: KDF_ITERATIES,
      zout: bytesToBase64(zout),
      iv: bytesToBase64(iv),
      versleuteld: bytesToBase64(new Uint8Array(dicht))
    };
  }

  /* Een verkeerd wachtwoord geeft een mislukte controle van AES-GCM; dat is de enige manier om het te merken. */
  async function ontsleutel(pakket, wachtwoord) {
    if (!cryptoBeschikbaar()) throw coded("foutCrypto");
    try {
      const sleutel = await afleiden(wachtwoord, base64ToBytes(pakket.zout), pakket.iteraties);
      const open = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(pakket.iv) }, sleutel, base64ToBytes(pakket.versleuteld));
      return new TextDecoder().decode(open);
    } catch (error) {
      throw coded("foutWachtwoord");
    }
  }

  /* Een wachtwoord van 20 tekens uit 31 leesbare tekens (zonder i, l, o, 0 en 1): ongeveer 99 bit. */
  function genereerWachtwoord() {
    const alfabet = "abcdefghjkmnpqrstuvwxyz23456789";
    let tekens = "";
    while (tekens.length < 20) {
      for (const byte of window.crypto.getRandomValues(new Uint8Array(32))) {
        /* 248 is 8 keer 31: bytes daarboven overslaan, zodat geen teken vaker voorkomt. */
        if (byte < 248 && tekens.length < 20) tekens += alfabet[byte % alfabet.length];
      }
    }
    return tekens.match(/.{4}/g).join("-");
  }

  /* Haalt toegang.json op. Dat mag zonder inloggen: de repository is publiek. */
  async function laadToegang() {
    toegang = null;
    const repo = team || detectRepo();
    if (!repo) return;
    const kandidaten = team ? [team.map] : repo.map ? [repo.map] : ["", "site", "docs"];
    for (const map of kandidaten) {
      try {
        const ref = team ? "?ref=" + encodeURIComponent(team.branch) : "";
        const bestand = await github(contentsPath({ ...repo, map }, TOEGANG_BESTAND) + ref);
        const pakket = JSON.parse(base64ToText(bestand.content || ""));
        if (geldigPakket(pakket)) toegang = pakket;
        return;
      } catch (error) {
        /* Geen bestand in deze map, of het is niet te lezen: dan is er geen teamwachtwoord. */
      }
    }
  }

  async function schrijfToegang(pakket) {
    let sha = null;
    try {
      sha = (await github(contentsPath(team, TOEGANG_BESTAND) + "?ref=" + encodeURIComponent(team.branch))).sha;
    } catch (error) {
      if (error.status !== 404) throw error;
    }
    const body = {
      message: "Teamwachtwoord ingesteld",
      content: textToBase64(JSON.stringify(pakket, null, 2) + "\n"),
      branch: team.branch
    };
    if (sha) body.sha = sha;
    await github(contentsPath(team, TOEGANG_BESTAND), { method: "PUT", body });
    toegang = pakket;
  }

  async function verwijderToegang() {
    try {
      const huidig = await github(contentsPath(team, TOEGANG_BESTAND) + "?ref=" + encodeURIComponent(team.branch));
      await github(contentsPath(team, TOEGANG_BESTAND), {
        method: "DELETE",
        body: { message: "Teamwachtwoord uitgeschakeld", sha: huidig.sha, branch: team.branch }
      });
    } catch (error) {
      if (error.status !== 404) throw error;
    }
    toegang = null;
  }

  /* De vier gegevensbestanden die de pagina in de repository bijhoudt. */
  const FILE_NOTE =
    "  De pagina werkt dit bestand zelf bij wanneer een teamlid in de editor iets\n" +
    "  wijzigt. Met de hand aanpassen kan ook; houd dan de dubbele aanhalingstekens\n" +
    "  aan en zet geen komma na het laatste item.\n";

  const FILES = {
    planeten: {
      naam: "planeten.js",
      variabele: "STAKEHOLDERMAP_PLANETEN",
      /* Bestaat het bestand nog niet in de repository, begin dan met de planeten die nu op de pagina staan. */
      leeg: () => onderdelen.map((o) => Object.assign({}, o)),
      geldig: (value) => Array.isArray(value),
      kop:
        "/*\n  De planeten op de sterrenkaart: elk onderdeel van het project, in de volgorde van de route.\n\n" +
        FILE_NOTE +
        '\n  Bij "planeet" staat het plaatje uit de map beeld/planeten; zonder tekent de pagina\n' +
        '  een draadbol. Bij "stakeholders" staan de id\'s uit data.js. Een planeet kan ook\n' +
        '  "media" hebben (video\'s), met per video een titel, de duur, het bestand en een poster.\n*/\n'
    },
    documenten: {
      naam: "documenten.js",
      variabele: "STAKEHOLDERMAP_DOCUMENTEN",
      leeg: () => [],
      geldig: (value) => Array.isArray(value),
      kop: "/*\n  Documenten per stakeholder.\n\n" + FILE_NOTE + "*/\n"
    },
    stakeholders: {
      naam: "stakeholders.js",
      variabele: "STAKEHOLDERMAP_STAKEHOLDERS",
      /* Bestaat het bestand nog niet in de repository, begin dan met wat nu op de pagina staat. */
      leeg: () => JSON.parse(JSON.stringify(stakeholderState())),
      geldig: (value) =>
        Boolean(value) &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        Array.isArray(value.stakeholders) &&
        Array.isArray(value.rijen) &&
        Array.isArray(value.acties),
      kop:
        "/*\n  Stakeholders, plan van aanpak en acties van de stakeholdermap.\n\n" +
        FILE_NOTE +
        '\n  Bij elke stakeholder staat "invloed" en "belang" (laag, gemiddeld of hoog), de plek op de kaart\n' +
        '  ("kwadrant", een id uit data.js) en de "status": "nu" (nu actief) of "later" (later, nog niet benaderd).\n' +
        '  Het veld "plan" verwijst naar een rij bij "rijen". Een actie heeft een tekst, een eigenaar en een datum.\n*/\n'
    },
    voortgang: {
      naam: "voortgang.js",
      variabele: "STAKEHOLDERMAP_VOORTGANG",
      leeg: () => ({}),
      geldig: (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value),
      kop: "/*\n  Manen per planeet: de onderdelen van elk deel van het project.\n\n" + FILE_NOTE + "*/\n"
    }
  };

  function serializeFile(file, value) {
    return file.kop + "window." + file.variabele + " = " + JSON.stringify(value, null, 2) + ";\n";
  }

  function parseFile(file, text) {
    const match = new RegExp(file.variabele + "\\s*=\\s*([\\[{][\\s\\S]*[\\]}])\\s*;?\\s*$").exec(text);
    if (!match) throw coded("foutLezen");
    let value;
    try {
      value = JSON.parse(match[1]);
    } catch (error) {
      throw coded("foutLezen");
    }
    if (!file.geldig(value)) throw coded("foutLezen");
    return value;
  }

  function bytesToBase64(bytes) {
    let binary = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return window.btoa(binary);
  }

  const textToBase64 = (text) => bytesToBase64(new TextEncoder().encode(text));

  function base64ToText(base64) {
    const binary = window.atob(base64.replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function slugFile(name) {
    const dot = name.lastIndexOf(".");
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot + 1) : "";
    const clean = (value) =>
      value
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return (clean(base) || "document") + (clean(ext) ? "." + clean(ext) : "");
  }

  function withSuffix(pad, suffix) {
    const dot = pad.lastIndexOf(".");
    const slash = pad.lastIndexOf("/");
    return dot > slash ? pad.slice(0, dot) + "-" + suffix + pad.slice(dot) : pad + "-" + suffix;
  }

  const today = () => {
    const now = new Date();
    const two = (value) => String(value).padStart(2, "0");
    return now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate());
  };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* Haalt de nieuwste versie op uit de repository. Bestaat het bestand nog niet, dan is het leeg. */
  async function fetchFile(file) {
    try {
      const current = await github(contentsPath(team, file.naam) + "?ref=" + encodeURIComponent(team.branch));
      return { sha: current.sha, value: parseFile(file, base64ToText(current.content || "")) };
    } catch (error) {
      if (error.status === 404) return { sha: null, value: file.leeg() };
      throw error;
    }
  }

  /* Leest het bestand vlak voor het schrijven opnieuw, zodat een wijziging van een teamgenoot niet verloren gaat. */
  async function updateFile(file, change, message, attempt) {
    const current = await fetchFile(file);
    const next = change(current.value);
    const body = { message, content: textToBase64(serializeFile(file, next)), branch: team.branch };
    if (current.sha) body.sha = current.sha;
    try {
      await github(contentsPath(team, file.naam), { method: "PUT", body });
    } catch (error) {
      if (error.status === 409 && !attempt) return updateFile(file, change, message, 1);
      throw error;
    }
    return next;
  }

  async function addDocument(input) {
    const doel = input.doel;
    const entry = Object.assign(
      { id: uid() },
      doel.maan ? { maan: doel.maan } : { stakeholder: doel.stakeholder },
      { titel: input.titel, soort: input.soort, toegevoegd: today(), door: team.login || "" }
    );

    if (input.soort === "bestand") {
      let pad = "documenten/" + (doel.maan || doel.stakeholder) + "/" + slugFile(input.file.name);
      if (documenten.some((d) => d.pad === pad)) pad = withSuffix(pad, uid());
      const content = await fileToBase64(input.file);
      const message = "Document toegevoegd: " + input.titel;
      try {
        await github(contentsPath(team, pad), { method: "PUT", body: { message, content, branch: team.branch } });
      } catch (error) {
        if (error.status !== 422) throw error;
        pad = withSuffix(pad, uid());
        await github(contentsPath(team, pad), { method: "PUT", body: { message, content, branch: team.branch } });
      }
      entry.pad = pad;
    } else {
      entry.url = input.url;
    }

    try {
      documenten = await updateFile(FILES.documenten, (list) => list.concat(entry), "Documentenlijst bijgewerkt: " + input.titel);
    } catch (error) {
      /* Lukt het bijwerken van de lijst niet, dan blijft het geüploade bestand niet als wees achter. */
      if (entry.pad) await deleteRepoFile(entry).catch(() => {});
      throw error;
    }
  }

  /* Haalt het bestand van een document uit de repository. Is het er al niet meer, dan is dat prima. */
  async function deleteRepoFile(doc) {
    if (doc.soort !== "bestand" || !doc.pad) return;
    try {
      const current = await github(contentsPath(team, doc.pad) + "?ref=" + encodeURIComponent(team.branch));
      await github(contentsPath(team, doc.pad), {
        method: "DELETE",
        body: { message: "Document verwijderd: " + doc.titel, sha: current.sha, branch: team.branch }
      });
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }

  async function removeDocument(id) {
    const doc = documenten.find((d) => d.id === id);
    if (!doc) return;
    await deleteRepoFile(doc);
    documenten = await updateFile(
      FILES.documenten,
      (list) => list.filter((d) => d.id !== id),
      "Documentenlijst bijgewerkt: " + doc.titel + " verwijderd"
    );
  }

  /* Alle documenten die aan de test voldoen weghalen, met hun bestanden. Leest eerst de nieuwste lijst,
     zodat ook wat een teamgenoot net toevoegde meegaat. */
  async function removeDocumentsWhere(test, message) {
    const weg = (await fetchFile(FILES.documenten)).value.filter(test);
    if (!weg.length) return;
    for (const doc of weg) await deleteRepoFile(doc);
    documenten = await updateFile(FILES.documenten, (list) => list.filter((d) => !test(d)), message);
  }

  /* Een planeet verwijderen: eerst de documenten van zijn manen, dan zijn manen, als laatste de planeet zelf.
     Gaat er halverwege iets mis, dan staat de planeet er nog en kan het team het opnieuw proberen. */
  async function removePlanetData(onderdeel) {
    const id = onderdeel.id;
    await removeDocumentsWhere(
      (d) => Boolean(d.maan) && d.maan.startsWith(id + "/"),
      "Documenten van planeet " + onderdeel.naam + " verwijderd"
    );
    voortgang = await updateFile(
      FILES.voortgang,
      (current) => {
        const next = Object.assign({}, current);
        delete next[id];
        return next;
      },
      "Voortgang bijgewerkt: planeet " + onderdeel.naam + " verwijderd"
    );
    setPlaneten(
      await updateFile(FILES.planeten, (lijst) => lijst.filter((o) => o.id !== id), "Planeet verwijderd: " + onderdeel.naam)
    );
  }

  /* Een teamlid ziet direct de nieuwste gegevens, ook als de site zelf nog niet is bijgewerkt. */
  async function refreshFromRepo() {
    if (!team) return;
    try {
      const [docs, stappen, planeten, mensen] = await Promise.all([
        fetchFile(FILES.documenten),
        fetchFile(FILES.voortgang),
        fetchFile(FILES.planeten),
        fetchFile(FILES.stakeholders)
      ]);
      documenten = docs.value;
      voortgang = stappen.value;
      setPlaneten(planeten.value);
      /* Alleen opnieuw tekenen als er echt iets anders staat, zodat een open formulier blijft staan. */
      if (JSON.stringify(mensen.value) !== JSON.stringify(stakeholderState())) {
        setStakeholders(mensen.value);
        renderStakeholders();
      }
      renderDocuments();
      renderVoortgang();
      /* Wijst de link naar een planeet of maan die alleen in de repository staat, dan opent hij nu. */
      const route = routeFromHash();
      const nogNiet = (r) =>
        !currentPlanet || (currentPlanet === r.planet && !currentMoon && r.moon && findMoon(r.planet, r.moon));
      if (route && route.planet && currentView === "voortgang" && nogNiet(route)) applyRoute(route);
    } catch (error) {
      if (error.status === 401) {
        disconnect();
        renderTeamState();
      }
    }
  }

  /* De balk bovenaan de editor, het venster om te verbinden en de plek voor een nieuwe planeet.
     Op de bezoekerspagina bestaat dit niet. */
  function buildEditorShell() {
    editorTekst = el("p", { class: "editorbalk__tekst", id: "editorbalk-tekst" });
    teamKnop = el("button", { class: "btn btn--primary", id: "team-open", type: "button" });
    const balk = el(
      "div",
      { class: "editorbalk", id: "editorbalk", role: "region", "aria-label": TT.editorNaam },
      editorTekst,
      el(
        "div",
        { class: "editorbalk__acties" },
        teamKnop,
        el("a", { class: "linkbtn", href: "index.html", text: TT.bezoekerLink })
      )
    );
    byId("masthead").before(balk);

    teamInhoud = el("div", { class: "modal__inner", id: "team-inhoud" });
    teamDialog = el("dialog", { class: "modal", id: "team", "aria-labelledby": "team-titel" }, teamInhoud);
    document.body.append(teamDialog);

    galaxyTools = el("div", { class: "galaxytools", id: "galaxytools", hidden: true });
    galaxy.after(galaxyTools);

    stakeTools = el("div", { class: "galaxytools", id: "stakeholdertools", hidden: true });
    bindStakeForms(stakeTools);
  }

  function renderTeamState() {
    renderPrikbord();
    root.classList.toggle("is-team", Boolean(team));
    if (EDITOR) {
      const naam = team ? team.login || TT.teamlid : "";
      teamKnop.className = team ? "btn" : "btn btn--primary";
      teamKnop.textContent = team ? fill(TT.knopVerbonden, { naam }) : TT.knop;
      editorTekst.textContent = team ? fill(TT.balkAan, { naam }) : TT.balkUit;
    }
    renderDocuments();
    renderDetailBeheer();
    renderStakeTools();
    renderActies();
    renderVoortgang();
  }

  let teamModus = "wachtwoord"; /* welk formulier je ziet als je niet bent ingelogd: "wachtwoord" of "sleutel" */
  let teamNaam = ""; /* de naam die iemand intikte, bewaard als het inloggen mislukt */
  let dialogStatus = ""; /* melding bovenaan het venster na een geslaagde actie */

  const foutBox = (message) => el("p", { class: "formerror", id: "team-fout", role: "alert", hidden: !message, text: message || "" });
  const sluitKnop = (primair) =>
    el("button", { class: primair ? "btn btn--primary" : "btn", type: "button", dataset: { act: "close" }, text: TT.sluiten });

  /* Inloggen met naam en teamwachtwoord. */
  function wachtwoordForm(message) {
    return el(
      "form",
      { class: "teamform", id: "wachtwoordform", novalidate: true },
      el(
        "div",
        { class: "field" },
        el("label", { for: "team-naam", text: TT.veldNaam }),
        el("input", { id: "team-naam", name: "naam", type: "text", maxlength: "40", autocomplete: "name", value: teamNaam || null })
      ),
      el(
        "div",
        { class: "field" },
        el("label", { for: "team-wachtwoord", text: TT.veldWachtwoord }),
        el("input", { id: "team-wachtwoord", name: "wachtwoord", type: "password", autocomplete: "current-password" })
      ),
      foutBox(message),
      el("div", { class: "actions" }, el("button", { class: "btn btn--primary", type: "submit", text: TT.inloggen }), sluitKnop(false))
    );
  }

  /* Inloggen met een eigen GitHub-sleutel. */
  function sleutelForm(message) {
    return el(
      "form",
      { class: "teamform", id: "teamform", novalidate: true },
      el(
        "div",
        { class: "field" },
        el("label", { for: "team-sleutel", text: TT.veldSleutel }),
        el("input", {
          id: "team-sleutel",
          name: "sleutel",
          type: "password",
          autocomplete: "off",
          spellcheck: "false",
          "aria-describedby": "team-hulp"
        }),
        el(
          "p",
          { class: "hint", id: "team-hulp" },
          TT.hulp + " ",
          el("a", { href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noopener", text: TT.hulpLink })
        )
      ),
      foutBox(message),
      el("div", { class: "actions" }, el("button", { class: "btn btn--primary", type: "submit", text: TT.verbinden }), sluitKnop(false))
    );
  }

  /* Alleen voor wie met een eigen sleutel is ingelogd: een teamwachtwoord instellen, vervangen of uitschakelen. */
  function toegangBeheer(message) {
    const kop = el("h3", { id: "team-wachtwoord-titel", text: TT.wachtwoordTitel });
    if (!team.token.startsWith("github_pat_")) {
      return el("section", { class: "modal__sectie", "aria-labelledby": "team-wachtwoord-titel" }, kop, el("p", { class: "hint", text: TT.wachtwoordKlassiek }));
    }
    return el(
      "section",
      { class: "modal__sectie", "aria-labelledby": "team-wachtwoord-titel" },
      kop,
      el("p", { class: "modal__sub", text: toegang ? TT.wachtwoordIngesteld : TT.wachtwoordNiet }),
      el(
        "form",
        { class: "teamform", id: "instelform", novalidate: true },
        el(
          "div",
          { class: "field" },
          el("label", { for: "team-nieuw", text: TT.veldNieuwWachtwoord }),
          el("input", { id: "team-nieuw", name: "wachtwoord", type: "text", autocomplete: "off", spellcheck: "false", "aria-describedby": "team-nieuw-hulp" }),
          el("p", { class: "hint", id: "team-nieuw-hulp", text: TT.wachtwoordHulp })
        ),
        el("div", { class: "actions" }, el("button", { class: "btn", type: "button", dataset: { act: "genereer" }, text: TT.genereer })),
        foutBox(message),
        el(
          "div",
          { class: "actions" },
          el("button", { class: "btn btn--primary", type: "submit", text: TT.instellen }),
          toegang ? el("button", { class: "btn", type: "button", dataset: { act: "wachtwoord-uit" }, text: TT.uitschakelen }) : null
        )
      )
    );
  }

  function renderTeamDialog(message) {
    const repo = team || detectRepo();
    const repoNaam = repo ? repo.eigenaar + "/" + repo.repository : "";
    const delen = [el("h2", { id: "team-titel", tabindex: "-1", text: TT.titel })];
    if (dialogStatus) delen.push(el("p", { class: "docs__status", role: "status", text: dialogStatus }));

    if (team) {
      delen.push(
        el("p", { text: fill(TT.verbonden, { naam: team.login || TT.teamlid, repository: repoNaam }) }),
        el("p", { class: "modal__sub", text: TT.verbondenUitleg }),
        el(
          "div",
          { class: "actions" },
          el("button", { class: "btn btn--primary", type: "button", dataset: { act: "close" }, text: TT.sluiten }),
          el("button", { class: "btn", type: "button", dataset: { act: "disconnect" }, text: TT.verbreken })
        )
      );
      if (team.via !== "wachtwoord") delen.push(toegangBeheer(message));
    } else if (!repo) {
      delen.push(el("p", { text: TT.geenRepository }), el("div", { class: "actions" }, sluitKnop(true)));
    } else if (toegang === undefined) {
      delen.push(el("p", { class: "modal__sub", role: "status", text: TT.laden }), el("div", { class: "actions" }, sluitKnop(false)));
    } else if (toegang && teamModus === "wachtwoord") {
      delen.push(
        el("p", { text: fill(TT.wachtwoordUitleg, { repository: repoNaam }) }),
        wachtwoordForm(message),
        el("button", { class: "linkbtn", type: "button", dataset: { act: "toon-sleutel" }, text: TT.liefSleutel })
      );
    } else {
      delen.push(
        el("p", { text: fill(TT.uitleg, { repository: repoNaam }) }),
        sleutelForm(message),
        toegang
          ? el("button", { class: "linkbtn", type: "button", dataset: { act: "toon-wachtwoord" }, text: TT.liefWachtwoord })
          : el("p", { class: "hint", text: TT.geenWachtwoord })
      );
    }
    teamInhoud.replaceChildren(...delen);
  }

  function bindTeam() {
    const focusDialoog = () => {
      const doel = byId("team-sleutel") || byId("team-naam") || byId("team-titel");
      if (doel) doel.focus();
    };
    const toonFout = (tekst, veld) => {
      const box = byId("team-fout");
      box.textContent = tekst;
      box.hidden = !tekst;
      if (tekst && veld) veld.focus();
    };
    /* Na het inloggen: de pagina laat de bewerkknoppen zien en leest de nieuwste gegevens uit de repository. */
    const ingelogd = () => {
      teamNaam = "";
      dialogStatus = "";
      renderTeamState();
      renderTeamDialog();
      byId("team-titel").focus();
      refreshFromRepo();
    };

    teamKnop.addEventListener("click", async () => {
      dialogStatus = "";
      teamModus = "wachtwoord";
      toegang = undefined;
      renderTeamDialog();
      teamDialog.showModal();
      byId("team-titel").focus();
      await laadToegang();
      if (!teamDialog.open) return;
      renderTeamDialog();
      focusDialoog();
    });

    teamDialog.addEventListener("click", (event) => {
      if (event.target === teamDialog) {
        const box = teamDialog.getBoundingClientRect();
        const inside =
          event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!inside) teamDialog.close();
        return;
      }
      const button = event.target.closest("[data-act]");
      if (!button) return;
      const act = button.dataset.act;
      if (act === "close") {
        teamDialog.close();
      } else if (act === "disconnect") {
        disconnect();
        dialogStatus = "";
        renderTeamState();
        renderTeamDialog();
        byId("team-titel").focus();
      } else if (act === "toon-sleutel" || act === "toon-wachtwoord") {
        teamModus = act === "toon-sleutel" ? "sleutel" : "wachtwoord";
        renderTeamDialog();
        focusDialoog();
      } else if (act === "genereer") {
        if (!cryptoBeschikbaar()) {
          toonFout(TT.foutCrypto);
          return;
        }
        const veld = byId("team-nieuw");
        veld.value = genereerWachtwoord();
        toonFout("");
        veld.focus();
        veld.select();
      } else if (act === "wachtwoord-uit") {
        uitschakelen(button.closest("form"));
      }
    });

    async function uitschakelen(form) {
      setBusy(form, true, TT.bezigInstellen);
      try {
        await verwijderToegang();
        dialogStatus = TT.wachtwoordUit;
        renderTeamDialog();
        byId("team-titel").focus();
      } catch (error) {
        renderTeamDialog(errorMessage(error));
      }
    }

    teamDialog.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.target;

      if (form.id === "teamform") {
        const token = form.elements.sleutel.value.trim();
        if (!token) return toonFout(TT.foutLeeg, form.elements.sleutel);
        toonFout("");
        setBusy(form, true, TT.bezig);
        try {
          await connect(token, { via: "sleutel" });
          ingelogd();
        } catch (error) {
          renderTeamDialog(errorMessage(error));
          byId("team-sleutel").focus();
        }
      } else if (form.id === "wachtwoordform") {
        const naam = form.elements.naam.value.trim().replace(/\s+/g, " ");
        const wachtwoord = form.elements.wachtwoord.value;
        teamNaam = naam;
        if (!naam) return toonFout(TT.foutNaam, form.elements.naam);
        if (!wachtwoord) return toonFout(TT.foutLeegWachtwoord, form.elements.wachtwoord);
        toonFout("");
        setBusy(form, true, TT.bezigInloggen);
        try {
          const token = await ontsleutel(toegang, wachtwoord);
          try {
            await connect(token, { naam, via: "wachtwoord" });
          } catch (error) {
            throw error.status === 401 ? coded("foutToegangVerlopen") : error;
          }
          ingelogd();
        } catch (error) {
          renderTeamDialog(errorMessage(error));
          byId("team-wachtwoord").focus();
        }
      } else if (form.id === "instelform") {
        const wachtwoord = form.elements.wachtwoord.value;
        if (!wachtwoordSterkGenoeg(wachtwoord)) return toonFout(TT.foutZwak, form.elements.wachtwoord);
        toonFout("");
        setBusy(form, true, TT.bezigInstellen);
        try {
          await schrijfToegang(await versleutel(team.token, wachtwoord));
          dialogStatus = TT.wachtwoordKlaar;
          renderTeamDialog();
          byId("team-titel").focus();
        } catch (error) {
          renderTeamDialog(errorMessage(error));
        }
      }
    });

    teamDialog.addEventListener("close", () => teamKnop.focus());
  }

  /* ---------- Sterrenveld ---------- */

  function mulberry32(seed) {
    let a = seed;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Achter lopende tekst, de beelden, de kaart en de tabel staan geen sterren: die moeten leesbaar blijven. */
  const SKY_TEXT = "h1, .masthead__sub, .titleblock dt, .titleblock dd, .switchbar__hint, .axis span, .colophon p";
  const SKY_SURFACE = ".plot, .planwrap, .galaxy, .planetview, .galaxytools, .editorbalk, .tab, .crop, .linkbtn";

  function skyZones(pad) {
    const origin = document.body.getBoundingClientRect();
    const zones = [];
    const push = (rect, extra) => {
      if (rect.width <= 0 || rect.height <= 0) return;
      zones.push({
        left: rect.left - origin.left - extra,
        right: rect.right - origin.left + extra,
        top: rect.top - origin.top - extra,
        bottom: rect.bottom - origin.top + extra
      });
    };
    const range = document.createRange();
    for (const node of document.querySelectorAll(SKY_TEXT)) {
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) push(rect, pad);
    }
    for (const node of document.querySelectorAll(SKY_SURFACE)) push(node.getBoundingClientRect(), 2);
    return zones;
  }

  function inZone(zones, x, y) {
    return zones.some((z) => x >= z.left && x <= z.right && y >= z.top && y <= z.bottom);
  }

  function drawSky() {
    const canvas = byId("sky");
    const context = canvas.getContext("2d");
    if (!context) return;

    /* Het veld beslaat de hele pagina; de maat komt uit de CSS, hier alleen de resolutie. */
    const box = document.body.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(box.width);
    const height = Math.round(box.height);
    if (!width || !height) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);

    const random = mulberry32(7102026);
    const count = Math.round((width * height) / 5200);
    const tints = ["234,244,255", "234,244,255", "234,244,255", "150,205,255", "255,214,150"];
    const near = skyZones(8);
    const wide = skyZones(18);

    for (let i = 0; i < count; i++) {
      const x = random() * width;
      const y = random() * height;
      const size = 0.35 + Math.pow(random(), 3) * 1.25;
      const alpha = 0.25 + random() * 0.6;
      const tint = tints[Math.floor(random() * tints.length)];

      if (inZone(size > 1.2 ? wide : near, x, y)) continue;

      if (size > 1.2) {
        const glow = context.createRadialGradient(x, y, 0, x, y, size * 5);
        glow.addColorStop(0, "rgba(" + tint + ",0.35)");
        glow.addColorStop(1, "rgba(" + tint + ",0)");
        context.fillStyle = glow;
        context.beginPath();
        context.arc(x, y, size * 5, 0, Math.PI * 2);
        context.fill();
      }

      context.fillStyle = "rgba(" + tint + "," + alpha.toFixed(2) + ")";
      context.beginPath();
      context.arc(x, y, size, 0, Math.PI * 2);
      context.fill();
    }

    /* Een handvol sterren fonkelt; die staan altijd ruim buiten de tekst. */
    const lightRandom = mulberry32(1138);
    const lights = [];
    for (let i = 0; i < 16; i++) {
      const x = lightRandom() * width;
      const y = lightRandom() * height;
      const delay = lightRandom() * 6;
      if (inZone(wide, x, y)) continue;
      lights.push(
        el("span", { style: "left:" + x.toFixed(1) + "px;top:" + y.toFixed(1) + "px;--d:-" + delay.toFixed(2) + "s" })
      );
    }
    byId("sky-lights").replaceChildren(...lights);
  }

  function scheduleSky() {
    window.clearTimeout(skyTimer);
    skyTimer = window.setTimeout(drawSky, 120);
  }

  /* Opnieuw tekenen als de tekst verschuift: na het laden van het lettertype, bij een andere
     schermmaat en bij het wisselen van weergave. */
  function renderSky() {
    drawSky();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleSky);
    if ("ResizeObserver" in window) new ResizeObserver(scheduleSky).observe(document.body);
  }

  /* ---------- Start ---------- */

  /* De hash is de weergave, bij Voortgang eventueel gevolgd door een planeet: #voortgang/prototype. */
  function routeFromHash() {
    const delen = window.location.hash.slice(1).split("/");
    if (!data.weergaven.some((w) => w.id === delen[0])) return null;
    const planet = delen[0] === "voortgang" && onderdeelById.has(delen[1]) ? delen[1] : null;
    return { view: delen[0], planet, moon: planet && delen[2] ? delen[2] : null };
  }

  function applyRoute(route) {
    selectView(route.view, { updateHash: false });
    if (route.view !== "voortgang") return;
    if (route.planet && route.moon) showMoon(route.planet, route.moon, { updateHash: false, focus: false });
    else if (route.planet) showPlanet(route.planet, { updateHash: false, focus: false });
    else if (currentPlanet) showGalaxy({ updateHash: false, focus: false });
  }

  if (EDITOR) {
    buildEditorShell();
    restoreTeam();
  }
  renderMasthead();
  if (!EDITOR) buildEditorLink();
  renderTabs();
  renderActiesSectie();
  renderMap();
  renderPlan();
  renderPrikbord();
  renderGalaxy();
  bindDetail();
  bindDetailDocs();
  bindViewer();
  bindVoortgang();
  if (EDITOR) bindTeam();
  renderTeamState();
  renderSky();
  applyRoute(routeFromHash() || { view: data.weergaven[0].id, planet: null });
  refreshFromRepo();

  /* Alleen wisselen als de hash een weergave is; andere ankers, zoals #inhoud, laten de weergave met rust. */
  window.addEventListener("hashchange", () => {
    syncEditorLink();
    const route = routeFromHash();
    if (route) applyRoute(route);
  });
})();
