import 'dotenv/config';
import { normalizeRealEstateText } from './normalizer.js';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import os from 'os';
import crypto from 'crypto';
import Groq, { toFile } from 'groq-sdk';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { MPEGDecoder } from 'mpg123-decoder';
import { globalStreamingTTS } from './streaming_tts.js';
import { sarvamCircuitBreaker } from './circuit_breaker.js';

let edgeTtsInstance: MsEdgeTTS | null = null;
let edgeTtsDecoder: MPEGDecoder | null = null;
let currentEdgeVoice: string = '';
let edgeTtsQueue: Promise<any> = Promise.resolve();

/**
 * High-fidelity 24kHz HD Neural MP3 synthesis using Microsoft Azure Expressive Indian Voices
 * (en-IN-NeerjaExpressiveNeural / hi-IN-SwaraNeural) with crisp conversational cadence (+12% rate).
 * Serialized through a lightweight promise queue for WebSocket safety.
 */
export function synthesizeEdgeNeuralMp3(
  normalizedText: string,
  isHindi: boolean = false
): Promise<Buffer> {
  const targetVoice = isHindi ? 'hi-IN-SwaraNeural' : 'en-IN-NeerjaExpressiveNeural';
  const task = edgeTtsQueue.then(async () => {
    try {
      if (!edgeTtsInstance || currentEdgeVoice !== targetVoice) {
        edgeTtsInstance = new MsEdgeTTS();
        await edgeTtsInstance.setMetadata(targetVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
        currentEdgeVoice = targetVoice;
      }

      const { audioStream } = edgeTtsInstance.toStream(normalizedText, { rate: '+12%' });
      const mp3Chunks: Buffer[] = [];

      audioStream.on('data', (c: Buffer) => mp3Chunks.push(c));

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Edge TTS timeout')), 7000);
        audioStream.on('end', () => {
          clearTimeout(timeout);
          resolve();
        });
        audioStream.on('error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      return Buffer.concat(mp3Chunks);
    } catch (err: any) {
      // Reset instance on socket/stream errors so next call reconnects cleanly
      edgeTtsInstance = null;
      currentEdgeVoice = '';
      console.warn('[Edge HD TTS] Synthesis notice:', err.message);
      return Buffer.alloc(0);
    }
  });

  edgeTtsQueue = task.catch(() => {});
  return task;
}

/**
 * High-fidelity fallback telephony TTS: 24kHz Azure Neural MP3 decoded and downsampled to 8kHz G.711 mulaw.
 * Runs 100% reliably cross-platform (Linux on Render + macOS), requiring 0 API keys and 0 quota.
 */
export async function synthesizeEdgeTelephonyMulaw(
  normalizedText: string,
  isHindi: boolean = false,
  onAudioChunk?: (chunk: Buffer) => void
): Promise<Buffer> {
  try {
    const fullMp3 = await synthesizeEdgeNeuralMp3(normalizedText, isHindi);
    if (!fullMp3 || fullMp3.length === 0) return Buffer.alloc(0);

    if (!edgeTtsDecoder) {
      edgeTtsDecoder = new MPEGDecoder();
      await edgeTtsDecoder.ready;
    }

    const decoded = edgeTtsDecoder.decode(new Uint8Array(fullMp3));
    if (!decoded.channelData || !decoded.channelData[0] || decoded.channelData[0].length === 0) {
      return Buffer.alloc(0);
    }

    // Downsample from 24kHz to 8kHz (factor of 3)
    const inSamples = decoded.channelData[0];
    const outCount = Math.floor(inSamples.length / 3);
    const pcm16 = Buffer.alloc(outCount * 2);

    for (let i = 0; i < outCount; i++) {
      const s = Math.max(-1, Math.min(1, inSamples[i * 3]));
      pcm16.writeInt16LE(Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), i * 2);
    }

    const mulawBuf = pcmToMulaw(pcm16);
    if (onAudioChunk && mulawBuf.length > 0) {
      try { onAudioChunk(mulawBuf); } catch {}
    }
    return mulawBuf;
  } catch (err: any) {
    console.warn('[Edge TTS Fallback] Synthesis notice:', err.message);
    return Buffer.alloc(0);
  }
}

export interface TTSVoiceInfo {
  id: string;
  name: string;
  gender: 'Female' | 'Male';
  accent: string;
  isDefault?: boolean;
  provider: 'sarvam';
}

// Exclusive Voice Provider: Sarvam AI Bulbul (India's Premier Voice AI)
export const AVAILABLE_VOICES: TTSVoiceInfo[] = [
  {
    id: 'ishita',
    name: '👩 Nisha Prasad — Real Estate Advisor (Sarvam Bulbul • Ishita Customer Expressive • Female)',
    gender: 'Female',
    accent: 'Bilingual Indian English / Hinglish / Hindi (Ultra-Realistic Expressive)',
    provider: 'sarvam',
    isDefault: true,
  },
  {
    id: 'shalini',
    name: '👩 Shalini — Property Advisor (Sarvam Bulbul • Shalini Customer • Female)',
    gender: 'Female',
    accent: 'Bangalore Indian English / Hindi (Corporate & Articulate)',
    provider: 'sarvam',
    isDefault: false,
  },
  {
    id: 'kavya',
    name: '👩 Kavya — Conversational (Sarvam Bulbul • Kavya • Female)',
    gender: 'Female',
    accent: 'Warm Conversational Hindi / English',
    provider: 'sarvam',
    isDefault: false,
  },
  {
    id: 'simran',
    name: '👩 Simran — Standard Telephony (Sarvam Bulbul • Simran • Female)',
    gender: 'Female',
    accent: 'Bilingual Indian English / Hindi',
    provider: 'sarvam',
    isDefault: false,
  },
];

export const AVAILABLE_FEMALE_VOICES = AVAILABLE_VOICES;

// ---------------------------------------------------------------------------
// Bounded LRU cache for WAV audio responses — max 200 entries
// Prevents unbounded memory growth from unique utterances.
// ---------------------------------------------------------------------------
class WavLruCache {
  private cache = new Map<string, { buffer: Buffer; contentType: string }>();
  private readonly maxEntries: number;

  constructor(maxEntries: number = 200) {
    this.maxEntries = maxEntries;
  }

  public get(key: string): { buffer: Buffer; contentType: string } | undefined {
    const val = this.cache.get(key);
    if (val) {
      // Move to end (most recently used)
      this.cache.delete(key);
      this.cache.set(key, val);
      return val;
    }
    return undefined;
  }

  public set(key: string, value: { buffer: Buffer; contentType: string }): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(key, value);
  }

  public has(key: string): boolean {
    return this.cache.has(key);
  }
}

const audioCache = new WavLruCache(200);

// ---------------------------------------------------------------------------
// Native macOS High-Quality Indian English Voice Synthesis (Tara / Rishi)
// Single-pass direct LEI16 output. Eliminates afconvert subshell overhead.
// ---------------------------------------------------------------------------
export function synthesizeMacSpeech(
  text: string,
  voiceName: 'Tara' | 'Rishi',
  sampleRate: 8000 | 24000 = 8000
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'darwin') {
      return reject(new Error('Mac say synthesis only available on darwin platform'));
    }
    const id = crypto.randomBytes(8).toString('hex');
    const wavPath = path.join(os.tmpdir(), `tts_${id}.wav`);
    const cleanText = text.replace(/["`$]/g, '').trim();

    const formatArg = sampleRate === 8000 ? '--data-format=LEI16@8000' : '--data-format=LEI16@24000';
    const say = spawn('say', ['-v', voiceName, formatArg, '-o', wavPath, '-r', '210', cleanText]);

    say.on('close', (sayCode) => {
      if (sayCode !== 0) {
        try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch {}
        return reject(new Error(`say failed with code ${sayCode}`));
      }
      try {
        const buf = fs.readFileSync(wavPath);
        try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch {}
        resolve(buf);
      } catch (e) {
        reject(e);
      }
    });
    say.on('error', (err) => {
      try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch {}
      reject(err);
    });
  });
}

/**
 * Synthesizes speech using Sarvam AI Bulbul as primary engine.
 * Falls back to macOS Tara/Rishi if Sarvam key is missing or exhausted.
 */
export async function synthesizeNeuralSpeech(
  rawText: string,
  voiceId: string = 'ishita'
): Promise<{ buffer: Buffer; contentType: string }> {
  const normalizedText = normalizeRealEstateText(rawText);
  if (!normalizedText.trim()) {
    return { buffer: Buffer.alloc(0), contentType: 'audio/wav' };
  }

  const v4Speaker = (voiceId === 'shubh')
    ? 'shubh_en_narration'
    : (voiceId === 'shalini')
    ? 'shalini_enhi_customer'
    : (voiceId === 'kavya')
    ? 'kavya_hi_conversational'
    : (voiceId === 'simran')
    ? 'simran_enhi_customer'
    : (voiceId === 'roopa')
    ? 'roopa_en_conversational'
    : 'ishita_enhi_customer_expressive';
  const isMale = voiceId === 'shubh' || voiceId === 'aditya' || voiceId === 'dev';
  const model = 'bulbul:v4-flash';
  const sarvamCacheKey = `sarvam:v4:${voiceId}:${normalizedText}`;
  const edgeCacheKey = `edge:hd:${voiceId}:${normalizedText}`;

  const cachedSarvam = audioCache.get(sarvamCacheKey);
  if (cachedSarvam) return cachedSarvam;

  // 1. Primary: Try Sarvam AI Bulbul (v4-flash) only if circuit breaker is not tripped
  const sarvamKey = process.env.SARVAM_API_KEY;
  if (!sarvamCircuitBreaker.isExhausted && sarvamKey && sarvamKey !== 'your_sarvam_api_key_here') {
    try {
      console.log(`[TTS] model=v4-flash chars=${normalizedText.length} speaker=${voiceId}`);

      const isHindiText = /[\u0900-\u097F]/.test(normalizedText) || /\b(ji|aap|hain|hai|kaunsa|bhk|dekh|rahe|kya|bataiye|bilkul|namaste|theek|dhanyawad|shukriya|hanji|haanji|haan)\b/i.test(normalizedText);
      const targetLang = isHindiText ? 'hi-IN' : 'en-IN';

      const res = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'api-subscription-key': sarvamKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: normalizedText,
          language_code: targetLang,
          speaker: v4Speaker,
          model: 'bulbul:v4-flash',
          speech_sample_rate: 24000,
          pace: 1.05,
        }),
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const data: any = await res.json();
        const base64Audio = data.audio || data.audios?.[0];
        if (base64Audio) {
          const buf = Buffer.from(base64Audio, 'base64');
          const item = { buffer: buf, contentType: 'audio/wav' };
          audioCache.set(sarvamCacheKey, item);
          return item;
        }
      } else {
        if (res.status === 402 || res.status === 429) {
          sarvamCircuitBreaker.markExhausted();
        }
        const errText = await res.text().catch(() => '');
        console.warn(`[Sarvam AI Bulbul] API Notice (${res.status}): ${errText.slice(0, 120)}`);
      }
    } catch (err: any) {
      console.warn('[Sarvam AI Bulbul] Request notice:', err.message);
    }
  }

  // 2. Secondary High-Fidelity 24kHz HD Neural Voice: Azure Expressive Indian Voice
  const cachedEdge = audioCache.get(edgeCacheKey);
  if (cachedEdge) return cachedEdge;
  try {
    const isHindiText = /[\u0900-\u097F]/.test(normalizedText) || /\b(ji|aap|hain|hai|kaunsa|bhk|dekh|rahe|kya|bataiye|bilkul|namaste|theek|dhanyawad|shukriya|hanji|haanji|haan)\b/i.test(normalizedText);
    const mp3Buf = await synthesizeEdgeNeuralMp3(normalizedText, isHindiText);
    if (mp3Buf && mp3Buf.length > 200) {
      const item = { buffer: mp3Buf, contentType: 'audio/mpeg' };
      audioCache.set(edgeCacheKey, item);
      return item;
    }
  } catch (err: any) {
    console.warn('[Neural TTS Fallback] Edge HD TTS notice:', err.message);
  }

  // 3. Fallback: High-Quality macOS Indian English Neural Synthesis (Tara / Rishi at 24kHz)
  if (process.platform === 'darwin') {
    try {
      const macVoice = isMale ? 'Rishi' : 'Tara';
      console.log(`[Neural TTS Fallback] Synthesizing via macOS Indian English Voice (${macVoice}): "${normalizedText.slice(0, 45)}..."`);
      const buffer = await synthesizeMacSpeech(normalizedText, macVoice, 24000);
      if (buffer && buffer.length > 0) {
        const item = { buffer, contentType: 'audio/wav' };
        audioCache.set(edgeCacheKey, item);
        return item;
      }
    } catch (macErr: any) {
      console.warn('[Neural TTS Fallback] macOS voice error:', macErr.message);
    }
  }

  return { buffer: Buffer.alloc(0), contentType: 'audio/wav' };
}

/**
 * Finds the offset of the PCM data within a WAV buffer by scanning for the 'data' chunk header.
 * WAV files can have variable-length headers (fmt extra data, LIST chunks, etc.).
 * Avoids the common bug of hardcoding offset 44 which breaks on non-minimal WAV headers.
 */
function findWavDataOffset(wavBuf: Buffer): number {
  // WAV structure: RIFF(4) + size(4) + WAVE(4), then sub-chunks
  if (wavBuf.length < 12) return 44;
  let offset = 12; // skip RIFF/WAVE header
  while (offset + 8 <= wavBuf.length) {
    const chunkId = wavBuf.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuf.readUInt32LE(offset + 4);
    offset += 8;
    if (chunkId === 'data') {
      return offset; // PCM data starts immediately after this
    }
    // Advance past this chunk's payload, aligned to 2-byte boundary
    offset += chunkSize + (chunkSize % 2);
  }
  return 44; // safe fallback for minimal headers
}

/**
 * Converts 16-bit linear PCM audio buffer to 8kHz G.711 mulaw for telephony PBX.
 */
export function pcmToMulaw(pcm16Buffer: Buffer): Buffer {
  const sampleCount = Math.floor(pcm16Buffer.length / 2);
  const mulaw = Buffer.alloc(sampleCount);
  const BIAS = 0x84;
  for (let i = 0; i < sampleCount; i++) {
    let sample = pcm16Buffer.readInt16LE(i * 2);
    let sign = (sample >> 8) & 0x80;
    if (sign !== 0) sample = -sample;
    if (sample > 32635) sample = 32635;
    sample += BIAS;
    let exponent = 7;
    for (let expMask = 0x4000; (sample & expMask) === 0 && exponent > 0; expMask >>= 1) {
      exponent--;
    }
    const mantissa = (sample >> (exponent + 3)) & 0x0f;
    mulaw[i] = ~(sign | (exponent << 4) | mantissa) & 0xff;
  }
  return mulaw;
}

/**
 * Converts 8kHz G.711 mulaw telephony audio buffer to standard 16-bit PCM WAV.
 */
export function mulawToWav(mulawBuffer: Buffer): Buffer {
  const pcm = new Int16Array(mulawBuffer.length);
  for (let i = 0; i < mulawBuffer.length; i++) {
    const u = ~mulawBuffer[i] & 0xff;
    const t = ((u & 0x0f) << 3) + 0x84;
    const seg = (u & 0x70) >> 4;
    const s = (t << seg) - 0x84;
    pcm[i] = (u & 0x80) !== 0 ? -s : s;
  }
  const wavHeader = Buffer.alloc(44);
  const dataSize = pcm.byteLength;
  wavHeader.write('RIFF', 0);
  wavHeader.writeUInt32LE(36 + dataSize, 4);
  wavHeader.write('WAVE', 8);
  wavHeader.write('fmt ', 12);
  wavHeader.writeUInt32LE(16, 16);
  wavHeader.writeUInt16LE(1, 20); // PCM format
  wavHeader.writeUInt16LE(1, 22); // mono
  wavHeader.writeUInt32LE(8000, 24); // 8000 Hz sample rate
  wavHeader.writeUInt32LE(16000, 28); // byte rate (8000 * 2)
  wavHeader.writeUInt16LE(2, 32); // block align
  wavHeader.writeUInt16LE(16, 34); // 16-bit
  wavHeader.write('data', 36);
  wavHeader.writeUInt32LE(dataSize, 40);
  return Buffer.concat([wavHeader, Buffer.from(pcm.buffer)]);
}

const DISK_CACHE_DIR = path.resolve(process.cwd(), 'data', 'audio_cache');
if (!fs.existsSync(DISK_CACHE_DIR)) {
  try {
    fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
  } catch {}
}

/**
 * 500-Item LRU Memory + Persistent Disk Cache for 8kHz G.711 mulaw telephony audio.
 * Saves Sarvam credits: Every unique utterance is synthesized ONCE and cached forever.
 */
class MulawLruCache {
  private cache = new Map<string, Buffer>();
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;

  constructor(maxEntries: number = 500) {
    this.maxEntries = maxEntries;
  }

  public normalizeKey(text: string, voiceId: string = 'kavya'): string {
    const clean = `${voiceId}:${text.toLowerCase().trim().replace(/\s+/g, ' ')}`;
    return crypto.createHash('md5').update(clean).digest('hex');
  }

  public get(key: string): Buffer | undefined {
    // 1. In-memory LRU hit (0ms)
    const val = this.cache.get(key);
    if (val) {
      this.hits++;
      this.cache.delete(key);
      this.cache.set(key, val);
      this.logStats();
      return val;
    }

    // 2. Persistent Disk Cache hit (0ms API calls, 0 credits spent!)
    const diskPath = path.join(DISK_CACHE_DIR, `${key}.mulaw`);
    if (fs.existsSync(diskPath)) {
      try {
        const diskBuf = fs.readFileSync(diskPath);
        if (diskBuf && diskBuf.length > 0) {
          this.cache.set(key, diskBuf);
          this.hits++;
          this.logStats();
          return diskBuf;
        }
      } catch {}
    }

    this.misses++;
    this.logStats();
    return undefined;
  }

  public set(key: string, buffer: Buffer): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, buffer);

    // Persist to disk so future server boots and repeat questions cost ₹0.00
    if (buffer && buffer.length > 0) {
      const diskPath = path.join(DISK_CACHE_DIR, `${key}.mulaw`);
      fs.promises.writeFile(diskPath, buffer).catch(() => {});
    }
  }

  public has(key: string): boolean {
    if (this.cache.has(key)) return true;
    const diskPath = path.join(DISK_CACHE_DIR, `${key}.mulaw`);
    return fs.existsSync(diskPath);
  }

  private logStats(): void {
    const total = this.hits + this.misses;
    const rate = total > 0 ? ((this.hits / total) * 100).toFixed(1) : '0.0';
    console.log(`[TTS CACHE] hit=${this.hits} miss=${this.misses} hitRate=${rate}%`);
  }
}

export const telephonyLruCache = new MulawLruCache(500);

export const TOP_25_PHRASES = [
  "Hi, good morning! I'm Nisha Prasad, Property Advisor. Just wanted to know, are you currently looking for any investment options in Real Estate?",
  "Hi, good afternoon! I'm Nisha Prasad, Property Advisor. Just wanted to know, are you currently looking for any investment options in Real Estate?",
  "Hi, good evening! I'm Nisha Prasad, Property Advisor. Just wanted to know, are you currently looking for any investment options in Real Estate?",
  "Great to connect with you, Eric! I am Nisha Prasad, just wanted to know are you currently looking for any investment options in Real Estate?",
  "That's wonderful! Are you looking for an apartment, plot or villas?",
  "Are you looking for an apartment, plot or villas?",
  "An apartment, excellent! How many bedrooms are you looking for?",
  "An apartment, wonderful! Any particular size in mind?",
  "An apartment, wonderful choice! How many bedrooms are you looking for?",
  "A villa, wonderful choice! How many bedrooms are you looking for?",
  "A plot, great investment option! Any particular size in mind?",
  "Got it, noted! How many bedrooms are you looking for?",
  "How many bedrooms are you looking for?",
  "3 bedrooms, perfect! Any particular size in mind?",
  "2 bedrooms, got it! Any particular size in mind?",
  "4 bedrooms, spacious! Any particular size in mind?",
  "Understood! Any particular size in mind?",
  "Any particular size in mind?",
  "Noted on the size! Is it for self use or investment?",
  "Understood! Is it for self use or investment?",
  "Flexible on the size, got it! Is it for self use or investment?",
  "Is it for self use or investment?",
  "Self use, wonderful! May I know your budget?",
  "Investment, great! May I know your budget?",
  "Got it! May I know your budget?",
  "May I know your budget?",
  "Got it, noted on the budget! Which location do you prefer?",
  "Flexible on the budget, understood! Which location do you prefer?",
  "Which location do you prefer?",
  "Great location! Are you looking for ready to move in or under construction?",
  "Open to locations across Bangalore, wonderful! Are you looking for ready to move in or under construction?",
  "North Bangalore, wonderful choice! Are you looking for ready to move in or under construction?",
  "East Bangalore, excellent choice! Are you looking for ready to move in or under construction?",
  "South Bangalore, great choice! Are you looking for ready to move in or under construction?",
  "West Bangalore, got it! Are you looking for ready to move in or under construction?",
  "Central Bangalore, prime location! Are you looking for ready to move in or under construction?",
  "Are you looking for ready to move in or under construction?",
  "Ready to move in, excellent! How soon are you looking to book?",
  "Under construction, got it! How soon are you looking to book?",
  "Open to either option, got it! How soon are you looking to book?",
  "Understood! How soon are you looking to book?",
  "How soon are you looking to book?",
  "Immediate booking, wonderful! Thank you so much for the information. May I know what is the best time for us to reach you at?",
  "Within the month, got it! Thank you so much for the information. May I know what is the best time for us to reach you at?",
  "Noted on the timeline! Thank you so much for the information. May I know what is the best time for us to reach you at?",
  "May I know what is the best time for us to reach you at?",
  "Perfect, Eric! We will reach out to you then. Thank you so much, and have a wonderful day! Goodbye.",
  "Certainly, connecting you to our advisor right now.",
  "Could you tell me if you prefer an apartment, plot, or villa?",
  "How many bedrooms would you prefer, such as 2 BHK or 3 BHK?",
  "What approximate square feet size are you looking for?",
  "Would that be for your self use, or for investment?",
  "Could you share your approximate budget range?",
  "Which location or area in Bangalore do you prefer?",
  "Would you prefer ready to move in, or under construction?",
  "How soon are you planning to finalize or book?",
  "What time would be convenient for our team to call you?",
  "Sure! Are you looking for an apartment, plot or villas?",
  "Sure! How many bedrooms are you looking for?",
  "Sure! Any particular size in mind?",
  "Sure! Is it for self use or investment?",
  "Sure! May I know your budget?",
  "Sure! Which location do you prefer?",
  "Sure! Are you looking for ready to move in or under construction?",
  "Sure! How soon are you looking to book?",
  "Sure! May I know what is the best time for us to reach you at?",
  "I completely understand. Thank you for your time Eric, have a wonderful day ahead. Goodbye!",
  "Hello Eric, are you still with me?",
  "I seem to be having trouble hearing you. Thank you for your time, Eric. Have a wonderful day ahead! Goodbye.",
  "No problem! Just wanted to know, are you currently looking for any investment options in Real Estate?",
  "No problem! I am Nisha Prasad, just wanted to know are you currently looking for any investment options in Real Estate?",
  "Sure, I won't call you again. Goodbye.",
  "1 Cr, noted! Which location do you prefer?",
  "1.2 Cr, noted! Which location do you prefer?",
  "Whitefield, got it! Are you looking for ready to move in or under construction?",
  "Hennur Road, got it! Are you looking for ready to move in or under construction?",
  "Got it!",
  "Understood!",
  "Noted."
];

export async function prewarmTtsCache(): Promise<void> {
  const voicesToPrewarm = ['ishita'];
  console.log(`[TTS] Pre-warming ${TOP_25_PHRASES.length} core Nisha Prasad phrases (HD Audio + Telephony Mulaw)...`);
  let hdWarmed = 0;
  let mulawWarmed = 0;

  for (const voiceId of voicesToPrewarm) {
    for (const phrase of TOP_25_PHRASES) {
      try {
        // 1. Pre-warm HD browser simulator audio (24kHz Sarvam WAV or Edge Expressive MP3)
        const hdRes = await synthesizeNeuralSpeech(phrase, voiceId);
        if (hdRes.buffer.length > 200) hdWarmed++;

        // 2. Pre-warm 8kHz telephony mulaw cache for Plivo phone calls
        const mulawRes = await synthesizeTelephonyMulaw(phrase, voiceId);
        if (mulawRes.length > 200) mulawWarmed++;
      } catch (e: any) {
        console.warn(`[TTS Prewarm] Notice for "${phrase.slice(0, 30)}":`, e.message);
      }
      await new Promise((r) => setTimeout(r, 15));
    }
  }
  console.log(`[TTS] Cache primed: ${hdWarmed} HD simulator phrases, ${mulawWarmed} telephony phrases.`);
}

/**
 * Synthesizes speech directly into 8kHz G.711 mulaw format required by Plivo / Telephony PBX.
 * Uses persistent Sarvam WebSocket TTS (Bulbul v4-flash) for ~250ms first-chunk audio delivery when credits active.
 * Trips circuit breaker on quota exhaustion and routes to zero-latency cached or native 8kHz synthesis.
 */
export async function synthesizeTelephonyMulaw(
  rawText: string,
  voiceId: string = 'ishita',
  onAudioChunk?: (chunk: Buffer) => void
): Promise<Buffer> {
  const normalizedText = normalizeRealEstateText(rawText);
  if (!normalizedText.trim()) return Buffer.alloc(0);

  const cacheKey = telephonyLruCache.normalizeKey(normalizedText, voiceId);
  const cached = telephonyLruCache.get(cacheKey);
  if (cached) {
    if (onAudioChunk) {
      try { onAudioChunk(cached); } catch {}
    }
    return cached;
  }

  const speaker = (voiceId === 'shubh')
    ? 'shubh_en_narration'
    : (voiceId === 'shalini')
    ? 'shalini_enhi_customer'
    : (voiceId === 'kavya')
    ? 'kavya_hi_conversational'
    : (voiceId === 'simran')
    ? 'simran_enhi_customer'
    : (voiceId === 'roopa')
    ? 'roopa_en_conversational'
    : 'ishita_enhi_customer_expressive';

  // 1. PRIMARY: Persistent Sarvam AI Bulbul v4-flash WebSocket Streaming TTS (~250-450ms)
  // Only executed if Sarvam circuit breaker is not tripped
  const sarvamKey = process.env.SARVAM_API_KEY;
  if (!sarvamCircuitBreaker.isExhausted && sarvamKey && sarvamKey !== 'your_sarvam_api_key_here') {
    try {
      const t0 = Date.now();
      const mulawBuf = await globalStreamingTTS.synthesizeMulaw(normalizedText, speaker, onAudioChunk);
      if (mulawBuf && mulawBuf.length > 0) {
        console.log(`[TTS WebSocket Bulbul v4-flash] Synthesized ${mulawBuf.length} bytes in ${Date.now() - t0}ms for "${normalizedText.slice(0, 35)}..."`);
        telephonyLruCache.set(cacheKey, mulawBuf);
        return mulawBuf;
      }
    } catch (err: any) {
      console.warn('[TTS WebSocket] Notice, falling back to REST:', err.message);
    }

    // 2. SECONDARY: Sarvam REST API Fallback
    try {
      console.log(`[TTS REST Fallback] model=v4-flash chars=${normalizedText.length}`);
      const isHindiText = /[\u0900-\u097F]/.test(normalizedText) || /\b(ji|aap|hain|hai|kaunsa|bhk|dekh|rahe|kya|bataiye|bilkul|namaste|theek|dhanyawad|shukriya|hanji|haanji|haan)\b/i.test(normalizedText);
      const targetLang = isHindiText ? 'hi-IN' : 'en-IN';

      const res = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'api-subscription-key': sarvamKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: normalizedText,
          language_code: targetLang,
          speaker,
          model: 'bulbul:v4-flash',
          speech_sample_rate: 8000,
          pace: 1.0,
        }),
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const data: any = await res.json();
        const base64Audio = data.audio || data.audios?.[0];
        if (base64Audio) {
          const wavBuf = Buffer.from(base64Audio, 'base64');
          const dataOffset = findWavDataOffset(wavBuf);
          const pcmBytes = wavBuf.length > dataOffset ? wavBuf.subarray(dataOffset) : wavBuf;
          const mulawBuf = pcmToMulaw(pcmBytes);
          telephonyLruCache.set(cacheKey, mulawBuf);
          return mulawBuf;
        }
      } else if (res.status === 402) {
        sarvamCircuitBreaker.markExhausted();
      }
    } catch (err: any) {
      console.warn('[Telephony Mulaw] Sarvam 8k REST notice:', err.message);
    }
  }

  // 3. SECONDARY HIGH-FIDELITY FALLBACK: Microsoft Azure Indian Expressive Neural Voice
  // Operates 100% reliably cross-platform (Linux on Render + macOS), 0 credits needed. Do NOT overwrite persistent Sarvam disk cache!
  try {
    const isHindiText = /[\u0900-\u097F]/.test(normalizedText) || /\b(ji|aap|hain|hai|kaunsa|bhk|dekh|rahe|kya|bataiye|bilkul|namaste|theek|dhanyawad|shukriya|hanji|haanji|haan)\b/i.test(normalizedText);
    const edgeMulaw = await synthesizeEdgeTelephonyMulaw(normalizedText, isHindiText, onAudioChunk);
    if (edgeMulaw && edgeMulaw.length > 0) {
      console.log(`[TTS Edge Fallback] Synthesized ${edgeMulaw.length} bytes for Nisha Prasad ("${normalizedText.slice(0, 35)}...")`);
      return edgeMulaw;
    }
  } catch (edgeErr: any) {
    console.warn('[TTS Edge Fallback] Notice:', edgeErr.message);
  }

  // 4. Emergency Fallback: Direct native macOS Indian English Voice at exact 8000 Hz LEI16
  // Only used in extreme emergencies when Sarvam and Edge are completely down. NEVER write to persistent cache!
  if (process.platform === 'darwin') {
    try {
      console.error(`[CRITICAL TTS ALERT] Sarvam Bulbul unreachable! Falling back to macOS speech (${voiceId}). DO NOT CACHE.`);
      const isMale = voiceId === 'shubh' || voiceId === 'aditya' || voiceId === 'dev';
      const macVoice = isMale ? 'Rishi' : 'Tara';
      const wavBuf = await synthesizeMacSpeech(normalizedText, macVoice, 8000);
      if (wavBuf && wavBuf.length > 12) {
        const dataOffset = findWavDataOffset(wavBuf);
        if (wavBuf.length > dataOffset) {
          const pcmBytes = wavBuf.subarray(dataOffset);
          const mulawBuf = pcmToMulaw(pcmBytes);
          return mulawBuf;
        }
      }
    } catch (macErr: any) {
      console.warn('[Telephony Mulaw Fallback] macOS voice error:', macErr.message);
    }
  }

  // 5. Fallback to standard neural speech converted to mulaw
  const { buffer } = await synthesizeNeuralSpeech(normalizedText, voiceId);
  if (buffer && buffer.length > 12) {
    const dataOffset = findWavDataOffset(buffer);
    if (buffer.length > dataOffset) {
      const pcmBytes = buffer.subarray(dataOffset);
      const mulawBuf = pcmToMulaw(pcmBytes);
      telephonyLruCache.set(cacheKey, mulawBuf);
      return mulawBuf;
    }
  }

  // 6. Emergency Cross-Platform Fallback: If everything failed on Linux (or Mac), never return empty buffer!
  // Return a cached acknowledgment buffer if available in memory/disk cache, or a short comfort silence frame
  for (const fallbackPhrase of ['Got it!', 'Understood!', 'Noted.']) {
    const fallbackKey = telephonyLruCache.normalizeKey(fallbackPhrase, voiceId);
    if (telephonyLruCache.has(fallbackKey)) {
      console.warn(`[Telephony Mulaw] Emergency fallback to cached acknowledgment: "${fallbackPhrase}"`);
      return telephonyLruCache.get(fallbackKey)!;
    }
  }

  console.warn('[Telephony Mulaw] All TTS synthesis failed! Delivering 500ms comfort silence frame to maintain carrier RTP stream.');
  return Buffer.alloc(4000, 0xFF); // 500ms of 8kHz G.711 mulaw digital silence (0xFF is zero amplitude silence)
}

/**
 * Transcribes audio buffer using Sarvam AI Saaras v3 STT.
 */
export async function transcribeAudioSarvam(wavBuffer: Buffer): Promise<string> {
  const sarvamKey = process.env.SARVAM_API_KEY;
  if (sarvamCircuitBreaker.isExhausted || !sarvamKey || sarvamKey === 'your_sarvam_api_key_here') return '';
  try {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(wavBuffer)], { type: 'audio/wav' }), 'telephony.wav');
    form.append('model', 'saaras:v3');
    form.append('language_code', 'unknown');

    const res = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': sarvamKey,
      },
      body: form,
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const data: any = await res.json();
      const rawText = (data.transcript || '').trim();
      // Filter out line-static hallucinations (distant regional scripts or isolated noise glyphs)
      // Allow genuine Devanagari Hindi (including short words like जी, हाँ, ना) and Latin Hinglish/English
      const isDevanagari = /^[\u0900-\u097F\s.,!?]+$/.test(rawText);
      const isShortNoise = !isDevanagari && rawText.length < 2;
      const isDistantScript = /[\u0980-\u0D7F]/.test(rawText); // Bengali, Tamil, Telugu, Kannada, Malayalam, Oriya, etc.
      if (isShortNoise || isDistantScript) {
        console.log(`[Sarvam STT] Filtered line-noise hallucination: "${rawText}"`);
        return '';
      }
      return rawText;
    } else if (res.status === 402 || res.status === 429) {
      sarvamCircuitBreaker.markExhausted();
      throw new Error(`Sarvam STT rate-limited or exhausted (HTTP ${res.status})`);
    } else {
      throw new Error(`Sarvam STT HTTP error: ${res.status} ${res.statusText}`);
    }
  } catch (err: any) {
    console.warn('[Sarvam STT] Transcription error:', err.message);
    throw err;
  }
}

let groqSTTClient: Groq | null = null;

const WHISPER_ARTIFACTS = new Set([
  'thank you.',
  'thank you',
  'thanks for watching.',
  'thanks for watching',
  'bye.',
  'bye',
  'you',
  '.',
  'subtitles by the amara.org community',
  "i'm going to say,",
  "i'm going to say",
  "i'm gonna say,",
  "i'm gonna say",
  "i'm going to",
  "i am going to say",
  "i am going to",
]);

/**
 * Telephony Inbound STT:
 * PRIORITY 1: Sarvam AI Saaras v3 STT (India's premier real-estate voice recognition).
 * PRIORITY 2: Groq whisper-large-v3-turbo (only used if Sarvam throws connection error or is exhausted).
 */
export async function transcribeAudioTelephony(wavBuffer: Buffer): Promise<string> {
  // 1. PRIMARY: Sarvam AI Saaras v3
  const sarvamKey = process.env.SARVAM_API_KEY;
  if (!sarvamCircuitBreaker.isExhausted && sarvamKey && sarvamKey !== 'your_sarvam_api_key_here') {
    try {
      const t0 = Date.now();
      const transcript = await transcribeAudioSarvam(wavBuffer);
      if (transcript && transcript.trim().length > 0 && !WHISPER_ARTIFACTS.has(transcript.toLowerCase())) {
        console.log(`[Sarvam Saaras v3 STT Priority] Transcribed in ${Date.now() - t0}ms: "${transcript}"`);
        return transcript.trim();
      }
      // If Sarvam STT succeeded and returned empty (line static or silence filtered), do NOT pass silence to Groq!
      return '';
    } catch (err: any) {
      console.warn('[Sarvam Saaras STT] Notice, falling back to Groq:', err.message);
    }
  }

  // 2. SECONDARY: Groq Whisper Fallback (only on Sarvam network failure)
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey && groqKey !== 'your_groq_api_key_here') {
    try {
      if (!groqSTTClient) {
        groqSTTClient = new Groq({ apiKey: groqKey });
      }
      const file = await toFile(wavBuffer, 'telephony.wav', { type: 'audio/wav' });
      const t0 = Date.now();
      const res = await groqSTTClient.audio.transcriptions.create({
        file,
        model: 'whisper-large-v3-turbo',
        language: 'en',
      });
      const transcript = (res.text || '').trim();
      if (transcript.length > 0 && !WHISPER_ARTIFACTS.has(transcript.toLowerCase())) {
        console.log(`[Groq Whisper STT Fallback] Transcribed in ${Date.now() - t0}ms: "${transcript}"`);
        return transcript;
      }
    } catch (err: any) {
      console.warn('[Groq Whisper STT] Notice:', err.message);
    }
  }

  return '';
}

