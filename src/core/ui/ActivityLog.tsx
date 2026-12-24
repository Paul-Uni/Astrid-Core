import Link from "next/link";
import type { AuditEvent, AuditRow } from "@/core/server/audit";

const LABEL: Record<AuditEvent, string> = {
  login: "signed in",
  password_ok: "password ok, code pending",
  password_fail: "wrong password",
  code_fail: "wrong code",
  locked_out: "locked out",
  logout: "signed out",
  "2fa_on": "2fa turned on",
  "2fa_reset": "2fa reset",
  account_add: "account added",
  account_password: "new password",
  account_role: "role changed",
  account_lock: "account locked",
  account_unlock: "account unlocked",
  account_delete: "account deleted",
  account_delete_failed: "delete failed",
};

/** Failures and lockouts stand out; everything else stays quiet. */
const ALERT = new Set<AuditEvent>(["password_fail", "code_fail", "locked_out", "2fa_reset", "account_lock", "account_delete", "account_delete_failed"]);

const fmt = (ms: number) =>
  new Date(ms).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Berlin" });

/** "Chrome on Windows" from a user-agent string. Rough on purpose: enough to recognise your own devices. */
function device(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" on ") || "unknown";
}

/** German country name from the two-letter code: "DE" → "Deutschland". */
const COUNTRY = new Intl.DisplayNames(["de"], { type: "region" });

/** "Deutschland, Frankfurt am Main"; just the country if the city is unknown; "-" without either. */
function place(r: AuditRow) {
  let country: string | null = null;
  try {
    country = r.country ? (COUNTRY.of(r.country) ?? r.country) : null;
  } catch {
    country = r.country;
  }
  return [country, r.city].filter(Boolean).join(", ") || "-";
}

export function ActivityLog({ rows }: { rows: AuditRow[] }) {
  if (!rows.length) return <p className="text-body-m text-ice/60">Nothing logged yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full font-mono text-mono-data">
        <thead className="text-left text-ice/60">
          <tr>
            <th className="pr-6 pb-2 font-normal">when</th>
            <th className="pr-6 pb-2 font-normal">event</th>
            <th className="pr-6 pb-2 font-normal">user</th>
            <th className="pr-6 pb-2 font-normal">from</th>
            <th className="pr-6 pb-2 font-normal">location</th>
            <th className="pb-2 font-normal">device</th>
          </tr>
        </thead>
        <tbody className="text-ice">
          {rows.map((r) => (
            <tr key={r.id} data-event={r.event}>
              <td className="pr-6 py-1 whitespace-nowrap text-ice/70">{fmt(r.at)}</td>
              <td className={`pr-6 py-1 whitespace-nowrap ${ALERT.has(r.event) ? "text-dusk-pink" : ""}`}>
                {LABEL[r.event] ?? r.event}
                {r.detail && <span className="text-ice/50"> ({r.detail})</span>}
                {r.actorName && <span className="text-ice/50"> by {r.actorName}</span>}
              </td>
              <td className="pr-6 py-1">{r.userName ?? "-"}</td>
              <td className="pr-6 py-1">{r.ip}</td>
              <td className="pr-6 py-1 whitespace-nowrap">{place(r)}</td>
              <td className="py-1 whitespace-nowrap">{device(r.userAgent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * "← newer · 16–30 of 74 · older →" under the table. Plain links (?page=n), so
 * the page number is in the address and survives a reload. The ends are dimmed text.
 */
export function Pager({ page, pages, total, size }: { page: number; pages: number; total: number; size: number }) {
  if (total <= size) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const link = "core-nav text-ice/85";
  const off = "text-ice/30";
  return (
    <nav aria-label="Login activity pages" className="mt-5 flex items-center gap-6 font-mono text-mono-data">
      {page > 1 ? (
        <Link href={`?page=${page - 1}`} scroll={false} className={link}>
          ← newer
        </Link>
      ) : (
        <span className={off}>← newer</span>
      )}
      <span className="text-ice/60">
        {from}–{to} of {total} · page {page}/{pages}
      </span>
      {page < pages ? (
        <Link href={`?page=${page + 1}`} scroll={false} className={link}>
          older →
        </Link>
      ) : (
        <span className={off}>older →</span>
      )}
    </nav>
  );
}
