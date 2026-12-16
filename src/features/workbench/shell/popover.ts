/** Closes the Popover opened from a trigger inside `root`. library-ui's Popover
 *  hands its content no close, so an action in it presses its trigger, which
 *  toggles it shut. */
export const closePopover = (root: Element | null) =>
  root?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"][aria-expanded="true"]')?.click();
