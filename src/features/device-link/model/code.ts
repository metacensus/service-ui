/** The routes of the two halves of a device link. */
export const DEVICE_PATH = "/device";
export const APPROVE_PATH = "/device/approve";

/** A code is 8 of these, so a typed one is read without case, dashes or spaces. */
export const CODE_LENGTH = 8;

export const normaliseCode = (text: string): string => text.toUpperCase().replace(/[^A-Z]/g, "");

/** `BCDFGHJK` as `BCDF-GHJK`. */
export const formatCode = (code: string): string => {
  const normal = normaliseCode(code);
  return normal.length > CODE_LENGTH / 2 ? `${normal.slice(0, CODE_LENGTH / 2)}-${normal.slice(CODE_LENGTH / 2)}` : normal;
};

/** What the new device's QR code encodes: the approver's page, with the code in the hash so no server sees it. */
export const approveLink = (origin: string, code: string): string => `${origin}${APPROVE_PATH}#${normaliseCode(code)}`;

/** The code a link's hash carries, or "" for none. */
export const codeFromHash = (hash: string): string => normaliseCode(hash);

const LABEL_LIMIT = 64;

/** The device's name for itself, as `Chrome on macOS`: shown to the approver, never trusted. */
export function deviceLabel(userAgent: string): string {
  const browser =
    /Edg\//.test(userAgent) ? "Edge"
    : /OPR\//.test(userAgent) ? "Opera"
    : /Firefox\//.test(userAgent) ? "Firefox"
    : /Chrome\/|CriOS\//.test(userAgent) ? "Chrome"
    : /Safari\//.test(userAgent) ? "Safari"
    : "A browser";
  const os =
    /iPhone|iPad/.test(userAgent) ? "iOS"
    : /Android/.test(userAgent) ? "Android"
    : /Mac OS X/.test(userAgent) ? "macOS"
    : /Windows/.test(userAgent) ? "Windows"
    : /CrOS/.test(userAgent) ? "ChromeOS"
    : /Linux/.test(userAgent) ? "Linux"
    : undefined;
  return (os ? `${browser} on ${os}` : browser).slice(0, LABEL_LIMIT);
}
