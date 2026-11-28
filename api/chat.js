// Vercel serverless function: POST /api/chat
import { askGuide } from '../lib/chat.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const { messages } = req.body || {};
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown';
    const reply = await askGuide(messages || [], ip);
    res.status(200).json({ reply });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
