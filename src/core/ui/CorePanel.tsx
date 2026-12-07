/** Glass panel for /core pages: Pixelify title + key/value rows or free content. */
export function CorePanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border border-vex-cyan/20 bg-void/60 p-6">
      <h2 className="mb-4 font-pixel text-pixel-label uppercase text-ice">{title}</h2>
      {children}
    </section>
  );
}

export function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-8 gap-y-2 font-mono text-mono-data">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ice/60">{k}</dt>
          <dd className="text-ice">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
