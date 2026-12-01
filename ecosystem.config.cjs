/**
 * PM2 processes for one shop: the website and the background worker.
 *
 *   SHOP=acme PORT=3001 pm2 start ecosystem.config.cjs     first start
 *   pm2 reload acme-web && pm2 restart acme-worker          after an update
 *   pm2 save                                                remember them across reboots
 *
 * SHOP names the processes (one server can host several shops, each in its own folder
 * with its own .env, database and port). Both processes read the folder's .env.
 * See docs/DEPLOYMENT.md.
 */
const shop = process.env.SHOP || "shop";
const port = process.env.PORT || "3000";

module.exports = {
  apps: [
    {
      name: `${shop}-web`,
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: `start -p ${port}`,
      env: { NODE_ENV: "production" },
      max_memory_restart: "1G",
      time: true,
    },
    {
      name: `${shop}-worker`,
      cwd: __dirname,
      script: "npm",
      args: "run worker",
      env: { NODE_ENV: "production" },
      max_memory_restart: "512M",
      time: true,
    },
  ],
};
