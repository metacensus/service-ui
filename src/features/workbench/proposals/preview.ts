/** How long the canvas takes to dim and to come back, in ms. */
export const FADE_MS = 120;

/** The canvas, `[data-wb-canvas]`, under a preview, keyed off the marks the sections set:
 *  `data-proposed` on what a proposal changes and `data-applied` on what an
 *  Apply wrote. While previewing, everything beside the path to a proposed
 *  element dims to 45%, and a step or study row it changes takes the agent's
 *  fill and a ring that pulses once; after an Apply, the written controls
 *  flash in the member's colour. */
export const PREVIEW_CSS = `
:where([data-wb-canvas] *) { transition: opacity ${FADE_MS}ms ease-out; }
:is([data-wb-canvas][data-previewing], [data-wb-canvas][data-previewing] *):has(> [data-proposed], > * [data-proposed]) > :not([data-proposed], :has([data-proposed])) { opacity: 0.45; }
[data-wb-canvas][data-previewing] li[data-proposed],
[data-wb-canvas][data-previewing] tr:has(> td [data-proposed]) {
  background: var(--wb-agent);
  color: var(--mc-ink-on-fill);
  outline: 2px solid var(--wb-agent);
  outline-offset: 2px;
  animation: wb-ring 1s ease-out 1;
}
[data-wb-canvas][data-previewing] li[data-proposed] :is(button, code) { color: inherit; }
[data-wb-canvas] [data-applied] { border-radius: 4px; animation: wb-applied 1s ease-out 1; }
@keyframes wb-ring { from { outline-offset: 6px; } to { outline-offset: 2px; } }
@keyframes wb-applied { from { background: color-mix(in srgb, var(--wb-confirmed) 30%, transparent); box-shadow: 0 0 0 2px var(--wb-confirmed); } }
@media (prefers-reduced-motion: reduce) { [data-wb-canvas] li[data-proposed], [data-wb-canvas] tr { animation: none; } }
`;
