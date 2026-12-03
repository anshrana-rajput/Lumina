import {
  ArrowUpRight,
  Camera,
  Check,
  Code2,
  Download,
  Eraser,
  Highlighter,
  MonitorUp,
  PenTool,
  RotateCcw,
  Sparkles,
  Square,
  SwitchCamera,
  Trash2,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { BoardTextItem, CanvasAnnotation, VisualSource } from '../types/copilot';

type DrawTool = 'pen' | 'highlighter' | 'rect' | 'arrow' | 'eraser' | 'text';

const PALETTE = ['#38bdf8', '#f472b6', '#facc15', '#34d399', '#f8fafc'];
const STROKE_SIZES = [
  { id: 'sm', label: 'S', width: 3 },
  { id: 'md', label: 'M', width: 5.5 },
  { id: 'lg', label: 'L', width: 10 },
] as const;

const ANNOTATION_COLORS: Record<CanvasAnnotation['color'], string> = {
  cyan: '#22d3ee',
  amber: '#fbbf24',
  rose: '#fb7185',
  emerald: '#34d399',
};

const DEFAULT_BUGGY_CODE = `// Edit this code directly — Gemini sees every change live!
async function fetchUsers(ids) {
  const results = [];
  ids.forEach(async (id) => {
    const user = await api.getUser(id);
    results.push(user);
  });
  return results; // Bug: returns [] before awaits finish
}`;

interface InlineTextDraft {
  editingId?: string;
  canvasX: number;
  canvasY: number;
  leftPct: number;
  topPct: number;
  value: string;
}

export interface WhiteboardStageHandle {
  captureJpegBase64: () => string | null;
  loadPresetDiagram: (preset: 'circuit' | 'tree' | 'code') => void;
}

interface WhiteboardStageProps {
  source: VisualSource;
  onSourceChange: (source: VisualSource) => void;
  annotations: CanvasAnnotation[];
  onClearAnnotations: () => void;
  onVisualUpdate?: (note: string, cleared?: boolean) => void;
}

export const WhiteboardStage = forwardRef<WhiteboardStageHandle, WhiteboardStageProps>(
  function WhiteboardStage(
    { source, onSourceChange, annotations, onClearAnnotations, onVisualUpdate },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const offscreenRef = useRef<HTMLCanvasElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const inlineInputRef = useRef<HTMLTextAreaElement | null>(null);

    const [tool, setTool] = useState<DrawTool>('pen');
    const [color, setColor] = useState(PALETTE[0]);
    const [strokeSize, setStrokeSize] = useState<number>(STROKE_SIZES[1].width);
    const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
    const [isDrawing, setIsDrawing] = useState(false);
    const [mediaError, setMediaError] = useState<string | null>(null);
    const [textItems, setTextItems] = useState<BoardTextItem[]>([]);
    const [inlineText, setInlineText] = useState<InlineTextDraft | null>(null);

    // Editable Live Code Pad state
    const [codeLanguage, setCodeLanguage] = useState('JavaScript');
    const [codeText, setCodeText] = useState(DEFAULT_BUGGY_CODE);
    const codeDebounceRef = useRef<number | null>(null);

    const historyRef = useRef<ImageData[]>([]);
    const startPtRef = useRef<{ x: number; y: number } | null>(null);
    const snapshotBeforeShapeRef = useRef<ImageData | null>(null);

    const canScreenShare =
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getDisplayMedia === 'function';

    const clearInkLayer = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.clearRect(0, 0, w, h);
    }, []);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = 1280;
      const h = 720;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        clearInkLayer(ctx, w, h);
        historyRef.current = [ctx.getImageData(0, 0, w, h)];
      }
    }, [clearInkLayer]);

    useEffect(() => {
      if (inlineText) {
        requestAnimationFrame(() => inlineInputRef.current?.focus());
      }
    }, [inlineText]);

    const stopStream = useCallback(() => {
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) {
          t.stop();
        }
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    }, []);

    useEffect(() => {
      let cancelled = false;
      setMediaError(null);

      async function attachSource() {
        stopStream();
        if (source === 'whiteboard' || source === 'code') return;

        if (!navigator.mediaDevices) {
          setMediaError('Camera/Screen access requires HTTPS or localhost in this browser.');
          onSourceChange('whiteboard');
          return;
        }

        try {
          const stream =
            source === 'webcam'
              ? await navigator.mediaDevices.getUserMedia({
                  video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: { ideal: facingMode },
                  },
                  audio: false,
                })
              : await navigator.mediaDevices.getDisplayMedia({
                  video: { frameRate: { ideal: 5, max: 15 } },
                  audio: false,
                });

          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          streamRef.current = stream;
          const [videoTrack] = stream.getVideoTracks();
          if (videoTrack) {
            videoTrack.onended = () => {
              onSourceChange('whiteboard');
            };
          }

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play();
          }
        } catch (err) {
          if (!cancelled) {
            setMediaError(
              err instanceof Error
                ? err.message
                : `Could not open ${source}. Falling back to Whiteboard.`,
            );
            onSourceChange('whiteboard');
          }
        }
      }

      void attachSource();
      return () => {
        cancelled = true;
      };
    }, [facingMode, onSourceChange, source, stopStream]);

    useEffect(() => stopStream, [stopStream]);

    const saveHistory = useCallback(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (historyRef.current.length > 30) {
        historyRef.current.shift();
      }
    }, []);

    const handleUndo = useCallback(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || historyRef.current.length <= 1) return;
      historyRef.current.pop();
      const prev = historyRef.current[historyRef.current.length - 1];
      if (prev) ctx.putImageData(prev, 0, 0);
      onVisualUpdate?.('User undid last stroke on whiteboard.', false);
    }, [onVisualUpdate]);

    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inlineText) {
          const activeTag = document.activeElement?.tagName;
          if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
            e.preventDefault();
            handleUndo();
          }
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleUndo, inlineText]);

    const handleClear = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      setInlineText(null);
      setTextItems([]);
      clearInkLayer(ctx, canvas.width, canvas.height);
      saveHistory();
      onClearAnnotations();
      window.setTimeout(() => {
        onVisualUpdate?.('The whiteboard was completely cleared and is now blank.', true);
      }, 30);
    };

    const drawDotGridBackground = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#090e18';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
      const step = (28 * w) / 1280;
      for (let x = step; x < w; x += step) {
        for (let y = step; y < h; y += step) {
          ctx.fillRect(x, y, 1.4, 1.4);
        }
      }
    };

    const handleExportPng = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const ctx = out.getContext('2d');
      if (!ctx) return;

      drawDotGridBackground(ctx, out.width, out.height);
      ctx.drawImage(canvas, 0, 0);
      for (const item of textItems) {
        ctx.save();
        ctx.fillStyle = item.color;
        ctx.font = `600 ${item.fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textBaseline = 'top';
        const lineHeight = item.fontSize * 1.3;
        item.text.split('\n').forEach((line, idx) => {
          ctx.fillText(line, item.canvasX, item.canvasY + idx * lineHeight);
        });
        ctx.restore();
      }

      const a = document.createElement('a');
      a.href = out.toDataURL('image/png');
      a.download = `lumina-board-${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
    };

    const commitInlineText = useCallback(
      (draft: InlineTextDraft | null) => {
        if (!draft) return;
        const trimmed = draft.value.trimEnd();
        setInlineText(null);

        const fontSize = strokeSize >= 9 ? 32 : strokeSize >= 5 ? 24 : 19;

        if (!trimmed) {
          if (draft.editingId) {
            setTextItems((prev) => prev.filter((item) => item.id !== draft.editingId));
            window.setTimeout(() => {
              onVisualUpdate?.('User deleted text/code from the whiteboard.', true);
            }, 30);
          }
          return;
        }

        if (draft.editingId) {
          setTextItems((prev) =>
            prev.map((item) =>
              item.id === draft.editingId ? { ...item, text: trimmed, color } : item,
            ),
          );
          window.setTimeout(() => {
            onVisualUpdate?.('User edited existing text/code on the whiteboard.', true);
          }, 30);
          return;
        }

        const newItem: BoardTextItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          canvasX: draft.canvasX,
          canvasY: draft.canvasY,
          leftPct: draft.leftPct,
          topPct: draft.topPct,
          text: trimmed,
          color,
          fontSize,
        };
        setTextItems((prev) => [...prev, newItem]);
        window.setTimeout(() => {
          onVisualUpdate?.('User added new text/code on the whiteboard.', false);
        }, 30);
      },
      [color, onVisualUpdate, strokeSize],
    );

    const openEditTextItem = (item: BoardTextItem) => {
      if (source !== 'whiteboard') return;
      setInlineText({
        editingId: item.id,
        canvasX: item.canvasX,
        canvasY: item.canvasY,
        leftPct: item.leftPct,
        topPct: item.topPct,
        value: item.text,
      });
    };

    const handleDeleteTextItem = (id: string) => {
      setTextItems((prev) => prev.filter((t) => t.id !== id));
      setInlineText(null);
      window.setTimeout(() => {
        onVisualUpdate?.('User removed written code/text from the whiteboard.', true);
      }, 30);
    };

    const getCanvasCoords = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const leftPct = Math.max(2, Math.min(82, ((e.clientX - rect.left) / rect.width) * 100));
      const topPct = Math.max(2, Math.min(84, ((e.clientY - rect.top) / rect.height) * 100));
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height,
        leftPct,
        topPct,
      };
    };

    const drawArrow = (
      ctx: CanvasRenderingContext2D,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
    ) => {
      const headLen = Math.max(14, strokeSize * 3);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6),
      );
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6),
      );
      ctx.stroke();
    };

    const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (source !== 'whiteboard') return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      if (inlineText) {
        commitInlineText(inlineText);
        return;
      }

      const pt = getCanvasCoords(e);

      if (tool === 'text') {
        setInlineText({
          canvasX: pt.x,
          canvasY: pt.y,
          leftPct: pt.leftPct,
          topPct: pt.topPct,
          value: '',
        });
        return;
      }

      canvas.setPointerCapture(e.pointerId);
      setIsDrawing(true);
      startPtRef.current = { x: pt.x, y: pt.y };

      if (tool === 'rect' || tool === 'arrow') {
        snapshotBeforeShapeRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
      } else {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
      }
    };

    const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!isDrawing || source !== 'whiteboard') return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || !startPtRef.current) return;

      const pt = getCanvasCoords(e);

      if ((tool === 'rect' || tool === 'arrow') && snapshotBeforeShapeRef.current) {
        ctx.putImageData(snapshotBeforeShapeRef.current, 0, 0);
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = color;
        ctx.lineWidth = strokeSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (tool === 'rect') {
          ctx.strokeRect(
            startPtRef.current.x,
            startPtRef.current.y,
            pt.x - startPtRef.current.x,
            pt.y - startPtRef.current.y,
          );
        } else {
          drawArrow(ctx, startPtRef.current.x, startPtRef.current.y, pt.x, pt.y);
        }
        ctx.restore();
        return;
      }

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (tool === 'eraser') {
        // Erase ONLY the transparent ink layer so background dots stay intact
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0, 0, 0, 1)';
        ctx.lineWidth = strokeSize * 5.5;
      } else if (tool === 'highlighter') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.24;
        ctx.lineWidth = strokeSize * 4;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = color;
        ctx.lineWidth = strokeSize;
      }
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
    };

    const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!isDrawing) return;
      const canvas = canvasRef.current;
      if (canvas?.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      setIsDrawing(false);
      startPtRef.current = null;
      snapshotBeforeShapeRef.current = null;
      saveHistory();

      if (tool === 'eraser') {
        onVisualUpdate?.('User rubbed out strokes on the whiteboard with the eraser.', true);
      }
    };

    const handleInlineKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setInlineText(null);
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commitInlineText(inlineText);
      }
    };

    const handleCodeChange = (nextCode: string) => {
      setCodeText(nextCode);
      if (codeDebounceRef.current !== null) {
        window.clearTimeout(codeDebounceRef.current);
      }
      codeDebounceRef.current = window.setTimeout(() => {
        const isBlank = nextCode.trim().length === 0;
        onVisualUpdate?.(
          isBlank
            ? 'The Code Pad was cleared and has no code now.'
            : 'The user edited the code in the Code Pad.',
          isBlank,
        );
      }, 450);
    };

    const drawPreset = useCallback(
      (preset: 'circuit' | 'tree' | 'code') => {
        setInlineText(null);
        onClearAnnotations();

        if (preset === 'code') {
          onSourceChange('code');
          setCodeLanguage('JavaScript');
          setCodeText(DEFAULT_BUGGY_CODE);
          window.setTimeout(() => {
            onVisualUpdate?.('Loaded sample JavaScript async bug into the Code Pad.', true);
          }, 50);
          return;
        }

        onSourceChange('whiteboard');
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        clearInkLayer(ctx, canvas.width, canvas.height);
        ctx.save();
        ctx.lineWidth = 3.5;

        if (preset === 'circuit') {
          ctx.strokeStyle = '#38bdf8';
          ctx.strokeRect(120, 220, 170, 120);
          ctx.beginPath();
          ctx.moveTo(290, 280);
          ctx.lineTo(540, 280);
          ctx.strokeStyle = '#facc15';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(600, 280, 52, 0, Math.PI * 2);
          ctx.strokeStyle = '#f472b6';
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(652, 280);
          ctx.lineTo(900, 280);
          ctx.lineTo(900, 420);
          ctx.strokeStyle = '#94a3b8';
          ctx.stroke();

          // Load labels as editable text objects so user can edit them directly!
          setTextItems([
            {
              id: 'preset-c-title',
              canvasX: 70,
              canvasY: 50,
              leftPct: 5.5,
              topPct: 7,
              text: 'LED Circuit Check (5V Arduino Pin 9)',
              color: '#f8fafc',
              fontSize: 24,
            },
            {
              id: 'preset-c-pin',
              canvasX: 150,
              canvasY: 268,
              leftPct: 11.7,
              topPct: 37.2,
              text: '5V Pin 9',
              color: '#f8fafc',
              fontSize: 22,
            },
            {
              id: 'preset-c-wire',
              canvasX: 300,
              canvasY: 230,
              leftPct: 23.4,
              topPct: 32,
              text: 'Direct Wire (No Resistor?)',
              color: '#facc15',
              fontSize: 21,
            },
            {
              id: 'preset-c-led',
              canvasX: 525,
              canvasY: 350,
              leftPct: 41,
              topPct: 48.6,
              text: 'LED (2V, 20mA)',
              color: '#f472b6',
              fontSize: 21,
            },
            {
              id: 'preset-c-gnd',
              canvasX: 875,
              canvasY: 435,
              leftPct: 68.3,
              topPct: 60.4,
              text: 'GND',
              color: '#94a3b8',
              fontSize: 22,
            },
          ]);
        } else {
          const drawNode = (x: number, y: number, stroke = '#38bdf8') => {
            ctx.beginPath();
            ctx.arc(x, y, 36, 0, Math.PI * 2);
            ctx.fillStyle = '#171e2e';
            ctx.fill();
            ctx.strokeStyle = stroke;
            ctx.stroke();
          };
          const line = (x1: number, y1: number, x2: number, y2: number) => {
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = '#64748b';
            ctx.stroke();
          };
          line(600, 170, 400, 310);
          line(600, 170, 800, 310);
          line(400, 310, 290, 470);
          line(400, 310, 510, 470);
          line(800, 310, 910, 470);
          drawNode(600, 170);
          drawNode(400, 310);
          drawNode(800, 310);
          drawNode(290, 470);
          drawNode(510, 470);
          drawNode(910, 470, '#f472b6');

          setTextItems([
            {
              id: 'preset-t-title',
              canvasX: 70,
              canvasY: 50,
              leftPct: 5.5,
              topPct: 7,
              text: 'Binary Tree — Invert / Max Depth?',
              color: '#38bdf8',
              fontSize: 24,
            },
            { id: 't-10', canvasX: 584, canvasY: 156, leftPct: 45.6, topPct: 21.7, text: '10', color: '#f8fafc', fontSize: 22 },
            { id: 't-5', canvasX: 392, canvasY: 296, leftPct: 30.6, topPct: 41.1, text: '5', color: '#f8fafc', fontSize: 22 },
            { id: 't-15', canvasX: 784, canvasY: 296, leftPct: 61.3, topPct: 41.1, text: '15', color: '#f8fafc', fontSize: 22 },
            { id: 't-2', canvasX: 282, canvasY: 456, leftPct: 22, topPct: 63.3, text: '2', color: '#f8fafc', fontSize: 22 },
            { id: 't-7', canvasX: 502, canvasY: 456, leftPct: 39.2, topPct: 63.3, text: '7', color: '#f8fafc', fontSize: 22 },
            { id: 't-20', canvasX: 894, canvasY: 456, leftPct: 69.8, topPct: 63.3, text: '20', color: '#f472b6', fontSize: 22 },
          ]);
        }
        ctx.restore();
        saveHistory();
        window.setTimeout(() => {
          onVisualUpdate?.(`Loaded ${preset} diagram onto whiteboard.`, true);
        }, 50);
      },
      [clearInkLayer, onClearAnnotations, onSourceChange, onVisualUpdate, saveHistory],
    );

    useImperativeHandle(
      ref,
      () => ({
        captureJpegBase64: () => {
          if (!offscreenRef.current) {
            offscreenRef.current = document.createElement('canvas');
            offscreenRef.current.width = 960;
            offscreenRef.current.height = 540;
          }
          const out = offscreenRef.current;
          const outCtx = out.getContext('2d');
          if (!outCtx) return null;

          if (source === 'whiteboard') {
            const canvas = canvasRef.current;
            if (!canvas) return null;
            drawDotGridBackground(outCtx, out.width, out.height);
            outCtx.drawImage(canvas, 0, 0, out.width, out.height);

            const scaleX = out.width / canvas.width;
            const scaleY = out.height / canvas.height;
            for (const item of textItems) {
              outCtx.save();
              outCtx.fillStyle = item.color;
              const scaledFont = Math.max(12, Math.round(item.fontSize * scaleY));
              outCtx.font = `600 ${scaledFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
              outCtx.textBaseline = 'top';
              const lineHeight = scaledFont * 1.3;
              item.text.split('\n').forEach((line, idx) => {
                outCtx.fillText(line, item.canvasX * scaleX, item.canvasY * scaleY + idx * lineHeight);
              });
              outCtx.restore();
            }
          } else if (source === 'code') {
            outCtx.fillStyle = '#090e18';
            outCtx.fillRect(0, 0, out.width, out.height);
            outCtx.fillStyle = '#141b2b';
            outCtx.fillRect(0, 0, out.width, 38);
            outCtx.fillStyle = '#22d3ee';
            outCtx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
            outCtx.textBaseline = 'middle';
            outCtx.fillText(`CODE PAD (${codeLanguage})`, 18, 19);

            const lines = codeText.split('\n');
            outCtx.font = '500 16px ui-monospace, SFMono-Regular, Menlo, monospace';
            outCtx.textBaseline = 'top';
            lines.slice(0, 22).forEach((line, idx) => {
              const y = 52 + idx * 21;
              outCtx.fillStyle = '#475569';
              outCtx.fillText(String(idx + 1).padStart(2, ' '), 14, y);
              outCtx.fillStyle = '#e2e8f0';
              outCtx.fillText(line.slice(0, 88), 48, y);
            });
          } else {
            const video = videoRef.current;
            if (!video || video.readyState < 2) return null;
            outCtx.fillStyle = '#000';
            outCtx.fillRect(0, 0, out.width, out.height);
            outCtx.drawImage(video, 0, 0, out.width, out.height);
          }

          const dataUrl = out.toDataURL('image/jpeg', 0.8);
          return dataUrl.split(',')[1] ?? null;
        },
        loadPresetDiagram: drawPreset,
      }),
      [codeLanguage, codeText, drawPreset, source, textItems],
    );

    const codeLineCount = Math.max(1, codeText.split('\n').length);

    return (
      <section className="stage-panel" aria-label="Visual Stage">
        <div className="stage-toolbar">
          <div className="tool-group" role="group" aria-label="Visual input source">
            <button
              type="button"
              className={`btn ${source === 'whiteboard' ? 'btn-active' : ''}`}
              onClick={() => onSourceChange('whiteboard')}
            >
              <PenTool size={15} aria-hidden="true" />
              <span>Board</span>
            </button>
            <button
              type="button"
              className={`btn ${source === 'code' ? 'btn-active' : ''}`}
              onClick={() => onSourceChange('code')}
            >
              <Code2 size={15} aria-hidden="true" />
              <span>Code Pad</span>
            </button>
            {canScreenShare && (
              <button
                type="button"
                className={`btn ${source === 'screen' ? 'btn-active' : ''}`}
                onClick={() => onSourceChange('screen')}
              >
                <MonitorUp size={15} aria-hidden="true" />
                <span>Screen</span>
              </button>
            )}
            <button
              type="button"
              className={`btn ${source === 'webcam' ? 'btn-active' : ''}`}
              onClick={() => onSourceChange('webcam')}
            >
              <Camera size={15} aria-hidden="true" />
              <span>Camera</span>
            </button>
            {source === 'webcam' && (
              <button
                type="button"
                className="btn"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                title="Flip front/back camera"
                aria-label="Flip camera"
              >
                <SwitchCamera size={15} aria-hidden="true" />
              </button>
            )}
          </div>

          {source === 'whiteboard' && (
            <div className="tool-group" role="group" aria-label="Whiteboard drawing tools">
              <button
                type="button"
                className={`btn ${tool === 'pen' ? 'btn-active' : ''}`}
                onClick={() => setTool('pen')}
                aria-label="Pen tool"
                title="Pen"
              >
                <PenTool size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`btn ${tool === 'highlighter' ? 'btn-active' : ''}`}
                onClick={() => setTool('highlighter')}
                aria-label="Highlighter tool"
                title="Highlighter"
              >
                <Highlighter size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`btn ${tool === 'arrow' ? 'btn-active' : ''}`}
                onClick={() => setTool('arrow')}
                aria-label="Arrow tool"
                title="Arrow"
              >
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`btn ${tool === 'rect' ? 'btn-active' : ''}`}
                onClick={() => setTool('rect')}
                aria-label="Rectangle tool"
                title="Rectangle"
              >
                <Square size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`btn ${tool === 'text' ? 'btn-active' : ''}`}
                onClick={() => setTool('text')}
                aria-label="Direct text tool"
                title="Click board to write or click existing text to edit"
              >
                <TypeIcon size={14} aria-hidden="true" />
                <span className="hide-xs">Text</span>
              </button>
              <button
                type="button"
                className={`btn ${tool === 'eraser' ? 'btn-active' : ''}`}
                onClick={() => setTool('eraser')}
                aria-label="Eraser tool"
                title="Eraser (keeps background dots)"
              >
                <Eraser size={14} aria-hidden="true" />
              </button>

              <span className="toolbar-divider" aria-hidden="true" />

              {STROKE_SIZES.map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  className={`btn btn-compact ${strokeSize === sz.width ? 'btn-active' : ''}`}
                  onClick={() => setStrokeSize(sz.width)}
                  aria-label={`Stroke size ${sz.label}`}
                  title={`Size ${sz.label}`}
                >
                  {sz.label}
                </button>
              ))}

              <span className="toolbar-divider" aria-hidden="true" />

              <div className="swatch-row" role="group" aria-label="Brush color">
                {PALETTE.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    className={`color-swatch ${color === swatch ? 'active' : ''}`}
                    aria-label={`Color ${swatch}`}
                    onClick={() => {
                      setColor(swatch);
                      if (tool === 'eraser') setTool('pen');
                    }}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>

              <button
                type="button"
                className="btn"
                onClick={handleUndo}
                aria-label="Undo stroke"
                title="Undo (Ctrl+Z)"
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleExportPng}
                aria-label="Download board PNG"
                title="Save board PNG"
              >
                <Download size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleClear}
                aria-label="Clear board"
                title="Clear board"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {source === 'code' && (
            <div className="tool-group" role="group" aria-label="Code pad tools">
              <select
                className="select-field"
                value={codeLanguage}
                onChange={(e) => setCodeLanguage(e.target.value)}
                aria-label="Programming language"
              >
                <option value="JavaScript">JavaScript</option>
                <option value="TypeScript">TypeScript</option>
                <option value="Python">Python</option>
                <option value="C++">C++</option>
                <option value="Arduino / C">Arduino / C</option>
              </select>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => handleCodeChange(DEFAULT_BUGGY_CODE)}
              >
                Sample Bug
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => {
                  setCodeText('');
                  onClearAnnotations();
                  window.setTimeout(() => {
                    onVisualUpdate?.('The Code Pad was cleared and is now empty.', true);
                  }, 30);
                }}
              >
                <Trash2 size={13} aria-hidden="true" />
                Clear Code
              </button>
            </div>
          )}
        </div>

        {mediaError && (
          <div className="error-banner" role="alert">
            <span>{mediaError}</span>
            <button type="button" className="btn" onClick={() => setMediaError(null)}>
              Dismiss
            </button>
          </div>
        )}

        <div className={`stage-viewport ${source === 'whiteboard' ? 'board-bg' : ''}`}>
          {/* Transparent ink canvas layered above CSS dot-grid */}
          <canvas
            ref={canvasRef}
            className={`whiteboard-canvas ${tool === 'text' ? 'cursor-text' : ''}`}
            style={{ display: source === 'whiteboard' ? 'block' : 'none' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />

          {/* Editable text/code objects on Whiteboard */}
          {source === 'whiteboard' && (
            <div className="board-text-layer">
              {textItems.map((item) => {
                if (inlineText?.editingId === item.id) return null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="board-text-item"
                    style={{
                      left: `${item.leftPct}%`,
                      top: `${item.topPct}%`,
                      color: item.color,
                      fontSize: `clamp(0.78rem, ${item.fontSize / 20}rem, 1.35rem)`,
                    }}
                    onClick={() => openEditTextItem(item)}
                    title="Click to edit text directly on board"
                  >
                    {item.text}
                  </button>
                );
              })}
            </div>
          )}

          {/* Direct on-board inline text editor (for both new & existing text) */}
          {inlineText && source === 'whiteboard' && (
            <div
              className="inline-board-editor"
              style={{
                left: `${inlineText.leftPct}%`,
                top: `${inlineText.topPct}%`,
              }}
            >
              <textarea
                ref={inlineInputRef}
                rows={3}
                className="inline-board-textarea"
                style={{ color }}
                placeholder="Write directly on board… (Enter places, Shift+Enter newline)"
                value={inlineText.value}
                onChange={(e) =>
                  setInlineText((prev) => (prev ? { ...prev, value: e.target.value } : null))
                }
                onKeyDown={handleInlineKeyDown}
              />
              <div className="inline-board-actions">
                {inlineText.editingId && (
                  <button
                    type="button"
                    className="btn btn-danger btn-compact"
                    onClick={() => handleDeleteTextItem(inlineText.editingId!)}
                    aria-label="Delete text item"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-compact"
                  onClick={() => commitInlineText(inlineText)}
                  aria-label="Place text on board"
                >
                  <Check size={13} aria-hidden="true" />
                  {inlineText.editingId ? 'Save' : 'Place'}
                </button>
                <button
                  type="button"
                  className="btn btn-compact"
                  onClick={() => setInlineText(null)}
                  aria-label="Cancel text"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Live Editable Code Pad */}
          {source === 'code' && (
            <div className="code-pad-shell">
              <div className="code-pad-gutter" aria-hidden="true">
                {Array.from({ length: codeLineCount }, (_, i) => (
                  <span key={i}>{i + 1}</span>
                ))}
              </div>
              <label htmlFor="live-code-pad" className="sr-only">
                Editable live code pad
              </label>
              <textarea
                id="live-code-pad"
                className="code-pad-editor"
                spellCheck={false}
                value={codeText}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="// Write or paste code here — edit anytime and Gemini sees it live..."
              />
            </div>
          )}

          <video
            ref={videoRef}
            className="live-video-feed"
            style={{ display: source === 'screen' || source === 'webcam' ? 'block' : 'none' }}
            muted
            playsInline
          />

          <div className="annotation-layer" aria-live="polite">
            {annotations.map((ann) => (
              <div
                key={ann.id}
                className={`annotation-box shape-${ann.shape}`}
                style={
                  {
                    left: `${ann.x / 10}%`,
                    top: `${ann.y / 10}%`,
                    width: `${ann.width / 10}%`,
                    height: `${ann.height / 10}%`,
                    '--ann-color': ANNOTATION_COLORS[ann.color],
                  } as React.CSSProperties
                }
              >
                <span className="annotation-label">{ann.label}</span>
              </div>
            ))}
          </div>

          <div className="stage-badge">
            <Sparkles size={13} aria-hidden="true" />
            <span>
              {source === 'whiteboard'
                ? tool === 'text'
                  ? 'Click board to write or click any text to edit'
                  : 'Board • Click any text to edit • Eraser keeps dots'
                : source === 'code'
                  ? `Code Pad (${codeLanguage}) • 1 fps live sync`
                  : source === 'screen'
                    ? 'Live Screen Share • 1 fps AI vision'
                    : 'Live Camera • 1 fps AI vision'}
            </span>
            {annotations.length > 0 && (
              <button
                type="button"
                className="btn btn-compact"
                onClick={onClearAnnotations}
              >
                Clear AI ({annotations.length})
              </button>
            )}
          </div>
        </div>
      </section>
    );
  },
);
