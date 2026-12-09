module.exports = {
  apps: [
    {
      name: "aeterna-api",
      script: "dist/server.js",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
      },
    },
    {
      name: "aeterna-worker",
      script: "dist/workers/index.js",
      instances: 1,
      autorestart: true,
      kill_timeout: 15000,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
