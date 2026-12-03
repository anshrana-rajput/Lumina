import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  type LiveConnectConfig,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PcmAudioPlayer, PcmMicRecorder } from '../lib/audio';
import { COPILOT_FUNCTION_DECLARATIONS, COPILOT_MODES } from '../lib/copilotTools';
import type {
  CanvasAnnotation,
  ConnectionStatus,
  CopilotMode,
  InteractionStatus,
  LiveModelId,
  StudyCard,
  ThinkingDepth,
  ToolActivity,
  TranscriptEntry,
  VoiceName,
} from '../types/copilot';

interface UseGeminiLiveOptions {
  mode: CopilotMode;
  model: LiveModelId;
  thinkingDepth: ThinkingDepth;
  voiceName: VoiceName;
  captureFrameBase64: () => string | null;
  onAddAnnotation: (ann: CanvasAnnotation) => void;
  onClearAnnotations: () => void;
  onAddStudyCard: (card: StudyCard) => void;
}

const THINKING_LEVEL_MAP: Record<ThinkingDepth, ThinkingLevel> = {
  LOW: ThinkingLevel.LOW,
  MEDIUM: ThinkingLevel.MEDIUM,
  HIGH: ThinkingLevel.HIGH,
};

export function useGeminiLive({
  mode,
  model,
  thinkingDepth,
  voiceName,
  captureFrameBase64,
  onAddAnnotation,
  onClearAnnotations,
  onAddStudyCard,
}: UseGeminiLiveOptions) {
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [interactionStatus, setInteractionStatus] = useState<InteractionStatus>('IDLE');
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [toolActivities, setToolActivities] = useState<ToolActivity[]>([]);
  const [framesSent, setFramesSent] = useState(0);

  const sessionRef = useRef<Session | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const recorderRef = useRef<PcmMicRecorder | null>(null);
  const videoTimerRef = useRef<number | null>(null);
  const resumptionHandleRef = useRef<string | null>(null);
  const micEnabledRef = useRef(false);
  const captureFrameRef = useRef(captureFrameBase64);
  captureFrameRef.current = captureFrameBase64;

  const appendTranscript = useCallback(
    (speaker: TranscriptEntry['speaker'], text: string, mergeIfSameSpeaker = false) => {
      if (!text.trim()) return;
      setTranscript((prev) => {
        if (mergeIfSameSpeaker && prev.length > 0 && prev[prev.length - 1].speaker === speaker) {
          const last = prev[prev.length - 1];
          const needsSpace =
            last.text.length > 0 &&
            !last.text.endsWith(' ') &&
            !text.startsWith(' ') &&
            !/^[.,!?;:]/.test(text);
          const updated = {
            ...last,
            text: `${last.text}${needsSpace ? ' ' : ''}${text}`,
            timestamp: Date.now(),
          };
          return [...prev.slice(0, -1), updated];
        }
        return [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            speaker,
            text: text.trimStart(),
            timestamp: Date.now(),
          },
        ];
      });
    },
    [],
  );

  const handleServerMessage = useCallback(
    (message: LiveServerMessage) => {
      const msgWithExtras = message as LiveServerMessage & {
        interactionStatus?: InteractionStatus;
      };

      if (msgWithExtras.interactionStatus) {
        setInteractionStatus(msgWithExtras.interactionStatus);
      }

      if (message.sessionResumptionUpdate?.newHandle) {
        resumptionHandleRef.current = message.sessionResumptionUpdate.newHandle;
      }

      const content = message.serverContent;
      if (content) {
        if (content.interrupted) {
          playerRef.current?.clearQueue();
        }

        if (content.modelTurn?.parts) {
          for (const part of content.modelTurn.parts) {
            if (part.inlineData?.data) {
              playerRef.current?.enqueueBase64Pcm(part.inlineData.data);
            }
          }
        }

        if (content.inputTranscription?.text) {
          appendTranscript('user', content.inputTranscription.text, true);
        }
        if (content.outputTranscription?.text) {
          appendTranscript('gemini', content.outputTranscription.text, true);
        }

        if (content.turnComplete && model === 'gemini-3.8-live') {
          setInteractionStatus('IDLE');
        }
      }

      if (message.toolCall?.functionCalls && sessionRef.current) {
        const functionResponses = message.toolCall.functionCalls.map((call) => {
          const args = (call.args ?? {}) as Record<string, unknown>;
          const id = call.id ?? call.name ?? 'tool';
          const name = call.name ?? 'unknown';

          setToolActivities((prev) => [
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name,
              argsSummary: JSON.stringify(args),
              timestamp: Date.now(),
            },
            ...prev.slice(0, 29),
          ]);

          if (name === 'draw_canvas_annotation') {
            const ann: CanvasAnnotation = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              label: String(args.label ?? 'Look here'),
              shape: (['box', 'circle', 'arrow'].includes(String(args.shape))
                ? args.shape
                : 'box') as CanvasAnnotation['shape'],
              x: Math.max(0, Math.min(920, Number(args.x ?? 150))),
              y: Math.max(0, Math.min(920, Number(args.y ?? 150))),
              width: Math.max(60, Math.min(800, Number(args.width ?? 220))),
              height: Math.max(50, Math.min(800, Number(args.height ?? 160))),
              color: (['cyan', 'amber', 'rose', 'emerald'].includes(String(args.color))
                ? args.color
                : 'cyan') as CanvasAnnotation['color'],
              createdAt: Date.now(),
            };
            onAddAnnotation(ann);
            appendTranscript('system', `Highlighted "${ann.label}" on stage.`);
            return {
              id,
              name,
              response: { result: `Highlighted "${ann.label}" on the visual stage.` },
            };
          }

          if (name === 'add_study_card') {
            const card: StudyCard = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: String(args.title ?? 'Session Note'),
              category: (['fix', 'concept', 'formula', 'checklist'].includes(String(args.category))
                ? args.category
                : 'concept') as StudyCard['category'],
              summary: String(args.summary ?? ''),
              codeOrSteps: args.codeOrSteps ? String(args.codeOrSteps) : undefined,
              createdAt: Date.now(),
            };
            onAddStudyCard(card);
            appendTranscript('system', `Saved card: "${card.title}"`);
            return {
              id,
              name,
              response: { result: `Card "${card.title}" created and saved to sidebar.` },
            };
          }

          if (name === 'clear_annotations') {
            onClearAnnotations();
            return {
              id,
              name,
              response: { result: 'All annotations cleared.' },
            };
          }

          return {
            id,
            name,
            response: { error: `Unknown tool: ${name}` },
          };
        });

        sessionRef.current.sendToolResponse({ functionResponses });
      }
    },
    [appendTranscript, model, onAddAnnotation, onAddStudyCard, onClearAnnotations],
  );

  const handleServerMessageRef = useRef(handleServerMessage);
  handleServerMessageRef.current = handleServerMessage;

  const stopMediaLoops = useCallback(async () => {
    if (videoTimerRef.current !== null) {
      window.clearInterval(videoTimerRef.current);
      videoTimerRef.current = null;
    }
    micEnabledRef.current = false;
    setMicEnabled(false);
    setMicLevel(0);
    setIsAiSpeaking(false);
    if (recorderRef.current) {
      await recorderRef.current.stop();
      recorderRef.current = null;
    }
    if (playerRef.current) {
      await playerRef.current.close();
      playerRef.current = null;
    }
  }, []);

  const disconnect = useCallback(async () => {
    await stopMediaLoops();
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {
        // Ignore close errors
      }
      sessionRef.current = null;
    }
    setStatus('disconnected');
    setInteractionStatus('IDLE');
  }, [stopMediaLoops]);

  const connect = useCallback(
    async (overrides?: {
      mode?: CopilotMode;
      model?: LiveModelId;
      thinkingDepth?: ThinkingDepth;
      voiceName?: VoiceName;
    }) => {
      const targetMode = overrides?.mode ?? mode;
      const targetModel = overrides?.model ?? model;
      const targetThinking = overrides?.thinkingDepth ?? thinkingDepth;
      const targetVoice = overrides?.voiceName ?? voiceName;

      setErrorMessage(null);
      setStatus('connecting');

      const player = new PcmAudioPlayer(setIsAiSpeaking);
      player.unlock();
      playerRef.current = player;

      try {
        const tokenRes = await fetch('/api/ephemeral-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: targetModel }),
        });

        const tokenData = (await tokenRes.json()) as {
          token?: string;
          model?: string;
          error?: string;
        };

        if (!tokenRes.ok || !tokenData.token) {
          throw new Error(tokenData.error ?? 'Failed to obtain Gemini Live ephemeral token.');
        }

        const ai = new GoogleGenAI({
          apiKey: tokenData.token,
          httpOptions: { apiVersion: 'v1beta' },
        });

        const liveConfig: LiveConnectConfig = {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: targetVoice },
            },
          },
          systemInstruction: {
            parts: [{ text: COPILOT_MODES[targetMode].instruction }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          sessionResumption: resumptionHandleRef.current
            ? { handle: resumptionHandleRef.current }
            : {},
          contextWindowCompression: { slidingWindow: {} },
          tools: [{ functionDeclarations: COPILOT_FUNCTION_DECLARATIONS }],
        };

        if (targetModel === 'gemini-3.8-live-extended-thinking') {
          liveConfig.thinkingConfig = {
            thinkingLevel: THINKING_LEVEL_MAP[targetThinking],
          };
        }

        const session = await ai.live.connect({
          model: targetModel,
          config: liveConfig,
          callbacks: {
            onopen: () => {
              setStatus('connected');
              appendTranscript(
                'system',
                `Connected to ${targetModel} (${targetVoice}) • ${COPILOT_MODES[targetMode].label}.`,
              );
            },
            onmessage: (msg: LiveServerMessage) => handleServerMessageRef.current(msg),
            onerror: (err: ErrorEvent) => {
              setErrorMessage(err.message || 'Live WebSocket error occurred.');
              setStatus('error');
            },
            onclose: (event: CloseEvent) => {
              setStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
              setIsAiSpeaking(false);
              if (event.reason) {
                appendTranscript('system', `Session closed: ${event.reason}`);
              }
            },
          },
        });

        sessionRef.current = session;

        videoTimerRef.current = window.setInterval(() => {
          if (!sessionRef.current) return;
          const base64Jpeg = captureFrameRef.current();
          if (base64Jpeg) {
            sessionRef.current.sendRealtimeInput({
              video: { data: base64Jpeg, mimeType: 'image/jpeg' },
            });
            setFramesSent((c) => c + 1);
          }
        }, 1000);

        try {
          const recorder = new PcmMicRecorder();
          await recorder.start(
            (base64Pcm) => {
              if (!micEnabledRef.current || !sessionRef.current) return;
              sessionRef.current.sendRealtimeInput({
                audio: { data: base64Pcm, mimeType: 'audio/pcm;rate=16000' },
              });
            },
            (level) => {
              setMicLevel(micEnabledRef.current ? level : 0);
            },
          );
          recorderRef.current = recorder;
          micEnabledRef.current = true;
          setMicEnabled(true);
        } catch (micErr) {
          appendTranscript(
            'system',
            `Microphone unavailable (${micErr instanceof Error ? micErr.message : 'permission denied'}). You can still type or stream visuals.`,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to start Gemini Live session.';
        setErrorMessage(msg);
        setStatus('error');
        await stopMediaLoops();
      }
    },
    [appendTranscript, mode, model, stopMediaLoops, thinkingDepth, voiceName],
  );

  const reconnect = useCallback(
    async (overrides?: {
      mode?: CopilotMode;
      model?: LiveModelId;
      thinkingDepth?: ThinkingDepth;
      voiceName?: VoiceName;
    }) => {
      resumptionHandleRef.current = null;
      await disconnect();
      await connect(overrides);
    },
    [connect, disconnect],
  );

  const toggleMic = useCallback(async () => {
    if (status !== 'connected') return;

    if (!recorderRef.current) {
      try {
        const recorder = new PcmMicRecorder();
        await recorder.start(
          (base64Pcm) => {
            if (!micEnabledRef.current || !sessionRef.current) return;
            sessionRef.current.sendRealtimeInput({
              audio: { data: base64Pcm, mimeType: 'audio/pcm;rate=16000' },
            });
          },
          (level) => setMicLevel(micEnabledRef.current ? level : 0),
        );
        recorderRef.current = recorder;
        micEnabledRef.current = true;
        setMicEnabled(true);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not enable microphone.');
      }
      return;
    }

    const next = !micEnabledRef.current;
    micEnabledRef.current = next;
    setMicEnabled(next);
    if (!next) {
      setMicLevel(0);
      sessionRef.current?.sendRealtimeInput({ audioStreamEnd: true });
    }
  }, [status]);

  const sendTextMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !sessionRef.current || status !== 'connected') return;
      if (model === 'gemini-3.8-live-extended-thinking') {
        setInteractionStatus('IN_PROGRESS');
      }
      appendTranscript('user', trimmed);
      sessionRef.current.sendRealtimeInput({ text: trimmed });
    },
    [appendTranscript, model, status],
  );

  const sendSnapshotNow = useCallback(() => {
    if (!sessionRef.current || status !== 'connected') return;
    const frame = captureFrameRef.current();
    if (frame) {
      sessionRef.current.sendRealtimeInput({
        video: { data: frame, mimeType: 'image/jpeg' },
      });
      setFramesSent((c) => c + 1);
    }
  }, [status]);

  /**
   * Called when the user erases ink, clears the board, or edits/deletes code.
   * Sends an immediate fresh frame + silent context marker (turnComplete: false)
   * so Gemini forgets erased syntax errors from earlier frames.
   */
  const notifyVisualUpdate = useCallback(
    (note: string, cleared = false) => {
      if (!sessionRef.current || status !== 'connected') return;
      const frame = captureFrameRef.current();
      if (frame) {
        sessionRef.current.sendRealtimeInput({
          video: { data: frame, mimeType: 'image/jpeg' },
        });
        setFramesSent((c) => c + 1);
      }
      if (cleared) {
        sessionRef.current.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `[System visual update: ${note} Ignore any earlier code or drawings from previous frames and evaluate strictly the newest frame.]`,
                },
              ],
            },
          ],
          turnComplete: false,
        });
      }
    },
    [status],
  );

  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, [disconnect]);

  return {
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
    clearError: () => setErrorMessage(null),
  };
}
