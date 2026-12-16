import { writeFile } from "node:fs/promises";

// Generated local QA data: three seconds of 880 Hz mono PCM at 48 kHz.
const rate = 48000, frames = rate * 3;
const wav = Buffer.alloc(44 + frames * 2);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + frames * 2, 4); wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write("data", 36); wav.writeUInt32LE(frames * 2, 40);
for (let i = 0; i < frames; i++) wav.writeInt16LE(Math.round(8192 * Math.sin(2 * Math.PI * 880 * i / rate)), 44 + i * 2);
await writeFile("public/studio-qa-880.wav", wav);
