# Lumina Live Copilot

Lumina is a platform where users can practice code, mathematics, flowcharts, or other work while an AI tutor reviews it in real time, points out mistakes by voice, and saves study cards.

Real-time **voice + vision** mentor for **whiteboards, circuits, and live code**, built for **MLH Hack Days LPU (Best Use of the Google Gemini API)**.

## What It Does
- **Zero-Key-Leak Ephemeral Auth**: Express backend mints short-lived Ephemeral Tokens via `client.authTokens.create()` (`v1beta`), so the React browser client streams 16kHz PCM audio + 1fps JPEG video directly to Gemini Live API over WebSockets.
- **3-in-1 Visual Stage**: Switch seamlessly between an **Interactive Engineering Whiteboard**, **Live Screen Share** (IDE/terminal), and **Webcam** (breadboards/notebooks).
- **Natural Barge-In**: Uses an `AudioWorklet` for 16kHz PCM mic capture and a 24kHz PCM playback queue that flushes immediately on `serverContent.interrupted`.
- **Non-Blocking Live Tool Calling**: Gemini actively draws animated callout boxes on your visual stage (`draw_canvas_annotation`) and saves structured fix/formula cards (`add_study_card`) to your exportable Markdown sidebar.
- **Dual Model Support**: Switch between `gemini-3.8-live` (sub-second voice response) and `gemini-3.8-live-extended-thinking` (background reasoning with `interactionStatus` tracking).

## Quick Start

1. Copy `.env.example` to `.env` and add your Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey):
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and start both API + Vite dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173`, plug in headphones (prevents speaker-to-mic echo), and click **Start Live Session**.

---

## MLH Hack Days LPU Submission Copy (Ready to Paste)

- **Project Name**: Lumina Live Copilot
- **Technologies Used**: `React 19`, `TypeScript`, `Vite`, `Node.js`, `Express`, `Web Audio API (AudioWorklet)`, `HTML5 Canvas`, `MediaDevices (getUserMedia / getDisplayMedia)`, `@google/genai`
- **AI Your Project Calls**: `Google Gemini Live API` (`gemini-3.8-live`, `gemini-3.8-live-extended-thinking`), `Ephemeral Auth Tokens`, `Non-Blocking Function Calling`, `Input & Output Audio Transcription`
