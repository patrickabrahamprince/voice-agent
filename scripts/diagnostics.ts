import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { transcribeAudioSarvam, mulawToWav, synthesizeTelephonyMulaw } from '../src/pipeline/tts.js';

async function diagnose() {
  console.log('=== 1. Testing Sarvam STT with synthesized audio ===');
  try {
    const speechMulaw = await synthesizeTelephonyMulaw('I am looking for a 3 BHK apartment in Hebbal', 'ishita');
    const speechWav = mulawToWav(speechMulaw);
    const transcript = await transcribeAudioSarvam(speechWav);
    console.log('Synthesized test input: "I am looking for a 3 BHK apartment in Hebbal"');
    console.log('Sarvam STT returned:   ', `"${transcript}"`);
  } catch (err: any) {
    console.error('Sarvam STT Failed:', err.message);
  }

  console.log('\n=== 2. Audio Inspection of last 5 recordings in data/recordings ===');
  const dir = path.join(process.cwd(), 'data', 'recordings');
  if (!fs.existsSync(dir)) {
    console.log('Recordings directory not found');
    return;
  }
  const files = fs.readdirSync(dir)
    .filter(f => f.endsWith('.wav'))
    .map(f => {
      const p = path.join(dir, f);
      const stat = fs.statSync(p);
      return { file: f, path: p, mtime: stat.mtime, size: stat.size };
    })
    .sort((a, b) => b.mtime.getTime() - a.mtime.getTime())
    .slice(0, 5);

  for (const item of files) {
    const buf = fs.readFileSync(item.path);
    if (buf.length < 44) {
      console.log(`[${item.file}] Too short to be WAV (${buf.length} bytes)`);
      continue;
    }
    const riff = buf.toString('ascii', 0, 4);
    const wave = buf.toString('ascii', 8, 12);
    const channels = buf.readUInt16LE(22);
    const sampleRate = buf.readUInt32LE(24);
    const bitsPerSample = buf.readUInt16LE(34);
    const dataSize = buf.readUInt32LE(40);
    const durationSec = dataSize / (sampleRate * channels * (bitsPerSample / 8));

    // Calculate RMS and clipping
    const pcm = new Int16Array(buf.buffer, buf.byteOffset + 44, Math.floor((buf.length - 44) / 2));
    let sumSquares = 0;
    let maxAmp = 0;
    let clipCount = 0;
    let zeroCount = 0;

    for (let i = 0; i < pcm.length; i++) {
      const s = pcm[i];
      const abs = Math.abs(s);
      if (abs > maxAmp) maxAmp = abs;
      if (abs >= 32700) clipCount++;
      if (abs === 0) zeroCount++;
      sumSquares += s * s;
    }
    const rms = Math.round(Math.sqrt(sumSquares / (pcm.length || 1)));
    const clipPct = ((clipCount / pcm.length) * 100).toFixed(2);
    const zeroPct = ((zeroCount / pcm.length) * 100).toFixed(2);

    console.log(`\nFile: ${item.file} (${(item.size / 1024).toFixed(1)} KB) - Modified: ${item.mtime.toISOString()}`);
    console.log(`  Format: ${riff}/${wave} • ${channels}ch • ${sampleRate}Hz • ${bitsPerSample}-bit`);
    console.log(`  Duration: ${durationSec.toFixed(2)}s • Data Bytes: ${dataSize}`);
    console.log(`  RMS Energy: ${rms} • Peak Amp: ${maxAmp}/32767 • Clipped: ${clipPct}% • Silence/Zero: ${zeroPct}%`);
  }
}

diagnose().catch(console.error);
