import { getAiClient } from './_client.js';

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export default function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ configured: Boolean(getAiClient()) });
}
