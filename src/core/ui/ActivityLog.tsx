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
};

/** Failures and lockouts stand out; everything else stays quiet. */
const ALERT = new Set<AuditEvent>(["password_fail", "code_fail", "locked_out", "2fa_reset"]);

const fmt = (ms: number) =>
  new Date(ms).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Berlin" });

/** "Chrome on Windows" from a user-agent string. Rough on purpose: enough to recognise your own devices. */
function device(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" on ") || "unknown";
}

export function ActivityLog({ rows, showUser }: { rows: AuditRow[]; showUser: boolean }) {
  if (!rows.length) return <p className="text-body-m text-ice/60">Nothing logged yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full font-mono text-mono-data">
        <thead className="text-left text-ice/60">
          <tr>
            <th className="pr-6 pb-2 font-normal">when</th>
            <th className="pr-6 pb-2 font-normal">event</th>
            {showUser && <th className="pr-6 pb-2 font-normal">user</th>}
            <th className="pr-6 pb-2 font-normal">from</th>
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
              </td>
              {showUser && <td className="pr-6 py-1">{r.userName ?? "-"}</td>}
              <td className="pr-6 py-1">{r.ip}</td>
              <td className="py-1 whitespace-nowrap">{device(r.userAgent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
