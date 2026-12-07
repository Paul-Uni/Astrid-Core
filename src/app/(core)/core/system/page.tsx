import os from "node:os";
import { requireAccess } from "@/backend/server/session";
import { CorePanel, Rows } from "@/backend/ui/CorePanel";

function duration(seconds: number) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${d}d ${h}h ${m}m`;
}

const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

/** What the server (later: the Pi) reports about itself. Read fresh on every request. */
export default async function SystemPage() {
  await requireAccess("/core/system");
  const [load1, load5] = os.loadavg();
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <h1 className="font-pixel text-heading-m text-ice">Server</h1>
      <CorePanel title="Host">
        <Rows
          rows={[
            ["host", os.hostname()],
            ["platform", `${os.type()} ${os.release()} (${os.arch()})`],
            ["uptime", duration(os.uptime())],
            ["load", `${load1?.toFixed(2)} · ${load5?.toFixed(2)}`],
            ["memory", `${gb(os.totalmem() - os.freemem())} / ${gb(os.totalmem())}`],
          ]}
        />
      </CorePanel>
      <CorePanel title="App">
        <Rows
          rows={[
            ["node", process.version],
            ["mode", process.env.NODE_ENV ?? "unknown"],
            ["process up", duration(process.uptime())],
          ]}
        />
      </CorePanel>
    </div>
  );
}
