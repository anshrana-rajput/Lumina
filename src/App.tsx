import {
  ArrowLeft,
  BrainCircuit,
  HelpCircle,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlBar } from './components/ControlBar';
import { LandingView } from './components/LandingView';
import { StudioSidebar } from './components/StudioSidebar';
import { WhiteboardStage, type WhiteboardStageHandle } from './components/WhiteboardStage';
import { useGeminiLive } from './hooks/useGeminiLive';
import { COPILOT_MODES, LIVE_MODELS, VOICE_OPTIONS } from './lib/copilotTools';
import type {
  CanvasAnnotation,
  CopilotMode,
  LiveModelId,
  StudyCard,
  ThinkingDepth,
  VisualSource,
  VoiceName,
} from './types/copilot';

export function App() {
  const stageRef = useRef<WhiteboardStageHandle | null>(null);
  const helpDialogRef = useRef<HTMLDialogElement | null>(null);
  const modelDialogRef = useRef<HTMLDialogElement | null>(null);

  const [view, setView] = useState<'home' | 'studio'>('home');
  const [pendingPreset, setPendingPreset] = useState<'circuit' | 'tree' | 'code' | null>(null);

  const [mode, setMode] = useState<CopilotMode>('all-in-one');
  const [model, setModel] = useState<LiveModelId>(COPILOT_MODES['all-in-one'].recommendedModel);
  const [thinkingDepth, setThinkingDepth] = useState<ThinkingDepth>(
    COPILOT_MODES['all-in-one'].recommendedThinking,
  );
  const [voiceName, setVoiceName] = useState<VoiceName>('Kore');
  const [appliedSignature, setAppliedSignature] = useState('');

  const [source, setSource] = useState<VisualSource>('whiteboard');
  const [annotations, setAnnotations] = useState<CanvasAnnotation[]>([]);
  const [studyCards, setStudyCards] = useState<StudyCard[]>([]);
  const [serverHasKey, setServerHasKey] = useState<boolean | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const currentSignature = `${mode}|${model}|${thinkingDepth}|${voiceName}`;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data: { hasApiKey?: boolean }) => {
        setServerHasKey(Boolean(data.hasApiKey));
      })
      .catch(() => setServerHasKey(false));
  }, []);

  // Load any starter practice material once Studio view mounts
  useEffect(() => {
    if (view === 'studio' && pendingPreset) {
      const preset = pendingPreset;
      setPendingPreset(null);
      window.setTimeout(() => {
        stageRef.current?.loadPresetDiagram(preset);
      }, 60);
    }
  }, [pendingPreset, view]);

  const captureFrameBase64 = useCallback(() => {
    return stageRef.current?.captureJpegBase64() ?? null;
  }, []);

  const handleAddAnnotation = useCallback(
    (ann: CanvasAnnotation) => {
      setAnnotations((prev) => [...prev.slice(-5), ann]);
      showToast(`Stage highlight: ${ann.label}`);
    },
    [showToast],
  );

  const handleClearAnnotations = useCallback(() => {
    setAnnotations([]);
  }, []);

  const handleAddStudyCard = useCallback(
    (card: StudyCard) => {
      setStudyCards((prev) => [card, ...prev]);
      showToast(`Card saved: ${card.title}`);
    },
    [showToast],
  );

  const handleCreateManualCard = useCallback(
    (draft: Omit<StudyCard, 'id' | 'createdAt'>) => {
      const card: StudyCard = {
        ...draft,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      setStudyCards((prev) => [card, ...prev]);
      showToast(`Created card: ${card.title}`);
    },
    [showToast],
  );

  const handleDeleteCard = useCallback((id: string) => {
    setStudyCards((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const {
    status,
    interactionStatus,
    isAiSpeaking,
    micEnabled,
    micLevel,
    errorMessage,
    transcript,
    toolActivities,
    framesSent,
    connect,
    disconnect,
    reconnect,
    toggleMic,
    sendTextMessage,
    sendSnapshotNow,
    notifyVisualUpdate,
    clearError,
  } = useGeminiLive({
    mode,
    model,
    thinkingDepth,
    voiceName,
    captureFrameBase64,
    onAddAnnotation: handleAddAnnotation,
    onClearAnnotations: handleClearAnnotations,
    onAddStudyCard: handleAddStudyCard,
  });

  const isConnected = status === 'connected';
  const hasPendingConfigChanges =
    isConnected && appliedSignature !== '' && appliedSignature !== currentSignature;

  /** Automatically adapts model + thinking depth when switching modes */
  const handleModeChange = async (nextMode: CopilotMode) => {
    const preset = COPILOT_MODES[nextMode];
    setMode(nextMode);
    setModel(preset.recommendedModel);
    setThinkingDepth(preset.recommendedThinking);

    const modelLabel =
      LIVE_MODELS.find((m) => m.id === preset.recommendedModel)?.name ?? preset.recommendedModel;
    const depthSuffix =
      preset.recommendedModel === 'gemini-3.8-live-extended-thinking'
        ? ` (${preset.recommendedThinking})`
        : '';

    showToast(`${preset.label} → ${modelLabel}${depthSuffix}`);

    if (isConnected) {
      setAppliedSignature(
        `${nextMode}|${preset.recommendedModel}|${preset.recommendedThinking}|${voiceName}`,
      );
      await reconnect({
        mode: nextMode,
        model: preset.recommendedModel,
        thinkingDepth: preset.recommendedThinking,
        voiceName,
      });
    }
  };

  const handleStartPractice = (
    chosenMode: CopilotMode = 'all-in-one',
    preset?: 'circuit' | 'tree' | 'code',
  ) => {
    const modeConfig = COPILOT_MODES[chosenMode];
    setMode(chosenMode);
    setModel(modeConfig.recommendedModel);
    setThinkingDepth(modeConfig.recommendedThinking);
    if (preset) {
      setPendingPreset(preset);
    }
    setView('studio');
  };

  const handleConnect = async () => {
    setAppliedSignature(currentSignature);
    await connect();
  };

  const handleApplyAndReconnect = async () => {
    setAppliedSignature(currentSignature);
    await reconnect();
  };

  const activeModelMeta = LIVE_MODELS.find((m) => m.id === model) ?? LIVE_MODELS[0];

  if (view === 'home') {
    return (
      <>
        <LandingView onStartPractice={handleStartPractice} />
        {toast && (
          <div className="toast-banner" role="status" aria-live="polite">
            <Sparkles size={14} aria-hidden="true" />
            <span>{toast}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand-group">
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => setView('home')}
            aria-label="Back to Lumina overview"
            title="Back to Overview"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span className="hide-xs">Overview</span>
          </button>
          <div className="brand-logo" aria-hidden="true">
            <Sparkles size={18} />
          </div>
          <div>
            <h1 className="brand-title">Lumina Practice Studio</h1>
            <p className="brand-subtitle">{COPILOT_MODES[mode].hint}</p>
          </div>
        </div>

        <div className="header-controls">
          <label htmlFor="mode-select" className="sr-only">
            Practice mode
          </label>
          <select
            id="mode-select"
            className="select-field"
            value={mode}
            onChange={(e) => void handleModeChange(e.target.value as CopilotMode)}
            title="Practice mode (auto-selects optimal Gemini model)"
          >
            {(Object.keys(COPILOT_MODES) as CopilotMode[]).map((k) => (
              <option key={k} value={k}>
                {COPILOT_MODES[k].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn model-trigger-btn"
            onClick={() => modelDialogRef.current?.showModal()}
            title="Configure Gemini Live model, thinking depth, and voice"
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>{activeModelMeta.name}</span>
            <span className="pill-subtle">
              {model === 'gemini-3.8-live-extended-thinking' ? `${thinkingDepth} • ` : ''}
              {voiceName}
            </span>
          </button>

          {hasPendingConfigChanges && (
            <button
              type="button"
              className="btn btn-primary btn-compact"
              onClick={() => void handleApplyAndReconnect()}
            >
              <RefreshCw size={13} aria-hidden="true" />
              Apply Changes
            </button>
          )}

          {interactionStatus === 'IN_PROGRESS' && (
            <span className="thinking-badge" aria-live="polite">
              <BrainCircuit size={14} aria-hidden="true" />
              <span>Reasoning…</span>
            </span>
          )}

          <span className="status-pill" aria-live="polite">
            <span className={`status-dot ${status}`} aria-hidden="true" />
            <span>
              {status === 'connected'
                ? 'Live'
                : status === 'connecting'
                  ? 'Connecting'
                  : status === 'error'
                    ? 'Error'
                    : 'Ready'}
            </span>
          </span>

          <button
            type="button"
            className="btn btn-compact"
            onClick={() => helpDialogRef.current?.showModal()}
            aria-label="Multi-device and demo guide"
          >
            <HelpCircle size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      {serverHasKey === false && (
        <div className="error-banner" role="alert">
          <span>
            <code>GEMINI_API_KEY</code> is missing in <code>.env</code>. Copy{' '}
            <code>.env.example</code> to <code>.env</code>, add your key, and restart the server.
          </span>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => helpDialogRef.current?.showModal()}
          >
            Setup Guide
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="error-banner" role="alert">
          <span>{errorMessage}</span>
          <button type="button" className="btn btn-compact" onClick={clearError}>
            Dismiss
          </button>
        </div>
      )}

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          <Sparkles size={14} aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      <main className="workspace-grid">
        <WhiteboardStage
          ref={stageRef}
          source={source}
          onSourceChange={setSource}
          annotations={annotations}
          onClearAnnotations={handleClearAnnotations}
          onVisualUpdate={notifyVisualUpdate}
        />

        <StudioSidebar
          transcript={transcript}
          studyCards={studyCards}
          toolActivities={toolActivities}
          isConnected={isConnected}
          onCreateManualCard={handleCreateManualCard}
          onDeleteCard={handleDeleteCard}
          onLoadMaterial={(preset) => stageRef.current?.loadPresetDiagram(preset)}
          onSendQuickPrompt={sendTextMessage}
        />
      </main>

      <ControlBar
        status={status}
        isAiSpeaking={isAiSpeaking}
        micEnabled={micEnabled}
        micLevel={micLevel}
        framesSent={framesSent}
        onConnect={() => void handleConnect()}
        onDisconnect={() => void disconnect()}
        onToggleMic={() => void toggleMic()}
        onSendText={sendTextMessage}
        onSnapshotNow={sendSnapshotNow}
      />

      {/* Model, Reasoning & Voice Selection Modal */}
      <dialog ref={modelDialogRef} className="modal-dialog" closedby="any">
        <div className="modal-header">
          <h2 style={{ fontSize: '1.08rem' }}>Model &amp; Voice Configuration</h2>
          <form method="dialog">
            <button type="submit" className="btn btn-compact" aria-label="Close model settings">
              <X size={16} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="config-section">
          <h3 className="config-label">Gemini Live Model</h3>
          <div className="model-cards-grid">
            {LIVE_MODELS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`model-option-card ${model === item.id ? 'selected' : ''}`}
                onClick={() => setModel(item.id)}
              >
                <div className="model-option-head">
                  <strong>{item.name}</strong>
                  <span className="pill-subtle">{item.badge}</span>
                </div>
                <p className="model-option-desc">{item.description}</p>
                <code className="model-option-id">{item.id}</code>
              </button>
            ))}
          </div>
        </div>

        {model === 'gemini-3.8-live-extended-thinking' && (
          <div className="config-section">
            <h3 className="config-label">Background Thinking Depth</h3>
            <div className="tool-group" role="group" aria-label="Thinking depth">
              {(['LOW', 'MEDIUM', 'HIGH'] as ThinkingDepth[]).map((depth) => (
                <button
                  key={depth}
                  type="button"
                  className={`btn ${thinkingDepth === depth ? 'btn-active' : ''}`}
                  onClick={() => setThinkingDepth(depth)}
                >
                  {depth}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="config-section">
          <h3 className="config-label">Voice Persona</h3>
          <div className="voice-grid">
            {VOICE_OPTIONS.map((v) => (
              <button
                key={v.id}
                type="button"
                className={`btn ${voiceName === v.id ? 'btn-active' : ''}`}
                onClick={() => setVoiceName(v.id)}
              >
                <span>{v.label}</span>
                <span className="pill-subtle">{v.tone}</span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
          {isConnected && appliedSignature !== currentSignature ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                modelDialogRef.current?.close();
                void handleApplyAndReconnect();
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Apply &amp; Reconnect
            </button>
          ) : (
            <form method="dialog">
              <button type="submit" className="btn btn-primary">
                Done
              </button>
            </form>
          )}
        </div>
      </dialog>

      {/* Pitch & Multi-Device Guide Modal */}
      <dialog ref={helpDialogRef} className="modal-dialog" closedby="any">
        <div className="modal-header">
          <h2 style={{ fontSize: '1.08rem' }}>Studio &amp; Multi-Device Guide</h2>
          <form method="dialog">
            <button type="submit" className="btn btn-compact" aria-label="Close dialog">
              <X size={16} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="scenario-grid">
          <div className="scenario-card">
            <strong>1. Practice Materials + Board</strong>
            <p className="scenario-text">
              Open the <strong>Materials</strong> tab in the right panel to load Circuit, Binary
              Tree, or Async Bug exercises onto the Board or Code Pad, or draw and type directly.
            </p>
          </div>
          <div className="scenario-card">
            <strong>2. Mode-Based Model Switching</strong>
            <p className="scenario-text">
              Switching to <strong>DSA &amp; Math (Hard Mode)</strong>,{' '}
              <strong>Circuit &amp; Hardware Lab</strong>, or{' '}
              <strong>Code &amp; Bug Debugger</strong> automatically upgrades the model to{' '}
              <code>gemini-3.8-live-extended-thinking</code>.
            </p>
          </div>
          <div className="scenario-card">
            <strong>3. Phones &amp; Tablets</strong>
            <p className="scenario-text">
              Vite listens on your LAN. Mobile browsers require <strong>HTTPS</strong> (e.g. a
              Cloudflare Tunnel or ngrok URL) for microphone/camera permissions; on the host laptop,{' '}
              <code>http://localhost:5173</code> works directly.
            </p>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export default App;
