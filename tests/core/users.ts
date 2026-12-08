/** Test-only accounts. They exist only in the throwaway test database. */
export const TEST_USERS = {
  admin: { name: "gate-admin", role: "admin", password: "test-admin-password-0001" },
  member: { name: "gate-member", role: "member", password: "test-member-password-0002" },
} as const;
