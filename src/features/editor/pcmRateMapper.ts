/**
 * Bounded streaming, nearest-sample rate mapping for one audio clip.
 * Speed changes shift pitch; this is deliberately not pitch preservation.
 * Input chunks must be chronological and use one stable channel layout.
 * Missing intervals are rendered as silence. Timestamps are seconds.
 */
export class PcmRateMapper {
  private nextFrame = 0;
  private length = 0;
  private buffer: Float32Array;
  private readonly totalFrames: number;

  constructor(
    private readonly start: number,
    duration: number,
    private readonly speed: number,
    private readonly sampleRate: number,
    private readonly channels: number,
    private readonly emit: (planar: Float32Array, timestamp: number) => Promise<void>,
    private readonly blockSize = 4096,
    targetFrames?: number,
  ) {
    if (!Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(speed) || speed <= 0 ||
        !Number.isInteger(sampleRate) || sampleRate < 1 || sampleRate > 192000 || !Number.isInteger(channels) || channels < 1 || channels > 8 ||
        !Number.isInteger(blockSize) || blockSize < 1 || blockSize > 16384) throw new RangeError("Invalid audio mapping configuration.");
    this.totalFrames = targetFrames ?? Math.ceil(duration / speed * sampleRate - 1e-8);
    if (!Number.isSafeInteger(this.totalFrames) || this.totalFrames < 0) throw new RangeError("Audio duration is too long.");
    this.buffer = new Float32Array(blockSize * channels);
  }

  private addFrame(channels: readonly Float32Array[] | null, index: number) {
    for (let channel = 0; channel < this.channels; channel += 1) this.buffer[channel * this.blockSize + this.length] = channels?.[channel]?.[index] ?? 0;
    this.length += 1;
    this.nextFrame += 1;
    return this.length === this.blockSize;
  }

  private async flush() {
    if (!this.length) return;
    const count = this.length;
    const output = new Float32Array(count * this.channels);
    for (let channel = 0; channel < this.channels; channel += 1) output.set(this.buffer.subarray(channel * this.blockSize, channel * this.blockSize + count), channel * count);
    this.length = 0;
    await this.emit(output, (this.nextFrame - count) / this.sampleRate);
    this.buffer = new Float32Array(this.blockSize * this.channels);
  }

  async push(sourceStart: number, channels: readonly Float32Array[], sourceRate = this.sampleRate): Promise<void> {
    if (!Number.isFinite(sourceStart) || !Number.isInteger(sourceRate) || sourceRate < 1 || sourceRate > 192000 || channels.length !== this.channels || channels.some(channel => channel.length !== channels[0].length)) throw new RangeError("Invalid audio chunk.");
    const frames = channels[0].length;
    const end = sourceStart + frames / sourceRate;
    while (this.nextFrame < this.totalFrames) {
      const sourceTime = this.start + this.nextFrame * this.speed / this.sampleRate;
      if (sourceTime >= end - 1e-9 / sourceRate) break;
      const full = sourceTime < sourceStart - 1e-9 / sourceRate
        ? this.addFrame(null, 0)
        : this.addFrame(channels, Math.min(frames - 1, Math.max(0, Math.floor((sourceTime - sourceStart) * sourceRate + 1e-9))));
      if (full) await this.flush();
    }
  }

  async finish(): Promise<void> {
    while (this.nextFrame < this.totalFrames) if (this.addFrame(null, 0)) await this.flush();
    await this.flush();
  }
}
