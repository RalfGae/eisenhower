"use strict";
// Browser tests (B) run against the local server, never against the live app.
const { defineConfig, devices } = require("@playwright/test");
const fs = require("node:fs");

const PORT = 8123;
// In environments with a preinstalled Chromium (e.g. agent sandboxes) set PW_CHROMIUM_PATH.
const executablePath = process.env.PW_CHROMIUM_PATH && fs.existsSync(process.env.PW_CHROMIUM_PATH) ? process.env.PW_CHROMIUM_PATH : undefined;

module.exports = defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "list" : [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, serviceWorkers: "block", launchOptions: { executablePath } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } } },
    { name: "phone", use: { ...devices["Pixel 7"], launchOptions: { executablePath } } }
  ],
  webServer: { command: `node tools/serve.js ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: !process.env.CI }
});
