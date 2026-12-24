/**
 * Which container deletes a user's data in each connected app
 * (`app: true` in src/core/modules.ts). Used by `npm run core:delete`:
 *
 *   DELETE http://<address>/internal/users/<user id>?name=<user name>
 *
 * `null` = the app stores nothing per user. An app that's missing here stops
 * core:delete, so its data can't be forgotten. The request and its answers:
 * docs/CONNECT-AN-APP.md, "Deleting a user".
 */
export const APP_DATA: Record<string, string | null> = {
  "/core/tracker": "tracker-api:8080",
};
