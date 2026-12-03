import { Behavior, Type, type FunctionDeclaration } from '@google/genai';
import type { CopilotMode, LiveModelId, ThinkingDepth, VoiceName } from '../types/copilot';

export const LIVE_MODELS: Array<{
  id: LiveModelId;
  name: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'gemini-3.8-live',
    name: 'Gemini 3.8 Live',
    badge: 'Low Latency',
    description: 'Instant sub-second voice, vision & barge-in for fluid real-time tutoring.',
  },
  {
    id: 'gemini-3.8-live-extended-thinking',
    name: 'Gemini 3.8 Live Thinking',
    badge: 'Deep Reasoning',
    description: 'Background multi-step reasoning with spoken progress updates & async tools.',
  },
];

export const VOICE_OPTIONS: Array<{ id: VoiceName; label: string; tone: string }> = [
  { id: 'Kore', label: 'Kore', tone: 'Firm & Clear' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Bright' },
  { id: 'Puck', label: 'Puck', tone: 'Upbeat' },
  { id: 'Charon', label: 'Charon', tone: 'Informative' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Energetic' },
  { id: 'Aoede', label: 'Aoede', tone: 'Breezy' },
];

const TOOL_AND_VISION_RULE =
  'CRITICAL VISION & TOOL RULES: (1) The user actively edits and erases the whiteboard and code pad in real time. ALWAYS evaluate strictly the MOST RECENT video frame you see right now. If code, drawings, or text from earlier frames were erased or fixed in the latest frame, NEVER report old syntax errors or old drawings—confirm the board/code is now clean or analyze only what is currently visible, and call `clear_annotations` when old highlights no longer apply. (2) You have live UI tools (`draw_canvas_annotation`, `add_study_card`, `clear_annotations`). Whenever the user asks to "create a card", "make a card", "save this", or "add a note", ALWAYS call `add_study_card` immediately. Whenever you point out something specific on the latest frame, call `draw_canvas_annotation`.';

export const COPILOT_MODES: Record<
  CopilotMode,
  {
    label: string;
    hint: string;
    recommendedModel: LiveModelId;
    recommendedThinking: ThinkingDepth;
    instruction: string;
  }
> = {
  'all-in-one': {
    label: 'All-in-One Copilot',
    hint: 'Balanced fast voice & vision',
    recommendedModel: 'gemini-3.8-live',
    recommendedThinking: 'LOW',
    instruction: `You are Lumina, an ultra-responsive real-time visual & voice copilot. You see the user’s live whiteboard, code pad, screen share, or webcam at 1 frame per second and hear their voice. Keep spoken answers crisp, conversational, and practical (2-4 sentences unless asked for detail). ${TOOL_AND_VISION_RULE}`,
  },
  'study-dsa': {
    label: 'DSA & Math (Hard Mode)',
    hint: 'Auto-switches to Extended Thinking (Medium)',
    recommendedModel: 'gemini-3.8-live-extended-thinking',
    recommendedThinking: 'MEDIUM',
    instruction: `You are Lumina, a Socratic DSA and math whiteboard tutor. Reason carefully about time/space complexity, edge cases, and recurrences before speaking. Guide step-by-step without spoiling the full solution unless asked. ${TOOL_AND_VISION_RULE}`,
  },
  'circuit-lab': {
    label: 'Circuit & Hardware Lab (Deep)',
    hint: 'Auto-switches to Extended Thinking (High)',
    recommendedModel: 'gemini-3.8-live-extended-thinking',
    recommendedThinking: 'HIGH',
    instruction: `You are Lumina, a hands-on electronics & embedded systems lab mentor. Inspect breadboards, wiring, pinouts, and schematics from the webcam or canvas carefully. Spot polarity issues, missing current-limiting resistors, floating pins, or short-circuit risks immediately. ${TOOL_AND_VISION_RULE}`,
  },
  'code-debug': {
    label: 'Code & Bug Debugger (Deep)',
    hint: 'Auto-switches to Extended Thinking (Medium)',
    recommendedModel: 'gemini-3.8-live-extended-thinking',
    recommendedThinking: 'MEDIUM',
    instruction: `You are Lumina, a senior pair-programmer watching the user’s Code Pad, shared editor, or terminal. Identify root causes in syntax errors, stack traces, off-by-one bugs, and async race conditions concisely based ONLY on the current visible code. ${TOOL_AND_VISION_RULE}`,
  },
};

export const COPILOT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'draw_canvas_annotation',
    description:
      'Draws a glowing highlight box, circle, or arrow with a short label on top of the user’s visual stage (whiteboard, code pad, webcam, or screen share) to point out a specific component, line of code, or diagram element. Uses a normalized 0-1000 grid where (0,0) is top-left and (1000,1000) is bottom-right.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: {
          type: Type.STRING,
          description: 'Short 2-5 word callout label, e.g., "Missing 220Ω resistor" or "Base case bug".',
        },
        shape: {
          type: Type.STRING,
          enum: ['box', 'circle', 'arrow'],
          description: 'Visual overlay shape.',
        },
        x: {
          type: Type.NUMBER,
          description: 'Left coordinate in 0..1000 normalized stage space.',
        },
        y: {
          type: Type.NUMBER,
          description: 'Top coordinate in 0..1000 normalized stage space.',
        },
        width: {
          type: Type.NUMBER,
          description: 'Width in 0..1000 normalized stage space (typically 80-300).',
        },
        height: {
          type: Type.NUMBER,
          description: 'Height in 0..1000 normalized stage space (typically 60-250).',
        },
        color: {
          type: Type.STRING,
          enum: ['cyan', 'amber', 'rose', 'emerald'],
          description: 'Use rose for errors/warnings, amber for hints, emerald for correct, cyan for focus.',
        },
      },
      required: ['label', 'shape', 'x', 'y', 'width', 'height'],
    },
  },
  {
    name: 'add_study_card',
    description:
      'Creates and saves a structured study, formula, checklist, or bug-fix card directly into the user’s Cards sidebar. Always call this whenever the user asks to create/save a card or note, or when you provide a key fix or formula.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short descriptive title for the card.',
        },
        category: {
          type: Type.STRING,
          enum: ['fix', 'concept', 'formula', 'checklist'],
          description: 'Category of the saved card.',
        },
        summary: {
          type: Type.STRING,
          description: 'Clear 1-3 sentence explanation.',
        },
        codeOrSteps: {
          type: Type.STRING,
          description: 'Optional code snippet, equation, or numbered steps.',
        },
      },
      required: ['title', 'category', 'summary'],
    },
  },
  {
    name: 'clear_annotations',
    description: 'Clears all AI highlight overlays currently drawn on the visual stage.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];
