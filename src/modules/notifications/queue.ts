import "server-only";
import { Queue, type JobsOptions } from "bullmq";
import IORedis from "ioredis";

/**
 * The background-job queue (BullMQ on Redis, REDIS_URL in .env). The website adds jobs;
 * the worker process (npm run worker) runs them. Without REDIS_URL there is no queue:
 * the website sends emails itself after the response, and the worker runs schedules on timers.
 */

export const QUEUE_NAME = "branzia";

export const redisUrl = () => process.env.REDIS_URL?.trim() || null;

/** A Redis connection for BullMQ. The worker needs maxRetriesPerRequest: null. */
export function redisConnection(forWorker = false): IORedis {
  const conn = new IORedis(redisUrl()!, forWorker ? { maxRetriesPerRequest: null } : { maxRetriesPerRequest: 1, connectTimeout: 3000 });
  conn.on("error", (e) => console.warn("[queue] redis:", e.message));
  return conn;
}

const g = globalThis as unknown as { bzQueue?: Queue | null };

function queue(): Queue | null {
  if (!redisUrl()) return null;
  g.bzQueue ??= new Queue(QUEUE_NAME, { connection: redisConnection() });
  return g.bzQueue;
}

const DEFAULTS: JobsOptions = { attempts: 3, backoff: { type: "exponential", delay: 30_000 }, removeOnComplete: 500, removeOnFail: 1000 };

/** Add a job. False when there is no queue or Redis can't be reached (the caller then does the work itself). */
export async function enqueue(name: string, data: unknown, opts?: JobsOptions): Promise<boolean> {
  const q = queue();
  if (!q) return false;
  try {
    await Promise.race([q.add(name, data, { ...DEFAULTS, ...opts }), new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), 4000))]);
    return true;
  } catch (e) {
    console.warn(`[queue] could not queue “${name}”, running it now instead:`, (e as Error).message);
    return false;
  }
}
