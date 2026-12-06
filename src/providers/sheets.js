/**
 * Sheets Provider
 * Google Sheets integration via MCP
 */

export const sheetsProvider = {
  name: 'sheets',
  prefix: 'sheets',
  disabled: false,

  tools() {
    return [
      {
        name: 'sheets_read',
        description: 'Retrieve spreadsheet records',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'sheets_preview',
        description: 'Validate and preview a new record without writing',
        inputSchema: {
          type: 'object',
          properties: {
            row: {
              type: 'array',
              items: { type: 'string' },
              minItems: 5,
              maxItems: 5
            }
          },
          required: ['row']
        }
      },
      {
        name: 'sheets_append',
        description: 'Append a record (requires ALLOW_WRITE=true)',
        inputSchema: {
          type: 'object',
          properties: {
            row: {
              type: 'array',
              items: { type: 'string' },
              minItems: 5,
              maxItems: 5
            }
          },
          required: ['row']
        }
      }
    ]
  },

  async call(name, args, { store, allowWrite } = {}) {
    if (!store) {
      throw new Error('Sheets provider requires a store')
    }

    if (name === 'sheets_read') {
      const data = await store.read()
      return { rows: data }
    }

    if (name === 'sheets_preview') {
      // Just validate, don't write
      return { row: args.row, written: false }
    }

    if (name === 'sheets_append') {
      if (!allowWrite) {
        throw new Error('Writes disabled')
      }
      return store.append(args.row)
    }

    throw new Error(`Unknown tool: ${name}`)
  }
}
