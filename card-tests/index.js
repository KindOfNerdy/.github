// Test bench for a card. In a test:
//   const { test, expect } = require("card-tests");
//   test("…", async ({ card }) => { await card.mount("my-card", { … }, { states, entities, devices }); … });
// Every test also fails on an error or a warning in the browser console.
const fs = require("fs");
const path = require("path");
const base = require("@playwright/test");

const expect = base.expect;

class Card {
  constructor(page) {
    this.page = page;
  }

  // `hass` holds plain data; an entity is its state or { state, attributes }.
  async mount(type, config, hass) {
    this.type = type;
    await this.page.evaluate(([t, c, h]) => bench.mount(t, c, h), [type, config, hass]);
    await this.expectClean();
  }

  // Playwright locator inside the card.
  get(selector, options) {
    return this.page.locator(this.type).locator(selector, options);
  }

  // New states, e.g. { "switch.power": "on", "number.size": { attributes: { max: 9 } }, "sensor.gone": null }.
  // Attributes stay as they are unless named; undefined removes one.
  async set(changes) {
    await this.page.evaluate((c) => bench.set(c), changes);
    await this.expectClean();
  }

  // No "undefined", "NaN" or unfilled {placeholder} on the card; checked after every change.
  async expectClean() {
    expect(await this.page.evaluate(() => bench.slips()), "text on the card").toEqual([]);
  }

  // Everything fits into a narrow column.
  async expectFits(width = 320) {
    await this.page.setViewportSize({ width, height: 1400 });
    expect(await this.page.evaluate(() => bench.outside()), `sticks out at ${width} px`).toEqual([]);
  }

  // What Home Assistant answers from now on: { error: "…" } for failing actions,
  // { ws: { type: result }, api: { path: result } } for what it reads.
  answer(next) {
    return this.page.evaluate((a) => void bench.answer(a), next);
  }

  // Actions sent since the last time: [{ service: "switch.turn_on", data }].
  calls() {
    return this.page.evaluate(() => bench.calls());
  }

  // Events for Home Assistant since the last time, e.g. hass-more-info.
  events() {
    return this.page.evaluate(() => bench.events());
  }

  // Nothing jumps: the element stays where it is through all the changes.
  async expectStill(selector, ...changes) {
    const before = await this.get(selector).boundingBox();
    expect(before, `${selector} is visible`).not.toBeNull();
    for (const change of changes) {
      await this.set(change);
      expect(await this.get(selector).boundingBox(), `${selector} after ${JSON.stringify(change)}`).toEqual(before);
    }
  }

  // Nothing is built anew: every element that matches is still the same one after the change.
  async expectKept(selector, change) {
    const lost = await this.page.evaluate(
      async ([s, c]) => {
        const before = bench.all(s);
        await bench.set(c);
        const gone = before.filter((el) => !el.isConnected).map((el) => el.outerHTML.slice(0, 120));
        return before.length ? gone : [`nothing matches ${s}`];
      },
      [selector, change]
    );
    expect(lost).toEqual([]);
  }

  // The card does not touch the page, e.g. when another device changes.
  async expectUntouched(change) {
    const seen = await this.page.evaluate(async (c) => {
      const stop = bench.watch();
      await bench.set(c);
      return stop();
    }, change);
    expect(seen).toEqual([]);
  }

  // No endless animation is left, except the named ones.
  async expectRest(...allowed) {
    const running = await this.page.evaluate(() => bench.endless());
    expect(running.filter((name) => !allowed.includes(name))).toEqual([]);
  }
}

// The card is CARD_FILE or else the only *.js in the folder.
function findCard() {
  const dir = process.env.CARD_DIR || process.cwd();
  if (process.env.CARD_FILE) return path.join(dir, process.env.CARD_FILE);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
  if (files.length !== 1) throw new Error(`Expected one *.js in ${dir}, found: ${files.join(", ") || "none"}`);
  return path.join(dir, files[0]);
}

const test = base.test.extend({
  card: async ({ page }, use) => {
    const file = findCard();
    const problems = [];
    page.on("pageerror", (e) => problems.push(String(e.stack || e)));
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
    await page.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }));
    await page.goto("http://card.test/");
    await page.addScriptTag({ path: path.join(__dirname, "page.js") });
    // Home Assistant loads cards as modules too
    await page.addScriptTag({ path: file, type: "module" });
    await use(new Card(page));
    expect(problems, "console").toEqual([]);
  },
});

module.exports = { test, expect, findCard };
