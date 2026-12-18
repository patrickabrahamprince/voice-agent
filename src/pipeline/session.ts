import { WebSocket } from 'ws';
import crypto from 'crypto';
import { normalizeRealEstateText, isNaturalSentenceBoundary } from './normalizer.js';
import { llmPipeline, ChatMessage, activeQualifiers } from './llm.js';
import { QualificationEngine } from './qualifier.js';
import { synthesizeNeuralSpeech, synthesizeTelephonyMulaw, mulawToWav, transcribeAudioTelephony } from './tts.js';
import { createCall, updateCall, getCallerMemory, updateLeadRecording, markNumberDnd } from '../tools/db.js';
import { sheetsService } from '../tools/sheets.js';
import { callEventsBroadcaster } from './events.js';
import { CallAudioRecorder } from './recorder.js';
import { semanticTurnDetector, STANDALONE_VALID_ANSWERS } from './turn_detector.js';
import { isTransferIntent, transferCallToHuman, plivoClient } from './transfer.js';
import { ScriptEngine, ScriptStep, getScriptGreeting, repairRealEstateStt, isValidName, containsProfanity } from './script_engine.js';
import { runPostCallAutoAudit } from './auto_auditor.js';

export function sanitizeBeforeTts(rawText: string): string {
  let text = (rawText || '').trim();
  if (containsProfanity(text)) {
    console.warn('[TTS Guard] Blocked profanity/parrot response before TTS.');
    return 'Sorry, let me confirm that again.';
  }
  // Strip any hallucinated option or banned generic phrases
  text = text
    .replace(/I(?:'ll| will) note that you(?:'re| are) looking for a \d+[-\s]*(?:way|ways)[^.!?]*[.!?]?/gi, '')
    .replace(/\bGot it,\s*I(?:'ll| will) note that it(?:'s| is)\.?/gi, '')
    .replace(/\b\d+[-\s]*(?:way|ways)\s*opt(?:ion)?\b/gi, '')
    .replace(/\b(?:open on purpose|noted on timeline|flexible on status)\b/gi, 'Got it')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Block cut-off / incomplete trailing fragments like "I a" or < 10 chars
  const endsWithSingleLetter = /\s+[a-zA-Z]$/.test(text);
  const endsMidClauseWithoutPunct = !/[.!?]$/.test(text) && /\b(?:i\s+a|i|am|is|are|the|a|an|for|in|to|of|with|that|this)$/i.test(text);
  if (text.length < 10 || endsWithSingleLetter || endsMidClauseWithoutPunct) {
    return "Sorry, didn't catch that - could you say again?";
  }
  return text;
}

function repairTelephonyTranscript(rawText: string): string {
  return repairRealEstateStt(rawText);
}

export class VoiceSession {
  private telephonyWs: WebSocket;
  private streamSid: string = '';
  private callSid: string = '';
  private callUuid: string = '';
  private callerNumber: string = '+91-XXXXXXXXXX';
  private callId: number | null = null;
  private startTime: number = Date.now();

  private hangupSource: string = 'Caller';
  private hangupCause: string = 'Normal Hangup';
  private hangupCauseCode: string = '4000';

  private getElapsedSeconds(): number {
    return Math.max(0, Math.round((Date.now() - this.startTime) / 100) / 10);
  }

  private getElapsedSecStr(): string {
    return `+${this.getElapsedSeconds().toFixed(1)}s`;
  }

  private agentSpeakingStartedAt: number = 0;
  private agentSpeakingUntil: number = 0;
  private postSpeechCooldownUntil: number = 0;
  private isSynthesizingSpeech: boolean = false;
  private lastSpokenNormalized: string = '';

  private get isAgentSpeaking(): boolean {
    return Date.now() < this.agentSpeakingUntil || this.isSynthesizingSpeech;
  }

  private currentContextId: string = '';
  private activeAbortController: AbortController | null = null;
  private speechAbortController: AbortController | null = null;
  private agentName: string = 'Nisha Prasad';
  private agentVoice: string = 'ishita';
  private scriptEngine: ScriptEngine = new ScriptEngine('Eric Dsouza');
  private qualifier: QualificationEngine | null = null;
  private recorder: CallAudioRecorder | null = null;
  private transferTriggered: boolean = false;
  private lastSheetsSyncAt: number = 0;

  private deepgramWs: WebSocket | null = null;
  private inboundMulawChunks: Buffer[] = [];
  private speechFramesCount: number = 0;
  private pendingSpeechChunks: Buffer[] = [];
  private interruptFramesCount: number = 0;
  private interruptChunks: Buffer[] = [];
  private silenceTimer: NodeJS.Timeout | null = null;
  private deadAirTimer: NodeJS.Timeout | null = null;
  private deadAirCloseTimer: NodeJS.Timeout | null = null;
  private deadAirPromptCount: number = 0;
  private stagedTranscript: string = '';
  private fallbackUtteranceTimer: NodeJS.Timeout | null = null;
  private isProcessingSTT: boolean = false;
  private isProcessingUtterance: boolean = false;
  private pendingUtterance: string | null = null;
  private lastProcessedUtteranceText: string = '';
  private lastProcessedUtteranceTime: number = 0;
  private greetingStarted: boolean = false;
  private greetingTimer: NodeJS.Timeout | null = null;
  private startEventTime: number = 0;
  private greetingStartedAt: number = 0;
  private currentLanguage: 'en' | 'hi' = 'en';

  private conversationHistory: ChatMessage[] = [];
  private fullTranscriptLines: string[] = [];
  private isClosed: boolean = false;
  private initialName: string = '';

  constructor(telephonyWs: WebSocket, callerNumber?: string, callUuid?: string, initialName?: string) {
    this.telephonyWs = telephonyWs;
    if (callerNumber) {
      this.callerNumber = callerNumber;
    }
    if (callUuid) {
      this.callUuid = callUuid;
    }
    if (initialName && initialName.trim()) {
      this.initialName = initialName.trim();
      this.scriptEngine.setClientName(this.initialName);
    }
    this.setupTelephonyListeners();
  }

  private setupTelephonyListeners(): void {
    this.telephonyWs.on('message', async (data: any) => {
      try {
        const msg = JSON.parse(data.toString());
        await this.handleTelephonyMessage(msg);
      } catch (err) {
        console.error('[Session] Error parsing telephony payload:', err);
      }
    });

    this.telephonyWs.on('close', (code: number, reason: Buffer) => {
      console.log(`[Session] Telephony WebSocket closed. Code: ${code}, Reason: "${reason?.toString() || 'none'}"`);
      this.closeSession('Caller Pressed End Call / WebSocket Closed', 'Caller', String(code || '4000'));
    });

    this.telephonyWs.on('error', (err: any) => {
      console.error('[Session] Telephony WebSocket error:', err);
      this.closeSession('WebSocket Network Error', 'Carrier', '500');
    });
  }

  private async handleTelephonyMessage(msg: any): Promise<void> {
    switch (msg.event) {
      case 'start': {
        this.streamSid = msg.start?.streamId || msg.start?.streamSid || msg.streamId || msg.streamSid || '';
        this.callSid = msg.start?.callId || msg.start?.callSid || msg.callId || '';
        if (!this.callerNumber || this.callerNumber === '+91-9880012345') {
          this.callerNumber =
            msg.start?.customParameters?.from ||
            msg.start?.customParameters?.Caller ||
            msg.start?.from ||
            this.callerNumber ||
            '+91-9880012345';
        }

        console.log(`[Session] Call started. StreamSid: ${this.streamSid}, callId: #${this.callId ?? 'pending'}`);

        // Dynamically resolve contact/lead name from Plivo parameters, Google Sheets, or SQLite
        let resolvedName: string | null = null;
        const customName = msg.start?.customParameters?.name || msg.start?.customParameters?.Name || this.initialName;
        if (customName && !['Eric', 'Eric Dsouza', 'Unknown', 'there', 'Valued Buyer'].includes(customName.trim())) {
          resolvedName = customName.trim();
        }

        // Check SQLite persistent memory
        if (!resolvedName && this.callerNumber && this.callerNumber !== '+91-9880012345') {
          const memory = getCallerMemory(this.callerNumber);
          if (memory.existingLead?.callerName && !['Eric Dsouza', 'Eric'].includes(memory.existingLead.callerName) && isValidName(memory.existingLead.callerName)) {
            resolvedName = memory.existingLead.callerName;
            console.log(`[Session] Found contact record in SQLite memory for callId #${this.callId ?? 'pending'}`);
          }
        }

        // Check Google Sheets leads table
        if (!resolvedName && this.callerNumber && this.callerNumber !== '+91-9880012345') {
          try {
            const sheetLead = await sheetsService.lookupLeadByPhone(this.callerNumber);
            if (sheetLead?.name && isValidName(sheetLead.name)) {
              resolvedName = sheetLead.name;
              console.log(`[Session] Found contact record in Google Sheets for callId #${this.callId ?? 'pending'}`);
            }
          } catch (e: any) {
            console.warn('[Session] Google Sheet contact lookup notice:', e.message);
          }
        }

        if (resolvedName) {
          this.scriptEngine.setClientName(resolvedName);
        }

        // Register in local SQLite database
        this.callId = createCall(this.streamSid, this.callerNumber, this.callUuid);

        // Initialize per-session isolated QualificationEngine (keyed by unique streamSid so concurrent calls never collide!)
        const qualifierKey = this.streamSid || `${this.callId ?? 'sim'}:${this.callerNumber}`;
        this.qualifier = new QualificationEngine(this.callId, this.callerNumber, 'nisha');
        if (resolvedName) {
          this.qualifier.setCallerName(resolvedName);
        }
        activeQualifiers.set(qualifierKey, this.qualifier);

        // Start full-duplex call audio recording
        this.recorder = new CallAudioRecorder(this.callId, this.startTime);

        // Trigger Plivo carrier-grade call recording as permanent backup
        if (this.callUuid && !this.callUuid.startsWith('sim_') && !this.callUuid.startsWith('test_') && plivoClient) {
          const publicDomain = process.env.PUBLIC_DOMAIN || 'mittal-palms-voice-agent.onrender.com';
          plivoClient.calls.record(this.callUuid, {
            fileFormat: 'mp3',
            callbackUrl: `https://${publicDomain}/recording-callback`,
            callbackMethod: 'POST',
          }).catch((err: any) => {
            console.warn('[Plivo Carrier Record] Initiation notice:', err.message);
          });
        }

        // Preload memory context into conversation system prompt
        this.conversationHistory = [
          {
            role: 'system',
            content: llmPipeline.getPromptWithLearnings(this.callerNumber, this.agentName),
          },
        ];

        // Initialize STT socket asynchronously in background
        this.initDeepgram().catch((e) => console.warn('[Session] Deepgram init notice:', e.message));

        this.startEventTime = Date.now();

        // Initial greeting for Nisha Prasad qualification call
        const greeting = this.getInitialGreeting();

        this.conversationHistory.push({ role: 'assistant', content: greeting });
        this.fullTranscriptLines.push(`[+0.0s] ${this.agentName}: ${greeting}`);

        callEventsBroadcaster.broadcast({
          type: 'call_started',
          streamSid: this.streamSid,
          callerNumber: this.callerNumber,
          timestamp: new Date().toISOString(),
          data: {
            agentName: this.agentName,
            greeting,
            callSid: this.callSid,
            elapsedSeconds: 0.0,
            elapsedSecStr: '+0.0s',
          },
        });

        // Delay initial greeting by 1000ms carrier-bridge delay, or sooner if first caller media arrives after >= 600ms
        this.greetingTimer = setTimeout(() => {
          this.playInitialGreeting(greeting);
        }, 1000);
        break;
      }

      case 'media': {
        if (!this.streamSid && (msg.streamId || msg.streamSid)) {
          this.streamSid = msg.streamId || msg.streamSid;
        }
        if (!msg.media?.payload) return;
        const audioBuffer = Buffer.from(msg.media.payload, 'base64');

        // Check if greeting should start on first media arrival (minimum 600ms carrier connection delay)
        if (!this.greetingStarted && this.startEventTime > 0) {
          const elapsedSinceStart = Date.now() - this.startEventTime;
          if (elapsedSinceStart >= 600) {
            this.playInitialGreeting();
          }
        }

        // Capture incoming caller audio in call recorder
        if (this.recorder) {
          this.recorder.recordInboundChunk(audioBuffer);
        }

        // 1. If Deepgram is connected, stream 8kHz G.711 mulaw directly
        if (this.deepgramWs && this.deepgramWs.readyState === WebSocket.OPEN) {
          this.deepgramWs.send(audioBuffer);
        }

        // 2. Vocal Activity Detection, Vocal Barge-In, and Local Telephony STT
        this.handleInboundTelephonyAudio(audioBuffer);
        break;
      }

      case 'stop': {
        console.log(`[Session] Stop received for StreamSid: ${this.streamSid}`);
        this.closeSession();
        break;
      }

      case 'mock_utterance':
      case 'user_utterance': {
        if (msg.text) {
          console.log(`[Session] Mock utterance received: "${msg.text}"`);
          await this.processCallerUtterance(msg.text);
        }
        break;
      }

      case 'barge_in':
      case 'clear': {
        this.handleBargeIn();
        break;
      }

      case 'dtmf': {
        const digit = msg.digit || msg.dtmf;
        console.log(`[Session] DTMF digit received: ${digit}. Triggering clean keypad barge-in.`);
        this.handleBargeIn(true, false);
        break;
      }

      case 'mark': {
        break;
      }
    }
  }

  /**
   * Initializes live Deepgram Nova-2 WebSocket connection.
   */
  private async initDeepgram(): Promise<void> {
    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey || apiKey === 'your_deepgram_api_key_here') {
      console.warn('[Deepgram] Missing DEEPGRAM_API_KEY. Using local telephony STT.');
      return;
    }

    const dgUrl =
      'wss://api.deepgram.com/v1/listen?model=nova-2&language=en-IN&encoding=mulaw&sample_rate=8000&endpointing=300&interim_results=true&utterance_end_ms=1000&vad_events=true';

    try {
      this.deepgramWs = new WebSocket(dgUrl, {
        headers: {
          Authorization: `Token ${apiKey}`,
        },
      });

      this.deepgramWs.on('open', () => {
        console.log('[Deepgram] WebSocket connected.');
      });

      this.deepgramWs.on('message', (data: any) => {
        try {
          const response = JSON.parse(data.toString());
          this.handleDeepgramEvent(response);
        } catch (err) {
          console.error('[Deepgram] Parse error:', err);
        }
      });

      this.deepgramWs.on('error', (err) => {
        console.error('[Deepgram] WebSocket error:', err.message);
      });

      this.deepgramWs.on('close', () => {
        console.log('[Deepgram] WebSocket closed.');
      });
    } catch (err: any) {
      console.error('[Deepgram] Connection initialization failed:', err.message);
    }
  }

  /**
   * Handles Deepgram live transcriptions and VAD events.
   */
  private handleDeepgramEvent(event: any): void {
    // If agent is speaking or in post-speech cooldown, ignore to prevent echo loops
    if (this.isAgentSpeaking || this.isSynthesizingSpeech || Date.now() < this.postSpeechCooldownUntil) {
      return;
    }

    const transcript = event.channel?.alternatives?.[0]?.transcript?.trim();
    if (!transcript) return;

    // Process final user utterance
    if (event.speech_final || (event.is_final && transcript.length > 0)) {
      console.log(`[STT Final] Caller: "${transcript}"`);
      this.processCallerUtterance(transcript);
    }
  }

  /**
   * Executes ultra-low latency barge-in interruption (<50ms).
   * @param broadcastEvent whether to broadcast barge_in event to UI SSE listeners
   * @param preserveSpeech whether to keep inbound caller speech chunks (true during vocal barge-in)
   */
  public handleBargeIn(broadcastEvent: boolean = true, preserveSpeech: boolean = false): void {
    if (!this.isAgentSpeaking && !this.activeAbortController && !this.isProcessingUtterance) return;

    console.log(`[Barge-In] Clearing PBX buffer on StreamSid: ${this.streamSid} (preserveSpeech=${preserveSpeech})`);

    this.agentSpeakingStartedAt = 0;
    this.agentSpeakingUntil = 0;
    this.postSpeechCooldownUntil = 0;
    this.isSynthesizingSpeech = false;
    this.isProcessingUtterance = false;
    this.interruptFramesCount = 0;
    this.interruptChunks = [];

    if (broadcastEvent) {
      this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ⚡ [Barge-In] Customer interrupted agent speech`);
      callEventsBroadcaster.broadcast({
        type: 'barge_in',
        streamSid: this.streamSid,
        callerNumber: this.callerNumber,
        timestamp: new Date().toISOString(),
        data: {
          agentName: this.agentName,
          elapsedSeconds: this.getElapsedSeconds(),
          elapsedSecStr: this.getElapsedSecStr(),
        },
      });
    }

    if (!preserveSpeech) {
      this.inboundMulawChunks = [];
      this.pendingSpeechChunks = [];
      this.speechFramesCount = 0;
      if (this.silenceTimer) {
        clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      }
      if (this.fallbackUtteranceTimer) {
        clearTimeout(this.fallbackUtteranceTimer);
        this.fallbackUtteranceTimer = null;
      }
      this.stagedTranscript = '';
    }

    if (this.telephonyWs && this.telephonyWs.readyState === WebSocket.OPEN) {
      this.telephonyWs.send(
        JSON.stringify({
          event: 'clearAudio',
          streamId: this.streamSid,
        })
      );
      if (this.streamSid) {
        this.telephonyWs.send(
          JSON.stringify({
            event: 'clear',
            streamSid: this.streamSid,
            streamId: this.streamSid,
          })
        );
      }
    }

    if (this.speechAbortController) {
      this.speechAbortController.abort();
      this.speechAbortController = null;
    }

    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }

    this.currentContextId = '';
  }

  /**
   * Calculates true 16-bit linear PCM RMS energy from 8kHz G.711 mulaw frame.
   */
  private getMulawRms(chunk: Buffer): number {
    let sumSquares = 0;
    for (let i = 0; i < chunk.length; i++) {
      const u = ~chunk[i] & 0xff;
      const t = ((u & 0x0f) << 3) + 0x84;
      const seg = (u & 0x70) >> 4;
      const s = (t << seg) - 0x84;
      const sample = (u & 0x80) !== 0 ? -s : s;
      sumSquares += sample * sample;
    }
    return Math.sqrt(sumSquares / chunk.length);
  }

  /**
   * Tracks and updates conversation language state between English and Hindi/Hinglish.
   */
  private updateLanguageFromCaller(text: string): void {
    if (!text) return;
    const lower = text.toLowerCase().trim();

    if (
      lower.includes('english please') ||
      lower.includes('in english') ||
      lower.includes('speak in english') ||
      lower.includes('talk in english') ||
      lower.includes('angrezi') ||
      lower.includes('angreji')
    ) {
      this.currentLanguage = 'en';
      return;
    }

    // Explicit request to speak Hindi
    if (
      lower.includes('hindi mein') ||
      lower.includes('in hindi') ||
      lower.includes('speak in hindi') ||
      lower.includes('talk in hindi') ||
      lower.includes('hindi please') ||
      lower === 'hindi'
    ) {
      this.currentLanguage = 'hi';
      return;
    }

    // Explicit Devanagari script
    if (/[\u0900-\u097F]/.test(text)) {
      this.currentLanguage = 'hi';
      return;
    }

    // Unambiguous conversational Hindi words (NO ambiguous words like 'me', 'ho', 'bhi', 'kuch', 'dono', 'sahi')
    const unambiguousHindi = [
      'bataiye', 'batao', 'boliye', 'bolo', 'kaunsa', 'kitna', 'kitne',
      'chahiye', 'namaste', 'namaskar', 'dhanyawad', 'shukriya', 'hanji',
      'haanji', 'accha', 'achha', 'acha', 'mujhe', 'humko', 'humein', 'aapka',
      'kahan', 'kidhar', 'nahin', 'nahi'
    ];

    const words = lower.split(/[^a-z0-9]+/);
    const matchedCount = words.filter((w) => unambiguousHindi.includes(w)).length;
    // Require at least 2 distinct unambiguous Hindi words before switching
    if (matchedCount >= 2) {
      this.currentLanguage = 'hi';
    }
  }

  /**
   * Finalizes accumulated caller speech frames into an audio utterance, runs STT and semantic turn evaluation.
   */
  private async finalizeCallerSpeech(): Promise<void> {
    if (this.isProcessingSTT || this.inboundMulawChunks.length === 0) {
      return;
    }

    const fullAudio = Buffer.concat(this.inboundMulawChunks);
    this.inboundMulawChunks = [];
    this.pendingSpeechChunks = [];
    this.speechFramesCount = 0;

    // Discard noises under 0.25s
    const durationSec = fullAudio.length / 8000;
    if (durationSec < 0.25) {
      this.armDeadAirTimer();
      return;
    }

    this.isProcessingSTT = true;
    try {
      const wav = mulawToWav(fullAudio);
      const sttLang = this.currentLanguage === 'hi' ? 'hi-IN' : 'en-IN';
      const rawTranscript = await transcribeAudioTelephony(wav, sttLang);
      const transcript = (rawTranscript || '').trim();

      if (!transcript || transcript.length < 2) {
        this.armDeadAirTimer();
        return;
      }

      this.updateLanguageFromCaller(transcript);

      // Stitch with any staged incomplete fragment
      const combined = this.stagedTranscript
        ? `${this.stagedTranscript.trim()} ${transcript}`
        : transcript;

      const turnDecision = semanticTurnDetector.evaluateTurn(combined, durationSec);
      console.log(`[TurnDetector] Evaluated: "${combined}" -> complete=${turnDecision.isLikelyComplete} (${turnDecision.reason})`);

      if (turnDecision.shouldIgnore) {
        console.log(`[TurnDetector] Ignoring non-turn sound/hallucination: "${combined}"`);
        this.armDeadAirTimer();
        return;
      }

      if (!turnDecision.isLikelyComplete) {
        this.stagedTranscript = combined;
        console.log(`[TurnDetector] Incomplete thought staged: "${this.stagedTranscript}". Waiting for caller continuation...`);

        if (this.fallbackUtteranceTimer) {
          clearTimeout(this.fallbackUtteranceTimer);
        }
        this.fallbackUtteranceTimer = setTimeout(async () => {
          if (this.stagedTranscript.trim() && !this.isProcessingUtterance && !this.isAgentSpeaking && Date.now() >= this.postSpeechCooldownUntil) {
            const utterance = this.stagedTranscript.trim();
            this.stagedTranscript = '';

            // Drop isolated random single-word noise artifacts (e.g. "signal", "they've") that are not valid standalone responses
            const words = utterance.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
            if (words.length <= 1 && !STANDALONE_VALID_ANSWERS.has(words[0]) && !words[0]?.includes('bhk') && !/^\d+$/.test(words[0])) {
              console.log(`[TurnDetector Safety Timer] Dropping isolated noise artifact: "${utterance}"`);
              this.armDeadAirTimer();
              return;
            }

            console.log(`[TurnDetector Safety Timer] Processing stalled utterance: "${utterance}"`);
            await this.processCallerUtterance(utterance);
          }
        }, 700);

        return;
      }

      if (this.fallbackUtteranceTimer) {
        clearTimeout(this.fallbackUtteranceTimer);
        this.fallbackUtteranceTimer = null;
      }

      this.stagedTranscript = '';
      await this.processCallerUtterance(combined);
    } catch (err: any) {
      console.warn('[Session] STT processing notice:', err.message);
    } finally {
      this.isProcessingSTT = false;
      if (!this.isProcessingUtterance && !this.isAgentSpeaking && !this.deadAirTimer) {
        this.armDeadAirTimer();
      }
    }
  }

  /**
   * Handles inbound telephony audio frames with energy VAD and echo protection.
   * Strict sequential turn-taking: Caller speech is evaluated only when Nisha is NOT speaking.
   */
  private handleInboundTelephonyAudio(chunk: Buffer): void {
    const now = Date.now();
    const rms = this.getMulawRms(chunk);

    // 1. Strict sequential turn-taking: When Nisha is speaking, synthesizing speech, or in echo cooldown,
    // drop inbound frames completely so speech is never cut off and acoustic echo never creates false turns.
    if (this.isAgentSpeaking || this.isSynthesizingSpeech || now < this.postSpeechCooldownUntil) {
      this.interruptFramesCount = 0;
      this.interruptChunks = [];
      this.inboundMulawChunks = [];
      this.pendingSpeechChunks = [];
      this.speechFramesCount = 0;
      if (this.silenceTimer) {
        clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      }
      return;
    }

    // 2. If live Deepgram WebSocket is active, let Deepgram handle STT; do NOT run duplicate local STT
    if (this.deepgramWs && this.deepgramWs.readyState === WebSocket.OPEN) {
      return;
    }

    // 3. Normal Speech Accumulation when agent is NOT speaking
    const isSpeech = rms > 420;

    if (isSpeech) {
      this.clearDeadAirTimer();
      this.deadAirPromptCount = 0;
      this.speechFramesCount++;
      this.pendingSpeechChunks.push(chunk);

      // Accumulate audio once real speech persists for >60ms (3 frames)
      if (this.speechFramesCount >= 3) {
        if (this.pendingSpeechChunks.length > 0) {
          this.inboundMulawChunks.push(...this.pendingSpeechChunks);
          this.pendingSpeechChunks = [];
        }
      }

      if (this.silenceTimer) {
        clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      }

      // Conversational silence debounce: 500-650ms so caller finishes complete thoughts without sluggish gaps
      const currentSpeechDuration = this.inboundMulawChunks.length / 8000;
      const debounceMs = currentSpeechDuration > 1.2 ? 650 : (currentSpeechDuration > 0.5 ? 550 : 500);

      this.silenceTimer = setTimeout(async () => {
        if (this.isAgentSpeaking || this.isSynthesizingSpeech) {
          // If agent is still actively speaking on PBX, wait until playback finishes
          const remainingMs = Math.max(0, this.agentSpeakingUntil - Date.now());
          if (remainingMs > 50) {
            this.silenceTimer = setTimeout(async () => {
              await this.finalizeCallerSpeech();
            }, remainingMs + 50);
            return;
          }
        }
        await this.finalizeCallerSpeech();
      }, debounceMs);
    } else {
      if (this.inboundMulawChunks.length > 0) {
        this.inboundMulawChunks.push(chunk);
      } else {
        this.speechFramesCount = 0;
        this.pendingSpeechChunks = [];
        if (!this.deadAirTimer && !this.isAgentSpeaking && !this.isProcessingUtterance && !this.isProcessingSTT) {
          this.armDeadAirTimer();
        }
      }
    }
  }

  /**
   * Streams text to telephony audio using Sarvam AI Bulbul 8kHz G.711 mulaw.
   */
  private async speakText(rawText: string): Promise<void> {
    rawText = sanitizeBeforeTts(rawText);
    const normalized = normalizeRealEstateText(rawText);
    if (!normalized.trim()) return;
    const normKey = normalized.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
    if (normKey && normKey === this.lastSpokenNormalized && Date.now() - this.agentSpeakingStartedAt < 4000) {
      console.log('[Session] Deduplicated repeat TTS within 4s window.');
      return;
    }
    this.lastSpokenNormalized = normKey;

    this.currentContextId = crypto.randomUUID();
    this.isSynthesizingSpeech = true;
    this.agentSpeakingStartedAt = Date.now();
    this.agentSpeakingUntil = Math.max(this.agentSpeakingUntil, Date.now() + 600);
    this.postSpeechCooldownUntil = this.agentSpeakingUntil + 180;

    // Flush any pending audio chunks and queued utterances
    this.inboundMulawChunks = [];
    this.pendingSpeechChunks = [];
    this.speechFramesCount = 0;
    this.pendingUtterance = null;
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.fallbackUtteranceTimer) {
      clearTimeout(this.fallbackUtteranceTimer);
      this.fallbackUtteranceTimer = null;
    }
    this.stagedTranscript = '';

    console.log(`[Telephony Audio Out] Speaking: "${normalized}"`);

    callEventsBroadcaster.broadcast({
      type: 'agent_speaking',
      streamSid: this.streamSid,
      callerNumber: this.callerNumber,
      timestamp: new Date().toISOString(),
      data: {
        text: normalized,
        agentName: this.agentName,
        elapsedSeconds: this.getElapsedSeconds(),
        elapsedSecStr: this.getElapsedSecStr(),
      },
    });

    // In simulated calls, skip heavy 8kHz mulaw synthesis over the dummy socket!
    // The browser receives high-fidelity neural audio directly via HTTP response.
    if (this.streamSid.startsWith('sim_')) {
      this.isSynthesizingSpeech = false;
      const wordCount = normalized.split(/\s+/).filter(Boolean).length;
      const estimatedMs = Math.max(1200, wordCount * 280 + 400);
      this.agentSpeakingUntil = Date.now() + estimatedMs;
      this.postSpeechCooldownUntil = this.agentSpeakingUntil + 400;
      return;
    }

    try {
      if (this.speechAbortController) {
        this.speechAbortController.abort();
      }
      this.speechAbortController = new AbortController();
      const speechSignal = this.speechAbortController.signal;

      let firstChunkDispatched = false;
      const onAudioChunk = (chunk: Buffer) => {
        if (!chunk || chunk.length === 0) return;
        if (!this.telephonyWs || this.telephonyWs.readyState !== WebSocket.OPEN) return;
        if (speechSignal.aborted || this.activeAbortController?.signal.aborted) return;

        const now = Date.now();
        const chunkDurationMs = chunk.length / 8;
        if (!firstChunkDispatched) {
          firstChunkDispatched = true;
          this.agentSpeakingStartedAt = now;
          this.agentSpeakingUntil = now + chunkDurationMs;
        } else {
          this.agentSpeakingUntil = Math.max(now, this.agentSpeakingUntil) + chunkDurationMs;
        }
        this.postSpeechCooldownUntil = this.agentSpeakingUntil + 80;

        this.inboundMulawChunks = [];
        this.pendingSpeechChunks = [];
        this.speechFramesCount = 0;
        if (this.silenceTimer) {
          clearTimeout(this.silenceTimer);
          this.silenceTimer = null;
        }

        if (this.recorder) {
          this.recorder.recordOutboundChunk(chunk);
        }

        this.telephonyWs.send(
          JSON.stringify({
            event: 'playAudio',
            media: {
              contentType: 'audio/x-mulaw',
              sampleRate: 8000,
              payload: chunk.toString('base64'),
            },
          })
        );
      };

      const mulawBuffer = await synthesizeTelephonyMulaw(normalized, this.agentVoice, onAudioChunk);

      if (speechSignal.aborted || this.activeAbortController?.signal.aborted) return;

      if (!firstChunkDispatched && mulawBuffer && mulawBuffer.length > 0 && this.telephonyWs && this.telephonyWs.readyState === WebSocket.OPEN) {
        if (speechSignal.aborted) return;
        if (this.recorder) {
          this.recorder.recordOutboundChunk(mulawBuffer);
        }
        const durationMs = mulawBuffer.length / 8;
        const now = Date.now();
        this.agentSpeakingStartedAt = now;
        this.agentSpeakingUntil = now + durationMs;
        this.postSpeechCooldownUntil = this.agentSpeakingUntil + 80;

        this.telephonyWs.send(
          JSON.stringify({
            event: 'playAudio',
            media: {
              contentType: 'audio/x-mulaw',
              sampleRate: 8000,
              payload: mulawBuffer.toString('base64'),
            },
          })
        );
      }
    } catch (err: any) {
      console.warn('[Session] Telephony speech dispatch notice:', err.message);
    } finally {
      this.isSynthesizingSpeech = false;
    }
  }

  /**
   * Handles user dialogue turn, executing strict script progression.
   * Completely avoids wandering, enforces unskippable questions, and updates lead intelligence.
   */
  public async processCallerUtterance(callerText: string): Promise<string> {
    if (!callerText || !callerText.trim()) return '';

    // Immediately cancel any pending dead-air timers and reset silence prompt count
    this.clearDeadAirTimer();
    this.deadAirPromptCount = 0;

    const cleanedText = repairTelephonyTranscript(callerText);
    const normalizedUtterance = cleanedText.toLowerCase().replace(/[^a-z0-9]/g, ' ').trim();

    // Utterance Deduplication: Drop duplicate transcripts arriving within 2.5 seconds
    const now = Date.now();
    if (
      this.lastProcessedUtteranceText &&
      this.lastProcessedUtteranceText === normalizedUtterance &&
      now - this.lastProcessedUtteranceTime < 2500
    ) {
      console.log(`[Session] Dropping duplicate caller utterance within 2.5s: "${cleanedText}"`);
      return '';
    }

    if (this.isProcessingUtterance) {
      if (normalizedUtterance && normalizedUtterance !== this.lastProcessedUtteranceText) {
        console.log(`[Session] Queuing distinct caller utterance while busy: "${cleanedText.slice(0, 40)}"`);
        this.pendingUtterance = cleanedText;
      }
      return '';
    }
    this.isProcessingUtterance = true;
    this.lastProcessedUtteranceText = normalizedUtterance;
    this.lastProcessedUtteranceTime = now;

    try {

      callEventsBroadcaster.broadcast({
        type: 'caller_speech',
        streamSid: this.streamSid,
        callerNumber: this.callerNumber,
        timestamp: new Date().toISOString(),
        data: {
          transcript: cleanedText,
          callerNumber: this.callerNumber,
          elapsedSeconds: this.getElapsedSeconds(),
          elapsedSecStr: this.getElapsedSecStr(),
        },
      });

      this.updateLanguageFromCaller(cleanedText);
      const callDuration = Math.round((Date.now() - this.startTime) / 1000);
      const lower = cleanedText.toLowerCase().trim();

      // 0. Hostile / Abusive caller filter
      const isAbusive = /\b(fuck|bitch|bastard|asshole|idiot|dumb fuck|chutiya|madarchod|bhosdike|harami|gaand)\b/i.test(lower);
      if (isAbusive) {
        console.log(`[Session] Abusive language detected from caller: "${cleanedText}". Concluding call professionally.`);
        const exitMsg = this.currentLanguage === 'hi'
          ? "Kripya shant rahein. Hum keval real estate investment ke baare mein baat kar sakte hain. Aapka din shubh rahe. Alvida."
          : "I appreciate your time, but we maintain professional standards. Have a wonderful day ahead. Goodbye.";
        this.conversationHistory.push({ role: 'user', content: cleanedText });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] Caller: ${cleanedText}`);
        await this.speakText(exitMsg);
        this.conversationHistory.push({ role: 'assistant', content: exitMsg });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${exitMsg}`);
        const waitMs = Math.max(1000, this.agentSpeakingUntil - Date.now() + 400);
        setTimeout(async () => {
          await this.closeSession('Abusive Language / Hostile Caller', 'Agent', 'ABUSIVE_CALLER');
        }, waitMs);
        return exitMsg;
      }

      // 1. TRAI / DND & Caller rejection / Opt-out filter (active throughout entire call)
      const isExplicitDnd = (
        /\b(dnd|do not disturb|do not call|don't call|dont call|never call|stop calling|remove my number|don't ever call|dont ever call|mat call karo|phone mat karo)\b/i.test(lower)
      );
      const isDncOrNotInterested = isExplicitDnd || (
        lower.includes("not interested") ||
        lower.includes("wrong number") ||
        lower.includes("no need") ||
        lower.includes("not looking") ||
        lower.includes("nahin chahiye") ||
        lower.includes("nahi chahiye") ||
        lower.includes("nahi dekh")
      );

      if (isDncOrNotInterested) {
        console.log(`[Session] Caller requested opt-out / DNC at ${callDuration}s: "${cleanedText}". Ending call politely.`);
        if (isExplicitDnd) {
          markNumberDnd(this.callerNumber, cleanedText);
          this.qualifier?.markDnd();
        }
        const politeExit = isExplicitDnd
          ? `Sure, I won't call you again. Goodbye.`
          : `I completely understand. Thank you for your time, have a wonderful day ahead. Goodbye!`;
        this.conversationHistory.push({ role: 'user', content: cleanedText });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] Caller: ${cleanedText}`);
        await this.speakText(politeExit);
        this.conversationHistory.push({ role: 'assistant', content: politeExit });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${politeExit}`);
        const waitMs = Math.max(1000, this.agentSpeakingUntil - Date.now() + 400);
        setTimeout(async () => {
          await this.closeSession(isExplicitDnd ? 'Caller Opt-Out (TRAI / DND Blocklist)' : 'Caller Opt-Out (Not Interested)', 'Caller', isExplicitDnd ? 'DND_OPTOUT' : 'OPTOUT');
        }, waitMs);
        return politeExit;
      }

      // 2. Transfer to Human Advisor check (BEFORE script engine)
      if (isTransferIntent(cleanedText)) {
        if (this.transferTriggered) {
          console.log('[Session] Transfer already triggered for this call, ignoring duplicate.');
          return '';
        }
        this.transferTriggered = true;
        console.log(`[Session] Transfer intent detected: "${cleanedText}". Initiating carrier transfer...`);
        const handoffLine = "Certainly, connecting you to our advisor right now.";
        this.conversationHistory.push({ role: 'user', content: cleanedText });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] Caller: ${cleanedText}`);
        await this.speakText(handoffLine);
        this.conversationHistory.push({ role: 'assistant', content: handoffLine });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${handoffLine}`);

        const waitMs = Math.max(1200, this.agentSpeakingUntil - Date.now() + 300);
        setTimeout(async () => {
          await transferCallToHuman({
            callUuid: this.callUuid || this.callSid,
            streamSid: this.streamSid,
            callerNumber: this.callerNumber,
            reason: cleanedText,
          });
          await this.closeSession('Transferred to Human Property Advisor', 'Agent', 'TRANSFER');
        }, waitMs);
        return handoffLine;
      }

      // 3. Hard Safety & Instant-Intent Guardrails (0ms), then Primary Adaptive LLM Brain with ScriptEngine fallback
      const guardrailResult = this.scriptEngine.checkHardGuardrails(cleanedText);
      if (!guardrailResult) {
        const repairedForLlm = repairRealEstateStt(cleanedText);
        const currentQ = this.scriptEngine.getRepeatPromptForCurrentStep();
        const llmTurn = await llmPipeline.runAdaptiveTurn(
          repairedForLlm,
          this.scriptEngine.getData(),
          currentQ,
          this.conversationHistory
        );

        if (llmTurn) {
          const beforeSnap = { ...this.scriptEngine.getData() };
          const allowOverwrite = llmTurn.intent === 'CORRECTION';
          const applied = this.scriptEngine.applyLlmSlots(llmTurn.slots, allowOverwrite, repairedForLlm);
          console.log(`[PrimaryLLM] intent=${llmTurn.intent} | updated=[${applied.updatedFields.join(',')}] | nextStep=${applied.nextStep}`);

          let safeReply = llmTurn.reply || '';
          if (!/\b(invest|investment|rental)\b/i.test(cleanedText)) {
            safeReply = safeReply.replace(/\s*(?:for\s+)?investment(?:\s+purposes?)?/gi, '');
          }
          if (!/\b(self\s*use|to\s*live|living|family|parents)\b/i.test(cleanedText)) {
            safeReply = safeReply.replace(/\s*(?:for\s+)?self\s*use/gi, '');
          }
          safeReply = safeReply
            .replace(/\b(?:for|to|with|in|on|at|of)\s+(?:your|the|a|an)\s*\.?$/i, '.')
            .replace(/\s+([.,!?])/g, '$1')
            .replace(/\.\.+/g, '.')
            .replace(/\s{2,}/g, ' ')
            .trim();
          if (safeReply === '.') safeReply = '';

          const nextPrompt = this.scriptEngine.getRepeatPromptForCurrentStep();
          const finalResp = applied.nextStep === ScriptStep.COMPLETED
            ? this.scriptEngine.getClosingSummary()
            : (safeReply
                ? `${safeReply} ${nextPrompt}`
                : nextPrompt);
          this.scriptEngine.recordMemoryTurn(cleanedText, finalResp, beforeSnap, applied.nextStep);

          this.conversationHistory.push({ role: 'user', content: cleanedText });
          this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] Caller: ${cleanedText}`);
          await this.speakText(finalResp);
          this.conversationHistory.push({ role: 'assistant', content: finalResp });
          this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${finalResp}`);

          const d = this.scriptEngine.getData();
          if (this.qualifier) {
            this.qualifier.applyScriptData(d);
            const state = this.qualifier.getState();
            callEventsBroadcaster.broadcast({
              type: 'lead_update',
              streamSid: this.streamSid,
              callerNumber: this.callerNumber,
              timestamp: new Date().toISOString(),
              data: {
                config: state.config,
                budget: state.budget,
                intent: state.intent,
                location: state.preferredLocation,
                callerName: state.callerName,
                followUpTime: state.followUpTime,
                isQualified: state.isQualified,
                leadQuality: state.leadQuality,
              },
            });
            const nowMs = Date.now();
            if (nowMs - this.lastSheetsSyncAt >= 5000) {
              this.lastSheetsSyncAt = nowMs;
              this.qualifier.syncLeadRecord(undefined, this.fullTranscriptLines.join('\n')).catch(() => {});
            }
          }

          if (this.callId) {
            try {
              updateCall(
                this.callId,
                Math.round((Date.now() - this.startTime) / 1000),
                this.fullTranscriptLines.join('\n'),
                `In-progress qualification call (${d.propertyType || 'Real Estate'})`
              );
            } catch {}
          }

          if (applied.nextStep === ScriptStep.COMPLETED) {
            const waitMs = Math.max(1200, this.agentSpeakingUntil - Date.now() + 400);
            setTimeout(async () => {
              await this.closeSession('Qualification Script Completed', 'Agent', '4000');
            }, waitMs);
          } else {
            this.armDeadAirTimer();
          }
          return finalResp;
        }
      }

      // Deterministic Script Engine (used for hard guardrails OR when LLM times out/is offline)
      const scriptResult = guardrailResult || this.scriptEngine.getNextScriptLine(cleanedText);
      if (scriptResult && scriptResult.intent === 'STOP_DND') {
        markNumberDnd(this.callerNumber, cleanedText);
        if (this.qualifier) this.qualifier.markDnd();
      }
      if (scriptResult && scriptResult.intent === 'TRANSFER') {
        if (this.transferTriggered) {
          console.log('[Session] Transfer already triggered for this call, ignoring duplicate.');
          return '';
        }
        this.transferTriggered = true;
        this.conversationHistory.push({ role: 'user', content: cleanedText });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] Caller: ${cleanedText}`);
        await this.speakText(scriptResult.response);
        this.conversationHistory.push({ role: 'assistant', content: scriptResult.response });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${scriptResult.response}`);
        const waitMs = Math.max(1200, this.agentSpeakingUntil - Date.now() + 300);
        setTimeout(async () => {
          await transferCallToHuman({
            callUuid: this.callUuid || this.callSid,
            streamSid: this.streamSid,
            callerNumber: this.callerNumber,
            reason: cleanedText,
          });
          await this.closeSession('Transferred to Human Property Advisor', 'Agent', 'TRANSFER');
        }, waitMs);
        return scriptResult.response;
      }
      if (scriptResult && scriptResult.handled !== false && scriptResult.response) {
        const response = scriptResult.response;
        this.conversationHistory.push({ role: 'user', content: cleanedText });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] Caller: ${cleanedText}`);
        await this.speakText(response);
        this.conversationHistory.push({ role: 'assistant', content: response });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${response}`);

        // Broadcast lead updates & persist partial progress incrementally to SQLite
        const qualifierKey = this.streamSid || `${this.callId ?? 'sim'}:${this.callerNumber}`;
        const qualifier = this.qualifier || activeQualifiers.get(qualifierKey) || new QualificationEngine(this.callId, this.callerNumber, 'nisha');
        this.qualifier = qualifier;
        activeQualifiers.set(qualifierKey, qualifier);

        qualifier.extractEntities(cleanedText);
        const engineData = this.scriptEngine.getData();
        qualifier.applyScriptData(engineData);

        const state = qualifier.getState();
        callEventsBroadcaster.broadcast({
          type: 'lead_update',
          streamSid: this.streamSid,
          callerNumber: this.callerNumber,
          timestamp: new Date().toISOString(),
          data: {
            config: state.config,
            budget: state.budget,
            intent: state.intent,
            location: state.preferredLocation,
            callerName: state.callerName,
            followUpTime: state.followUpTime,
            isQualified: state.isQualified,
            leadQuality: state.leadQuality,
          },
        });

        // Incremental SQLite persistence on every turn (protects against mid-call crashes)
        if (this.callId) {
          try {
            updateCall(
              this.callId,
              Math.round((Date.now() - this.startTime) / 1000),
              this.fullTranscriptLines.join('\n'),
              `In-progress qualification call (${this.scriptEngine.getData().propertyType || 'Real Estate'})`
            );
          } catch {}
        }

        // Throttled Google Sheets sync (max 1 write per 5s per streamSid)
        const nowMs = Date.now();
        if (nowMs - this.lastSheetsSyncAt >= 5000) {
          this.lastSheetsSyncAt = nowMs;
          qualifier.syncLeadRecord(undefined, this.fullTranscriptLines.join('\n')).catch((err: any) => {
            console.warn('[Session] Incremental Sheets sync warning (continuing on SQLite):', err?.message || err);
          });
        }

        if (scriptResult.shouldClose) {
          const waitMs = Math.max(1200, this.agentSpeakingUntil - Date.now() + 400);
          setTimeout(async () => {
            await this.closeSession('Qualification Script Completed', 'Agent', '4000');
          }, waitMs);
        } else {
          this.armDeadAirTimer();
        }

        return response;
      }

      // 4. Off-script or unhandled utterance -> Try adaptive LLM slot-extraction + reply first, then fallback to streaming LLM
      const currentQuestion = this.scriptEngine.getRepeatPromptForCurrentStep();
      console.log(`[Session] Routing off-script query to Adaptive LLM: "${cleanedText}" (Current question: "${currentQuestion}")`);

      this.conversationHistory.push({ role: 'user', content: cleanedText });
      this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] Caller: ${cleanedText}`);

      const adaptive = await llmPipeline.extractAdaptiveUnderstanding(cleanedText, this.scriptEngine.getData(), currentQuestion);
      if (adaptive) {
        const applied = this.scriptEngine.applyLlmSlots(adaptive.slots);
        if (applied.updatedFields.length > 0) {
          console.log(`[AdaptiveLLM] Captured slots: ${applied.updatedFields.join(', ')} -> nextStep=${applied.nextStep}`);
          if (this.qualifier) {
            this.qualifier.applyScriptData(this.scriptEngine.getData());
            const nowMs = Date.now();
            if (nowMs - this.lastSheetsSyncAt >= 5000) {
              this.lastSheetsSyncAt = nowMs;
              this.qualifier.syncLeadRecord(undefined, this.fullTranscriptLines.join('\n')).catch(() => {});
            }
          }
        }
        const nextQ = this.scriptEngine.getRepeatPromptForCurrentStep();
        const ack = adaptive.reply ? adaptive.reply.trim() : '';
        const finalResp = applied.nextStep === ScriptStep.COMPLETED
          ? (ack || 'Thank you so much for your time! Have a wonderful day. Goodbye!')
          : (ack ? `${ack} ${nextQ}` : nextQ);

        await this.speakText(finalResp);
        this.conversationHistory.push({ role: 'assistant', content: finalResp });
        this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${finalResp}`);
        if (applied.nextStep === ScriptStep.COMPLETED) {
          const waitMs = Math.max(1200, this.agentSpeakingUntil - Date.now() + 400);
          setTimeout(async () => {
            await this.closeSession('Qualification Script Completed', 'Agent', '4000');
          }, waitMs);
        }
        return finalResp;
      }

      // Create AbortController for interruption support
      this.activeAbortController = new AbortController();
      const abortSignal = this.activeAbortController.signal;

      let sentenceBuffer = '';
      let fullResponse = '';

      const capturedSummary = Object.entries(this.scriptEngine.getData())
        .filter(([k, v]) => k !== 'clientName' && k !== 'isLooking' && v !== null && v !== '')
        .map(([k, v]) => `${k}=${v}`)
        .join(', ');
      const offScriptGuidance: ChatMessage = {
        role: 'system',
        content: `[DIRECTIVE: The caller asked an off-script question or made a comment: "${cleanedText}". Already captured: [${capturedSummary || 'none'}]. Answer politely in ONE short sentence (under 15 words) as Nisha Prasad. Do NOT re-ask any already captured field, and immediately re-ask ONLY: "${currentQuestion}". Do NOT monologue or invent project details.]`,
      };
      const messagesWithGuidance = [...this.conversationHistory, offScriptGuidance];

      try {
        const tokenStream = llmPipeline.streamResponse(
          messagesWithGuidance,
          this.callId,
          this.callerNumber,
          this.agentName,
          abortSignal,
          this.currentLanguage
        );

        for await (const token of tokenStream) {
          if (abortSignal.aborted) break;

          const tokenToAdd = (fullResponse && !fullResponse.endsWith(' ') && !/^[\s,.:;?!]/.test(token))
            ? ` ${token}`
            : token;
          sentenceBuffer += tokenToAdd;
          fullResponse += tokenToAdd;
        }

        const isTransfer = fullResponse.includes('[TRANSFER_TO_HUMAN]');
        let cleanResponse = fullResponse.replace(/\[TRANSFER_TO_HUMAN\]/gi, '').trim();

        if (cleanResponse && !abortSignal.aborted) {
          const lowerResp = cleanResponse.toLowerCase();
          const lowerQ = currentQuestion.toLowerCase().slice(0, 20);
          if (!lowerResp.includes(lowerQ) && !isTransfer) {
            cleanResponse = `${cleanResponse} ${currentQuestion}`;
          }
          await this.speakText(cleanResponse);
          this.conversationHistory.push({ role: 'assistant', content: cleanResponse });
          this.fullTranscriptLines.push(`[${this.getElapsedSecStr()}] ${this.agentName}: ${cleanResponse}`);
        }

        if (isTransfer) {
          if (this.transferTriggered) {
            console.log('[Session] Transfer already triggered for this call, ignoring duplicate.');
            return cleanResponse;
          }
          this.transferTriggered = true;
          console.log(`[Session] LLM response triggered [TRANSFER_TO_HUMAN]. Initiating carrier transfer to Dylan...`);
          const waitMs = Math.max(1200, this.agentSpeakingUntil - Date.now() + 300);
          setTimeout(async () => {
            await transferCallToHuman({
              callUuid: this.callUuid || this.callSid,
              streamSid: this.streamSid,
              callerNumber: this.callerNumber,
              reason: cleanedText,
            });
            await this.closeSession('Transferred to Human Property Advisor', 'Agent', 'TRANSFER');
          }, waitMs);
          return cleanResponse;
        }

        // Broadcast dynamic lead updates extracted so far from QualificationEngine
        const qualifierKey = this.streamSid || `${this.callId ?? 'sim'}:${this.callerNumber}`;
        const qualifier = activeQualifiers.get(qualifierKey);
        if (qualifier) {
          const state = qualifier.getState();
          callEventsBroadcaster.broadcast({
            type: 'lead_update',
            streamSid: this.streamSid,
            callerNumber: this.callerNumber,
            timestamp: new Date().toISOString(),
            data: {
              config: state.config,
              budget: state.budget,
              intent: state.intent,
              location: state.preferredLocation,
              callerName: state.callerName,
              isQualified: state.isQualified,
              leadQuality: state.leadQuality,
            },
          });
        }

        if (!abortSignal.aborted && fullResponse.trim()) {
          this.armDeadAirTimer();
        }

        return fullResponse.trim();
      } catch (err: any) {
        if (!abortSignal.aborted) {
          console.error('[Session] Error during dialogue turn:', err);
        }
        return '';
      }
    } finally {
      this.activeAbortController = null;
      this.isProcessingUtterance = false;
      if (this.pendingUtterance && !this.isClosed) {
        const queuedText = this.pendingUtterance;
        this.pendingUtterance = null;
        console.log(`[Session] Dequeuing and processing pending utterance: "${queuedText.slice(0, 40)}"`);
        setImmediate(() => {
          this.processCallerUtterance(queuedText).catch((err) => {
            console.error('[Session] Error processing queued utterance:', err);
          });
        });
      }
    }
  }

  /**
   * Arms a dead-air re-engagement timer to prevent awkward silence or abandoned calls.
   * Prompts the caller if they remain silent for >5 seconds after agent finishes speaking.
   */
  private armDeadAirTimer(): void {
    this.clearDeadAirTimer();
    if (this.isClosed) return;

    // Browser simulated calls must never be prematurely terminated by carrier dead-air timer
    if (this.streamSid.startsWith('sim_')) {
      return;
    }

    // Calculate when the agent will actually finish speaking on the PBX
    const timeUntilAgentDone = Math.max(0, this.agentSpeakingUntil - Date.now());
    const silenceTimeoutMs = timeUntilAgentDone + 10000; // 10.0 seconds per dead-air check (20s max total carrier dead air)

    this.deadAirTimer = setTimeout(async () => {
      if (
        this.isClosed ||
        this.isAgentSpeaking ||
        this.isProcessingUtterance ||
        this.isProcessingSTT ||
        this.inboundMulawChunks.length > 0 ||
        this.speechFramesCount > 0
      ) {
        if (!this.isClosed && !this.isAgentSpeaking && !this.isProcessingUtterance) {
          this.armDeadAirTimer();
        }
        return;
      }

      this.deadAirPromptCount++;
      console.log(`[DeadAir Timer] Silence detected. Triggering prompt #${this.deadAirPromptCount}...`);

      if (this.deadAirPromptCount === 1) {
        const prompt = `Hello, are you still with me?`;

        this.conversationHistory.push({ role: 'assistant', content: prompt });
        this.fullTranscriptLines.push(`${this.agentName}: ${prompt}`);
        await this.speakText(prompt);
        this.armDeadAirTimer();
      } else if (this.deadAirPromptCount >= 2) {
        const farewell = `I seem to be having trouble hearing you. Thank you for your time. Have a wonderful day ahead! Goodbye.`;

        this.conversationHistory.push({ role: 'assistant', content: farewell });
        this.fullTranscriptLines.push(`${this.agentName}: ${farewell}`);
        await this.speakText(farewell);

        const waitMs = Math.max(1200, this.agentSpeakingUntil - Date.now() + 500);
        this.deadAirCloseTimer = setTimeout(async () => {
          if (this.isProcessingUtterance || this.isAgentSpeaking || this.speechFramesCount > 0) {
            console.log('[DeadAir Timer] Caller resumed speech before disconnect. Aborting termination.');
            return;
          }
          await this.closeSession('Dead Air (Caller silent for >20s)', 'Timeout', 'TIMEOUT');
        }, waitMs);
      }
    }, silenceTimeoutMs);
  }

  /**
   * Cancels any pending dead-air re-engagement timer or farewell termination timer.
   */
  private clearDeadAirTimer(): void {
    if (this.deadAirTimer) {
      clearTimeout(this.deadAirTimer);
      this.deadAirTimer = null;
    }
    if (this.deadAirCloseTimer) {
      clearTimeout(this.deadAirCloseTimer);
      this.deadAirCloseTimer = null;
    }
  }

  /**
   * Concludes the call, generates post-call summary, updates SQLite audit record,
   * inserts finalized lead via qualifier, and cleanly closes all sockets.
   */
  public async closeSession(
    reason: string = 'Normal Hangup',
    source: string = 'Caller',
    causeCode: string = '4000'
  ): Promise<void> {
    if (this.isClosed) return;
    this.isClosed = true;

    this.hangupSource = source;
    this.hangupCause = reason;
    this.hangupCauseCode = causeCode;

    const durationSeconds = Math.round((Date.now() - this.startTime) / 1000);
    this.fullTranscriptLines.push(
      `[${this.getElapsedSecStr()}] 🏁 Call Concluded • Duration: ${durationSeconds}s • Dropped by: ${this.hangupSource} (${this.hangupCause})`
    );
    const fullTranscript = this.fullTranscriptLines.join('\n');

    console.log(
      `[Session] Call finished. Duration: ${durationSeconds}s. Dropped by: ${this.hangupSource} (${this.hangupCause}). Finalizing audit record...`
    );

    this.handleBargeIn(false);
    this.clearDeadAirTimer();
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    this.inboundMulawChunks = [];

    const qualifierKey = this.streamSid || `${this.callId ?? 'sim'}:${this.callerNumber}`;
    let recordingUrl = '';
    let finalSummary = 'Call ended.';

    try {
      if (this.deepgramWs && this.deepgramWs.readyState === WebSocket.OPEN) {
        try {
          this.deepgramWs.send(JSON.stringify({ type: 'CloseStream' }));
          this.deepgramWs.close();
        } catch {}
      }

      // Finalize audio recording
      if (this.recorder && this.callId) {
        try {
          const recording = await this.recorder.finalize();
          recordingUrl = recording.url;
          updateLeadRecording(this.callId, recordingUrl);
          console.log(`[Session] Call #${this.callId} audio recording finalized -> ${recordingUrl}`);
        } catch (err: any) {
          console.warn('[Session] Finalizing recording notice:', err.message);
        }
      }

      // Generate call summary and update SQLite
      if (this.callId) {
        try {
          finalSummary = await llmPipeline.generateSummary(fullTranscript);
          updateCall(
            this.callId,
            durationSeconds,
            fullTranscript,
            finalSummary,
            recordingUrl,
            this.hangupSource,
            this.hangupCause,
            this.hangupCauseCode
          );
          console.log(`[Database] Call record #${this.callId} updated with summary: "${finalSummary}"`);
          await llmPipeline.extractAndStoreLearnings(this.callId, fullTranscript);
          setImmediate(() => {
            runPostCallAutoAudit(this.callId, fullTranscript, recordingUrl).catch((err) => {
              console.warn('[AutoAudit] Async audit warning:', err?.message || err);
            });
          });
        } catch (err) {
          console.error('[Session] Error finalizing call audit record:', err);
        }
      }

      // Sync lead with recording and full turn-by-turn transcript to Google Sheets / SQLite
      const qualifier = this.qualifier || activeQualifiers.get(qualifierKey);
      if (qualifier) {
        try {
          qualifier.applyScriptData(this.scriptEngine.getData());
          await qualifier.syncLeadRecord(recordingUrl, fullTranscript);
          console.log(`[Session] Lead record synchronized with Google Sheets / DB for callId #${this.callId ?? 'N/A'}`);
        } catch (e: any) {
          console.warn('[Session] Post-call lead sync notice:', e.message);
        }
      }
    } finally {
      this.transferTriggered = false;
      activeQualifiers.delete(qualifierKey);
    }

    callEventsBroadcaster.broadcast({
      type: 'call_ended',
      streamSid: this.streamSid,
      callerNumber: this.callerNumber,
      timestamp: new Date().toISOString(),
      data: {
        durationSeconds,
        summary: finalSummary,
        recordingUrl,
        callId: this.callId,
        agentName: this.agentName,
        hangupSource: this.hangupSource,
        hangupCause: this.hangupCause,
        hangupCauseCode: this.hangupCauseCode,
        droppedBy: this.hangupSource,
        elapsedSeconds: durationSeconds,
        elapsedSecStr: `+${durationSeconds}s`,
      },
    });

    // Terminate live Plivo telephony carrier call leg if active (never hang up during a carrier transfer)
    if (this.callUuid && !this.callUuid.startsWith('sim_') && !this.callUuid.startsWith('test_')) {
      if (plivoClient && this.hangupCauseCode !== 'TRANSFER') {
        plivoClient.calls.hangup(this.callUuid).catch((err: any) => {
          console.warn('[Session] Plivo carrier hangup notice:', err.message);
        });
      }
    }

    // Close the telephony WebSocket connection to free the audio socket
    if (this.telephonyWs && this.telephonyWs.readyState === WebSocket.OPEN) {
      try {
        this.telephonyWs.close();
      } catch {}
    }
  }

  public getCallId(): number | null {
    return this.callId;
  }

  public getStreamSid(): string {
    return this.streamSid;
  }

  public getTranscript(): string {
    return this.fullTranscriptLines.join('\n');
  }

  public setCallerNumber(callerNumber: string): void {
    this.callerNumber = callerNumber;
  }

  public setClientName(name: string): void {
    if (name && name.trim()) {
      this.initialName = name.trim();
      this.scriptEngine.setClientName(name.trim());
    }
  }

  public getCallerNumber(): string {
    return this.callerNumber;
  }

  public setConversationHistory(history: ChatMessage[], replayIntoScript: boolean = false): void {
    const systemPrompt = llmPipeline.getPromptWithLearnings(this.callerNumber, this.agentName);
    const cleaned = history.filter((m) => m.role !== 'system');
    this.conversationHistory = [
      { role: 'system', content: systemPrompt },
      ...cleaned,
    ];

    // Crash recovery: if ScriptEngine was freshly initialized (Step 0), replay prior user turns
    // so a resurrected simulator session resumes at the exact step instead of restarting from Q1!
    if (replayIntoScript && this.scriptEngine.getStep() === ScriptStep.GREETING && cleaned.some((m) => m.role === 'user')) {
      for (const msg of cleaned) {
        if (msg.role === 'user' && msg.content) {
          this.scriptEngine.getNextScriptLine(repairTelephonyTranscript(msg.content));
        }
      }
    }
  }

  public getConversationHistory(): ChatMessage[] {
    return this.conversationHistory;
  }

  public setTranscriptLines(lines: string[]): void {
    this.fullTranscriptLines = lines;
  }

  public setAgentName(name: string): void {
    this.agentName = name;
  }

  public getAgentName(): string {
    return this.agentName;
  }

  public setAgentVoice(voice: string): void {
    this.agentVoice = voice;
  }

  public getAgentVoice(): string {
    return this.agentVoice;
  }

  public markGreetingPlayed(): void {
    if (this.scriptEngine.getStep() === ScriptStep.GREETING) {
      this.scriptEngine.setStep(ScriptStep.CONFIRM_INTEREST);
    }
  }

  public getInitialGreeting(): string {
    const clientName = this.scriptEngine.getClientName();
    return getScriptGreeting(clientName || 'Eric Dsouza');
  }

  public async playInitialGreeting(greetingText?: string): Promise<void> {
    if (this.greetingStarted || this.isClosed) return;
    this.greetingStarted = true;
    if (this.greetingTimer) {
      clearTimeout(this.greetingTimer);
      this.greetingTimer = null;
    }
    const greeting = greetingText || this.getInitialGreeting();
    if (this.scriptEngine.getStep() === ScriptStep.GREETING) {
      this.scriptEngine.setStep(ScriptStep.CONFIRM_INTEREST);
    }
    this.greetingStartedAt = Date.now();
    console.log(`[Session] Playing initial greeting (${Date.now() - this.startEventTime}ms after start): "${greeting}"`);
    await this.speakText(greeting);
    this.armDeadAirTimer();
  }
}
