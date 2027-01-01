// The texts of a card: const TEXT = { en: { key: "…" }, de: { … } }, read with _t("key") or uiText("key").
const fs = require("fs");
const { test, expect, findCard } = require("..");

const placeholders = (text) => (String(text).match(/\{\w+\}/g) || []).sort();

test("every language has every text", async ({ page }) => {
  const code = fs.readFileSync(findCard(), "utf8");
  await page.addScriptTag({ content: `${code}\nwindow.TEXT = TEXT;`, type: "module" });
  const { en, ...others } = await (await page.waitForFunction(() => window.TEXT, null, { timeout: 5000 })).jsonValue();
  const keys = Object.keys(en).sort();
  for (const [language, texts] of Object.entries(others)) {
    expect(Object.keys(texts).sort(), language).toEqual(keys);
    for (const key of keys) expect(placeholders(texts[key]), `${language}: ${key}`).toEqual(placeholders(en[key]));
  }
  const asked = [...code.matchAll(/\b(?:_t|uiText)\("(\w+)"/g)].map((m) => m[1]);
  expect(asked.filter((key) => !(key in en))).toEqual([]);
});
