import { configurePdf } from "@metacensus/library-ui/pdf";
import "@metacensus/library-ui/pdf.css";

// vite.config.ts serves library-ui's pdf-assets set here, named for the
// PDF engine version it was copied from. The browser specs define the
// version in browser/playwright.config.ts.
export const pdfAssetsBase = `/assets/pdfjs-${__PDFJS_VERSION__}/`;

// Every PdfReader gets its stylesheet and assets from this module.
configurePdf({ assets: pdfAssetsBase });
