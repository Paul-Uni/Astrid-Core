/**
 * What the website knows about each connected app (`app: true` in
 * src/core/modules.ts), by its page address:
 *
 * - `secret`: the .env variable with the secret this app shares with the
 *   website. Every app has its own, so one app can't speak for another.
 * - `storesUsers`: does the app store data per user? Then deleting an account
 *   first asks the app to delete that data:
 *
 *     DELETE http://caddy:8081/app-data/<app>/<user id>?name=<user name>
 *
 *   Port 8081 is Caddy's internal door (Caddyfile), which passes it on.
 *
 * An app that's missing here stops the deletion, so its data can't be
 * forgotten. The requests and their answers: docs/CONNECT-AN-APP.md.
 */
export const APPS: Record<string, { secret: string; storesUsers: boolean }> = {
  "/core/tracker": { secret: "CORE_APP_SECRET", storesUsers: true },
};

/** Caddy's internal door, seen from inside Docker. The tests put a stand-in here. */
export const APPS_URL = process.env.CORE_APPS_URL || "http://caddy:8081";
