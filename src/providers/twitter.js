/**
 * Twitter/X Provider (Scaffold - Mock Mode)
 * Provides tools for Twitter/X operations via MCP
 */

import { z } from 'zod'

const TWITTER_MODE = process.env.TWITTER_MODE || 'mock'
const TWITTER_BEARER_TOKEN = process.env.TWITTER_BEARER_TOKEN

// Mock data
const mockPosts = [
  {
    id: '1234567890',
    author: '@jacquesbelmont',
    text: 'Building an MCP gateway for multi-agent communication',
    created_at: '2026-12-06T10:00:00Z'
  },
  {
    id: '1234567891',
    author: '@jacquesbelmont',
    text: 'Claude Code + Muse integration working!',
    created_at: '2026-12-06T09:00:00Z'
  }
]

export const twitterProvider = {
  name: 'twitter',
  prefix: 'twitter',
  disabled: !['mock', 'live'].includes(TWITTER_MODE),

  tools() {
    return [
      {
        name: 'twitter_post',
        description: 'Post a message to Twitter/X',
        inputSchema: {
          type: 'object',
          properties: {
            text: {
              type: 'string',
              description: 'Post text (1-280 characters)',
              minLength: 1,
              maxLength: 280
            }
          },
          required: ['text']
        }
      },
      {
        name: 'twitter_search_recent',
        description: 'Search recent tweets',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query',
              minLength: 1,
              maxLength: 100
            },
            limit: {
              type: 'number',
              description: 'Max results (1-100)',
              minimum: 1,
              maximum: 100,
              default: 10
            }
          },
          required: ['query']
        }
      },
      {
        name: 'twitter_profile',
        description: 'Get Twitter profile information',
        inputSchema: {
          type: 'object',
          properties: {
            username: {
              type: 'string',
              description: 'Twitter username (without @)',
              minLength: 1,
              maxLength: 50
            }
          },
          required: ['username']
        }
      }
    ]
  },

  async call(name, args) {
    // Reject if write without flag
    if (name === 'twitter_post' && !process.env.ALLOW_WRITE) {
      throw new Error('Twitter write operations are disabled (ALLOW_WRITE=false)')
    }

    if (TWITTER_MODE === 'mock') {
      return twitterProvider._callMock(name, args)
    }

    if (TWITTER_MODE === 'live') {
      if (!TWITTER_BEARER_TOKEN) {
        throw new Error('TWITTER_BEARER_TOKEN not configured')
      }
      return twitterProvider._callLive(name, args)
    }

    throw new Error('Twitter provider is disabled')
  },

  async _callMock(name, args) {
    switch (name) {
      case 'twitter_post': {
        return {
          id: `${Date.now()}`,
          text: args.text,
          created_at: new Date().toISOString(),
          mode: 'mock'
        }
      }

      case 'twitter_search_recent': {
        const limit = args.limit || 10
        return {
          results: mockPosts.slice(0, limit),
          query: args.query,
          mode: 'mock'
        }
      }

      case 'twitter_profile': {
        return {
          username: args.username,
          name: 'Mock User',
          followers: 1000,
          following: 500,
          tweets: 100,
          mode: 'mock'
        }
      }

      default:
        throw new Error(`Unknown tool: ${name}`)
    }
  },

  async _callLive(name, args) {
    // Live implementation would go here
    // For now, return error indicating not implemented
    throw new Error(`Live Twitter mode not implemented yet for ${name}`)
  }
}
