/**
 * Browser audio utilities for Gemini Live API:
 * - Mic capture via AudioWorklet (16kHz, 16-bit mono PCM -> base64)
 * - Streaming playback of 24kHz 16-bit mono PCM chunks with instant barge-in queue clearing
 * - Mobile/Safari unlock helper called synchronously inside user gesture handlers
 */

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export class PcmAudioPlayer {
  private ctx: AudioContext | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private readonly sampleRate = 24000;
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  /** Call synchronously inside a click/tap handler to unlock Web Audio on iOS/Android. */
  unlock(): void {
    this.ensureContext();
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: this.sampleRate });
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  enqueueBase64Pcm(base64: string): void {
    const ctx = this.ensureContext();
    const int16 = base64ToInt16Array(base64);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 0x8000;
    }

    const buffer = ctx.createBuffer(1, float32.length, this.sampleRate);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.03;
    }

    const startTime = this.nextStartTime;
    this.nextStartTime += buffer.duration;

    if (this.activeSources.size === 0) {
      this.onSpeakingChange?.(true);
    }
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onSpeakingChange?.(false);
      }
    };
    source.start(startTime);
  }

  /** Called on barge-in (`serverContent.interrupted`) to stop Gemini speaking immediately. */
  clearQueue(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // Ignore if already ended
      }
    }
    this.activeSources.clear();
    this.onSpeakingChange?.(false);
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime;
    }
  }

  async close(): Promise<void> {
    this.clearQueue();
    if (this.ctx && this.ctx.state !== 'closed') {
      await this.ctx.close();
    }
    this.ctx = null;
  }
}

export class PcmMicRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private worklet: AudioWorkletNode | null = null;

  async start(
    onPcmChunk: (base64Pcm: string) => void,
    onRmsLevel: (level: number) => void,
  ): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Microphone access requires HTTPS or localhost in this browser.',
      );
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    await this.ctx.audioWorklet.addModule('/pcm-processor.js');

    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.worklet = new AudioWorkletNode(this.ctx, 'pcm-capture-processor');

    this.worklet.port.onmessage = (event: MessageEvent<{ pcmBuffer: ArrayBuffer; rms: number }>) => {
      const { pcmBuffer, rms } = event.data;
      onRmsLevel(Math.min(1, rms * 5));
      onPcmChunk(arrayBufferToBase64(pcmBuffer));
    };

    const silentGain = this.ctx.createGain();
    silentGain.gain.value = 0;
    this.source.connect(this.worklet);
    this.worklet.connect(silentGain);
    silentGain.connect(this.ctx.destination);
  }

  async stop(): Promise<void> {
    if (this.worklet) {
      this.worklet.port.onmessage = null;
      this.worklet.disconnect();
      this.worklet = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      await this.ctx.close();
    }
    this.ctx = null;
  }
}
