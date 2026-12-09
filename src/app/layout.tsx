import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Pixelify_Sans, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ChromaticFilters } from "@/stream/effects/ChromaticFilters";
import { NO_BLUR_KEY } from "@/stream/scene/gpuTier";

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
        <ChromaticFilters />
        {children}
      </body>
    </html>
  );
}
