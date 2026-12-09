/**
 * npm run core:setup
 *
 * Creates or updates the database tables (users, passwords, sessions, 2FA,
 * roles). Safe to run any number of times; run it after pulling changes that
 * touch the database. Docker: `docker compose run --rm setup`
 */
import { migrate, run } from "./lib";

run(async () => {
  // Create what's missing, or say that nothing was needed
  if (!(await migrate())) console.log("Database: up to date.");
});
