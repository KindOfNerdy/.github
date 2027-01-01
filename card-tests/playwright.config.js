// The card's own tests are in its folder tests/, those for every card in common/.
const path = require("path");
const { defineConfig } = require("@playwright/test");

const card = process.env.CARD_DIR || process.cwd();

// GitHub also runs WebKit, the engine of Safari and of the Home Assistant app on iPhones.
const browsers = (process.env.BROWSERS || "chromium").split(" ");

module.exports = defineConfig({
  projects: [
    { name: "common", testDir: `${__dirname}/common` },
    ...browsers.map((browserName) => ({
      name: browserName,
      testDir: `${card}/tests`,
      use: { browserName },
    })),
  ],
  // One folder per card, so that two cards can be tested at the same time
  outputDir: `${__dirname}/test-results/${path.basename(card)}`,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // A test that only passes the second time is a bug in the card or in the test.
  retries: 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    actionTimeout: 5000,
    viewport: { width: 500, height: 1400 },
  },
});
