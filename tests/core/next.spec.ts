import { expect, test } from "@playwright/test";
import { loginPath, safeNext } from "../../src/core/login/next";

/** Where the login may send you (src/core/login/next.ts). No browser needed. */

test("normal /core addresses are kept as they are", () => {
  for (const ok of [
    "/core/tracker",
    "/core/security?page=2",
    "/core/tracker/app/connect?code=AbC-12_3&state=x%20y",
    "/core/tracker/apilike", // only a folder called exactly "api" is closed
    "/core/gatekeeper",
  ])
    expect(safeNext(ok), ok).toBe(ok);
});

test("anything else goes to /core", () => {
  for (const bad of [
    undefined, null, "", ["/core/tracker"], "/", "/core", "/login", "/corex/a", "core/tracker",
    // other sites
    "https://evil.example/core/", "//evil.example/core/", "/\\evil.example", "\\\\evil.example", "javascript:alert(1)",
    "/core/\\evil.example", "/core//evil.example", "/core/a?u=https://evil.example",
    // paths that change once someone reads them
    "/core/../login", "/core/./tracker", "/core/%2e%2e/login", "/core/..%2flogin", "/core/%2f%2fevil.example",
    "/core/%5cevil.example", "/core/%252e%252e/login", "/core/a#b", "/core/a b", "/core/a\nb", "/core/\tb", "/core/%0ab", "/core/%",
    // not for people
    "/core/gate/tracker", "/core/gate", "/core/GATE/tracker", "/core/%67ate/tracker", "/core/x/../gate/tracker",
    "/core/tracker/api/items", "/core/tracker/api", "/core/tracker/%61pi/items",
    "/core/" + "a".repeat(3000),
  ])
    expect(safeNext(bad), String(bad)).toBe("/core");
});

test("the /login address carries the target, encoded", () => {
  expect(loginPath("/core/tracker/app/connect?code=a&b=c")).toBe("/login?next=%2Fcore%2Ftracker%2Fapp%2Fconnect%3Fcode%3Da%26b%3Dc");
  for (const plain of [null, "/core", "//evil.example"]) expect(loginPath(plain)).toBe("/login");
});
