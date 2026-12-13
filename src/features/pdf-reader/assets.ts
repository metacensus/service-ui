import { configurePdf } from "@metacensus/library-ui/pdf";
import { version } from "pdfjs-dist";

// vite.config.ts serves library-ui's pdf-assets set here.
export const pdfAssetsBase = `/assets/pdfjs-${version}/`;

// Each lazily loaded PdfReader imports this module for its effect.
configurePdf({ assets: pdfAssetsBase });
