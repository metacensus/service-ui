import { configurePdf } from "@metacensus/library-ui/pdf";
import "@metacensus/library-ui/pdf.css";

// vite.config.ts serves library-ui's pdf-assets set here, named for the
// pdfjs-dist version it was copied from.
export const pdfAssetsBase = `/assets/pdfjs-${__PDFJS_VERSION__}/`;

// Every PdfReader gets its stylesheet and assets from this module.
configurePdf({ assets: pdfAssetsBase });
