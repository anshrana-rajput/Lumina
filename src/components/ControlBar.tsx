import { Camera, Mic, MicOff, PhoneOff, Radio, Send, Volume2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ConnectionStatus } from '../types/copilot';

interface ControlBarProps {
  status: ConnectionStatus;
  isAiSpeaking: boolean;
  micEnabled: boolean;
  micLevel: number;
  framesSent: number;
  onConnect: () => void;
  onDisconnect: () => void;
  onToggleMic: () => void;
  onSendText: (text: string) => void;
  onSnapshotNow: () => void;
}

export function ControlBar({
  status,
  isAiSpeaking,
  micEnabled,
  micLevel,
  framesSent,
  onConnect,
  onDisconnect,
  onToggleMic,
  onSendText,
  onSnapshotNow,
}: ControlBarProps) {
  const [draft, setDraft] = useState('');
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendText(draft);
    setDraft('');
  };

  return (
    <footer className="control-dock">
      <div className="tool-group">
        {!isConnected ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onConnect}
            disabled={isConnecting}
          >
            <Radio size={16} aria-hidden="true" />
            <span>{isConnecting ? 'Connecting…' : 'Start Live Session'}</span>
          </button>
        ) : (
          <button type="button" className="btn btn-danger" onClick={onDisconnect}>
            <PhoneOff size={16} aria-hidden="true" />
            <span>End</span>
          </button>
        )}

        <button
          type="button"
          className={`btn ${micEnabled ? 'btn-active' : ''}`}
          onClick={onToggleMic}
          disabled={!isConnected}
          aria-pressed={micEnabled}
        >
          {micEnabled ? <Mic size={16} aria-hidden="true" /> : <MicOff size={16} aria-hidden="true" />}
          <span>{micEnabled ? 'Mic Live' : 'Muted'}</span>
        </button>

        <div
          className="meter-track"
          role="progressbar"
          aria-label="Microphone level"
          aria-valuenow={Math.round(micLevel * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="meter-fill"
            style={{ '--level': micLevel } as React.CSSProperties}
          />
        </div>

        {isAiSpeaking && (
          <span className="speaking-pill" aria-live="polite">
            <Volume2 size={14} aria-hidden="true" />
            <span>Lumina speaking</span>
          </span>
        )}

        <button
          type="button"
          className="btn"
          onClick={onSnapshotNow}
          disabled={!isConnected}
          title="Send immediate frame"
        >
          <Camera size={15} aria-hidden="true" />
          <span className="hide-xs">Snap</span>
          <span className="frame-count">{framesSent}</span>
        </button>
      </div>

      <form className="text-prompt-form" onSubmit={handleSubmit}>
        <label htmlFor="live-text-input" className="sr-only">
          Send text message to Gemini Live
        </label>
        <input
          id="live-text-input"
          type="text"
          className="text-input"
          placeholder={
            isConnected
              ? 'Ask or say "create a card for this"…'
              : 'Start Live Session to speak or type…'
          }
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={!isConnected}
        />
        <button type="submit" className="btn" disabled={!isConnected || !draft.trim()}>
          <Send size={15} aria-hidden="true" />
          <span className="hide-xs">Send</span>
        </button>
      </form>
    </footer>
  );
}
