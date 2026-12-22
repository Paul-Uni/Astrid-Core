import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Pixelify_Sans, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ChromaticFilters } from "@/orbit/effects/ChromaticFilters";
import { NO_BLUR_KEY } from "@/orbit/scene/gpuTier";

const pixelify = Pixelify_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-pixelify-sans",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Astrid-Core — Paul Onyeikedi",
  description:
    "Paul Onyeikedi — C#/.NET developer and CS student at Ruhr-Universität Bochum. Open to internships and Werkstudent roles.",
  metadataBase: new URL("https://astridcore.dev"),
  openGraph: {
    title: "Astrid-Core — Paul Onyeikedi",
    description:
      "Paul Onyeikedi — C#/.NET developer and CS student at Ruhr-Universität Bochum.",
    url: "https://astridcore.dev",
    siteName: "Astrid-Core",
    locale: "en_US",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#070A1F",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  // Explicitly do NOT set maximum-scale or user-scalable=no.
  // Native pinch/CTRL zoom must work (contract from the plan).
};

// Integrated GPU seen on an earlier visit (scene/gpuTier.ts): no panel blur from the first paint.
const NO_BLUR = `try{if(localStorage.getItem(${JSON.stringify(NO_BLUR_KEY)}))document.documentElement.setAttribute("data-no-blur","")}catch(e){}`;

const POWER_ARM = `(function(){var d=document.documentElement;if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;d.dataset.power="armed";setTimeout(function(){if(!d.dataset.powerReady)delete d.dataset.power},4000)})();`;

// Boots the station 00 panels (globals.css, `html[data-boot]`) as soon as the three text fonts are in, at most
// 0.8s, without waiting for React: on a phone the page's JavaScript arrives over a second after the text could show.
// Runs in the body, so the stylesheet (font names) is already loaded. The value is the boot time, for StageLoader.
const BOOT = `(function(){var d=document.documentElement;if(!d.dataset.power)return;function go(){if(!d.dataset.boot)d.dataset.boot=Math.round(performance.now())}setTimeout(go,800);try{var s=getComputedStyle(d);Promise.all(["--font-pixelify-sans","--font-space-grotesk","--font-jetbrains-mono"].map(function(v){return document.fonts.load("1em "+s.getPropertyValue(v),"A")})).then(go,go)}catch(e){go()}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Per-request nonce from src/proxy.ts: without it the CSP blocks this inline script.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      className={`${pixelify.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Arms the panel power-on before first paint, so panels don't flash
            visible and then switch off. Disarms itself if PanelPowerOn never
            starts (JS failed), so content is never left hidden. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: NO_BLUR + POWER_ARM }} />
      </head>
      <body>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: BOOT }} />
        <ChromaticFilters />
        {children}
      </body>
    </html>
  );
}
