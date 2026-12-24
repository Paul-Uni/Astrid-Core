import "server-only";

/**
 * Login rate limit, in memory (one server process, one user).
 *
 * Two buckets: per client IP, so one attacker is slowed down fast, and a
 * global one, so many IPs together can't brute-force the single account.
 * Only failures count; a successful login clears the IP's bucket.
 */
const WINDOW_MS = 15 * 60 * 1000;
const PER_IP = 5;
const GLOBAL = 30;

const failures = new Map<string, number[]>();

function recent(key: string, now: number) {
  const list = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  failures.set(key, list);
  return list;
}

/** Seconds to wait before the next attempt, or 0 if allowed. */
export function retryAfter(ip: string, now = Date.now()) {
  const waits = [
    [recent(`ip:${ip}`, now), PER_IP],
    [recent("global", now), GLOBAL],
  ] as const;
  let wait = 0;
  for (const [list, max] of waits) {
    if (list.length >= max) wait = Math.max(wait, WINDOW_MS - (now - list[0]!));
  }
  return Math.ceil(wait / 1000);
}

export function recordFailure(ip: string, now = Date.now()) {
  recent(`ip:${ip}`, now).push(now);
  recent("global", now).push(now);
}

export function clearFailures(ip: string) {
  failures.delete(`ip:${ip}`);
}

/**
 * One try at something that needs a code from someone already signed in
 * (stepUp.ts): 5 wrong ones in 15 minutes, per key, apart from the login's
 * counters. Counts as failed until `succeeded()` is called. `wait` = seconds,
 * 0 if allowed.
 */
export function attempt(key: string, now = Date.now()) {
  const list = recent(key, now);
  if (list.length >= PER_IP) return { wait: Math.ceil((WINDOW_MS - (now - list[0]!)) / 1000), succeeded: () => {} };
  list.push(now);
  return { wait: 0, succeeded: () => void failures.delete(key) };
}
