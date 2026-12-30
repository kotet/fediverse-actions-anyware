import type { ActionTarget, ButtonKind } from "../core";

/**
 * Attribute marking an element this extension put in place of a host button.
 * The value is the action kind the element serves.
 *
 * Written by {@link substituteHostButton}, read back by {@link isExtensionButton}
 * and {@link restoreHostButtons}, so both sides of the contract stay inside this
 * module.
 */
const EXTENSION_BUTTON_ATTRIBUTE = "data-faa-action";

/**
 * Whether `element` is one this extension put in place of a host button.
 *
 * A substitute keeps the host's markup, so an adapter scanning an action bar
 * would otherwise pick it up and let it shadow the real host button.
 */
export function isExtensionButton(element: Element): boolean {
  return element.hasAttribute(EXTENSION_BUTTON_ATTRIBUTE);
}

/**
 * The action kind `element` was put in place to serve, or `null` for an element
 * this extension did not put there.
 *
 * Lets an adapter treat the copies of different host buttons differently, when
 * it is only handed the copy.
 */
export function extensionButtonKind(element: Element): ButtonKind | null {
  return element.getAttribute(EXTENSION_BUTTON_ATTRIBUTE) as ButtonKind | null;
}

/**
 * Puts a copy of `original` in front of it and hides `original`.
 *
 * A deep clone reproduces the icon, sizing and hover styling. Event listeners are
 * not cloned, so the host's behavior is dropped without any extra work; what the
 * markup alone still ties to the host (a disabled state, a class a delegated
 * handler selects on) is for `neutralize` to strip, since only the adapter knows
 * what its client puts there.
 *
 * The original is only hidden, never removed, because a client-side framework
 * rendering it keeps a reference to it and would fail on a later re-render.
 *
 * @param neutralize Called on the copy before it is inserted.
 * @returns The inserted copy, or `null` if `original` is not in the document.
 */
export function substituteHostButton(
  original: HTMLElement,
  kind: ButtonKind,
  neutralize: (copy: HTMLElement) => void,
): HTMLElement | null {
  const parent = original.parentElement;
  if (parent === null) return null;

  const substitute = original.cloneNode(true);
  if (!(substitute instanceof HTMLElement)) return null;

  neutralize(substitute);
  substitute.setAttribute(EXTENSION_BUTTON_ATTRIBUTE, kind);
  keepHostPositioning(original, substitute);

  // Inserting before the original keeps the host button last in DOM order, which
  // guards against scans that resolve duplicates by taking the last match.
  parent.insertBefore(substitute, original);
  original.style.display = "none";
  return substitute;
}

/** Positioning schemes that already make an element its underline's containing block. */
const POSITIONED = new Set(["absolute", "fixed", "sticky"]);

/**
 * Gives `substitute` the positioning the host gives `original`, where the host
 * takes the button out of the flow.
 *
 * `content.css` makes every substitute `position: relative` to anchor the
 * underline, which would drop a button the host places on its own back into the
 * flow: Misskey pins the follow button of an account card to the card's corner
 * with `position: absolute` (checked on misskey.io, 2026.7.0-io.4a). A positioned
 * button anchors the underline as well, so its own scheme is kept, inline, where
 * it outranks the stylesheet's.
 *
 * Read before `original` is hidden, while it still has a computed style to read.
 */
function keepHostPositioning(original: HTMLElement, substitute: HTMLElement): void {
  const position = getComputedStyle(original).position;
  if (POSITIONED.has(position)) {
    substitute.style.setProperty("position", position, "important");
  }
}

/**
 * Whether `substitute`, placed by {@link substituteHostButton} in front of
 * `original`, still stands in for it.
 *
 * The host's client can undo a substitution without the extension noticing: it
 * can drop the substitute when it redraws the action bar, or show the original
 * again when it patches the button's style.
 */
export function isSubstituteInPlace(
  original: HTMLElement,
  substitute: HTMLElement,
): boolean {
  return (
    substitute.isConnected &&
    original.isConnected &&
    substitute.parentElement === original.parentElement &&
    original.style.display === "none"
  );
}

/**
 * Removes every substitute placed on `post` and shows its host buttons again.
 * Safe to call when nothing has been placed.
 */
export function restoreHostButtons(post: ActionTarget): void {
  for (const substitute of post.insertionTarget.querySelectorAll(
    `[${EXTENSION_BUTTON_ATTRIBUTE}]`,
  )) {
    substitute.remove();
  }
  for (const original of Object.values(post.existingButtons)) {
    original.style.display = "";
  }
}
