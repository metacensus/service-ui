import { formatOf } from "../model/counts";

/** A count against its whole, abbreviated where that reads better; a screen reader gets the exact numbers. */
export function Of({ count, total }: { count: number; total: number }) {
  const { text, exact, abbreviated } = formatOf(count, total);
  if (!abbreviated) return <>{text}</>;
  return (
    <>
      <span aria-hidden="true" title={exact}>
        {text}
      </span>
      <span className="sr-only">{exact}</span>
    </>
  );
}
