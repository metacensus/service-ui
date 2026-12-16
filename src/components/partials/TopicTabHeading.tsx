import type { ReactNode } from "react";

/** A topic tab's `h1`, for a tab with no heading of its own. The topic's name
 *  above it is an `h2`, the context every page under a topic shares, and the
 *  step bar already shows the tab, so the heading is read, not shown. */
const TopicTabHeading = ({ children }: { children: ReactNode }) => (
  <h1 className="sr-only">{children}</h1>
);

export default TopicTabHeading;
