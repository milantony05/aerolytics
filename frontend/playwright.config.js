import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./e2e',use:{baseURL:'http://127.0.0.1:5173',trace:'retain-on-failure'},webServer:[
 {command:process.platform==='win32'?'..\\.venv\\Scripts\\python.exe -m uvicorn main:app --app-dir ../backend --host 127.0.0.1 --port 8000':'../.venv/bin/python -m uvicorn main:app --app-dir ../backend --host 127.0.0.1 --port 8000',url:'http://127.0.0.1:8000/api/health',reuseExistingServer:!process.env.CI},
 {command:'node node_modules/vite/bin/vite.js --host 127.0.0.1',url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI}
]});
