import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Code2,
  Cpu,
  Layers,
  Mic,
  PenTool,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { COPILOT_MODES } from '../lib/copilotTools';
import type { CopilotMode } from '../types/copilot';

interface LandingViewProps {
  onStartPractice: (mode?: CopilotMode, preset?: 'circuit' | 'tree' | 'code') => void;
}

const PRACTICE_TRACKS: Array<{
  mode: CopilotMode;
  preset?: 'circuit' | 'tree' | 'code';
  badge: string;
  modelNote: string;
  description: string;
  icon: typeof PenTool;
}> = [
  {
    mode: 'all-in-one',
    badge: 'Fastest',
    modelNote: 'Gemini 3.8 Live',
    description:
      'Open-ended whiteboard, camera, and screen copilot with sub-second spoken feedback and instant barge-in.',
    icon: Sparkles,
  },
  {
    mode: 'study-dsa',
    preset: 'tree',
    badge: 'Hard Mode',
    modelNote: 'Extended Thinking • Medium',
    description:
      'Practice binary trees, graphs, DP recurrences, and math proofs on the interactive board with Socratic hints.',
    icon: BrainCircuit,
  },
  {
    mode: 'circuit-lab',
    preset: 'circuit',
    badge: 'Deep Lab',
    modelNote: 'Extended Thinking • High',
    description:
      'Inspect LEDs, resistors, Arduino/ESP32 pinouts, and breadboards via webcam or schematic sketch.',
    icon: Cpu,
  },
  {
    mode: 'code-debug',
    preset: 'code',
    badge: 'Code Pad',
    modelNote: 'Extended Thinking • Medium',
    description:
      'Edit live code in the built-in Code Pad or share your IDE while Lumina spots bugs and saves fix cards.',
    icon: Code2,
  },
];

export function LandingView({ onStartPractice }: LandingViewProps) {
  return (
    <div className="landing-shell">
      <header className="landing-header">
        <div className="brand-group">
          <div className="brand-logo" aria-hidden="true">
            <Sparkles size={19} />
          </div>
          <div>
            <span className="brand-title">Lumina Live</span>
            <p className="brand-subtitle">Multimodal Study &amp; Engineering Studio</p>
          </div>
        </div>

        <nav className="landing-nav" aria-label="Primary">
          <a className="nav-link" href="#what-is-lumina">
            Overview
          </a>
          <a className="nav-link" href="#practice-tracks">
            Practice Tracks
          </a>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onStartPractice('all-in-one')}
          >
            <span>Practice Now</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </nav>
      </header>

      <main className="landing-main">
        <section className="hero-section" id="what-is-lumina">
          <div className="hero-badge">
            <Sparkles size={14} aria-hidden="true" />
            <span>Powered by Google Gemini Live API</span>
          </div>

          <h1 className="hero-title">
            Your Real-Time Voice &amp; Vision Copilot for Whiteboards, Circuits &amp; Code
          </h1>

          <p className="hero-description">
            Lumina lets you sketch problems, edit live code, share your IDE, or point a camera at
            hardware while talking naturally with an AI mentor. Interrupt mid-sentence, watch
            Lumina highlight issues directly on your board, and save structured study cards as you
            practice.
          </p>

          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-primary btn-hero"
              onClick={() => onStartPractice('all-in-one')}
            >
              <PenTool size={17} aria-hidden="true" />
              <span>Open Practice Board &amp; Materials</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn btn-hero-secondary"
              onClick={() => onStartPractice('code-debug', 'code')}
            >
              <Code2 size={17} aria-hidden="true" />
              <span>Practice with Live Code Bug</span>
            </button>
          </div>

          <div className="capability-strip">
            <div className="capability-item">
              <div className="capability-icon" aria-hidden="true">
                <Mic size={18} />
              </div>
              <div>
                <strong>Natural Two-Way Voice</strong>
                <p>16kHz mic streaming with instant barge-in so you can interrupt anytime.</p>
              </div>
            </div>
            <div className="capability-item">
              <div className="capability-icon" aria-hidden="true">
                <Layers size={18} />
              </div>
              <div>
                <strong>Board, Code, Screen &amp; Camera</strong>
                <p>Draw, write inline text, edit code live, or switch to webcam/screen share.</p>
              </div>
            </div>
            <div className="capability-item">
              <div className="capability-icon" aria-hidden="true">
                <BookOpen size={18} />
              </div>
              <div>
                <strong>Live Highlights &amp; Study Cards</strong>
                <p>Gemini draws visual callout boxes on your work and saves exportable cards.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="tracks-section" id="practice-tracks" aria-labelledby="tracks-heading">
          <div className="section-head">
            <div>
              <h2 id="tracks-heading" className="section-title">
                Choose a Practice Workspace
              </h2>
              <p className="section-subtitle">
                Pick a track to open the interactive board, starter material, and the matching Gemini
                Live model automatically.
              </p>
            </div>
          </div>

          <div className="tracks-grid">
            {PRACTICE_TRACKS.map((track) => {
              const Icon = track.icon;
              return (
                <button
                  key={track.mode}
                  type="button"
                  className="track-card"
                  onClick={() => onStartPractice(track.mode, track.preset)}
                >
                  <div className="track-card-top">
                    <span className="track-icon" aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <span className="pill-subtle">{track.badge}</span>
                  </div>
                  <strong className="track-title">{COPILOT_MODES[track.mode].label}</strong>
                  <p className="track-desc">{track.description}</p>
                  <div className="track-footer">
                    <span className="track-model">
                      <Volume2 size={13} aria-hidden="true" />
                      {track.modelNote}
                    </span>
                    <span className="track-cta">
                      Practice <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
