export type CopilotMode = 'all-in-one' | 'study-dsa' | 'circuit-lab' | 'code-debug';

export type VisualSource = 'whiteboard' | 'code' | 'screen' | 'webcam';

export type LiveModelId = 'gemini-3.8-live' | 'gemini-3.8-live-extended-thinking';

export type ThinkingDepth = 'LOW' | 'MEDIUM' | 'HIGH';

export type VoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir' | 'Aoede';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type InteractionStatus = 'IDLE' | 'IN_PROGRESS';

export interface BoardTextItem {
  id: string;
  canvasX: number;
  canvasY: number;
  leftPct: number;
  topPct: number;
  text: string;
  color: string;
  fontSize: number;
}

export interface CanvasAnnotation {
  id: string;
  label: string;
  shape: 'box' | 'circle' | 'arrow';
  /** Normalized coordinates (0..1000) relative to the visual stage */
  x: number;
  y: number;
  width: number;
  height: number;
  color: 'cyan' | 'amber' | 'rose' | 'emerald';
  createdAt: number;
}

export interface StudyCard {
  id: string;
  title: string;
  category: 'fix' | 'concept' | 'formula' | 'checklist';
  summary: string;
  codeOrSteps?: string;
  createdAt: number;
}

export interface TranscriptEntry {
  id: string;
  speaker: 'user' | 'gemini' | 'system';
  text: string;
  timestamp: number;
}

export interface ToolActivity {
  id: string;
  name: string;
  argsSummary: string;
  timestamp: number;
}
