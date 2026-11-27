/**
 * The background worker: `npm run worker` (keep it running with PM2 or systemd).
 *
 * With REDIS_URL it is a BullMQ worker: it sends the emails and phone alerts the website
 * queues, and runs the scheduled jobs in ./tasks.ts. Without Redis it only runs the
 * scheduled jobs on timers (the website then sends its emails itself).
 */
import { Queue, Worker } from "bullmq";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import { EVENT_JOB, handleEvent, type ShopEvent } from "@/modules/notifications/events";
import { QUEUE_NAME, redisConnection, redisUrl } from "@/modules/notifications/queue";
import { TASKS, type Task } from "./tasks";

const log = (...args: unknown[]) => console.log(new Date().toISOString(), "[worker]", ...args);

async function runTask(task: Task): Promise<string> {
  const started = Date.now();
  try {
    const result = await task.run();
    log(`${task.name}: ${result} (${Date.now() - started} ms)`);
    return result;
  } catch (e) {
    console.error(new Date().toISOString(), `[worker] ${task.name} failed:`, e);
    throw e;
  }
}

async function withRedis() {
  const connection = redisConnection(true);
  const queue = new Queue(QUEUE_NAME, { connection });
  const tz = (await getSettings()).timezone || "Asia/Kolkata";

  // Register (or update) each schedule, and drop ones that no longer exist.
  for (const t of TASKS) {
    await queue.upsertJobScheduler(t.name, t.cron ? { pattern: t.cron, tz } : { every: t.every }, { name: t.name, opts: { removeOnComplete: 50, removeOnFail: 100 } });
  }
  const names = new Set(TASKS.map((t) => t.name));
  for (const s of await queue.getJobSchedulers()) if (s.key && !names.has(s.key)) await queue.removeJobScheduler(s.key);

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      if (job.name === EVENT_JOB) {
        await handleEvent(job.data as ShopEvent);
        return "done";
      }
      const task = TASKS.find((t) => t.name === job.name);
      if (!task) throw new Error(`Unknown job “${job.name}”`);
      return runTask(task);
    },
    { connection, concurrency: 4 },
  );
  worker.on("failed", (job, err) => console.error(new Date().toISOString(), `[worker] job ${job?.name} failed:`, err.message));
  worker.on("error", (err) => console.error(new Date().toISOString(), "[worker]", err.message));

  log(`connected to Redis; schedules: ${TASKS.map((t) => (t.cron ? `${t.name} (${t.cron} ${tz})` : `${t.name} (every ${t.every / 60_000} min)`)).join(", ")}`);
  return async () => {
    await worker.close();
    await queue.close();
    connection.disconnect();
  };
}

function withTimers() {
  log("REDIS_URL is not set: running the schedules on timers. Emails and alerts are sent by the website itself.");
  const busy = new Set<string>();
  const tick = (t: Task) => {
    if (busy.has(t.name)) return; // the previous run is still going
    busy.add(t.name);
    runTask(t)
      .catch(() => {})
      .finally(() => busy.delete(t.name));
  };
  const timers = TASKS.map((t) => {
    tick(t);
    return setInterval(() => tick(t), t.every);
  });
  log(`schedules: ${TASKS.map((t) => `${t.name} (every ${t.every / 60_000} min)`).join(", ")}`);
  return async () => timers.forEach(clearInterval);
}

async function main() {
  if (process.argv.includes("--once")) {
    // `npm run worker -- --once`: run every scheduled job once and exit (for a system cron, or a quick check).
    for (const t of TASKS) await runTask(t).catch(() => {});
    await db.$disconnect();
    return;
  }

  const stop = redisUrl() ? await withRedis() : withTimers();
  let stopping = false;
  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    log(`${signal}: finishing current jobs…`);
    await stop();
    await db.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((e) => {
  console.error("[worker] could not start:", e);
  process.exit(1);
});
