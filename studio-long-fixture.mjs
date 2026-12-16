// Local QA fixture: repeat one independently decodable frame for 30 minutes.
// This exercises long-duration seeking, not real-world decoding throughput.
import { readFile, writeFile } from 'node:fs/promises';
import { Input, BlobSource, ALL_FORMATS, EncodedPacketSink, EncodedVideoPacketSource, Output, Mp4OutputFormat, BufferTarget } from 'mediabunny';

const input = new Input({ source: new BlobSource(new Blob([await readFile('public/studio-qa-local.mp4')])), formats: ALL_FORMATS });
try {
  const track = await input.getPrimaryVideoTrack();
  if (!track || track.codec !== 'avc') throw new Error('Expected an AVC fixture.');
  const config = await track.getDecoderConfig();
  const key = await new EncodedPacketSink(track).getFirstKeyPacket({ verifyKeyPackets: true });
  if (!key || !config) throw new Error('No usable key frame.');
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(source, { frameRate: 1 });
  await output.start();
  for (let second = 0; second < 1800; second++) {
    await source.add(key.clone({ timestamp: second, duration: 1 }), second === 0 ? { decoderConfig: config } : undefined);
  }
  await output.finalize();
  if (!target.buffer) throw new Error('Empty fixture.');
  await writeFile('public/studio-qa-long.mp4', new Uint8Array(target.buffer));
  process.stdout.write(`Created 1800-second still-frame fixture (${target.buffer.byteLength} bytes).\n`);
} finally { input.dispose(); }
