# Card tests

Shared browser tests for my Home Assistant cards. A card is a single `*.js` in its folder and brings its own cases in `tests/*.spec.js`, everything else is here: a page with stand-ins for `ha-card` and `ha-icon`, a made-up `hass`, and a few checks. No Home Assistant needed.

```sh
card-tests/run.sh ../my-card
```

This runs Chromium. On GitHub the same tests also run in WebKit, the engine of Safari and of the Home Assistant app on iPhones; locally `BROWSERS="chromium webkit"` does the same.

```js
const { test, expect } = require("card-tests");

const hass = {
  states: { "switch.fan": "off", "sensor.speed": { state: 3, attributes: { unit_of_measurement: "rpm" } } },
  entities: { "switch.fan": { platform: "demo", device_id: "fan" } },
  devices: { fan: { name: "Fan" } },
};

test("power button switches the fan on", async ({ card }) => {
  await card.mount("my-card", { mode: "full" }, hass);
  await card.get("[data-act='power']").click();
  expect(await card.calls()).toEqual([{ service: "switch.turn_on", data: { entity_id: "switch.fan" } }]);
  await card.set({ "switch.fan": "on" });
  await card.expectRest();
});
```

| Check | Fails when |
|---|---|
| `expectStill(selector, ...changes)` | the element moves while the states change |
| `expectRest(...allowed)` | an endless animation, e.g. a spinner, is still running |
| `expectKept(selector, change)` | elements are built anew instead of updated |
| `expectUntouched(change)` | the card redraws although the change is not about it |
| `expectFits(width)` | something sticks out of the card sideways, by default at 320 px |
| always | there is an error or a warning in the browser console, or `undefined`, `NaN` or an unfilled `{placeholder}` on the card |

Every card also gets the tests in `common/`: each language has all the texts of `TEXT.en` with the same placeholders, and the code asks for no text that does not exist.

`card.answer({ error: "…" })` lets actions fail, `{ ws: { type: result } }` and `{ api: { path: result } }` answer `callWS` and `callApi`, `card.events()` lists events such as `hass-more-info`. `page.clock` from Playwright skips waiting times.

In the repository of the card, `.github/workflows/tests.yml`:

```yaml
name: Tests

on:
  push:
    branches: [main]
  pull_request:

jobs:
  tests:
    uses: KindOfNerdy/.github/.github/workflows/card-tests.yml@main
```

If the card is somewhere else in the repository, e.g. inside an integration, name it: `with: { card-file: custom_components/demo/frontend/demo-card.js }` in the workflow, `CARD_FILE=…` in front of `run.sh`. The tests stay in `tests/`.
