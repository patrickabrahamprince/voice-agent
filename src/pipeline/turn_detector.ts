/**
 * Semantic End-of-Turn (EoT) & Voice Activity Detector
 * Inspired by LiveKit's TurnDetector and audio-linguistic completion models.
 *
 * Prevents premature cutoffs:
 * - When a user pauses to think ("I am looking for... uh..."), wait for them to finish.
 * - When a user says a filler sound ("Hmm", "Um", "Uh"), DO NOT interrupt them.
 * - When a user says an isolated word ("Need", "College"), wait for them to finish their sentence.
 * - When a user finishes a crisp sentence ("What is the price?"), respond with natural latency.
 */

export interface TurnDecision {
  isLikelyComplete: boolean;
  shouldIgnore: boolean; // True if filler or dangling fragment that should not be responded to
  recommendedSilenceMs: number;
  hesitationDetected: boolean;
  reason: string;
}

// Standalone filler/hesitation tokens that should NEVER trigger an agent response
export const PURE_FILLERS = new Set([
  'hmm',
  'hm',
  'mhm',
  'uh',
  'um',
  'umm',
  'uhh',
  'ah',
  'er',
  'erm',
  'like',
  'so',
  'oh',
  'wait',
  'actually',
  'basically',
]);

// Single-word answers that are legitimately complete on their own
export const STANDALONE_VALID_ANSWERS = new Set([
  'yes',
  'no',
  'yep',
  'nope',
  'sure',
  'hello',
  'hi',
  'hey',
  'yeah',
  'yup',
  'ok',
  'okay',
  'tell',
  'speak',
  'listen',
  'continue',
  'details',
  'info',
  'cost',
  'rate',
  '2bhk',
  '3bhk',
  '1bhk',
  '4bhk',
  '5bhk',
  'two',
  'three',
  'resale',
  'saturday',
  'sunday',
  'weekend',
  'bye',
  'goodbye',
  'confirmed',
  'correct',
  'exactly',
  'price',
  'pricing',
  'location',
  'jakkur',
  'whitefield',
  'hennur',
  'thanisandra',
  'hebbal',
  'yelahanka',
  'bellandur',
  'varthur',
  'marathahalli',
  'devanahalli',
  'sarjapur',
  'koramangala',
  'indiranagar',
  'banashankari',
  'ready',
  'oc',
  'priya',
  'transfer',
  'repeat',
  'pardon',
  'flexible',
  'negotiable',
  'dnd',
  'unsubscribe',
  // Real estate qualification standalone keywords
  'apartment',
  'apartments',
  'villa',
  'villas',
  'plot',
  'plots',
  'flat',
  'flats',
  'investment',
  'self',
  'four',
  'immediate',
  'immediately',
  'morning',
  'afternoon',
  'evening',
  // Common language switch triggers
  'hindi',
  'english',
  // Common Hindi & Hinglish conversational completions
  'hanji',
  'haanji',
  'haan',
  'ha',
  'nahi',
  'nahin',
  'na',
  'theek',
  'thik',
  'sahi',
  'bilkul',
  'shukriya',
  'dhanyawad',
  'namaste',
  'namaskar',
  'bataiye',
  'batao',
  'sunie',
]);

// Linguistic indicators that a speaker is still thinking / hesitating mid-sentence
export const HESITATION_SUFFIXES = [
  'uh',
  'uhh',
  'um',
  'umm',
  'er',
  'erm',
  'like',
  'and',
  'so',
  'but',
  'or',
  'because',
  'actually',
  'basically',
  'i mean',
  'you know',
  'mean',
  'that',
  'which',
  'where',
  'when',
  'if',
  'though',
  'although',
  'to',
  'for',
  'in',
  'at',
  'on',
  'with',
  'about',
  'the',
  'a',
  'an',
  'need',
  'want',
  'looking',
];

// Natural conversational completions indicating the speaker yielded their turn
const COMPLETION_PUNCTUATION = /[.?!]$/;

export class SemanticTurnDetector {
  private baseSilenceMs: number = 1000;
  private hesitationSilenceMs: number = 1400;
  private fastTurnSilenceMs: number = 750;

  /**
   * Checks if an utterance is purely a backchannel / hesitation sound.
   */
  public isFillerOnly(text: string): boolean {
    const cleaned = text.trim().toLowerCase().replace(/[^a-z]/g, '');
    return PURE_FILLERS.has(cleaned);
  }

  /**
   * Evaluates audio duration and partial speech text to determine if the speaker has
   * concluded their turn, is hesitating, or was cut off mid-thought.
   */
  public evaluateTurn(partialTranscript: string, audioDurationSec: number): TurnDecision {
    const raw = (partialTranscript || '').trim().toLowerCase();
    const cleanAlpha = raw.replace(/[^a-z0-9\s]/g, ' ').trim();
    const words = cleanAlpha.split(/\s+/).filter(Boolean);

    // 1. Audio too brief or empty (<0.25s or no words)
    if (audioDurationSec < 0.25 || words.length === 0) {
      return {
        isLikelyComplete: false,
        shouldIgnore: true,
        recommendedSilenceMs: this.hesitationSilenceMs,
        hesitationDetected: true,
        reason: 'Audio too brief or sub-word transcript',
      };
    }

    // 2. Pure filler sound ("Hmm", "Um", "Uh", "Like") -> IGNORE completely!
    if (words.length === 1 && PURE_FILLERS.has(words[0])) {
      return {
        isLikelyComplete: false,
        shouldIgnore: true,
        recommendedSilenceMs: this.hesitationSilenceMs,
        hesitationDetected: true,
        reason: `Pure hesitation filler ("${words[0]}") — waiting for caller's real thought`,
      };
    }

    // 3. Single isolated word:
    // Only genuine 1-word answers (yes, no, 2bhk, 3bhk, weekend, etc.) trigger turn completion.
    // Random single words ("need", "college", "photo", "inside", "okay", "yeah") from background noise
    // are ignored completely to prevent ghost replies.
    if (words.length === 1) {
      const singleWord = words[0];
      if (
        STANDALONE_VALID_ANSWERS.has(singleWord) ||
        singleWord.includes('bhk') ||
        /^\d+$/.test(singleWord)
      ) {
        return {
          isLikelyComplete: true,
          shouldIgnore: false,
          recommendedSilenceMs: this.fastTurnSilenceMs,
          hesitationDetected: false,
          reason: `Decisive 1-word answer ("${singleWord}")`,
        };
      }
      return {
        isLikelyComplete: false,
        shouldIgnore: false, // Stage and allow 550ms safety timer to process
        recommendedSilenceMs: this.hesitationSilenceMs,
        hesitationDetected: true,
        reason: `Single word fragment ("${singleWord}") — waiting for continuation or timer`,
      };
    }

    const lastWord = words[words.length - 1];

    // 4. Trailing hesitation or conjunction ("I want to... and...")
    if (HESITATION_SUFFIXES.includes(lastWord)) {
      return {
        isLikelyComplete: false,
        shouldIgnore: false,
        recommendedSilenceMs: this.hesitationSilenceMs,
        hesitationDetected: true,
        reason: `Trailing hesitation marker ("${lastWord}") — extending silence window to ${this.hesitationSilenceMs}ms`,
      };
    }

    // 5. Complete syntactic question ("What is the price?", "Is OC received?")
    const isQuestion =
      raw.endsWith('?') ||
      /^(what|how|where|when|which|who|can|could|will|would|is|are|do|does)\b/i.test(raw);

    if (isQuestion && words.length >= 3) {
      return {
        isLikelyComplete: true,
        shouldIgnore: false,
        recommendedSilenceMs: this.fastTurnSilenceMs,
        hesitationDetected: false,
        reason: 'Complete question query detected',
      };
    }

    // 6. Complete multi-word clause (>= 3 words)
    if (words.length >= 3) {
      return {
        isLikelyComplete: true,
        shouldIgnore: false,
        recommendedSilenceMs: this.baseSilenceMs,
        hesitationDetected: false,
        reason: 'Substantive multi-word utterance',
      };
    }

    // Default: 2 words (e.g. "2 BHK", "lake view")
    return {
      isLikelyComplete: true,
      shouldIgnore: false,
      recommendedSilenceMs: this.baseSilenceMs,
      hesitationDetected: false,
      reason: 'Standard conversational phrase',
    };
  }
}

export const semanticTurnDetector = new SemanticTurnDetector();
