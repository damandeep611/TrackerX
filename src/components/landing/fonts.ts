import { Instrument_Sans, Newsreader } from "next/font/google";

/** Serif for landing headings (`font-serif`). */
export const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-newsreader",
});

/** Body text on the landing page (`font-landing`). */
export const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-instrument-sans",
});

/** Put on the landing wrapper so `font-serif` / `font-landing` resolve. */
export const landingFontVars = `${newsreader.variable} ${instrumentSans.variable}`;
