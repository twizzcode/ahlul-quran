module.exports = {
  apps: [
    {
      name: "masjid",
      script: "server.js",
      cwd: ".next/standalone",
      exec_mode: "fork",
      instances: 1,
      env: {
        NODE_ENV: "production",
        HOSTNAME: "0.0.0.0",
        PORT: 3001,
      },
    },
  ],
};
