// pm2 config for the backend only. The frontend is static (frontend/dist, served by nginx).
//   pm2 start ecosystem.config.cjs     first time
//   pm2 reload ecosystem.config.cjs    after a deploy
// Secrets stay in backend/.env (read by dotenv), never here.
const path = require("path");

module.exports = {
  apps: [
    {
      name: "weldingwala-backend",
      cwd: path.join(__dirname, "backend"), // uploads/ is saved relative to this folder
      script: "index.js",
      // One instance only: the biometric sync timer and the startup order renumbering must not run twice
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "500M",
      time: true, // timestamps in pm2 logs
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
