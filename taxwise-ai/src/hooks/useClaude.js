import { useState } from 'react'
import Anthropic from '@anthropic-ai/sdk'

const SYSTEM_PROMPT = `You are TaxWise AI, an expert CPA assistant specializing in US personal and small business taxes.
You help users understand tax laws, identify deductions, prepare for filing, and navigate the IRS system.
Always be accurate, cite relevant IRS publications or tax code sections when helpful, and remind users to
consult a licensed CPA for complex situations. Keep responses clear and practical.`

export default function useClaude() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function sendMessage(messages) {
    const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY
    if (!apiKey) {
      setError('Missing VITE_ANTHROPIC_API_KEY in .env')
      return null
    }

    setLoading(true)
    setError(null)

    try {
      const client = new Anthropic({
        apiKey,
        dangerouslyAllowBrowser: true,
      })

      const response = await client.messages.create({
        model: 'claude-opus-4-8',
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: messages.map(({ role, content }) => ({ role, content })),
      })

      return response.content[0]?.text ?? null
    } catch (err) {
      setError(err.message)
      return null
    } finally {
      setLoading(false)
    }
  }

  return { sendMessage, loading, error }
}
