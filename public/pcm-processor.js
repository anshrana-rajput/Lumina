/**
 * AudioWorkletProcessor that captures microphone Float32 audio, downsamples
 * to 16kHz mono 16-bit little-endian PCM, and emits ~40ms chunks + RMS level.
 */
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._targetSampleRate = 16000;
    this._chunkSamples = 640; // 40ms @ 16kHz
    this._buffer = new Int16Array(this._chunkSamples);
    this._offset = 0;
    this._resamplePhase = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0]) {
      return true;
    }

    const channel = input[0];
    const ratio = sampleRate / this._targetSampleRate;

    // Compute RMS for UI meter
    let sumSq = 0;
    for (let i = 0; i < channel.length; i++) {
      sumSq += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSq / channel.length);

    if (Math.abs(ratio - 1) < 0.01) {
      for (let i = 0; i < channel.length; i++) {
        this._pushSample(channel[i], rms);
      }
    } else {
      // Linear interpolation resampling from `sampleRate` to 16kHz
      let pos = this._resamplePhase;
      while (pos < channel.length - 1) {
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const sample = channel[idx] * (1 - frac) + channel[idx + 1] * frac;
        this._pushSample(sample, rms);
        pos += ratio;
      }
      this._resamplePhase = pos - (channel.length - 1);
      if (this._resamplePhase < 0) this._resamplePhase = 0;
    }

    return true;
  }

  _pushSample(floatSample, rms) {
    const clamped = Math.max(-1, Math.min(1, floatSample));
    this._buffer[this._offset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

    if (this._offset >= this._chunkSamples) {
      const out = this._buffer.slice(0);
      this.port.postMessage({ pcmBuffer: out.buffer, rms }, [out.buffer]);
      this._offset = 0;
    }
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
