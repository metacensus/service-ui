import { configurePdf } from "@metacensus/library-ui/pdf";
import "@metacensus/library-ui/pdf.css";

// vite.config.ts serves library-ui's pdf-assets set here, named for the
// PDF engine version it was copied from. The browser specs import modules
// that reach this one outside Vite, where no version is defined.
export const pdfAssetsBase = `/assets/pdfjs-${typeof __PDFJS_VERSION__ === "undefined" ? "" : __PDFJS_VERSION__}/`;

// Every PdfReader gets its stylesheet and assets from this module.
configurePdf({ assets: pdfAssetsBase });
