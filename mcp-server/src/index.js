#!/usr/bin/env node
// Vstopna točka: MCP strežnik ServisDesk prek stdio (zažene ga agent, npr. Claude Code iz .mcp.json).
// Pozor: stdout je rezerviran za protokol MCP – za izpise uporabljaj samo console.error.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createApiClient } from "./api-client.js";
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";

const config = loadConfig();
const api = createApiClient(config);
const server = createServer(api);

await server.connect(new StdioServerTransport());

console.error(`ServisDesk MCP strežnik teče (backend: ${config.apiUrl}).`);
