/**
 * Requirement 16.8: the Power Showcase stack passes validate_stack, every script compiles, every
 * bitmap layer is canonical rleData, every card renders with no uncovered characters, and the
 * stack has at least five cards.
 */
import { describe, expect, it } from "vitest";
import { decodeBitmapRLE, encodeBitmapRLE } from "../../engine/graphics/rleCodec.ts";
import { POWER_SHOWCASE_TEXT } from "../../presets/powerShowcase.ts";
import { makeCaller } from "./toolFixtures.ts";

describe("Power Showcase stack", () => {
  const caller = makeCaller();

  it("passes validate_stack with ok true and no errors, scriptErrors or notes", async () => {
    const result = await caller.call("validate_stack", { stack: POWER_SHOWCASE_TEXT });
    expect(result.isError).toBe(false);
    expect(result.json.ok).toBe(true);
    expect(result.json.errors).toEqual([]);
    expect(result.json.scriptErrors).toEqual([]);
    expect(result.json.notes).toEqual([]);
  });

  it("every non-empty scriptSource compiles with ok true", async () => {
    const stack = JSON.parse(POWER_SHOWCASE_TEXT);
    const sources: string[] = [];
    
    if (stack.scriptSource) sources.push(stack.scriptSource);
    for (const bg of stack.backgrounds) {
      if (bg.scriptSource) sources.push(bg.scriptSource);
      for (const part of bg.parts) {
        if (part.scriptSource) sources.push(part.scriptSource);
      }
    }
    for (const card of stack.cards) {
      if (card.scriptSource) sources.push(card.scriptSource);
      for (const part of card.parts) {
        if (part.scriptSource) sources.push(part.scriptSource);
      }
    }

    expect(sources.length).toBeGreaterThan(0);
    for (const source of sources) {
      const result = await caller.call("compile_hextalk", { source });
      expect({ source: source.slice(0, 30), ok: result.json.ok }).toEqual({ source: source.slice(0, 30), ok: true });
    }
  });

  it("every non-empty bitmap rleData is canonical: it re-encodes to itself", () => {
    const stack = JSON.parse(POWER_SHOWCASE_TEXT);
    for (const bg of stack.backgrounds) {
      if (bg.bitmap.rleData !== "") {
        const decoded = decodeBitmapRLE(bg.bitmap.rleData, 1);
        const reencoded = encodeBitmapRLE(decoded);
        expect({ id: bg.id, same: reencoded === bg.bitmap.rleData }).toEqual({ id: bg.id, same: true });
      }
    }
    for (const card of stack.cards) {
      if (card.bitmap.rleData !== "") {
        const decoded = decodeBitmapRLE(card.bitmap.rleData, 0);
        const reencoded = encodeBitmapRLE(decoded);
        expect({ id: card.id, same: reencoded === card.bitmap.rleData }).toEqual({ id: card.id, same: true });
      }
    }
  });

  it("every card renders with ok true and no uncovered characters", async () => {
    const stack = JSON.parse(POWER_SHOWCASE_TEXT);
    const cardCount = stack.cards.length;
    for (let n = 1; n <= cardCount; n++) {
      const result = await caller.call("render_card", { stack: POWER_SHOWCASE_TEXT, card: n });
      expect({ card: n, ok: result.json.ok }).toEqual({ card: n, ok: true });
      expect({ card: n, uncovered: result.json.uncoveredCharacters }).toEqual({ card: n, uncovered: [] });
    }
  });

  it("has at least five cards", () => {
    const stack = JSON.parse(POWER_SHOWCASE_TEXT);
    expect(stack.cards.length).toBeGreaterThanOrEqual(5);
  });
});
