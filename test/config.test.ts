import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { parseConfig, DEFAULT_SYSTEM_PROMPT } from "../src/config.ts";

const home = homedir();

// Snapshot and restore env vars around each test
const ENV_KEYS = [
  "SHARDLOOP_MODEL",
  "SHARDLOOP_PORT",
  "SHARDLOOP_OLLAMA",
  "SHARDLOOP_DATA_DIR",
] as const;

let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
});

describe("parseConfig", () => {
  it("returns defaults when no args or env vars are set", () => {
    const config = parseConfig([]);
    expect(config.model).toBe("dolphin-mistral");
    expect(config.port).toBe(3000);
    expect(config.ollamaUrl).toBe("http://localhost:11434");
    expect(config.dataDir).toBe(resolve(home, ".shardloop"));
  });

  it("parses --model flag", () => {
    const config = parseConfig(["--model", "llama3"]);
    expect(config.model).toBe("llama3");
  });

  it("parses --port flag", () => {
    const config = parseConfig(["--port", "8080"]);
    expect(config.port).toBe(8080);
  });

  it("parses --ollama flag", () => {
    const config = parseConfig(["--ollama", "http://gpu-box:11434"]);
    expect(config.ollamaUrl).toBe("http://gpu-box:11434");
  });

  it("parses --data-dir flag", () => {
    const config = parseConfig(["--data-dir", "/tmp/shardloop"]);
    expect(config.dataDir).toBe("/tmp/shardloop");
  });

  it("parses short flags -m, -p, -d", () => {
    const config = parseConfig(["-m", "mistral", "-p", "4000", "-d", "/opt/data"]);
    expect(config.model).toBe("mistral");
    expect(config.port).toBe(4000);
    expect(config.dataDir).toBe("/opt/data");
  });

  it("reads from env vars when no CLI args", () => {
    process.env["SHARDLOOP_MODEL"] = "gemma2";
    process.env["SHARDLOOP_PORT"] = "9999";
    process.env["SHARDLOOP_OLLAMA"] = "http://remote:11434";
    process.env["SHARDLOOP_DATA_DIR"] = "/var/shardloop";

    const config = parseConfig([]);
    expect(config.model).toBe("gemma2");
    expect(config.port).toBe(9999);
    expect(config.ollamaUrl).toBe("http://remote:11434");
    expect(config.dataDir).toBe("/var/shardloop");
  });

  it("CLI args take precedence over env vars", () => {
    process.env["SHARDLOOP_MODEL"] = "from-env";
    process.env["SHARDLOOP_PORT"] = "1111";

    const config = parseConfig(["--model", "from-cli", "--port", "2222"]);
    expect(config.model).toBe("from-cli");
    expect(config.port).toBe(2222);
  });

  it("expands ~ in dataDir from CLI", () => {
    const config = parseConfig(["--data-dir", "~/my-shardloop"]);
    expect(config.dataDir).toBe(resolve(home, "my-shardloop"));
  });

  it("expands ~ in dataDir from env var", () => {
    process.env["SHARDLOOP_DATA_DIR"] = "~/custom-dir";
    const config = parseConfig([]);
    expect(config.dataDir).toBe(resolve(home, "custom-dir"));
  });

  it("expands bare ~ to home directory", () => {
    const config = parseConfig(["--data-dir", "~"]);
    expect(config.dataDir).toBe(home);
  });

  it("ignores unknown flags without crashing", () => {
    const config = parseConfig(["--unknown", "value", "--model", "phi3"]);
    expect(config.model).toBe("phi3");
    // all other defaults intact
    expect(config.port).toBe(3000);
    expect(config.ollamaUrl).toBe("http://localhost:11434");
  });
});

describe("DEFAULT_SYSTEM_PROMPT", () => {
  it("is a non-empty string", () => {
    expect(typeof DEFAULT_SYSTEM_PROMPT).toBe("string");
    expect(DEFAULT_SYSTEM_PROMPT.length).toBeGreaterThan(100);
  });

  it("contains key storyteller instructions", () => {
    expect(DEFAULT_SYSTEM_PROMPT).toContain("master storyteller");
    expect(DEFAULT_SYSTEM_PROMPT).toContain("second person");
  });
});
