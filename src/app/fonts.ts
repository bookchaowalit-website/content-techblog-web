import { preload } from "react-dom";
import "./fonts.css";

// The font files are in public/fonts, their CSS in fonts.css. The classes set the --font-* variables.
// Editorial type (src/app/editorial.css): Fraunces for the masthead and headlines, Anuphan (Thai and Latin) for reading.
export const fraunces = {
  variable: "ff-fraunces",
  preload: ["/fonts/fraunces-latin.a13be4a4.woff2"],
};

export const anuphan = {
  variable: "ff-anuphan",
  preload: [
    "/fonts/anuphan-latin.ebfb9e99.woff2",
    "/fonts/anuphan-thai.69662332.woff2",
  ],
};

export const geistMono = {
  variable: "ff-geist-mono",
  preload: ["/fonts/geist-mono-latin.5f3d6ad6.woff2"],
};

/** Asks for the main files before the CSS is read. Call it in the layout with the fonts the page uses. */
export function preloadFonts(...fonts: { readonly preload: readonly string[] }[]) {
  for (const href of fonts.flatMap((font) => font.preload)) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
}
