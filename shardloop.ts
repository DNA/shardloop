#!/usr/bin/env bun
/**
 * ShardLoop — Entry Point
 *
 * Parses CLI config, starts the HTTP server, and prints the startup banner.
 *
 * Usage: bun shardloop.ts [options]
 *   -m, --model <name>     Ollama model (default: dolphin-mistral)
 *   -p, --port <number>    Server port (default: 3000)
 *       --ollama <url>     Ollama API URL (default: http://localhost:11434)
 *   -d, --data-dir <path>  Data directory (default: ~/.shardloop)
 *   -h, --help             Show help
 */

import { parseConfig } from "./src/config.ts";
import { createServer } from "./src/server.ts";

const config = parseConfig();
const server = createServer(config);

console.log(`
  ╔══════════════════════════════════════════════╗
  ║  🔮 ShardLoop — Phase 1: "Hello Dungeon"     ║
  ╠══════════════════════════════════════════════╣
  ║                                              ║
  ║  UI:     http://localhost:${String(server.port).padEnd(5)}              ║
  ║  Model:  ${config.model.padEnd(35)}║
  ║  Ollama: ${config.ollamaUrl.padEnd(35)}║
  ║  Data:   ${config.dataDir.padEnd(35)}║
  ║                                              ║
  ╚══════════════════════════════════════════════╝
`);
