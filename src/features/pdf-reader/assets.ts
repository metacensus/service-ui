import { configurePdf } from "@metacensus/library-ui/pdf";

// vite.config.ts serves library-ui's pdf-assets set here, named for the
// pdfjs-dist version it was copied from.
export const pdfAssetsBase = `/assets/pdfjs-${__PDFJS_VERSION__}/`;

// Each lazily loaded PdfReader imports this module for its effect.
configurePdf({ assets: pdfAssetsBase });
