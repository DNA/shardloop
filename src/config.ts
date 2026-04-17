import type { Config } from "./types.ts";
import { DEFAULT_MODEL } from "./defaults.ts";
import { homedir } from "node:os";
import { resolve } from "node:path";

export { DEFAULT_SYSTEM_PROMPT, DEFAULT_MODEL, MODELS } from "./defaults.ts";

const DEFAULTS = {
  model: DEFAULT_MODEL,
  port: 3000,
  ollamaUrl: "http://localhost:11434",
  dataDir: "~/.shardloop",
} as const;

const USAGE = `ShardLoop — Interactive Fiction Engine

Usage: shardloop [options]

Options:
  -m, --model <name>     Ollama model name (default: ${DEFAULTS.model})
  -p, --port <number>    HTTP server port (default: ${DEFAULTS.port})
      --ollama <url>     Ollama API base URL (default: ${DEFAULTS.ollamaUrl})
  -d, --data-dir <path>  Session data directory (default: ${DEFAULTS.dataDir})
  -h, --help             Show this help message`;

function expandHome(p: string): string {
  if (p.startsWith("~/") || p === "~") {
    return resolve(homedir(), p.slice(2));
  }
  return resolve(p);
}

export function parseConfig(args?: string[]): Config {
  const argv = args ?? process.argv.slice(2);

  // Check for --help / -h first
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    process.exit(0);
  }

  const get = (long: string, short?: string): string | undefined => {
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === long || (short && argv[i] === short)) {
        return argv[i + 1];
      }
    }
    return undefined;
  };

  const model =
    get("--model", "-m") ??
    process.env["SHARDLOOP_MODEL"] ??
    DEFAULTS.model;

  const portRaw =
    get("--port", "-p") ??
    process.env["SHARDLOOP_PORT"];
  const port = portRaw ? Number(portRaw) : DEFAULTS.port;

  const ollamaUrl =
    get("--ollama") ??
    process.env["SHARDLOOP_OLLAMA"] ??
    DEFAULTS.ollamaUrl;

  const dataDirRaw =
    get("--data-dir", "-d") ??
    process.env["SHARDLOOP_DATA_DIR"] ??
    DEFAULTS.dataDir;
  const dataDir = expandHome(dataDirRaw);

  return { model, port, ollamaUrl, dataDir };
}
