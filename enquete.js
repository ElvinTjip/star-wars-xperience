"use strict";

(function () {
  const { vragen, rijen, stand } = window.ENQUETE;
  const byId = (id) => document.getElementById(id);
  const el = (tag, attrs, ...kinderen) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "text") node.textContent = v;
      else if (k === "onclick") node.addEventListener("click", v);
      else node.setAttribute(k, v);
    }
    node.append(...kinderen.filter(Boolean));
    return node;
  };

  /* Kolom zoeken op een stuk van de vraag */
  const kolom = (deel) => vragen.findIndex((q) => q.v.includes(deel));
  const K = {
    leeftijd: kolom("je leeftijd"),
    geslacht: kolom("je geslacht"),
    fan: kolom("Star Wars-fan?"),
    willenFan: kolom("dagje uit voor plannen"),
    willenNietFan: kolom("ook al ben je geen"),
    prijs: kolom("maximaal betalen voor een halve dag"),
    uitje: kolom("Wat voor uitje"),
    duur: kolom("Hoe lang zou je er willen blijven"),
    missie: kolom("vijf missies"),
    activiteit: kolom("activiteiten lijken"),
    extra: kolom("maximaal extra betalen")
  };

  const LEEFTIJDEN = [
    { id: "jong", label: "16 of jonger", tot: 16, past: /16/ },
    { id: "17", label: "17 t/m 25", tot: 25, past: /^17/ },
    { id: "26", label: "26 t/m 40", tot: 40, past: /^26/ },
    { id: "41", label: "41 t/m 60", tot: 60, past: /^41/ },
    { id: "60", label: "Ouder dan 60", tot: 200, past: /^Ouder/ }
  ];
  const GROEPEN = [
    { id: "geslacht", label: "Geslacht", opties: [{ id: "Man", label: "Man" }, { id: "Vrouw", label: "Vrouw" }] },
    { id: "leeftijd", label: "Leeftijd", opties: LEEFTIJDEN },
    { id: "fan", label: "Star Wars", opties: [{ id: "fan", label: "Fan (3 t/m 5)" }, { id: "niet", label: "Niet-fan (1 of 2)" }] },
    {
      id: "onderwerp",
      label: "Onderwerp",
      opties: [
        { id: "laser", label: "Lasergame" },
        { id: "karten", label: "Karten" },
        { id: "klimmen", label: "Klimmen met Yoda" },
        { id: "escape", label: "Escape room" },
        { id: "horror", label: "Horrorhuis" },
        { id: "force", label: "Force en Jedi/Sith" },
        { id: "missies", label: "Favoriete onderdelen" },
        { id: "prijs", label: "Prijs en tickets" },
        { id: "tatooine", label: "Tatooine" },
        { id: "app", label: "App" }
      ]
    }
  ];
  /* Hoe een onderdeel heet in de twee keuzevragen */
  const ONDERDEEL = {
    laser: { naam: "lasergame", missie: /Missie 1/, activiteit: /Lasergamen/, leuk: "Lasergamen: lijkt" },
    karten: { naam: "karten", missie: /Missie 2/, activiteit: /^Karten/, leuk: "Karten: lijkt" },
    klimmen: { naam: "klimmen", missie: /Missie 3/, activiteit: /^Klimmen/, leuk: "Klimmen: lijkt" },
    escape: { naam: "de escape room", missie: /Missie 4/, activiteit: /escape/i, leuk: "Escape room: lijkt" },
    horror: { naam: "het horrorhuis", missie: /Missie 5/, activiteit: /horror/i, leuk: "Horrorhuis: lijkt" }
  };

  const leeg = () => ({ geslacht: null, leeftijd: null, fan: null, onderwerp: null });
  let keuze = leeg();

  const isFan = (r) => parseInt(r[K.fan], 10) >= 3;
  function past(r) {
    if (keuze.geslacht && r[K.geslacht] !== keuze.geslacht) return false;
    if (keuze.leeftijd && !LEEFTIJDEN.find((l) => l.id === keuze.leeftijd).past.test(r[K.leeftijd] || "")) return false;
    if (keuze.fan && isFan(r) !== (keuze.fan === "fan")) return false;
    return true;
  }

  /* ---------- Zoeken in gewone taal ---------- */
  const WOORDEN = [
    [/^(jongens?|mannen|man|heren)$/, "geslacht", "Man"],
    [/^(meisjes?|vrouwen|vrouw|dames)$/, "geslacht", "Vrouw"],
    [/^nietfans?$/, "fan", "niet"],
    [/^fans?$/, "fan", "fan"],
    [/^laser/, "onderwerp", "laser"],
    [/^(kart|race|podrac)/, "onderwerp", "karten"],
    [/^(klim|yoda|dagobah)/, "onderwerp", "klimmen"],
    [/^(escape|jabba)/, "onderwerp", "escape"],
    [/^(horror|eng)/, "onderwerp", "horror"],
    [/^(force|jedi|sith|lightsaber)/, "onderwerp", "force"],
    [/^(missies?|favoriet|leukste|onderde)/, "onderwerp", "missies"],
    [/^(prijs|prijzen|betalen|kosten|kost|geld|tickets?|duur)/, "onderwerp", "prijs"],
    [/^(tatooine|plein|winkel|eten|restaurant)/, "onderwerp", "tatooine"],
    [/^app$/, "onderwerp", "app"]
  ];
  const STOPWOORDEN = new Set("wat vinden vindt willen wil van het de een die en of in op over hoe jaar oud zijn is er ze met voor aan game room huis star wars".split(" "));

  function lees(tekst) {
    const nieuw = leeg();
    const onbekend = [];
    const woorden = tekst.toLowerCase()
      .replace(/(niet|geen)[\s-]+(star[\s-]wars[\s-]*)?fans?/g, "nietfans")
      .split(/[^a-z0-9é]+/)
      .filter(Boolean);
    for (const woord of woorden) {
      if (/^\d+$/.test(woord)) {
        nieuw.leeftijd = LEEFTIJDEN.find((l) => Number(woord) <= l.tot)?.id || "60";
        continue;
      }
      const hit = WOORDEN.find(([patroon]) => patroon.test(woord));
      if (hit) nieuw[hit[1]] = hit[2];
      else if (!STOPWOORDEN.has(woord)) onbekend.push(woord);
    }
    return { nieuw, onbekend };
  }

  /* ---------- Tellen ---------- */
  const waarden = (rij, i) => (rij[i] == null ? [] : [].concat(rij[i]));
  function tel(groep, i) {
    const beantwoord = groep.filter((r) => r[i] != null);
    const teller = new Map();
    /* Alle mogelijke antwoorden, ook die in deze groep niemand koos */
    for (const r of rijen) for (const w of waarden(r, i)) teller.set(w, 0);
    for (const r of beantwoord) for (const w of waarden(r, i)) teller.set(w, teller.get(w) + 1);
    return { totaal: beantwoord.length, teller };
  }
  const procent = (n, totaal) => (totaal ? Math.round((n / totaal) * 100) : 0);
  function meest(groep, i) {
    const { totaal, teller } = tel(groep, i);
    if (!totaal) return null;
    const [antwoord, n] = [...teller].sort((a, b) => b[1] - a[1])[0];
    return { antwoord, n, totaal };
  }
  function aandeel(groep, i, test) {
    const beantwoord = groep.filter((r) => r[i] != null);
    const n = beantwoord.filter((r) => waarden(r, i).some(test)).length;
    return { n, totaal: beantwoord.length };
  }

  const tegel = (titel, waarde, onder) =>
    el("div", { class: "eq-tegel" }, el("dt", { text: titel }), el("dd", {}, document.createTextNode(waarde), el("small", { text: onder })));
  const deelTegel = (titel, { n, totaal }) => (totaal ? tegel(titel, procent(n, totaal) + "%", n + " van " + totaal + (totaal < 5 ? " · heel weinig reacties" : "")) : null);
  const meestTegel = (titel, m) => (m ? tegel(titel, m.antwoord, m.n + " van " + m.totaal + (m.totaal < 5 ? " · heel weinig reacties" : "")) : null);

  function tegels(groep) {
    const deel = ONDERDEEL[keuze.onderwerp];
    if (deel) {
      return [
        deelTegel("Vindt " + deel.naam + " leuk (fans)", aandeel(groep, kolom(deel.leuk), (w) => w === "Ja")),
        deelTegel("Koos het bij eerste missies (fans)", aandeel(groep, K.missie, (w) => deel.missie.test(w))),
        deelTegel("Koos het als leukste activiteit (niet-fans)", aandeel(groep, K.activiteit, (w) => deel.activiteit.test(w)))
      ];
    }
    const willen = groep.map((r) => r[K.willenFan] || r[K.willenNietFan]).filter(Boolean);
    return [
      deelTegel("Wil zeker komen", { n: willen.filter((w) => w === "Zeker").length, totaal: willen.length }),
      meestTegel("Meest gekozen maximumprijs (halve dag)", meest(groep, K.prijs)),
      meestTegel("Soort uitje", meest(groep, K.uitje)),
      meestTegel("Hoe lang", meest(groep, K.duur)),
      deelTegel("Wil bijbetalen voor nog een keer", aandeel(groep, K.extra, (w) => w !== "Niets"))
    ];
  }

  function kaart(groep, vraag, i) {
    const { totaal, teller } = tel(groep, i);
    if (!totaal) return null;
    const cijfer = [...teller.keys()].every((w) => /^[1-5]/.test(w) && !/uur/.test(w));
    let rijtjes = [...teller];
    let gemiddelde = "";
    if (cijfer) {
      /* Cijfervragen: altijd 1 t/m 5, met een gemiddelde */
      const tellen = [1, 2, 3, 4, 5].map((c) => [String(c), rijtjes.filter(([w]) => parseInt(w, 10) === c).reduce((s, [, n]) => s + n, 0)]);
      gemiddelde = " · gemiddeld " + (tellen.reduce((s, [c, n]) => s + c * n, 0) / totaal).toFixed(1).replace(".", ",") + " van 5";
      rijtjes = tellen;
    } else {
      rijtjes.sort((a, b) => b[1] - a[1]);
    }
    const hoogste = Math.max(...rijtjes.map(([, n]) => n));
    return el(
      "article",
      { class: "eq-kaart" },
      el("h3", { text: vraag.v }),
      el("p", { class: "eq-aantal", text: totaal + " van " + groep.length + " beantwoordden dit" + gemiddelde + (vraag.meer ? " · meer antwoorden mogelijk" : "") }),
      ...rijtjes.map(([antwoord, n]) =>
        el(
          "div",
          { class: "eq-rij" + (n && n === hoogste ? " eq-rij--top" : "") },
          el("div", { class: "eq-rij__tekst" }, el("span", { text: antwoord }), el("span", { text: procent(n, totaal) + "% (" + n + ")" })),
          el("div", { class: "eq-balk" }, el("span", { style: "width:" + procent(n, totaal) + "%" }))
        )
      )
    );
  }

  function omschrijving() {
    const delen = [
      keuze.geslacht === "Man" ? "mannen" : keuze.geslacht === "Vrouw" ? "vrouwen" : "iedereen",
      keuze.leeftijd ? LEEFTIJDEN.find((l) => l.id === keuze.leeftijd).label.toLowerCase() : "",
      keuze.fan === "fan" ? "fan" : keuze.fan === "niet" ? "geen fan" : ""
    ];
    return delen.filter(Boolean).join(", ");
  }

  function teken() {
    const groep = rijen.filter(past);
    const onderwerp = GROEPEN[3].opties.find((o) => o.id === keuze.onderwerp);
    byId("eq-kern-titel").textContent = "Dit zegt: " + omschrijving() + (onderwerp ? " over " + onderwerp.label.toLowerCase() : "") + " (" + groep.length + " van " + rijen.length + ")";
    const letOp = byId("eq-let-op");
    letOp.hidden = groep.length >= 10;
    letOp.textContent = groep.length
      ? "Let op: dit is een kleine groep. Trek hier geen harde conclusies uit."
      : "Niemand in deze groep heeft de enquête ingevuld. Haal een filter weg.";
    byId("eq-tegels").replaceChildren(...tegels(groep).filter(Boolean));

    const deel = ONDERDEEL[keuze.onderwerp];
    const kaarten = vragen
      .map((vraag, i) => {
        if (!keuze.onderwerp) return kaart(groep, vraag, i);
        const hoort = vraag.onderwerp === keuze.onderwerp || (deel && (i === K.missie || i === K.activiteit));
        return hoort ? kaart(groep, vraag, i) : null;
      })
      .filter(Boolean);
    byId("eq-kaarten").replaceChildren(...kaarten);

    for (const knop of byId("eq-filters").querySelectorAll("button")) {
      knop.setAttribute("aria-pressed", String((keuze[knop.dataset.groep] || "") === knop.dataset.optie));
    }
  }

  function bouw() {
    byId("eq-stand").textContent = rijen.length + " reacties, stand " + stand + ". Zoek in gewone woorden of klik de filters aan.";
    for (const groep of GROEPEN) {
      const opties = [{ id: "", label: "Alles" }, ...groep.opties];
      byId("eq-filters").append(
        el(
          "fieldset",
          { class: "eq-groep" },
          el("legend", { text: groep.label }),
          ...opties.map((o) =>
            el("button", {
              type: "button",
              class: "tab",
              "data-groep": groep.id,
              "data-optie": o.id,
              text: o.label,
              onclick: () => {
                keuze[groep.id] = o.id || null;
                byId("eq-vraag").value = "";
                byId("eq-melding").textContent = "";
                teken();
              }
            })
          )
        )
      );
    }

    const zoek = () => {
      const { nieuw, onbekend } = lees(byId("eq-vraag").value);
      keuze = nieuw;
      byId("eq-melding").textContent = onbekend.length ? "Niet herkend: " + onbekend.join(", ") : "";
      teken();
    };
    byId("eq-vraag").addEventListener("input", zoek);
    byId("eq-zoek").addEventListener("submit", (e) => e.preventDefault());
    for (const voorbeeld of ["jongens 26 lasergame", "vrouwen geen fan", "fans prijs", "17 jaar escape room", "niet-fans favoriete onderdelen"]) {
      byId("eq-voorbeelden").append(
        el("li", {}, el("button", {
          type: "button",
          class: "tab",
          text: voorbeeld,
          onclick: () => {
            byId("eq-vraag").value = voorbeeld;
            zoek();
          }
        }))
      );
    }
    teken();
  }

  bouw();
})();
