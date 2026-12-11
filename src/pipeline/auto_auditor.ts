import fs from 'fs';
import path from 'path';
import { containsProfanity } from './script_engine.js';
import { insertAutoAudit } from '../tools/db.js';

export type MistakeType =
  | 'CORRECTION_IGNORED'
  | 'PARROT_PROFANITY'
  | 'RANGE_DROPPED'
  | 'NAME_ADVERB'
  | 'GENERIC_FALLBACK'
  | 'REPEAT_LOOP'
  | 'STT_NOT_NORMALIZED'
  | 'LOCATION_MISSED'
  | 'DUPLICATE_TTS'
  | 'ANGER_IGNORED';

export interface AuditMistake {
  callId: number | string;
  timestamp: string;
  userLine: string;
  nishaLine: string;
  mistakeType: MistakeType;
  severity: 'HIGH' | 'MEDIUM';
  suggestedFix: string;
}

export interface ParsedTurn {
  role: 'agent' | 'user';
  text: string;
  elapsedSec: number | null;
}

const HIGH_SEVERITY: Set<MistakeType> = new Set([
  'PARROT_PROFANITY',
  'NAME_ADVERB',
  'CORRECTION_IGNORED',
]);

/**
 * Parses a full_transcript string into ordered agent/user turns with optional elapsed seconds.
 */
export function parseTranscript(fullTranscript: string): ParsedTurn[] {
  const lines = (fullTranscript || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const turns: ParsedTurn[] = [];

  for (const line of lines) {
    if (line.startsWith('🏁') || line.startsWith('⚡') || line.startsWith('📞')) continue;

    let elapsedSec: number | null = null;
    const tsMatch = line.match(/^\[\+(\d+(?:\.\d+)?)s\]\s*(.*)$/);
    const body = tsMatch ? tsMatch[2] : line;
    if (tsMatch) {
      elapsedSec = parseFloat(tsMatch[1]);
    }

    const agentMatch = body.match(/^(?:Nisha Prasad|Nisha|Agent|P)\s*:\s*(.+)$/i);
    if (agentMatch) {
      turns.push({ role: 'agent', text: agentMatch[1].trim(), elapsedSec });
      continue;
    }

    const userMatch = body.match(/^(?:Caller|Customer|User|You|C)\s*:\s*(.+)$/i);
    if (userMatch) {
      turns.push({ role: 'user', text: userMatch[1].trim(), elapsedSec });
      continue;
    }
  }

  return turns;
}

function wordOverlapRatio(userText: string, agentText: string): number {
  const uWords = userText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (uWords.length < 5) return 0;
  const aLower = agentText.toLowerCase();
  const matched = uWords.filter((w) => aLower.includes(w));
  return matched.length / uWords.length;
}

function extractQuestionCore(agentText: string): string | null {
  const qMatch = agentText.match(/([^.!?]*\?)/g);
  if (!qMatch || qMatch.length === 0) return null;
  return qMatch[qMatch.length - 1].toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
}

/**
 * Audits a call transcript against all 10 production mistake patterns.
 */
export function auditTranscript(callId: number | string, fullTranscript: string): AuditMistake[] {
  const turns = parseTranscript(fullTranscript);
  const mistakes: AuditMistake[] = [];
  const nowIso = new Date().toISOString();

  const pushMistake = (
    mistakeType: MistakeType,
    userLine: string,
    nishaLine: string,
    suggestedFix: string
  ) => {
    mistakes.push({
      callId,
      timestamp: nowIso,
      userLine,
      nishaLine,
      mistakeType,
      severity: HIGH_SEVERITY.has(mistakeType) ? 'HIGH' : 'MEDIUM',
      suggestedFix,
    });
  };

  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i];

    // Check agent-only patterns
    if (turn.role === 'agent') {
      const nishaLine = turn.text;
      const prevUserTurn = i > 0 && turns[i - 1].role === 'user' ? turns[i - 1] : null;
      const userLine = prevUserTurn ? prevUserTurn.text : '';

      // 4. NAME_ADVERB
      if (
        /\b(?:speaking with|you,)\s+(?:actually|directly|basically|honestly|frankly|clearly|literally|really|[a-z]+ly)\b/i.test(
          nishaLine
        )
      ) {
        pushMistake(
          'NAME_ADVERB',
          userLine,
          nishaLine,
          'Reject -ly adverbs and fillers in isValidName() and never use customer name in greeting.'
        );
      }

      // 5. GENERIC_FALLBACK
      if (
        /\b(got it,?\s*noted|open to either|open on the purpose|flexible on status|noted on the timeline)\b/i.test(
          nishaLine
        )
      ) {
        pushMistake(
          'GENERIC_FALLBACK',
          userLine,
          nishaLine,
          'Replace generic template with specific slot echo or clarifying question.'
        );
      }

      // 7. STT_NOT_NORMALIZED
      if (/\b(six year|1\.2\s*cm|white field|tani chandra|tani sandra|north banglore)\b/i.test(nishaLine)) {
        pushMistake(
          'STT_NOT_NORMALIZED',
          userLine,
          nishaLine,
          'Normalize STT mishearing (cm->Crore, six year->6 Crore, tani sandra/chandra->Thanisandra) before response.'
        );
      }

      // 9. DUPLICATE_TTS (2+ identical greeting/agent lines within 500ms)
      if (i > 0 && turns[i - 1].role === 'agent') {
        const prevAgent = turns[i - 1];
        const sameText = prevAgent.text.toLowerCase().trim() === nishaLine.toLowerCase().trim();
        const closeInTime =
          turn.elapsedSec !== null &&
          prevAgent.elapsedSec !== null &&
          Math.abs(turn.elapsedSec - prevAgent.elapsedSec) <= 0.5;
        if (sameText && (closeInTime || /property advisor|good (morning|afternoon|evening)/i.test(nishaLine))) {
          pushMistake(
            'DUPLICATE_TTS',
            userLine,
            nishaLine,
            'Deduplicate greeting/TTS dispatch within 500ms in VoiceSession.'
          );
        }
      }

      // 6. REPEAT_LOOP: Nisha asks same question 2x in a row after user said "I don't know / not sure"
      if (
        i >= 2 &&
        turns[i - 1].role === 'user' &&
        turns[i - 2].role === 'agent' &&
        /\b(i don't know|dont know|don't know|not sure|no idea)\b/i.test(turns[i - 1].text)
      ) {
        const q1 = extractQuestionCore(turns[i - 2].text);
        const q2 = extractQuestionCore(nishaLine);
        if (q1 && q2 && q1 === q2) {
          pushMistake(
            'REPEAT_LOOP',
            turns[i - 1].text,
            nishaLine,
            'Offer clarifying 2-option prompt or mark Undecided and advance instead of repeating exact same question.'
          );
        }
      }
      continue;
    }

    // Check user -> next agent pair patterns
    const userLine = turn.text;
    const nextAgent = i + 1 < turns.length && turns[i + 1].role === 'agent' ? turns[i + 1] : null;
    if (!nextAgent) continue;
    const nishaLine = nextAgent.text;

    // 1. CORRECTION_IGNORED
    const isCorrection =
      /\b(no,?\s*i said|no,?\s*i shared|no,?\s*i told|i already told you|no i said|no i shared|no i told)\b/i.test(
        userLine
      );
    if (isCorrection && !/\bsorry\b/i.test(nishaLine)) {
      pushMistake(
        'CORRECTION_IGNORED',
        userLine,
        nishaLine,
        'Trigger A3 CORRECTION intent before slot-filling, apologize with "Sorry", overwrite slot, and stay on current step.'
      );
    }

    // 2. PARROT_PROFANITY
    const overlap = wordOverlapRatio(userLine, nishaLine);
    const leakedProfanity = containsProfanity(userLine) && containsProfanity(nishaLine);
    if (overlap > 0.7 || leakedProfanity) {
      pushMistake(
        'PARROT_PROFANITY',
        userLine,
        nishaLine,
        'Ban verbatim user-text interpolation and strip profanity before slot extraction and TTS.'
      );
    }

    // 3. RANGE_DROPPED
    const rangeMatch = userLine.match(/\b(\d+(?:\.\d+)?)\s*(?:to|-|–)\s*(\d+(?:\.\d+)?)\b/i);
    if (rangeMatch) {
      const firstNum = rangeMatch[1];
      const secondNum = rangeMatch[2];
      const hasFirst = new RegExp(`\\b${firstNum.replace('.', '\\.')}\\b`).test(nishaLine);
      const hasSecond = new RegExp(`\\b${secondNum.replace('.', '\\.')}\\b`).test(nishaLine);
      if (hasFirst && !hasSecond) {
        pushMistake(
          'RANGE_DROPPED',
          userLine,
          nishaLine,
          `Preserve full range "${firstNum}-${secondNum}" instead of keeping only "${firstNum}".`
        );
      }
    }

    // 8. LOCATION_MISSED
    const hasSpecificLoc =
      /\b(thanisandra|tanisandra|thani sandra|tani sandra|tani chandra|thani chandra|whitefield|white field|hennur|hebbal|yelahanka|koramangala|indiranagar|sarjapur|electronic city|jakkur|north bangalore|east bangalore|south bangalore)\b/i.test(
        userLine
      );
    if (hasSpecificLoc && /\banywhere(?:\s+in\s+bangalore)?\b/i.test(nishaLine)) {
      pushMistake(
        'LOCATION_MISSED',
        userLine,
        nishaLine,
        'Map location STT variants accurately and prevent "anywhere near X" from matching "Anywhere in Bangalore".'
      );
    }

    // 10. ANGER_IGNORED
    const hasAnger =
      /\b(fuck|fucking|mad|stupid|idiot|dumb|are you mad|you are stupid|bakwas|bewakoof|chutiya)\b/i.test(userLine);
    if (hasAnger && !/\bsorry\b/i.test(nishaLine)) {
      pushMistake(
        'ANGER_IGNORED',
        userLine,
        nishaLine,
        'Detect anger/profanity before slot-filling and respond with apology without repeating insults.'
      );
    }
  }

  return mistakes;
}

const FAILURES_JSONL_PATH = path.resolve(process.cwd(), 'scripts/auto_failures.jsonl');
const QA_HARNESS_PATH = path.resolve(process.cwd(), 'scripts/qa_1000_v2.ts');
const LAST_FIX_PROMPT_PATH = path.resolve(process.cwd(), 'scripts/last_fix_prompt.txt');

export function appendFailuresAndFixPrompt(mistakes: AuditMistake[]): void {
  if (!mistakes.length) return;

  try {
    fs.mkdirSync(path.dirname(FAILURES_JSONL_PATH), { recursive: true });
    let existingJsonl = '';
    if (fs.existsSync(FAILURES_JSONL_PATH)) {
      existingJsonl = fs.readFileSync(FAILURES_JSONL_PATH, 'utf8');
    }

    const newJsonlLines: string[] = [];
    for (const m of mistakes) {
      const record = {
        input: m.userLine,
        currentQ: 'AUTO_DETECTED',
        expected: m.suggestedFix,
        mistakeType: m.mistakeType,
        callId: String(m.callId),
      };
      const line = JSON.stringify(record);
      const dedupKey = `"input":${JSON.stringify(m.userLine)},"currentQ":"AUTO_DETECTED","expected":${JSON.stringify(m.suggestedFix)},"mistakeType":${JSON.stringify(m.mistakeType)}`;
      if (!existingJsonl.includes(dedupKey)) {
        newJsonlLines.push(line);
        existingJsonl += line + '\n';
      }
    }

    if (newJsonlLines.length > 0) {
      fs.appendFileSync(FAILURES_JSONL_PATH, newJsonlLines.join('\n') + '\n', 'utf8');
    }

    // Generate fix prompt file (never auto-edit script_engine.ts)
    const uniqueFixes = mistakes.map(
      (m, idx) =>
        `${idx + 1}. [${m.mistakeType}] User: "${m.userLine}" -> Nisha: "${m.nishaLine}" | Fix: ${m.suggestedFix}`
    );
    const fixPrompt =
      `Fix these ${mistakes.length} mistakes from live calls:\n` +
      uniqueFixes.join('\n') +
      `\n\nCreate test cases for each. Fix code until all PASS.\n`;
    fs.writeFileSync(LAST_FIX_PROMPT_PATH, fixPrompt, 'utf8');

    // Append regression stub to qa_1000_v2.ts if anchor exists and input is not yet present
    if (fs.existsSync(QA_HARNESS_PATH)) {
      const qaSrc = fs.readFileSync(QA_HARNESS_PATH, 'utf8');
      const anchor = '// === AUTO-GENERATED FAILURES ===';
      if (qaSrc.includes(anchor)) {
        const snippets: string[] = [];
        for (const m of mistakes) {
          if (!m.userLine) continue;
          const escaped = JSON.stringify(m.userLine);
          if (!qaSrc.includes(escaped)) {
            snippets.push(
              `// Auto-captured from Call #${m.callId} (${m.mistakeType}): ${escaped}`
            );
          }
        }
        if (snippets.length > 0) {
          const updated = qaSrc.replace(anchor, `${anchor}\n${snippets.join('\n')}`);
          fs.writeFileSync(QA_HARNESS_PATH, updated, 'utf8');
        }
      }
    }
  } catch (err: any) {
    console.warn('[AutoAuditor] Failed to write failure artifacts:', err?.message || err);
  }
}

/**
 * Runs post-call auto-audit asynchronously after closeSession().
 */
export async function runPostCallAutoAudit(
  callId: number | null,
  fullTranscript: string,
  recordingUrl: string
): Promise<AuditMistake[]> {
  const effectiveCallId = callId ?? 0;
  const mistakes = auditTranscript(effectiveCallId, fullTranscript);

  for (const m of mistakes) {
    insertAutoAudit({
      callId: effectiveCallId,
      mistakeType: m.mistakeType,
      severity: m.severity,
      userLine: m.userLine,
      nishaLine: m.nishaLine,
      suggestedFix: m.suggestedFix,
      recordingUrl,
    });
  }

  if (mistakes.length > 0) {
    appendFailuresAndFixPrompt(mistakes);
  }

  console.log(
    `[AutoAudit] Call #${effectiveCallId} - Recording: ${recordingUrl || 'none'} - Mistakes: ${mistakes.length}`
  );
  return mistakes;
}
