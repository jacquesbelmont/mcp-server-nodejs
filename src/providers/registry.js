/**
 * Provider Registry
 * Central registry for all MCP tools organized by provider
 */

export class ProviderRegistry {
  constructor() {
    this.providers = new Map()
  }

  register(name, provider) {
    if (!provider.name || !provider.tools) {
      throw new Error(`Provider must have name and tools: ${name}`)
    }
    this.providers.set(name, provider)
  }

  getEnabledProviders() {
    return Array.from(this.providers.values()).filter(p => !p.disabled)
  }

  getAllTools() {
    const tools = []
    for (const provider of this.getEnabledProviders()) {
      const providerTools = provider.tools()
      for (const tool of providerTools) {
        tools.push({
          ...tool,
          _provider: provider.name
        })
      }
    }
    return tools
  }

  async callTool(name, args, context) {
    const tool = this.findTool(name)
    if (!tool) {
      throw new Error(`Tool not found: ${name}`)
    }

    const provider = this.providers.get(tool._provider)
    if (!provider.call) {
      throw new Error(`Provider ${tool._provider} does not support tool calls`)
    }

    return provider.call(name, args, context)
  }

  findTool(name) {
    for (const provider of this.getEnabledProviders()) {
      const tools = provider.tools()
      const tool = tools.find(t => t.name === name)
      if (tool) {
        return { ...tool, _provider: provider.name }
      }
    }
    return null
  }
}
