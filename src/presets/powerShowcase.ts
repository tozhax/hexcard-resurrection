/**
 * The fourth showcase stack (spec 07): "Built in a Kiro chat with the HexCard power."
 * Its data is powerShowcase.json, kept and changed by the Kiro chat using the HexCard power
 * during the spec 07 chat session.
 */
import STACK_TEXT from "./powerShowcase.json?raw";
import { validateStack } from "../core/stackValidator.ts";
import type { HexStack } from "../core/schema.ts";

export const POWER_SHOWCASE_TEXT: string = STACK_TEXT;

/** The stack's name, read without validation so a damaged file cannot stop the studio from starting. */
export const POWER_SHOWCASE_NAME: string = (() => {
  try {
    const parsed = JSON.parse(STACK_TEXT);
    return typeof parsed.name === "string" ? parsed.name : "Power Showcase";
  } catch {
    return "Power Showcase";
  }
})();

/** A fresh, validated stack; throws when the file does not pass validateStack (the loader then shows "This stack is damaged"). */
export function createPowerShowcaseStack(): HexStack {
  const parsed = JSON.parse(STACK_TEXT);
  const result = validateStack(parsed);
  if (result.ok) {
    return result.stack;
  }
  throw new Error(`Invalid stack: ${result.error}`);
}
