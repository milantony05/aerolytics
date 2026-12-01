import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:5174",
    trace: "retain-on-failure",
    ...(process.env.AEROLYTICS_BROWSER
      ? { launchOptions: { executablePath: process.env.AEROLYTICS_BROWSER } }
      : {}),
  },
  webServer: [
    {
      command:
        process.platform === "win32"
          ? "..\\.venv\\Scripts\\python.exe -m uvicorn main:app --app-dir ../backend --host 127.0.0.1 --port 8180"
          : "../.venv/bin/python -m uvicorn main:app --app-dir ../backend --host 127.0.0.1 --port 8180",
      url: "http://127.0.0.1:8180/api/health",
      reuseExistingServer: false,
      env: { AEROLYTICS_API_PORT: "8180" },
    },
    {
      command:
        "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5174",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
      env: { AEROLYTICS_API_PORT: "8180" },
    },
  ],
});
