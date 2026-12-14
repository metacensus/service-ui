/** The contract's cap on a file's bytes. */
const MAX_BYTES = 32 * 1024 * 1024;

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** Why the files chosen or dropped are not one PDF the API takes; none for no file, which is allowed. */
export function pdfError(files: readonly File[]): string | undefined {
  if (files.length > 1) return "One file is accepted. Choose a single PDF.";
  const [file] = files;
  if (!file) return undefined;
  if (!isPdf(file)) return "The file must be a PDF.";
  if (file.size > MAX_BYTES) return "The file is larger than 32 MiB.";
  return undefined;
}
