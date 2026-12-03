import { GoogleGenAI } from '@google/genai';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
});

/**
 * Mints a short-lived Ephemeral Token so browser/mobile clients can stream
 * audio/video directly to Gemini Live API over WebSockets without exposing GEMINI_API_KEY.
 */
app.post('/api/ephemeral-token', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in .env on the server.',
    });
    return;
  }

  const requestedModel = req.body?.model;
  const model =
    requestedModel === 'gemini-3.8-live-extended-thinking'
      ? 'gemini-3.8-live-extended-thinking'
      : 'gemini-3.8-live';

  try {
    const client = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1beta' },
    });

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const token = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    res.json({
      token: token.name,
      model,
      expireTime,
    });
  } catch (err) {
    console.error('Failed to mint ephemeral token:', err);
    const message = err instanceof Error ? err.message : 'Unknown error creating token';
    res.status(500).json({ error: message });
  }
});

if (process.env.NODE_ENV === 'production') {
  const distPath = path.resolve(__dirname, '..', 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`Lumina Live API server listening on http://localhost:${port}`);
});
