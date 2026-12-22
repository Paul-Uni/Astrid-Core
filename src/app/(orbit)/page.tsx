import { Nav } from "@/orbit/chrome/Nav";
import { OrbitRail } from "@/orbit/chrome/OrbitRail";
import { Hud } from "@/orbit/chrome/Hud";
import { Station00Entry } from "@/orbit/sections/Station00Entry";
import { Station01About } from "@/orbit/sections/Station01About";
import { Station02Skills } from "@/orbit/sections/Station02Skills";
import { Station03Projects } from "@/orbit/sections/Station03Projects";
import { Station04Background } from "@/orbit/sections/Station04Background";
import { Station05Contact } from "@/orbit/sections/Station05Contact";
import { ScrollProgressDriver } from "@/orbit/effects/ScrollProgressDriver";
import { PanelPowerOn } from "@/orbit/effects/PanelPowerOn";
import { IntroCanvas } from "@/orbit/intro/IntroCanvas";
import { StageLoader } from "@/orbit/scene/StageLoader";
import { Tethers } from "@/orbit/chrome/Tethers";

export default function Home() {
  return (
    <>
      {/* CSS sky: shows until the intro's first frame and whenever WebGL is
          unavailable. The intro paints over it, then the full scene (StageLoader). */}
      <div
        aria-hidden
        className="fixed inset-0 -z-10 sky-gradient"
      />
      <IntroCanvas />
      <StageLoader />
      <Tethers />

      <ScrollProgressDriver />
      <PanelPowerOn />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-14 focus:top-4 focus:z-50 focus:border focus:border-vex-cyan focus:bg-void focus:px-4 focus:py-2 focus:font-mono focus:text-mono-label focus:uppercase focus:text-ice"
      >
        Skip to content
      </a>
      <Nav />

      <main id="main" tabIndex={-1} className="relative focus:outline-none">
        <Station00Entry />
        <Station01About />
        <Station02Skills />
        <Station03Projects />
        <Station04Background />
        <Station05Contact />
      </main>

      {/* Fixed chrome after the content, so keyboard users reach the stations first. */}
      <OrbitRail />
      <Hud />
    </>
  );
}
