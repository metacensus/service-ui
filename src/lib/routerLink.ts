import type { LinkProps } from "@metacensus/library-ui";
import { useRouter } from "@tanstack/react-router";

/** An in-app `href` and the `LinkProps` that make a plain click navigate through the router. */
export function useRouterLink() {
  const router = useRouter();
  return (to: string): { href: string; linkProps: LinkProps } => ({
    href: router.buildLocation({ to }).href,
    linkProps: {
      onClick(event) {
        // A modified or middle click stays the browser's, to open a new tab.
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        void router.navigate({ to });
      },
    },
  });
}
