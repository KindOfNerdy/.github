// Runs in the browser: stand-ins for the few parts of Home Assistant a card uses.
(() => {
  const stub = (name, html) =>
    customElements.define(
      name,
      class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" }).innerHTML = html;
        }
      }
    );
  stub("ha-card", "<style>:host { display: block; border: 1px solid; }</style><slot></slot>");
  stub(
    "ha-icon",
    "<style>:host { display: inline-flex; } i { width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }</style><i></i>"
  );

  // Some cards draw a little later than they get their data. Kept here, because page.clock replaces the original.
  const frame = window.requestAnimationFrame.bind(window);
  const drawn = () => new Promise((done) => frame(() => frame(() => done())));

  let card;
  let hass;
  const calls = [];
  const events = [];
  let answer = {};
  for (const type of ["hass-more-info", "hass-action", "hass-notification", "location-changed"])
    window.addEventListener(type, (e) => events.push({ type, detail: e.detail ?? null }));

  const entity = (id, value, old) => {
    const next = value !== null && typeof value === "object" ? value : { state: value };
    // An attribute set to undefined is gone, as when the entity becomes unavailable.
    const attributes = Object.entries({ ...old?.attributes, ...next.attributes }).filter(([, v]) => v !== undefined);
    return {
      entity_id: id,
      last_changed: old?.last_changed ?? "2026-01-01T08:00:00+00:00",
      last_updated: old?.last_updated ?? "2026-01-01T08:00:00+00:00",
      ...next,
      state: String(next.state ?? old?.state),
      attributes: Object.fromEntries(attributes),
    };
  };

  window.bench = {
    // Same order as in Home Assistant: config, hass, then into the page.
    async mount(type, config, data) {
      await Promise.race([
        customElements.whenDefined(type),
        new Promise((_, fail) => setTimeout(() => fail(new Error(`the file does not define ${type}`)), 5000)),
      ]);
      const { states = {}, ...rest } = data;
      hass = {
        language: "en",
        locale: { language: "en", number_format: "language", time_format: "24" },
        config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
        entities: {},
        devices: {},
        services: {},
        user: { name: "Test", is_admin: true },
        localize: () => "",
        loadBackendTranslation: async () => () => "",
        formatEntityState: (st, state = st.state) => state,
        callWS: async (msg) => {
          if (answer.ws && msg.type in answer.ws) return answer.ws[msg.type];
          throw new Error(`no answer for ${msg.type}`);
        },
        callApi: async (method, path) => {
          if (answer.api && path in answer.api) return answer.api[path];
          throw new Error(`no answer for ${path}`);
        },
        callService: async (domain, service, data) => {
          calls.push({ service: `${domain}.${service}`, data });
          if (answer.error) throw new Error(answer.error);
        },
        ...rest,
        states: Object.fromEntries(Object.entries(states).map(([id, value]) => [id, entity(id, value)])),
      };
      card?.remove();
      card = document.createElement(type);
      card.setConfig({ type: `custom:${type}`, ...config });
      card.hass = hass;
      document.body.append(card);
      await drawn();
    },
    // Like an update from Home Assistant: a new hass, and only what changed is a new object.
    async set(changes) {
      const states = { ...hass.states };
      for (const [id, value] of Object.entries(changes)) {
        if (value === null) delete states[id];
        else states[id] = entity(id, value, states[id]);
      }
      hass = { ...hass, states };
      card.hass = hass;
      await drawn();
    },
    answer: (next) => (answer = next),
    calls: () => calls.splice(0),
    events: () => events.splice(0),
    all: (selector) => [...card.shadowRoot.querySelectorAll(selector)],
    // Names of the animations that run without end.
    endless: () =>
      card.shadowRoot
        .getAnimations()
        .filter((a) => a.playState === "running" && a.effect.getTiming().iterations === Infinity)
        .map((a) => a.animationName),
    // Leftovers of the code in what the card shows or reads out.
    slips() {
      const bad = /\b(undefined|NaN|null)\b|\[object |\{\w+\}/;
      const texts = [...card.shadowRoot.querySelectorAll("*")].filter((el) => el.localName !== "style").flatMap((el) => [
        ...[...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.nodeValue.trim()),
        ...["title", "aria-label", "placeholder", "icon"].map((name) => el.getAttribute(name) ?? ""),
      ]);
      return texts.filter((text) => bad.test(text));
    },
    // Visible elements that stick out of the card sideways; what scrolls or is clipped may be wider.
    outside() {
      const box = card.getBoundingClientRect();
      const held = (el) => {
        for (let up = el.parentElement; up; up = up.parentElement) if (getComputedStyle(up).overflowX !== "visible") return true;
        return false;
      };
      return [...card.shadowRoot.querySelectorAll("*")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width && r.height && (r.right > box.right + 1 || r.left < box.left - 1) && !held(el);
        })
        .map((el) => el.outerHTML.slice(0, 120));
    },
    watch() {
      const seen = [];
      const log = (list) => seen.push(...list.map((m) => `${m.type} ${m.target.nodeName.toLowerCase()} ${m.attributeName || ""}`.trim()));
      const observer = new MutationObserver(log);
      observer.observe(card.shadowRoot, { subtree: true, childList: true, attributes: true, characterData: true });
      return () => {
        log(observer.takeRecords());
        observer.disconnect();
        return seen;
      };
    },
  };
})();
