import type { ReactNode } from "react";
import { GlassPanel } from "@/orbit/ui/GlassPanel";
import { SectionLabel } from "@/orbit/ui/SectionLabel";
import { Chip } from "@/orbit/ui/Chip";
import { Section } from "./Section";
import { STATIONS } from "@/orbit/tokens/stations";

/**
 * Station 03 — Projects. Translated from Figma node 47:3936.
 * Three project cards per PRODUCT.md: Astrid (featured, left), CAM (right
 * lower), astridcore.dev (right upper); the header names the smaller
 * game projects in one "also built" line.
 */
export function Station03Projects() {
  const station = STATIONS[3]!;
  return (
    <Section station={station}>
      <div className="relative mx-auto h-full min-h-[56.25rem] w-full max-w-[90rem] max-md:flex max-md:flex-col max-md:gap-10 max-md:pt-[6.75rem] max-md:pb-16">
        {/* Header — Figma (80, 138), width 470 */}
        <GlassPanel
          className="flex w-[29.375rem] flex-col gap-3 p-7"
          style={{ position: "absolute", left: "5rem", top: "8.625rem" }}
          m={{ x: 20, w: 330, p: 24 }}
          aria-labelledby="projects-h2"
        >
          <SectionLabel index={3} name="Projects" />
          <h2
            id="projects-h2"
            className="font-pixel text-display-l max-md:text-display-m"
            style={{ color: "var(--color-ice)" }}
          >
            {"What I’ve built."}
          </h2>
          <p className="font-mono text-mono-data lowercase" style={{ color: "var(--color-ice)" }}>
            <span style={{ color: "var(--color-vex-cyan)" }}>{"// also built · "}</span>
            games in Unity/C# shipped as WebGL builds, and a 2D game in Python/Pygame
          </p>
        </GlassPanel>

        {/* astridcore.dev — right upper, Figma (829, 111), width 440 */}
        <GlassPanel
          className="flex w-[27.5rem] flex-col gap-3 p-6"
          style={{ position: "absolute", left: "51.8125rem", top: "5.9375rem" }}
          m={{ x: 16, w: 340, p: 22, order: 1 }}
          tether
        >
          <MetaLine>{"// NODE 01 · LIVE · YOU ARE HERE"}</MetaLine>
          <h3
            className="font-pixel text-heading-m max-md:text-heading-s"
            style={{ color: "var(--color-ice)" }}
          >
            astridcore.dev
          </h3>
          <Body>
            My personal website, with a private backend that serves as a hub for my projects.
          </Body>
          <Chips chips={["Figma", "Next.js", "Three.js", "Cloudflare","Claude Code"]} />
          <FooterLink tone="dusk" href="https://github.com/Paul-Uni/Astrid-Core">
            ↳ behind the scenes · source on GitHub ↗
          </FooterLink>
        </GlassPanel>

        {/* Astrid featured — left, Figma (120, 332), width 470; at y 344 to stay clear of the taller header */}
        <GlassPanel
          className="flex w-[29.375rem] flex-col gap-4 p-7"
          style={{ position: "absolute", left: "7.5rem", top: "21.5rem" }}
          m={{ x: 12, w: 346, p: 22 }}
          tether
          aria-labelledby="astrid-h3"
        >
          <MetaLine>{"// NODE 02 · IN DEVELOPMENT · SINCE 2026"}</MetaLine>
          <h3
            id="astrid-h3"
            className="font-pixel text-display-l max-md:text-display-m"
            style={{ color: "var(--color-ice)" }}
          >
            Astrid
          </h3>
          <Body>
            A local AI desktop assistant using Ollama and Python for tool calling.
            <br /><br />
            Essentially, I wanted a local LLM that can do things for me without my data leaving my PC or network.
            <br /><br />
            I also use it to experiment with local LLMs, especially context and memory management.
          </Body>
          <Bullet>
            Built my own message architecture, tool calling and skill system in Python.
          </Bullet>
          <Chips chips={["Python", "Ollama", "Local LLMs", "Tool calling"]} />
          <FooterLink tone="dusk" href="https://github.com/Paul-Uni/Astrid">
            ↳ this site’s namesake · source on GitHub ↗
          </FooterLink>
        </GlassPanel>

        {/* CAM — right lower, Figma (904, 416), width 440. Moved to x 808 so it
            ends at 1248, ≥16px clear of the active rail label (DESIGN.md). */}
        <GlassPanel
          className="flex w-[27.5rem] flex-col gap-3 p-6"
          style={{ position: "absolute", left: "49.6875rem", top: "26rem" }}
          m={{ x: 26, w: 334, p: 22 }}
          aria-labelledby="cam-h3"
        >
          <MetaLine>{"// NODE 03 · TEAM PROJECT · 2025"}</MetaLine>
          <div className="flex w-full flex-col gap-1">
            <h3
              id="cam-h3"
              className="font-pixel text-heading-m max-md:text-heading-s"
              style={{ color: "var(--color-ice)" }}
            >
              CAM
            </h3>
            <p
              className="font-mono text-mono-label uppercase"
              style={{ color: "var(--color-ice)" }}
            >
              Complexity Assistance Manager
            </p>
          </div>
          <Body>
            Team project with Carbyte / SE Labs, run in Scrum: a flowchart
            editor that visualizes client project workflows.
          </Body>
          <Bullet>
            Built the AI backend in C# and its connection to the editor.
          </Bullet>
          <Bullet>
            Co-designed the editor; frontend in React/TypeScript.
          </Bullet>
          <Chips chips={["C#", ".NET", "React", "TypeScript", "React Flow", "Git"]} />
        </GlassPanel>
      </div>
    </Section>
  );
}

/* ---------- local helpers ---------- */

function MetaLine({ children }: { children: ReactNode }) {
  return (
    <p
      className="font-mono text-mono-data uppercase"
      style={{ color: "var(--color-vex-cyan)" }}
    >
      {children}
    </p>
  );
}

function Body({ children }: { children: ReactNode }) {
  return (
    <p className="font-sans text-body-m" style={{ color: "var(--color-ice)" }}>
      {children}
    </p>
  );
}

function Bullet({ children }: { children: ReactNode }) {
  return (
    <p
      className="flex gap-2.5 font-sans text-body-m"
      style={{ color: "var(--color-ice)" }}
    >
      <span aria-hidden style={{ color: "var(--color-vex-cyan)" }}>▸</span>
      <span className="flex-1">{children}</span>
    </p>
  );
}

function Chips({ chips }: { chips: readonly string[] }) {
  return (
    <div className="flex w-full flex-wrap items-start gap-2">
      {chips.map((c) => (
        <Chip key={c}>{c}</Chip>
      ))}
    </div>
  );
}

function FooterLink({
  children,
  tone,
  href,
}: {
  children: ReactNode;
  tone: "cyan" | "dusk";
  href?: string;
}) {
  const color =
    tone === "cyan" ? "var(--color-vex-cyan)" : "var(--color-dusk-pink)";
  const className = "font-mono text-mono-data lowercase";
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className={className}
        style={{ color }}
      >
        {children}
      </a>
    );
  }
  return (
    <p className={className} style={{ color }}>
      {children}
    </p>
  );
}
