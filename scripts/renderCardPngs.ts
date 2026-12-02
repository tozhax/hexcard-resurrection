/// <reference types="node" />
/**
 * PNG helper of the HexCard power (spec 07 Requirement 16.12, design §PNG helper):
 *
 *   npm run render:card-pngs -- <stack file> <output folder>              # scale 1
 *   npm run render:card-pngs -- <stack file> <output folder> --scale 2
 *
 * Starts the committed server file `powers/hexcard/server/hexcard-mcp.mjs` as `mcp.json` starts it
 * (`process.execPath` with the `args` of `mcp.json`, `${PLUGIN_ROOT}` replaced by the power folder),
 * calls `validate_stack` with `hexstack` true and `render_card` for every card, and writes into the
 * output folder, which must lie outside the repository:
 *
 *   stack.hexstack   the `.hexstack` text of the `validate_stack` result
 *   card-<n>.png     the image content of the n-th `render_card` result, Base64-decoded
 *   card-<n>.json    the text content of the n-th `render_card` result
 *
 * No file is written unless every call succeeded and the server exited with status 0. Relative paths
 * are resolved against INIT_CWD, the folder `npm run` was started in. The helper is not part of the
 * power: the build script bundles only src/power/main.ts, and no module under src/ imports it.
 * src/power/__tests__/renderCardPngs.test.ts calls renderCardPngs() directly.
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root, from this script's import.meta.url. */
export const REPO_ROOT: string = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const POWER_DIR = join(REPO_ROOT, "powers", "hexcard");

const NAME = "render:card-pngs";
const USAGE = `${NAME}: usage: npm run ${NAME} -- <stack file> <output folder> [--scale 1|2]`;
/** Longest wait for one answer of the server. */
const ANSWER_TIMEOUT_MS = 60_000;

export interface PngHelperRun {
  /** The exit status: 0 when every file is written, otherwise 1. */
  status: 0 | 1;
  /** Lines for standard output: one per card, only when status is 0. */
  stdout: string[];
  /** Lines for standard error: the reason when status is 1. */
  stderr: string[];
  /** Absolute paths of the files written, in writing order. */
  written: string[];
}

const failed = (stderr: string[], written: string[] = []): PngHelperRun => ({ status: 1, stdout: [], stderr, written });
const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

interface HelperArguments {
  stackFile: string;
  outputFolder: string;
  scale: 1 | 2;
}

/** The two paths, absolute against `cwd`, and the scale; null for a usage error. */
function parseArguments(argv: readonly string[], cwd: string): HelperArguments | null {
  const paths: string[] = [];
  let scale: 1 | 2 = 1;
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--scale") {
      const value = argv[++index];
      if (value !== "1" && value !== "2") return null;
      scale = value === "2" ? 2 : 1;
    } else if (argument.startsWith("-")) {
      return null;
    } else {
      paths.push(argument);
    }
  }
  if (paths.length !== 2) return null;
  return { stackFile: resolve(cwd, paths[0]), outputFolder: resolve(cwd, paths[1]), scale };
}

/** `path` (absolute) with the symbolic links of its longest existing prefix resolved. */
function resolveLinks(path: string): string {
  const missing: string[] = [];
  let existing = path;
  while (!existsSync(existing)) {
    const parent = dirname(existing);
    if (parent === existing) break;
    missing.unshift(basename(existing));
    existing = parent;
  }
  return join(realpathSync(existing), ...missing);
}

/** True when `folder` (absolute) is the repository root or lies inside it, symbolic links resolved. */
function isInsideRepository(folder: string): boolean {
  const root = realpathSync(REPO_ROOT);
  const real = resolveLinks(folder);
  return real === root || real.startsWith(root + sep);
}

interface ToolAnswer {
  isError: boolean;
  /** The first content's text, unchanged. */
  text: string;
  /** That text, parsed. */
  payload: Record<string, unknown>;
  /** The Base64 data of the image/png content, when there is one. */
  image: string | undefined;
}

interface JsonRpcAnswer {
  id?: unknown;
  result?: { isError?: unknown; content?: { type?: unknown; text?: unknown; data?: unknown; mimeType?: unknown }[] };
  error?: { code?: unknown; message?: unknown };
}

interface Pending {
  id: number;
  resolve: (answer: JsonRpcAnswer) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** The committed server file as a child process, called one request at a time. */
class ServerSession {
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly closed: Promise<string>;
  private buffer = "";
  private stderrText = "";
  private nextId = 1;
  private pending: Pending | null = null;
  private failure: string | null = null;
  private exited = false;

  constructor() {
    const mcp = JSON.parse(readFileSync(join(POWER_DIR, "mcp.json"), "utf8")) as { mcpServers: { hexcard: { args: string[] } } };
    const args = mcp.mcpServers.hexcard.args.map((argument) => argument.split("${PLUGIN_ROOT}").join(POWER_DIR));
    this.child = spawn(process.execPath, args, { stdio: "pipe" });
    this.child.stdout.setEncoding("utf8");
    this.child.stderr.setEncoding("utf8");
    this.child.stdin.on("error", () => {
      // An early exit is reported through `closed` and the pending request.
    });
    this.child.stderr.on("data", (text: string) => {
      this.stderrText += text;
    });
    this.child.stdout.on("data", (text: string) => this.onOutput(text));
    /** Resolves with the exit status, or the signal name, once the process has ended. */
    this.closed = new Promise((done) => {
      this.child.on("error", (error) => {
        this.exited = true;
        this.fail(`the server could not be started: ${error.message}`);
        done("not started");
      });
      this.child.on("close", (code, signal) => {
        const status = code === null ? String(signal) : String(code);
        this.exited = true;
        this.fail(`the server exited with status ${status} before it answered`);
        done(status);
      });
    });
  }

  private onOutput(text: string): void {
    this.buffer += text;
    for (let at = this.buffer.indexOf("\n"); at >= 0; at = this.buffer.indexOf("\n")) {
      const line = this.buffer.slice(0, at);
      this.buffer = this.buffer.slice(at + 1);
      let answer: JsonRpcAnswer;
      try {
        answer = JSON.parse(line) as JsonRpcAnswer;
      } catch {
        this.fail("the server wrote a line that is not JSON");
        return;
      }
      const pending = this.pending;
      if (pending === null || answer.id !== pending.id) {
        this.fail("the server wrote an answer to no pending request");
        return;
      }
      clearTimeout(pending.timer);
      this.pending = null;
      pending.resolve(answer);
    }
  }

  /** Rejects the pending request and every later one with `reason`. */
  private fail(reason: string): void {
    this.failure ??= reason;
    const pending = this.pending;
    if (pending === null) return;
    clearTimeout(pending.timer);
    this.pending = null;
    pending.reject(new Error(reason));
  }

  private async request(method: string, params: Record<string, unknown>, label: string): Promise<JsonRpcAnswer> {
    if (this.failure !== null) throw new Error(this.failure);
    const id = this.nextId++;
    const answer = await new Promise<JsonRpcAnswer>((resolveAnswer, reject) => {
      const timer = setTimeout(() => this.fail(`the server did not answer ${label} within 60 s`), ANSWER_TIMEOUT_MS);
      this.pending = { id, resolve: resolveAnswer, reject, timer };
      this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
    if (answer.error !== undefined) {
      throw new Error(`the server answered ${label} with JSON-RPC error ${String(answer.error.code)}: ${String(answer.error.message)}`);
    }
    return answer;
  }

  /** `initialize` with protocol version 2025-11-25, then `notifications/initialized`. */
  async initialize(): Promise<void> {
    await this.request(
      "initialize",
      { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: NAME, version: "0" } },
      "initialize",
    );
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  }

  async callTool(name: string, args: Record<string, unknown>, label: string): Promise<ToolAnswer> {
    const answer = await this.request("tools/call", { name, arguments: args }, label);
    const content = answer.result?.content ?? [];
    const text = content[0]?.type === "text" ? content[0].text : undefined;
    if (typeof text !== "string") throw new Error(`the ${label} result has no text content`);
    const payload = JSON.parse(text) as Record<string, unknown>;
    const image = content.find((item) => item.type === "image" && item.mimeType === "image/png")?.data;
    return { isError: answer.result?.isError === true, text, payload, image: typeof image === "string" ? image : undefined };
  }

  /** Closes the server's standard input and waits for its exit status. */
  finish(): Promise<string> {
    this.child.stdin.end();
    return this.closed;
  }

  /** Ends a server that is still running and waits for it. */
  stop(): Promise<string> {
    if (!this.exited) this.child.kill();
    return this.closed;
  }

  stderrLines(): string[] {
    return this.stderrText.split("\n").filter((line) => line !== "");
  }
}

interface RenderedCard {
  id: string;
  name: string;
  png: Buffer;
  json: string;
}

type ServerOutcome = { ok: true; hexstack: string; cards: RenderedCard[] } | { ok: false; stderr: string[] };

/** The `errors` entries of a refused or error result, one per line, then the `errorsNotShown` count. */
function errorLines(payload: Record<string, unknown>): string[] {
  const errors = Array.isArray(payload.errors) ? payload.errors.map(String) : [];
  const notShown = payload.errorsNotShown === undefined ? [] : [`errorsNotShown: ${String(payload.errorsNotShown)}`];
  return [...errors, ...notShown];
}

/** Runs every call and keeps every answer in memory; writes nothing. */
async function callServer(stack: string, scale: 1 | 2): Promise<ServerOutcome> {
  const server = new ServerSession();
  try {
    await server.initialize();
    const checked = await server.callTool("validate_stack", { stack, hexstack: true }, "validate_stack");
    if (checked.isError || checked.payload.ok !== true) {
      await server.stop();
      const what = checked.isError ? "returned an error result" : "refused the stack";
      return { ok: false, stderr: [`${NAME}: validate_stack ${what}:`, ...errorLines(checked.payload)] };
    }
    const hexstack = checked.payload.hexstack;
    const count = (checked.payload.stack as { cards?: unknown } | undefined)?.cards;
    if (typeof hexstack !== "string") throw new Error("the validate_stack result has no hexstack text");
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1) throw new Error("the validate_stack result has no card count");

    const cards: RenderedCard[] = [];
    for (let n = 1; n <= count; n++) {
      const label = `render_card card ${n}`;
      const rendered = await server.callTool("render_card", { stack, card: n, scale }, label);
      if (rendered.isError || rendered.payload.ok !== true) {
        await server.stop();
        return { ok: false, stderr: [`${NAME}: ${label} returned an error result:`, ...errorLines(rendered.payload)] };
      }
      const card = rendered.payload.card as { id?: unknown; name?: unknown } | undefined;
      if (typeof card?.id !== "string" || typeof card.name !== "string") throw new Error(`the ${label} result has no card id and name`);
      if (rendered.image === undefined) throw new Error(`the ${label} result has no image/png content`);
      cards.push({ id: card.id, name: card.name, png: Buffer.from(rendered.image, "base64"), json: rendered.text });
    }

    const status = await server.finish();
    if (status !== "0") return { ok: false, stderr: [`${NAME}: the server exited with status ${status}`, ...server.stderrLines()] };
    return { ok: true, hexstack, cards };
  } catch (error) {
    await server.stop();
    return { ok: false, stderr: [`${NAME}: ${errorText(error)}`, ...server.stderrLines()] };
  }
}

/** Writes the files in order. A file with the same name, or a link with that name, is replaced. */
function writeFiles(folder: string, hexstack: string, cards: readonly RenderedCard[]): PngHelperRun {
  const written: string[] = [];
  try {
    mkdirSync(folder, { recursive: true });
  } catch (error) {
    return failed([`${NAME}: cannot create the output folder ${folder}: ${errorText(error)}`]);
  }
  const files: [string, string | Buffer][] = [["stack.hexstack", hexstack]];
  cards.forEach((card, index) => files.push([`card-${index + 1}.png`, card.png], [`card-${index + 1}.json`, card.json]));
  for (const [name, data] of files) {
    const path = join(folder, name);
    try {
      rmSync(path, { force: true });
      writeFileSync(path, data);
    } catch (error) {
      return failed([`${NAME}: cannot write ${path}: ${errorText(error)}`], written);
    }
    written.push(path);
  }
  const stdout = cards.map(
    (card, index) => `card ${index + 1}/${cards.length} ${JSON.stringify(card.id)} ${JSON.stringify(card.name)} ${join(folder, `card-${index + 1}.png`)}`,
  );
  return { status: 0, stdout, stderr: [], written };
}

/** Reads the arguments, checks the output folder, runs the server and writes the files. Prints nothing and never ends the process. */
export async function renderCardPngs(argv: readonly string[], cwd: string): Promise<PngHelperRun> {
  const parsed = parseArguments(argv, cwd);
  if (parsed === null) return failed([USAGE]);
  const { stackFile, outputFolder, scale } = parsed;
  try {
    if (isInsideRepository(outputFolder)) return failed([`${NAME}: the output folder must be outside the repository: ${outputFolder}`]);
  } catch (error) {
    return failed([`${NAME}: cannot check the output folder ${outputFolder}: ${errorText(error)}`]);
  }
  let stack: string;
  try {
    stack = readFileSync(stackFile, "utf8");
  } catch (error) {
    return failed([`${NAME}: cannot read the stack file: ${errorText(error)}`]);
  }
  const outcome = await callServer(stack, scale);
  if (!outcome.ok) return failed(outcome.stderr);
  return writeFiles(outputFolder, outcome.hexstack, outcome.cards);
}

/** `npm run render:card-pngs`: renderCardPngs(argv, INIT_CWD or process.cwd()), prints the lines and sets process.exitCode. */
export async function main(argv: readonly string[]): Promise<void> {
  const run = await renderCardPngs(argv, process.env.INIT_CWD || process.cwd());
  for (const line of run.stdout) process.stdout.write(`${line}\n`);
  for (const line of run.stderr) process.stderr.write(`${line}\n`);
  process.exitCode = run.status;
}
