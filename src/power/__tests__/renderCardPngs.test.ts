/// <reference types="node" />
// The PNG helper scripts/renderCardPngs.ts (spec 07 Requirement 16.12, design §PNG helper), called
// directly with temp folders. The helper and this test each spawn the committed server file.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { renderCardPngs } from "../../../scripts/renderCardPngs.ts";
import { makeStack } from "./toolFixtures.ts";

const TIMEOUT = 60_000;
const REPO = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const POWER_DIR = join(REPO, "powers", "hexcard");
const MCP_ARGS = (
  JSON.parse(readFileSync(join(POWER_DIR, "mcp.json"), "utf8")) as { mcpServers: { hexcard: { args: string[] } } }
).mcpServers.hexcard.args;

const temps: string[] = [];
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "hexcard-png-helper-test-"));
  temps.push(dir);
  return dir;
};
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const line = (message: unknown): string => `${JSON.stringify(message)}\n`;
const call = (id: number, name: string, args: unknown): string =>
  line({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });

/** Starts the committed server file as mcp.json starts it, sends `lines`, closes standard input and returns the answers. */
function serverAnswers(lines: string[]): Promise<any[]> {
  const args = MCP_ARGS.map((arg) => arg.split("${PLUGIN_ROOT}").join(POWER_DIR));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.on("error", reject);
    child.on("close", (status) => {
      if (status !== 0) reject(new Error(`the server exited with status ${status}`));
      else resolve(Buffer.concat(out).toString("utf8").split("\n").filter((entry) => entry !== "").map((entry) => JSON.parse(entry)));
    });
    child.stdin.end(lines.join(""));
  });
}

describe("PNG helper (Requirement 16.12)", () => {
  it(
    "writes stack.hexstack and every card's PNG and JSON text, each equal to the server's answer for the same call",
    async () => {
      const dir = tempDir();
      // Formatted JSON with a trailing newline: the helper passes the text unchanged.
      const stackText = `${JSON.stringify(makeStack(), null, 2)}\n`;
      writeFileSync(join(dir, "stack.json"), stackText);

      // Relative paths are resolved against the cwd argument (INIT_CWD under npm run).
      const run = await renderCardPngs(["stack.json", "out"], dir);

      const answers = await serverAnswers([
        line({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25" } }),
        line({ jsonrpc: "2.0", method: "notifications/initialized" }),
        call(2, "validate_stack", { stack: stackText, hexstack: true }),
        call(3, "render_card", { stack: stackText, card: 1, scale: 1 }),
        call(4, "render_card", { stack: stackText, card: 2, scale: 1 }),
      ]);
      expect(answers.map((answer) => answer.id)).toEqual([1, 2, 3, 4]);
      const checked = JSON.parse(answers[1].result.content[0].text);
      expect(checked).toMatchObject({ ok: true, stack: { cards: 2 } });
      const rendered = [answers[2].result, answers[3].result];

      const out = join(dir, "out");
      const names = ["stack.hexstack", "card-1.png", "card-1.json", "card-2.png", "card-2.json"];
      const lines = rendered.map((result, index) => {
        const { card } = JSON.parse(result.content[0].text);
        return `card ${index + 1}/2 ${JSON.stringify(card.id)} ${JSON.stringify(card.name)} ${join(out, `card-${index + 1}.png`)}`;
      });
      expect(run).toEqual({ status: 0, stdout: lines, stderr: [], written: names.map((name) => join(out, name)) });
      expect(readdirSync(out).sort()).toEqual([...names].sort());

      expect(readFileSync(join(out, "stack.hexstack"), "utf8")).toBe(checked.hexstack);
      rendered.forEach((result, index) => {
        expect(result.content[1]).toMatchObject({ type: "image", mimeType: "image/png" });
        const png = Buffer.from(result.content[1].data, "base64");
        expect(readFileSync(join(out, `card-${index + 1}.png`)).equals(png)).toBe(true);
        expect(readFileSync(join(out, `card-${index + 1}.json`), "utf8")).toBe(result.content[0].text);
      });
    },
    TIMEOUT,
  );

  it(
    "refuses an output folder inside the repository, also through a symbolic link, and writes no file",
    async () => {
      const dir = tempDir();
      const stackFile = join(dir, "stack.json");
      writeFileSync(stackFile, JSON.stringify(makeStack()));
      symlinkSync(REPO, join(dir, "repo-link"));
      const missingInside = join(REPO, "src", "power", "__tests__", `png-helper-refused-${process.pid}`);
      const throughLink = join(dir, "repo-link", `png-helper-refused-${process.pid}`);

      for (const folder of [REPO, missingInside, throughLink]) {
        const run = await renderCardPngs([stackFile, folder], dir);
        expect(run).toEqual({
          status: 1,
          stdout: [],
          stderr: [`render:card-pngs: the output folder must be outside the repository: ${folder}`],
          written: [],
        });
      }
      expect(existsSync(missingInside)).toBe(false);
      expect(existsSync(join(REPO, `png-helper-refused-${process.pid}`))).toBe(false);
      for (const name of ["stack.hexstack", "card-1.png", "card-1.json"]) expect(existsSync(join(REPO, name))).toBe(false);
    },
    TIMEOUT,
  );

  it(
    "writes no file and gives status 1 with the gate errors when validate_stack rejects the stack",
    async () => {
      const dir = tempDir();
      writeFileSync(join(dir, "stack.json"), JSON.stringify({ ...makeStack(), schemaVersion: "1.0.0" }));

      const run = await renderCardPngs(["stack.json", "out"], dir);

      expect(run.status).toBe(1);
      expect(run.stdout).toEqual([]);
      expect(run.written).toEqual([]);
      expect(run.stderr).toContain('schemaVersion: unsupported schema version "1.0.0", expected "2.0.0"');
      expect(existsSync(join(dir, "out"))).toBe(false);
    },
    TIMEOUT,
  );
});
