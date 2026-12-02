import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { McpServerConfig } from '@anthropic-ai/claude-agent-sdk';

/**
 * MCP servers an agent names in its `tools` (`mcp__<server>__<tool>`), taken from the repo's `.mcp.json` or the
 * user's `~/.claude.json`. Agents run with project settings only, so user-scoped servers would otherwise be missing.
 */
export async function mcpServersFor(servers: string[], repoRoot: string): Promise<Record<string, McpServerConfig>> {
  if (!servers.length) return {};
  const sources = [path.join(repoRoot, '.mcp.json'), path.join(os.homedir(), '.claude.json')];
  const found: Record<string, McpServerConfig> = {};
  for (const file of sources) {
    const config = await fs.readFile(file, 'utf8').then((t) => JSON.parse(t) as { mcpServers?: Record<string, McpServerConfig> }).catch(() => undefined);
    for (const name of servers) if (!found[name] && config?.mcpServers?.[name]) found[name] = config.mcpServers[name];
  }
  return found;
}

/** With an explicit tool list, an agent may call only the MCP tools it names; claude.ai connectors included. */
export function mcpToolAllowed(tool: string, agentTools: string[] | null): boolean {
  return !tool.startsWith('mcp__') || agentTools === null || agentTools.includes(tool);
}
