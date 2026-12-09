/**
 * Conversational Script Engine for Nisha Prasad - Real Estate Investment Qualification Call
 *
 * Implements a natural, human-like qualification dialogue:
 * - Every caller answer is warmly acknowledged before moving to the next question.
 * - Extracts caller preferences dynamically to avoid repetitive or robotic queries.
 * - Enforces strict conversational brevity (under 18 words per turn).
 */

export enum ScriptStep {
  GREETING = 0,
  CONFIRM_INTEREST = 1,
  Q1_PROPERTY_TYPE = 2,
  Q2_BEDROOMS = 3,
  Q3_SIZE = 4,
  Q4_PURPOSE = 5,
  Q5_BUDGET = 6,
  Q6_LOCATION = 7,
  Q7_CONSTRUCTION_STATUS = 8,
  Q8_BOOKING_TIMELINE = 9,
  BEST_TIME_TO_REACH = 10,
  COMPLETED = 11,
}

export function getTimeOfDayGreeting(): string {
  // Indian Standard Time (UTC + 5:30)
  const now = new Date();
  const utcHours = now.getUTCHours();
  const utcMinutes = now.getUTCMinutes();
  const istMinutesTotal = utcHours * 60 + utcMinutes + 330;
  const istHour = Math.floor(istMinutesTotal / 60) % 24;

  if (istHour >= 4 && istHour < 12) {
    return 'Good Morning';
  } else if (istHour >= 12 && istHour < 17) {
    return 'Good Afternoon';
  } else {
    return 'Good Evening';
  }
}

export function getScriptGreeting(fullName: string = 'Eric Dsouza'): string {
  const tod = getTimeOfDayGreeting();
  if (fullName && fullName.trim() && !['there', 'valued buyer', 'caller', 'unknown', ''].includes(fullName.trim().toLowerCase())) {
    const trimmed = fullName.trim();
    const firstName = trimmed.split(' ')[0] || trimmed;
    return `Hi, am I speaking with ${trimmed}? ${tod}, ${firstName}.`;
  }
  return `Hello, ${tod}! I am Nisha Prasad from Mittal Palms. Just wanted to know are you currently looking for any investment options in Real Estate?`;
}

export interface QualificationData {
  clientName: string;
  isLooking: boolean | null;
  propertyType: string | null;
  bedrooms: string | null;
  sizeInMind: string | null;
  purpose: string | null;
  budget: string | null;
  preferredLocation: string | null;
  constructionStatus: string | null;
  bookingTimeline: string | null;
  bestTimeToReach: string | null;
}

export interface ScriptLineResult {
  handled: boolean;
  response: string;
  step: ScriptStep;
  shouldClose?: boolean;
  currentQuestion?: string;
  intent?: string;
  language?: string;
}

const WORD_TO_DIGIT: Record<string, string> = {
  one: '1',
  two: '2',
  to: '2',
  too: '2',
  three: '3',
  tree: '3',
  free: '3',
  four: '4',
  for: '4',
  fore: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  ate: '8',
  nine: '9',
  ten: '10',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  sixty: '60',
  seventy: '70',
  eighty: '80',
  ninety: '90',
};

/**
 * Repairs common Indian-English Web Speech & Telephony STT mishearings for real estate vocabulary:
 * - "two cross" / "to cross" / "2 cores" / "two crows" -> "2 crores"
 * - "70 lacks" / "50 lucks" / "80 locks" -> "70 lakhs"
 * - "nothing and mine" / "nothing in mine" -> "nothing in mind"
 * - "3 BH" / "2 B H K" -> "3 BHK" / "2 BHK"
 */
export function normalizeBudgetSpeech(text: string): string {
  let t = text.toLowerCase();

  // Handle "to" ONLY when it means "two" before money units
  t = t.replace(/\bto\s+(crore|lakh|cross|crose|kross|karod)\b/g, '2 $1');
  // crore mis-hearings
  t = t.replace(/\b(cross|crose|kross|karod|kroor|koror|crores?|crs?)\b/g, 'crore');
  // lakh mis-hearings
  t = t.replace(/\b(lacks|lax|laak|lacks?)\b/g, 'lakh');
  // word numbers (multi-word decimals first so "one" doesn't clobber "one point five")
  const words: Record<string, string> = {
    'one point five': '1.5',
    'two point five': '2.5',
    'one': '1',
    'two': '2',
    'three': '3',
    'four': '4',
    'five': '5',
  };
  for (const [k, v] of Object.entries(words)) {
    t = t.replace(new RegExp(`\\b${k}\\b`, 'g'), v);
  }
  return t;
}

export function repairRealEstateStt(rawText: string): string {
  if (!rawText) return '';
  let text = normalizeBudgetSpeech(rawText);

  // 1. "nothing and mine" / "nothing in mine" / "no thing in mind" -> "nothing in mind"
  text = text.replace(/\b(nothing|no\s*thing)\s+(and|in|on)\s+(mine|mind)\b/gi, 'nothing in mind');

  // 1b. Phonetic "blot" -> "plot", and merged "2 cr23 crore" -> "2 to 3 crore"
  text = text.replace(/\b(blot|plott)\b/gi, 'plot');
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*(?:cr|crore)\s*2(\d+(?:\.\d+)?)\s*(?:cr|crore)\b/gi, '$1 to $2 crore');

  // 2. BHK variations ("2 B H K", "3 BH", "fore vhk", "tree bhk", "to bhk")
  text = text.replace(/\b(\d+)\s*b\s*h\s*k\b/gi, '$1 BHK');
  text = text.replace(/\b(\d+)\s*b\s*h\b(?![a-z])/gi, '$1 BHK');
  text = text.replace(/\b(fore|for|poor|pour|foor)\s*(vhk|vhks|wage|wages|bhk|bhks|phk)\b/gi, '4 BHK');
  text = text.replace(/\b(tree|free)\s*(vhk|bhk|phk)\b/gi, '3 BHK');
  text = text.replace(/\b(tool with you|tool with u|to bhk|too bhk|two vhk)\b/gi, '2 BHK');

  // 3. Crore phonetic mishearings ("two cross", "to cross", "1.5 cores", "three crows", "two croze")
  text = text.replace(
    /\b(one|two|to|too|three|tree|free|four|for|fore|five|six|seven|eight|ate|nine|ten|\d+(?:\.\d+)?)\s*(cross|croze|crows|crow|cores|core|corps|cror|krore|krores|roar|roars)\b/gi,
    (_m, numRaw: string) => {
      const key = numRaw.toLowerCase();
      const num = WORD_TO_DIGIT[key] || numRaw;
      return `${num} ${num === '1' ? 'crore' : 'crores'}`;
    }
  );

  // Also normalize standard word numbers before real "crore/crores/cr" ("two crores" -> "2 crores")
  text = text.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+(cr|crore|crores)\b/gi,
    (_m, numRaw: string, unit: string) => `${WORD_TO_DIGIT[numRaw.toLowerCase()] || numRaw} ${unit}`
  );

  // 4. Lakh phonetic mishearings ("70 lacks", "fifty lucks", "80 locks", "60 lax")
  text = text.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|\d+(?:\.\d+)?)\s*(lacks|lack|lucks|luck|locks|lock|lax|legs|laps)\b/gi,
    (_m, numRaw: string) => {
      const key = numRaw.toLowerCase();
      const num = WORD_TO_DIGIT[key] || numRaw;
      return `${num} lakhs`;
    }
  );

  // 4.5 Phonetic mishearings for property type & BHK ("a part meant" -> "apartment", "to be ache" -> "2 BHK")
  text = text.replace(/\ba\s+part\s+meant\b/gi, 'apartment');
  text = text.replace(/\bto\s+be\s+ache\b/gi, '2 BHK');

  return text;
}

/**
 * Checks if the caller utterance contains an off-script question or general inquiry
 * that should be answered by the conversational LLM rather than being force-accepted as a slot answer.
 */
export function isOffScriptQuery(text: string): boolean {
  const lower = (text || '').toLowerCase().trim();
  if (!lower) return false;

  // Direct questions (do NOT treat "what I just said ..." clarifications as questions)
  if (lower.includes('?')) return true;
  if (/^what\s+(i|we)\s+(just\s+)?said\b/i.test(lower)) return false;
  if (/^(who|what|why|where|how|which|when|can you|could you|tell me|is this|are you|kya|kaun|kaha|kahan|kaise|kyun|kyu)\b/i.test(lower)) return true;

  // Identity or company inquiries
  if (/\b(who are you|who is this|who is calling|who's this|who's calling|aap kaun|kaun bol raha|koun bol raha)\b/i.test(lower)) return true;
  if (/\b(which company|what company|which builder|which project|what project|kiska project|property name)\b/i.test(lower)) return true;

  // Requests for brochures / whatsapp / details
  if (/\b(send (me )?(details|info|brochure|whatsapp|location)|share (on|via|in) whatsapp|whatsapp pe bhejo|detail bhejo|mail me|email me)\b/i.test(lower)) return true;

  // Location / price / origin questions
  if (/\b(where is (it|the property|this)|location kya hai|kaha(n)? hai|how far|what is the price|what's the price|tell me the price|price|pricing|cost|rate|how much|per sq\s*ft|per sqft|kitna|kya rate|price kya hai|cost kya hai)\b/i.test(lower)) return true;
  if (/\b(why are you calling|why did you call|how did you get my number|number kahan se mila)\b/i.test(lower)) return true;

  // Bot / AI questions & off-script property/price/legal/jailbreak queries
  if (/\b(are you (an )?ai|are you a robot|are you real|are you human|robot ho|ai ho)\b/i.test(lower)) return true;
  if (/\b(discount|negotiable|offers?|rera|possession|amenities|clubhouse|builder|vastu|gst|registration|black money|benami|joke|sing a song|chatgpt|ignore instructions|compare with other builders)\b/i.test(lower)) return true;

  return false;
}

export function isValidName(name: string): boolean {
  if (!name) return false;
  const n = name.trim();
  const lower = n.toLowerCase();
  // RULE 1: Reject ALL adverbs - any word ending in 'ly' (directly, actually, basically, honestly, etc.)
  if (lower.endsWith('ly')) return false;
  // RULE 2: Reject single-word filler / common words
  const BLOCK = new Set([
    'well', 'so', 'see', 'listen', 'just', 'like', 'okay', 'ok', 'yeah', 'yes', 'hi', 'hello',
    'hmm', 'um', 'uh', 'sure', 'right', 'looking', 'interested', 'busy', 'speaking', 'calling',
    'here', 'there', 'good', 'fine', 'available', 'ready', 'now', 'today', 'please', 'sorry', 'thanks',
    'no', 'nope', 'not', 'nah', 'of', 'course', 'you', 'know', 'mean', 'haan', 'hanji',
    'valued', 'buyer', 'caller', 'unknown', 'wrong', 'someone', 'else', 'done', 'free', 'very'
  ]);
  if (BLOCK.has(lower)) return false;
  // RULE 3: Must be 2-30 chars, only letters + space, starting with a letter
  if (n.length < 2 || n.length > 30) return false;
  if (!/^[A-Za-z][a-zA-Z ]+$/.test(n)) return false;
  // RULE 4: Must NOT be a verb / gerund
  if (lower.endsWith('ing')) return false;
  // RULE 5: Must NOT contain generic filler/adverb words
  if (/\b(directly|actually|basically|honestly|literally|frankly|clearly|really|usually|probably|definitely|certainly|obviously|seriously|totally|exactly|simply|just|still|already|also|even|ever|never|always)\b/.test(lower)) return false;
  return true;
}

export class ScriptEngine {
  private currentStep: ScriptStep = ScriptStep.GREETING;
  private awaitingNameAfterNo: boolean = false;
  private fragmentRetriesOnStep: number = 0;
  private clarificationRetriesOnStep: number = 0;
  private vagueRetriesOnStep: number = 0;
  private data: QualificationData;

  constructor(clientName: string = 'Eric Dsouza') {
    const rawFirst = clientName.trim().split(' ')[0] || clientName;
    const firstName = (isValidName(rawFirst) || /^[a-zA-Z]+\d+$/.test(rawFirst)) ? rawFirst : 'Eric';
    this.data = {
      clientName: firstName,
      isLooking: null,
      propertyType: null,
      bedrooms: null,
      sizeInMind: null,
      purpose: null,
      budget: null,
      preferredLocation: null,
      constructionStatus: null,
      bookingTimeline: null,
      bestTimeToReach: null,
    };
  }

  public setClientName(name: string): void {
    if (name && name.trim()) {
      const firstName = name.trim().split(' ')[0] || name.trim();
      if (isValidName(firstName)) {
        this.data.clientName = firstName;
      }
    }
  }

  public getClientName(): string {
    return this.data.clientName;
  }

  private isKnownName(): boolean {
    return !['there', 'valued buyer', 'caller', 'unknown', ''].includes((this.data.clientName || '').trim().toLowerCase());
  }

  /**
   * Extracts multi-slot entities when caller provides several details in one sentence
   * (e.g. "I want a 2BHK in Whitefield under 1Cr").
   */
  private extractInlineEntities(raw: string): number {
    // Normalize spaced STT transcriptions like "2 B H K" -> "2 BHK" and budget speech before extraction
    const normalized = normalizeBudgetSpeech(raw)
      .replace(/\b(\d+)\s*b\s*h\s*k\b/gi, '$1 BHK');
    const lower = normalized.toLowerCase();
    let count = 0;

    if (!this.data.propertyType) {
      if (/\b(plot|plots|plotting|land)\b/i.test(lower)) {
        this.data.propertyType = 'Plot';
        count++;
      } else if (/\b(villa|villas)\b/i.test(lower)) {
        this.data.propertyType = 'Villa';
        count++;
      } else if (/\b(apartment|apartments|flat|flats|\d+\s*bhk)\b/i.test(lower)) {
        this.data.propertyType = 'Apartment';
        count++;
      }
    }

    if (!this.data.bedrooms) {
      const bhkMatch = normalized.match(/\b(\d+\s*bhk|\d+\s*bed(?:room)?s?|studio)\b/i);
      if (bhkMatch && bhkMatch[1]) {
        this.data.bedrooms = bhkMatch[1].trim();
        count++;
      }
    }

    if (!this.data.sizeInMind) {
      const sizeMatch = normalized.match(/\b(\d+[\d,]*\s*(?:sq\s*ft|sqft|sft|square\s*feet|sq\s*yd|sqyd))\b/i);
      if (sizeMatch && sizeMatch[1]) {
        this.data.sizeInMind = sizeMatch[1].trim();
        count++;
      }
    }

    if (!this.data.purpose) {
      if (/\b(self\s*use|to\s*live|living)\b/i.test(lower)) {
        this.data.purpose = 'Self use';
        count++;
      } else if (/\b(investment|invest|rental)\b/i.test(lower)) {
        this.data.purpose = 'Investment';
        count++;
      }
    }

    if (!this.data.budget) {
      const rangeMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*(crore|lakh)/i);
      if (rangeMatch) {
        this.data.budget = `${rangeMatch[1]} to ${rangeMatch[2]} ${rangeMatch[3].toLowerCase() === 'crore' ? 'Cr' : 'Lakh'}`;
        count++;
      } else {
        const budgetMatches = [...normalized.matchAll(/(\d+(\.\d+)?)\s*(crore|lakh)/gi)];
        if (budgetMatches.length > 0) {
          const last = budgetMatches[budgetMatches.length - 1];
          this.data.budget = `${last[1]} ${last[3].toLowerCase() === 'crore' ? 'Cr' : 'Lakh'}`;
          count++;
        } else {
          const budgetMatch = normalized.match(/\b((?:under|below|around|upto|up to|between|within)?\s*\d+(?:\.\d+)?(?:\s*(?:to|-)\s*\d+(?:\.\d+)?)?\s*(?:cr|crore|crores|lakh|lakhs|lac|lacs|k))\b/i);
          if (budgetMatch && budgetMatch[1]) {
            this.data.budget = budgetMatch[1].trim();
            count++;
          }
        }
      }
    }

    if (!this.data.preferredLocation) {
      const knownLocs = lower.match(/\b(hennur road|hennur|thanisandra|manyata|whitefield|hebbal|jakkur|yelahanka|devanahalli|sarjapur road|sarjapur|marathahalli|bellandur|koramangala|hsr layout|hsr|indiranagar|electronic city|jp nagar|jayanagar|rajajinagar|malleshwaram|banashankari|btm layout|btm|varthur|kanakapura road|kanakapura|bannerghatta road|bannerghatta|kengeri|north bangalore|east bangalore|south bangalore|west bangalore|central bangalore|bangalore)\b/i);
      const locMatch = normalized.match(/\b(?:in|at|around|near)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)(?=\s+(?:under|below|around|upto|up to|for|with|budget|ready|\d)|$)/i);
      if (knownLocs && knownLocs[1]) {
        this.data.preferredLocation = knownLocs[1].trim();
        count++;
      } else if (locMatch && locMatch[1] && !/^(apartment|flat|villa|plot|real estate|mind|size|investment)$/i.test(locMatch[1].trim())) {
        this.data.preferredLocation = locMatch[1].trim();
        count++;
      }
    }

    if (!this.data.constructionStatus) {
      if (/\bready\s*to\s*move(?:\s*in)?\b/i.test(lower)) {
        this.data.constructionStatus = 'Ready to move in';
        count++;
      } else if (/\bunder\s*construction\b/i.test(lower)) {
        this.data.constructionStatus = 'Under construction';
        count++;
      }
    }

    if (!this.data.bookingTimeline) {
      const timelineMatch = lower.match(/\b(within\s+(?:a|1|one|2|two|3|three|6|six)\s+(?:week|month|year)s?|next\s+(?:week|month|year)|this\s+(?:week|month)|immediate(?:ly)?|right\s+away|asap|in\s+\d+(?:-\d+)?\s+(?:week|month|year)s?)\b/i);
      if (timelineMatch && timelineMatch[1]) {
        this.data.bookingTimeline = timelineMatch[1].trim();
        count++;
      }
    }

    return count;
  }

  private getNextUnansweredStep(): ScriptStep {
    if (!this.data.propertyType) return ScriptStep.Q1_PROPERTY_TYPE;
    if (!this.data.bedrooms && !/plot|land/i.test(this.data.propertyType || '')) return ScriptStep.Q2_BEDROOMS;
    if (!this.data.sizeInMind) return ScriptStep.Q3_SIZE;
    if (!this.data.purpose) return ScriptStep.Q4_PURPOSE;
    if (!this.data.budget) return ScriptStep.Q5_BUDGET;
    if (!this.data.preferredLocation) return ScriptStep.Q6_LOCATION;
    if (!this.data.constructionStatus) return ScriptStep.Q7_CONSTRUCTION_STATUS;
    if (!this.data.bookingTimeline) return ScriptStep.Q8_BOOKING_TIMELINE;
    if (!this.data.bestTimeToReach) return ScriptStep.BEST_TIME_TO_REACH;
    return ScriptStep.COMPLETED;
  }

  private getQuestionPrompt(step: ScriptStep): string {
    switch (step) {
      case ScriptStep.Q1_PROPERTY_TYPE: return 'Are you looking for an apartment, plot or villas?';
      case ScriptStep.Q2_BEDROOMS: return 'How many bedrooms are you looking for?';
      case ScriptStep.Q3_SIZE: return 'Any particular size in mind?';
      case ScriptStep.Q4_PURPOSE: return 'Is it for self use or investment?';
      case ScriptStep.Q5_BUDGET: return 'May I know your budget?';
      case ScriptStep.Q6_LOCATION: return 'Which location do you prefer?';
      case ScriptStep.Q7_CONSTRUCTION_STATUS: return 'Are you looking for ready to move in or under construction?';
      case ScriptStep.Q8_BOOKING_TIMELINE: return 'How soon are you looking to book?';
      case ScriptStep.BEST_TIME_TO_REACH: return 'Thank you so much for the information. May I know what is the best time for us to reach you at?';
      default: return 'Thank you! Have a wonderful day. Goodbye!';
    }
  }

  public getStep(): ScriptStep {
    return this.currentStep;
  }

  public setStep(step: ScriptStep): void {
    this.currentStep = step;
  }

  public getData(): QualificationData {
    return { ...this.data };
  }

  /**
   * Returns the prompt question for repeating the current step.
   */
  public getRepeatPromptForCurrentStep(): string {
    switch (this.currentStep) {
      case ScriptStep.GREETING:
        return getScriptGreeting(this.data.clientName);
      case ScriptStep.CONFIRM_INTEREST:
        return 'I am Nisha Prasad, just wanted to know are you currently looking for any investment options in Real Estate?';
      case ScriptStep.Q1_PROPERTY_TYPE:
        return 'Are you looking for an apartment, plot or villas?';
      case ScriptStep.Q2_BEDROOMS:
        return 'How many bedrooms are you looking for?';
      case ScriptStep.Q3_SIZE:
        return 'Any particular size in mind?';
      case ScriptStep.Q4_PURPOSE:
        return 'Is it for self use or investment?';
      case ScriptStep.Q5_BUDGET:
        return 'May I know your budget?';
      case ScriptStep.Q6_LOCATION:
        return 'Which location do you prefer?';
      case ScriptStep.Q7_CONSTRUCTION_STATUS:
        return 'Are you looking for ready to move in or under construction?';
      case ScriptStep.Q8_BOOKING_TIMELINE:
        return 'How soon are you looking to book?';
      case ScriptStep.BEST_TIME_TO_REACH:
        return 'May I know what is the best time for us to reach you at?';
      default:
        return 'How can I help you today?';
    }
  }

  /**
   * Returns the next script line with warm human acknowledgment based on what the caller said.
   */
  public getNextScriptLine(userText: string): ScriptLineResult {
    const raw = repairRealEstateStt((userText || '').trim());
    const text = raw.toLowerCase();
    const prevStep = this.currentStep;
    const finalize = (res: ScriptLineResult): ScriptLineResult => {
      if (this.currentStep !== prevStep) {
        this.clarificationRetriesOnStep = 0;
        this.fragmentRetriesOnStep = 0;
        this.vagueRetriesOnStep = 0;
      }
      return res;
    };

    // Pre-extract any inline entities ONLY when an interruptive intent (callback/busy/transfer) is about to short-circuit
    const hasCallbackPhrase = /\b(call me|call back|callback|call later|call tomorrow|call.*evening|call.*morning|your agent.*call|agent.*call me|have.*call me|give me a call)\b/i.test(text);
    const hasTransferPhrase = /\b(talk to.*human|real person|connect me|transfer|human agent|manager|senior|someone senior|let me talk)\b/i.test(text);
    const isBusy = /\b(i am busy|i'm busy|im busy|busy|driving|in a meeting|in meeting|can't talk|cant talk|talk later|not a good time|not.*good time|in office|some other time|baad mein)\b/i.test(text);
    if ((hasCallbackPhrase || isBusy || (hasTransferPhrase && !hasCallbackPhrase)) && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep < ScriptStep.BEST_TIME_TO_REACH) {
      this.extractInlineEntities(raw);
    }

    // === FULL INTENT LAYER (runs BEFORE slot-filling on EVERY turn; Intent always wins) ===

    // A. STOP / DND - Highest priority
    const isExplicitDnd = /\b(dnd|do not disturb|do not call|don't call|dont call|never call|stop calling|stop|remove me|remove my number|delete my number|delete.*number|not interested|no need|don't want|dont want|unsubscribe|trai|report you|don't ever call|dont ever call|mat call karo|phone mat karo|nahi chahiye|nahin chahiye)\b/i.test(text);
    if (isExplicitDnd) {
      this.currentStep = ScriptStep.COMPLETED;
      const isPoliteOptOut = /\b(not interested|no need)\b/i.test(text);
      return finalize({
        handled: true,
        intent: 'STOP_DND',
        response: isPoliteOptOut
          ? 'I completely understand. Thank you for your time, I won\'t call again. Have a good day.'
          : 'Understood, I won\'t call again. Have a good day.',
        step: ScriptStep.COMPLETED,
        shouldClose: true,
      });
    }

    // B. WRONG NUMBER / NOT THE PERSON (outside GREETING or explicit "wrong number")
    if (/\b(wrong number|you.*wrong)\b/i.test(text) || (this.currentStep > ScriptStep.GREETING && /\b(not eric|who is this|who are you)\b/i.test(text))) {
      const targetName = this.isKnownName() ? this.data.clientName : 'Eric';
      if (this.awaitingNameAfterNo) {
        this.currentStep = ScriptStep.COMPLETED;
        return finalize({
          handled: true,
          intent: 'WRONG_NUMBER',
          response: 'Sorry for the trouble. Have a wonderful day ahead! Goodbye.',
          step: ScriptStep.COMPLETED,
          shouldClose: true,
        });
      }
      this.awaitingNameAfterNo = true;
      this.currentStep = ScriptStep.GREETING;
      return {
        handled: true,
        intent: 'WRONG_NUMBER',
        response: `Sorry for the trouble, is this ${targetName}? If not, may I know who I'm speaking with?`,
        step: ScriptStep.GREETING,
      };
    }

    // C. TRANSFER / HUMAN NOW (exclude callback requests like "call me" / "your agent can give me a call")
    if (hasTransferPhrase && !hasCallbackPhrase) {
      return {
        handled: true,
        intent: 'TRANSFER',
        response: 'Certainly, connecting you to our advisor right now.',
        step: this.currentStep,
      };
    }

    // D. CALLBACK LATER
    if (hasCallbackPhrase && this.currentStep < ScriptStep.BEST_TIME_TO_REACH) {
      this.currentStep = ScriptStep.BEST_TIME_TO_REACH;
      return finalize({
        handled: true,
        intent: 'CALLBACK',
        response: 'Absolutely, I\'ll have our advisor call you back. What time works best for you - today evening or tomorrow morning?',
        step: ScriptStep.BEST_TIME_TO_REACH,
      });
    }

    // E. BUSY / CAN'T TALK NOW
    if (isBusy && this.currentStep < ScriptStep.BEST_TIME_TO_REACH) {
      this.currentStep = ScriptStep.BEST_TIME_TO_REACH;
      return finalize({
        handled: true,
        intent: 'BUSY',
        response: 'No problem, when should I call back?',
        step: ScriptStep.BEST_TIME_TO_REACH,
      });
    }

    const isWhatsAppOnly = /\b(send (me )?(on )?whatsapp|share (me )?(details )?(on |via )?whatsapp|whatsapp (me|details)|just whatsapp|send details on whatsapp)\b/i.test(text);
    if (isWhatsAppOnly && this.currentStep < ScriptStep.BEST_TIME_TO_REACH) {
      this.currentStep = ScriptStep.BEST_TIME_TO_REACH;
      return finalize({
        handled: true,
        intent: 'CALLBACK',
        response: 'Certainly, I will have our team share the details on WhatsApp! What time works best for a quick follow-up call?',
        step: ScriptStep.BEST_TIME_TO_REACH,
      });
    }

    // F. ALREADY BOUGHT / ALREADY HAVE
    if (/\b(already bought|already purchased|already.*flat|already.*booked|bought.*already)\b/i.test(text)) {
      this.currentStep = ScriptStep.COMPLETED;
      return finalize({
        handled: true,
        intent: 'ALREADY_BOUGHT',
        response: 'Congratulations! Which project did you go with? Thank you for your time, have a great day!',
        step: ScriptStep.COMPLETED,
        shouldClose: true,
      });
    }

    // G. BROKER / AGENT
    if (/\b(i am.*broker|i'm.*broker|im.*broker|i am.*agent|i'm.*agent|im.*agent|i am.*dealer|channel partner)\b/i.test(text)) {
      this.currentStep = ScriptStep.COMPLETED;
      return finalize({
        handled: true,
        intent: 'BROKER',
        response: 'Great, are you looking for a client or for partnership? Our team will connect with you on channel partnerships.',
        step: ScriptStep.COMPLETED,
        shouldClose: true,
      });
    }

    // J. Repeat request detection (never match bare "what" inside "what's the price?")
    const isRepeat = /\b(repeat|say that again|say again|tell again|tell me again|speak again|what did you say|what did u say|what was that|what did you tell|what did you ask|pardon|pardon me|come again|didn't hear|didnt hear|did not hear|didn't catch|didnt catch|can't hear|cant hear|could you repeat|can you repeat|can u repeat|please repeat|repeat please|repeat that|repeat question|ask again|once more|(?:one|1) more time|excuse me|phir se bolo|dobara bolo|kya bola|dobara bataiye|phir se bataiye)\b/i.test(text) ||
                     /^(what|sorry|huh)\??$/i.test(text.trim());
    if (isRepeat) {
      return {
        handled: true,
        intent: 'REPEAT',
        response: `Sure! ${this.getRepeatPromptForCurrentStep()}`,
        step: this.currentStep,
      };
    }

    // K. LANGUAGE SWITCH
    const langMatch = text.match(/\b(hindi|kannada|tamil|telugu|malayalam)\b/i);
    if (langMatch && /\b(speak|talk|bolo|only|in)\b/i.test(text)) {
      const lang = langMatch[1].charAt(0).toUpperCase() + langMatch[1].slice(1).toLowerCase();
      return {
        handled: true,
        intent: 'LANGUAGE_SWITCH',
        language: lang,
        response: `Sure, I can continue in ${lang}. ${this.getRepeatPromptForCurrentStep()}`,
        step: this.currentStep,
      };
    }

    // I. PRICE OBJECTION / TOO EXPENSIVE
    if (/\b(too expensive|too high|too costly|out of budget|expensive|can't afford|cant afford)\b/i.test(text)) {
      this.currentStep = ScriptStep.Q5_BUDGET;
      return finalize({
        handled: true,
        intent: 'PRICE_OBJECTION',
        response: 'I understand - what budget would work comfortably for you?',
        step: ScriptStep.Q5_BUDGET,
      });
    }

    // H. DONT_KNOW / UNSURE / VAGUE (do NOT force-fit into slot; clarify once, then mark Undecided)
    const startsWithFillerVague = /^(honestly|basically|actually|well|so)\b/i.test(text) && /\b(don't know|dont know|not sure|no idea|see how|let me see|maybe|depends|confused)\b/i.test(text);
    const isExplicitVague = /\b(don't know|dont know|not sure|no idea|haven't decided|havent decided|confused|maybe|depends|see how|let me see)\b/i.test(text);
    const hasHardSlotValue = /\b(\d+|apartment|flat|villa|plot|self|invest|whitefield|hennur|bangalore|ready|under construction|month|week|immediate)\b/i.test(text);
    if ((startsWithFillerVague || isExplicitVague) && !hasHardSlotValue && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep <= ScriptStep.Q8_BOOKING_TIMELINE) {
      this.vagueRetriesOnStep++;
      if (this.vagueRetriesOnStep < 2) {
        const clarifyMap: Partial<Record<ScriptStep, string>> = {
          [ScriptStep.Q1_PROPERTY_TYPE]: 'No problem - are you leaning toward an apartment, or a plot or villa?',
          [ScriptStep.Q2_BEDROOMS]: 'No problem - would a 2 BHK or 3 BHK suit you better?',
          [ScriptStep.Q3_SIZE]: 'No problem - are you thinking a compact 1200 sq ft, or a larger 1600+ sq ft layout?',
          [ScriptStep.Q4_PURPOSE]: 'No problem - is this mainly for your family to live in, or as an investment?',
          [ScriptStep.Q5_BUDGET]: 'No problem - are you thinking around 1 Crore, or 1.5 to 2 Crore?',
          [ScriptStep.Q6_LOCATION]: 'No problem - would North Bangalore like Hebbal or Yelahanka work, or East Bangalore like Whitefield?',
          [ScriptStep.Q7_CONSTRUCTION_STATUS]: 'No problem - would you prefer ready to move in, or under construction?',
          [ScriptStep.Q8_BOOKING_TIMELINE]: 'No problem - are you thinking in the next 3 months, or is it more 6 months plus?',
        };
        return {
          handled: true,
          intent: 'DONT_KNOW',
          response: clarifyMap[this.currentStep] || `No problem - ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
        };
      }
      // Second vague response -> mark slot as Undecided and move on
      this.vagueRetriesOnStep = 0;
      if (this.currentStep === ScriptStep.Q1_PROPERTY_TYPE) this.data.propertyType = 'Undecided';
      else if (this.currentStep === ScriptStep.Q2_BEDROOMS) this.data.bedrooms = 'Undecided';
      else if (this.currentStep === ScriptStep.Q3_SIZE) this.data.sizeInMind = 'Undecided';
      else if (this.currentStep === ScriptStep.Q4_PURPOSE) this.data.purpose = 'Undecided';
      else if (this.currentStep === ScriptStep.Q5_BUDGET) this.data.budget = 'Undecided';
      else if (this.currentStep === ScriptStep.Q6_LOCATION) this.data.preferredLocation = 'Undecided';
      else if (this.currentStep === ScriptStep.Q7_CONSTRUCTION_STATUS) this.data.constructionStatus = 'Undecided';
      else if (this.currentStep === ScriptStep.Q8_BOOKING_TIMELINE) this.data.bookingTimeline = 'Undecided';
      const nextStep = this.getNextUnansweredStep();
      this.currentStep = nextStep;
      return finalize({
        handled: true,
        intent: 'DONT_KNOW_MOVED_ON',
        response: `No worries, we'll note that as undecided. ${this.getQuestionPrompt(nextStep)}`,
        step: nextStep,
      });
    }

    // 2.5 Reject isolated incomplete hesitation / filler fragments without advancing infinitely
    const cleanedFragment = text.replace(/[^a-z0-9\s]/g, '').trim();
    const isFragmentOnly = /^(between|around|about|approx|approximately|from|to|for|in|at|on|of|with|my|the|like|maybe|probably|actually|and|or|wait|hold on|(?:one|1) second|(?:one|1) sec|just a second|let me think|hmm|uh|um|umm|err|well|so)$/i.test(cleanedFragment);
    if (isFragmentOnly) {
      this.fragmentRetriesOnStep++;
      if (this.fragmentRetriesOnStep >= 2 && this.currentStep < ScriptStep.BEST_TIME_TO_REACH) {
        this.currentStep = ScriptStep.BEST_TIME_TO_REACH;
        this.fragmentRetriesOnStep = 0;
        return {
          handled: true,
          response: 'No problem at all! May I know what is the best time for our advisor to reach you at?',
          step: ScriptStep.BEST_TIME_TO_REACH,
        };
      }
      return {
        handled: true,
        response: `Take your time! ${this.getRepeatPromptForCurrentStep()}`,
        step: this.currentStep,
      };
    }
    this.fragmentRetriesOnStep = 0;

    // 3. Presence confirmation detection (caller just says "Yes", "I'm here", "Hello" without answering the question)
    const isPresenceOnly = /^(yes|yeah|yep|ha|haan|hanji|hello|hi|i am here|im here|listening|tell me|speak)$/i.test(text.replace(/[^a-z\s]/g, '').trim());

    // Step 0 -> Step 1 (Greeting answered with confirmation: "Yes", "Speaking", "Yeah", "this is Patrick")
    if (this.currentStep === ScriptStep.GREETING) {
      // Check if caller introduced themselves with a name (e.g. "hi yes this is Patrick", "I am Patrick", "Patrick here")
      const nameMatch = raw.match(/\b(?:this is|i am|im|i'm|it's|its|my name is|speaking)\s+([a-zA-Z]+)\b/i) ||
                        raw.match(/\b([a-zA-Z]+)\s+(?:here|speaking)\b/i);
      const commonWords = new Set([
        'yes', 'yeah', 'yep', 'no', 'nope', 'not', 'actually', 'basically', 'honestly', 'literally',
        'well', 'so', 'see', 'listen', 'okay', 'ok', 'hi', 'hello', 'hmm', 'um', 'uh', 'just', 'like',
        'you', 'know', 'mean', 'sure', 'of', 'course', 'right', 'here', 'speaking', 'haan', 'hanji',
        'eric', 'good', 'fine', 'i', 'am', 'is', 'wrong', 'someone',
        'else', 'calling', 'looking', 'interested', 'exploring', 'trying', 'searching', 'asking',
        'checking', 'wanting', 'needing', 'buying', 'investing', 'busy', 'driving', 'working',
        'free', 'available', 'done', 'ready', 'currently', 'still', 'really', 'very',
        'also', 'already', 'from', 'with', 'in', 'at', 'on', 'for', 'to', 'a', 'an', 'the'
      ]);

      let extractedName: string | null = null;
      if (nameMatch && nameMatch[1]) {
        const candidate = nameMatch[1].trim();
        const formatted = candidate.charAt(0).toUpperCase() + candidate.slice(1).toLowerCase();
        if (isValidName(formatted)) {
          extractedName = formatted;
        }
      } else if (this.awaitingNameAfterNo) {
        // When explicitly asked "May I know who I am speaking with?", accept a short name reply (e.g. "Patrick" or "Patrick Abraham")
        const singleWords = raw.replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/).filter(Boolean);
        if (singleWords.length >= 1 && singleWords.length <= 3) {
          const first = singleWords.find(w => isValidName(w) && !commonWords.has(w.toLowerCase()));
          if (first) {
            extractedName = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
          }
        }
      }

      if (extractedName && isValidName(extractedName)) {
        this.data.clientName = extractedName;
        this.awaitingNameAfterNo = false;
      } else {
        const isNegativeIdentity = /\b(no|nope|nah|not really|not actually|not me|not him|not her|wrong person|wrong number|not\s+eric|someone else|he is not|she is not|not available)\b/i.test(text);
        if (isNegativeIdentity) {
          if (this.awaitingNameAfterNo) {
            // Caller declined to share name -> keep existing lead name (Eric) and continue politely
            if (!this.data.clientName) this.data.clientName = 'Eric';
            this.awaitingNameAfterNo = false;
            this.currentStep = ScriptStep.CONFIRM_INTEREST;
            return {
              handled: true,
              response: `No problem! I am Nisha Prasad, just wanted to know are you currently looking for any investment options in Real Estate?`,
              step: ScriptStep.CONFIRM_INTEREST,
            };
          }
          if (!this.data.clientName) this.data.clientName = 'Eric';
          this.awaitingNameAfterNo = true;
          return {
            handled: true,
            response: `Oh, pardon me! May I know who I am speaking with?`,
            step: ScriptStep.GREETING,
          };
        }
      }

      const isIdentityConfirmed = /\b(yes|yeah|yep|ha|haan|hanji|speaking|this is|i am|correct|right|tell me)\b/i.test(text);
      if (isOffScriptQuery(text) && !isIdentityConfirmed && !extractedName) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: getScriptGreeting(this.data.clientName),
        };
      }

      this.awaitingNameAfterNo = false;
      this.currentStep = ScriptStep.CONFIRM_INTEREST;
      const greetingAck = this.data.clientName && !['there', 'valued buyer', 'caller', 'unknown'].includes(this.data.clientName.toLowerCase())
        ? `Great to connect with you, ${this.data.clientName}!`
        : `Great to connect with you!`;
      return {
        handled: true,
        response: `${greetingAck} I am Nisha Prasad, just wanted to know are you currently looking for any investment options in Real Estate?`,
        step: ScriptStep.CONFIRM_INTEREST,
      };
    }

    // Step 1 -> Step 2 (Interest confirmed: "Yes", "I am looking", "Looking for property")
    if (this.currentStep === ScriptStep.CONFIRM_INTEREST) {
      const isNegative = /\b(no|not|nah|nope|not looking|no investment)\b/i.test(text);
      if (isNegative) {
        this.currentStep = ScriptStep.COMPLETED;
        const namePart = this.isKnownName() ? ` ${this.data.clientName}` : '';
        return {
          handled: true,
          response: `I completely understand. Thank you for your time${namePart}, have a wonderful day ahead. Goodbye!`,
          step: ScriptStep.COMPLETED,
          shouldClose: true,
        };
      }

      const isAffirmative = /\b(yes|yeah|yep|ha|haan|hanji|looking|interested|sure|definitely|want to invest|investing|buying|apartment|flat|villa|plot|tell me options|show me options|what options|options)\b/i.test(text);
      if (isOffScriptQuery(text) && !isAffirmative) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'Are you currently looking for any investment options in Real Estate?',
        };
      }

      this.data.isLooking = true;

      // Check if user already jumped ahead to mention property type or bedrooms
      if (text.includes('apartment') || text.includes('flat')) {
        this.data.propertyType = 'Apartment';
        if (/\b(\d+\s*bhk|\d+\s*bed)\b/i.test(text)) {
          this.data.bedrooms = raw;
          this.currentStep = ScriptStep.Q3_SIZE;
          return {
            handled: true,
            response: 'An apartment, wonderful! Any particular size in mind?',
            step: ScriptStep.Q3_SIZE,
          };
        }
        this.currentStep = ScriptStep.Q2_BEDROOMS;
        return {
          handled: true,
          response: 'An apartment, wonderful choice! How many bedrooms are you looking for?',
          step: ScriptStep.Q2_BEDROOMS,
        };
      }

      this.currentStep = ScriptStep.Q1_PROPERTY_TYPE;
      return {
        handled: true,
        response: "That's wonderful! Are you looking for an apartment, plot or villas?",
        step: ScriptStep.Q1_PROPERTY_TYPE,
      };
    }

    // If caller merely affirmed presence without answering specific question:
    if (isPresenceOnly) {
      switch (this.currentStep) {
        case ScriptStep.Q1_PROPERTY_TYPE:
          return {
            handled: true,
            response: 'Could you tell me if you prefer an apartment, plot, or villa?',
            step: this.currentStep,
          };
        case ScriptStep.Q2_BEDROOMS:
          return {
            handled: true,
            response: 'How many bedrooms would you prefer, such as 2 BHK or 3 BHK?',
            step: this.currentStep,
          };
        case ScriptStep.Q3_SIZE:
          return {
            handled: true,
            response: 'What approximate square feet size are you looking for?',
            step: this.currentStep,
          };
        case ScriptStep.Q4_PURPOSE:
          return {
            handled: true,
            response: 'Would that be for your self use, or for investment?',
            step: this.currentStep,
          };
        case ScriptStep.Q5_BUDGET:
          return {
            handled: true,
            response: 'Could you share your approximate budget range?',
            step: this.currentStep,
          };
        case ScriptStep.Q6_LOCATION:
          return {
            handled: true,
            response: 'Which location or area in Bangalore do you prefer?',
            step: this.currentStep,
          };
        case ScriptStep.Q7_CONSTRUCTION_STATUS:
          return {
            handled: true,
            response: 'Would you prefer ready to move in, or under construction?',
            step: this.currentStep,
          };
        case ScriptStep.Q8_BOOKING_TIMELINE:
          return {
            handled: true,
            response: 'How soon are you planning to finalize or book?',
            step: this.currentStep,
          };
        case ScriptStep.BEST_TIME_TO_REACH:
          return {
            handled: true,
            response: 'What time would be convenient for our team to call you?',
            step: this.currentStep,
          };
      }
    }

    // Step 2 -> Step 3 (Q1 answered -> Q2 Bedrooms)
    if (this.currentStep === ScriptStep.Q1_PROPERTY_TYPE) {
      // Price/project questions (e.g. "how much does a flat cost?") must go to off-script handler instead of saving as propertyType!
      if (isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'Are you looking for an apartment, plot or villas?',
        };
      }

      // Check for multi-entity answers (e.g. "I want a 2BHK in Whitefield under 1Cr")
      const extractedCount = this.extractInlineEntities(raw);
      if (extractedCount >= 2 && this.data.propertyType) {
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        return {
          handled: true,
          response: `Got it, noted! ${this.getQuestionPrompt(nextStep)}`,
          step: nextStep,
          shouldClose: nextStep === ScriptStep.COMPLETED,
        };
      }

      const hasPropertyKeyword = /\b(apartment|apartments|flat|flats|villa|villas|plot|plots|plotting|land|house|row house|commercial|any|anything|either|both|nothing in mind|no preference|\d+\s*bhk)\b/i.test(text);
      if (!hasPropertyKeyword) {
        if (this.clarificationRetriesOnStep < 1) {
          this.clarificationRetriesOnStep++;
          return {
            handled: true,
            response: 'Could you tell me if you are looking for an apartment, plot, or villa?',
            step: this.currentStep,
          };
        }
        // Never trap caller in a repeat loop — accept open preference and advance!
        this.data.propertyType = raw || 'Open';
        this.currentStep = ScriptStep.Q2_BEDROOMS;
        return finalize({
          handled: true,
          response: 'Got it, noted! How many bedrooms are you looking for?',
          step: ScriptStep.Q2_BEDROOMS,
        });
      }

      this.clarificationRetriesOnStep = 0;
      this.data.propertyType = raw;

      let ack = 'Got it, noted!';
      if (text.includes('plot') || text.includes('plotting') || text.includes('land')) {
        ack = 'A plot, great investment option!';
        // For plots, bedrooms are usually not applicable, advance to size
        this.currentStep = ScriptStep.Q3_SIZE;
        return {
          handled: true,
          response: `${ack} Any particular size in mind?`,
          step: ScriptStep.Q3_SIZE,
        };
      } else if (text.includes('apartment') || text.includes('flat')) {
        ack = 'An apartment, excellent!';
      } else if (text.includes('villa')) {
        ack = 'A villa, wonderful choice!';
      } else if (/\b(any|anything|open|not decided|either)\b/i.test(text)) {
        ack = 'Open to options, got it!';
      }

      // Check if user also gave bedrooms in the same sentence (e.g. "3 BHK apartment")
      if (/\b(\d+\s*bhk|\d+\s*bed|two|three|four)\b/i.test(text)) {
        this.data.bedrooms = raw;
        this.currentStep = ScriptStep.Q3_SIZE;
        return {
          handled: true,
          response: `${ack} Any particular size in mind?`,
          step: ScriptStep.Q3_SIZE,
        };
      }

      this.currentStep = ScriptStep.Q2_BEDROOMS;
      return {
        handled: true,
        response: `${ack} How many bedrooms are you looking for?`,
        step: ScriptStep.Q2_BEDROOMS,
      };
    }

    // Step 3 -> Step 4 (Q2 answered -> Q3 Size)
    if (this.currentStep === ScriptStep.Q2_BEDROOMS) {
      if (isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'How many bedrooms are you looking for?',
        };
      }

      const extractedCount = this.extractInlineEntities(raw);
      if (extractedCount >= 2 && this.data.bedrooms) {
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        return {
          handled: true,
          response: `Got it, noted! ${this.getQuestionPrompt(nextStep)}`,
          step: nextStep,
          shouldClose: nextStep === ScriptStep.COMPLETED,
        };
      }

      // If user repeated property type without giving bedrooms
      const isPropertyTypeOnly = /\b(villa|villas|apartment|apartments|flat|flats|plot|plots|land)\b/i.test(text) && !/\b(\d+\s*bhk|\d+\s*bed|one|two|three|four|five|1|2|3|4|5|studio)\b/i.test(text);
      if (isPropertyTypeOnly) {
        return {
          handled: true,
          response: 'Understood! How many bedrooms are you looking for, such as 2 BHK, 3 BHK, or 4 BHK?',
          step: this.currentStep,
        };
      }

      const hasBedrooms = /\b(\d+\s*bhk|\d+\s*bed|one|two|three|four|five|1|2|3|4|5|studio|any|flexible|anything|nothing in mind|no preference)\b/i.test(text);
      if (!hasBedrooms) {
        if (isOffScriptQuery(text)) {
          return {
            handled: false,
            response: '',
            step: this.currentStep,
            currentQuestion: 'How many bedrooms are you looking for?',
          };
        }
        if (this.clarificationRetriesOnStep < 1) {
          this.clarificationRetriesOnStep++;
          return {
            handled: true,
            response: 'How many bedrooms would you prefer, such as 2 BHK, 3 BHK, or 4 BHK?',
            step: this.currentStep,
          };
        }
        this.data.bedrooms = raw || 'Flexible';
        this.currentStep = ScriptStep.Q3_SIZE;
        return finalize({
          handled: true,
          response: 'Got it, noted! Any particular size in mind?',
          step: ScriptStep.Q3_SIZE,
        });
      }

      this.clarificationRetriesOnStep = 0;
      this.data.bedrooms = raw;
      let ack = `${raw}, noted!`;
      if (/\b(\d+)\s*bhk\b/i.test(raw)) {
        const bhkNum = raw.match(/\b(\d+)\s*bhk\b/i)?.[1];
        ack = `${bhkNum} BHK, noted!`;
      } else if (text.includes('3') || text.includes('three')) {
        ack = '3 bedrooms, perfect!';
      } else if (text.includes('2') || text.includes('two')) {
        ack = '2 BHK, noted!';
      } else if (text.includes('4') || text.includes('four')) {
        ack = '4 bedrooms, spacious!';
      } else if (text.includes('1') || text.includes('one') || text.includes('studio')) {
        ack = '1 BHK, noted!';
      } else if (/\b(any|flexible|anything)\b/i.test(text)) {
        ack = 'Flexible on bedrooms!';
      }

      this.currentStep = ScriptStep.Q3_SIZE;
      return {
        handled: true,
        response: `${ack} Any particular size in mind?`,
        step: ScriptStep.Q3_SIZE,
      };
    }

    // Step 4 -> Step 5 (Q3 answered -> Q4 Purpose: Self-use or investment)
    if (this.currentStep === ScriptStep.Q3_SIZE) {
      if (isOffScriptQuery(text) && !/\b(sq\s*ft|sqft|sft|square\s*feet|feet)\b/i.test(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'Any particular size in mind?',
        };
      }
      const hasSize = /\b(\d+|sq\s*ft|sqft|sft|square\s*feet|feet|big|small|compact|spacious|any|standard|not sure|dont know|don't know|anything|nothing|nothing in mind|no idea|no preference|open|flexible|whatever)\b/i.test(text);
      if (!hasSize && isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'Any particular size in mind?',
        };
      }

      this.data.sizeInMind = raw;
      let ack = 'Understood!';
      if (/\b(any|anything|nothing|nothing in mind|no preference|not sure|dont know|don't know|no idea|open|standard|flexible|whatever)\b/i.test(text)) {
        ack = 'Flexible on the size, got it!';
      } else if (/\d+/.test(text)) {
        const numMatch = raw.match(/(\d+[\d,]*\s*(?:sq\s*ft|sqft|sft|square\s*feet|feet)?)/i);
        if (numMatch && numMatch[1]) {
          ack = `${numMatch[1].trim()}, noted!`;
        } else {
          ack = 'Noted on the size!';
        }
      } else if (/\b(big|spacious|large)\b/i.test(text)) {
        ack = 'A spacious layout, wonderful!';
      } else if (/\b(small|compact)\b/i.test(text)) {
        ack = 'A compact layout, got it!';
      }

      this.currentStep = ScriptStep.Q4_PURPOSE;
      return {
        handled: true,
        response: `${ack} Is it for self use or investment?`,
        step: ScriptStep.Q4_PURPOSE,
      };
    }

    // Step 5 -> Step 6 (Q4 answered -> Q5 Budget)
    if (this.currentStep === ScriptStep.Q4_PURPOSE) {
      const hasPurpose = /\b(self|use|live|living|family|own|invest|investment|rent|rental|roi|both|either|any|not sure|dont know|don't know)\b/i.test(text);
      if (!hasPurpose && isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'Is it for self use or investment?',
        };
      }

      this.data.purpose = raw;
      let ack = 'Got it!';
      if (text.includes('self') || text.includes('live') || text.includes('family') || text.includes('own')) {
        ack = 'Self use, wonderful!';
      } else if (text.includes('invest') || text.includes('rent') || text.includes('roi')) {
        ack = 'Investment, great!';
      } else if (/\b(both|either)\b/i.test(text)) {
        ack = 'Good for both self use and investment!';
      } else if (/\b(any|not sure|dont know|don't know)\b/i.test(text)) {
        ack = 'Open on the purpose, got it!';
      }

      this.currentStep = ScriptStep.Q5_BUDGET;
      return {
        handled: true,
        response: `${ack} May I know your budget?`,
        step: ScriptStep.Q5_BUDGET,
      };
    }

    // Step 6 -> Step 7 (Q5 answered -> Q6 Location)
    if (this.currentStep === ScriptStep.Q5_BUDGET) {
      const hasBudget = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|lakh|lakhs|lac|lacs|cr|crore|crores|k|thousand|million|flexible|depends|not decided|not fixed|haven't decided|havent decided|not sure|dont know|don't know|nothing|nothing in mind|no budget|no limit|no preference|any|open|whatever|anything)\b/i.test(text);
      if (!hasBudget) {
        if (isOffScriptQuery(text)) {
          return {
            handled: false,
            response: '',
            step: this.currentStep,
            currentQuestion: 'May I know your budget?',
          };
        }
        if (this.clarificationRetriesOnStep < 1) {
          this.clarificationRetriesOnStep++;
          return {
            handled: true,
            response: 'Could you share your approximate budget range, such as in lakhs or crores?',
            step: this.currentStep,
          };
        }
        // Never trap caller in a budget loop — note flexible/open and move to location!
        this.clarificationRetriesOnStep = 0;
        this.data.budget = raw || 'Flexible';
        this.currentStep = ScriptStep.Q6_LOCATION;
        return finalize({
          handled: true,
          response: `Noted budget as ${this.data.budget}! Which location do you prefer?`,
          step: ScriptStep.Q6_LOCATION,
        });
      }

      this.clarificationRetriesOnStep = 0;
      this.data.budget = raw;
      let ack = `So around ${raw}, noted!`;
      const numRangeMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)(?:\s*(crore|crores|cr|lakh|lakhs))?/i);
      if (/\b(flexible|depends|not decided|not fixed|haven't decided|havent decided|no limit|no budget|nothing|nothing in mind|no preference|open|not sure|dont know|don't know)\b/i.test(text)) {
        ack = 'Flexible on the budget!';
      } else if (numRangeMatch) {
        const unit = numRangeMatch[3] && /lakh/i.test(numRangeMatch[3]) ? 'Lakh' : 'Crore';
        ack = `So around ${numRangeMatch[1]} to ${numRangeMatch[2]} ${unit}, is that right?`;
      } else if (/\b(cr|crore|crores)\b/i.test(text)) {
        const cleanBudget = raw.replace(/^(what i just said|i just said|i said|it is|its|it's|my budget is|anywhere between|anywhere|any|around|somewhere|maybe|like|between)\s+/i, '').replace(/[,!?]/g, '').replace(/\.+$/g, '').trim();
        if (cleanBudget.length > 0 && cleanBudget.length <= 30) {
          ack = `So around ${cleanBudget.replace(/\bcr\b/gi, 'Crore')}, noted!`;
        } else {
          ack = 'Noted on the budget in crores!';
        }
      } else if (/\b(lakh|lakhs|lac|lacs)\b/i.test(text)) {
        const cleanBudget = raw.replace(/^(what i just said|i just said|anywhere between|anywhere|any|around|somewhere|maybe|like|between)\s+/i, '').replace(/[,!?]/g, '').replace(/\.+$/g, '').trim();
        if (cleanBudget.length > 0 && cleanBudget.length <= 30) {
          ack = `${cleanBudget.charAt(0).toUpperCase() + cleanBudget.slice(1)}, noted!`;
        } else {
          ack = 'Noted on the budget in lakhs!';
        }
      }

      this.currentStep = ScriptStep.Q6_LOCATION;
      return {
        handled: true,
        response: `${ack} Which location do you prefer?`,
        step: ScriptStep.Q6_LOCATION,
      };
    }

    // Step 7 -> Step 8 (Q6 answered -> Q7 Ready to move in or under construction)
    if (this.currentStep === ScriptStep.Q6_LOCATION) {
      if (isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'Which location do you prefer?',
        };
      }

      this.data.preferredLocation = raw;

      // Check specific Bangalore zones BEFORE generic "anywhere" (e.g. "anywhere in Koramangala" -> South Bangalore)
      let ack = 'Got it, noted on the location!';
      const isAnywhere = /\b(any|anywhere|any location|no preference|flexible|wherever|open|all over|across|dont mind|don't mind|not sure|dont know|don't know)\b/i.test(text);

      if (/\b(north|hebbal|yelahanka|jakkur|devanahalli|manyata|hennur|thanisandra)\b/i.test(text)) {
        ack = 'North Bangalore, wonderful choice!';
      } else if (/\b(east|whitefield|marathahalli|sarjapur|bellandur|varthur|kadugodi|hoodi)\b/i.test(text)) {
        ack = 'East Bangalore, excellent choice!';
      } else if (/\b(south|hsr|koramangala|electronic city|jp nagar|jayanagar|kanakapura|bannerghatta|btm)\b/i.test(text)) {
        ack = 'South Bangalore, great choice!';
      } else if (/\b(west|rajajinagar|malleshwaram|yeshwanthpur|tumkur)\b/i.test(text)) {
        ack = 'West Bangalore, got it!';
      } else if (/\b(central|indiranagar|mg road|lavelle|richmond|cbd)\b/i.test(text)) {
        ack = 'Central Bangalore, prime location!';
      } else if (isAnywhere) {
        ack = 'Open to locations across Bangalore, wonderful!';
      } else {
        const cleanLoc = raw.replace(/^(in|at|around|near|prefer|looking for)\s+/i, '').replace(/[.,!?]/g, '').trim();
        if (cleanLoc.length > 0 && cleanLoc.length <= 30) {
          ack = `${cleanLoc.charAt(0).toUpperCase() + cleanLoc.slice(1)}, got it!`;
        }
      }

      // Plots do not have "ready to move in or under construction" -> skip Q7 straight to Q8 Booking Timeline
      if (/\b(plot|plots|land)\b/i.test(this.data.propertyType || '')) {
        this.currentStep = ScriptStep.Q8_BOOKING_TIMELINE;
        return finalize({
          handled: true,
          response: `${ack} How soon are you looking to book?`,
          step: ScriptStep.Q8_BOOKING_TIMELINE,
        });
      }

      this.currentStep = ScriptStep.Q7_CONSTRUCTION_STATUS;
      return finalize({
        handled: true,
        response: `${ack} Are you looking for ready to move in or under construction?`,
        step: ScriptStep.Q7_CONSTRUCTION_STATUS,
      });
    }

    // Step 8 -> Step 9 (Q7 answered -> Q8 Booking timeline)
    if (this.currentStep === ScriptStep.Q7_CONSTRUCTION_STATUS) {
      const hasStatus = /\b(ready|move|under|construction|new|completed|launch|pre-launch|ongoing|any|either|both|not sure|dont know|don't know|flexible)\b/i.test(text);
      if (!hasStatus && isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'Are you looking for ready to move in or under construction?',
        };
      }

      this.data.constructionStatus = raw;
      let ack = `${raw}, noted!`;
      if (/\b(any|either|both|no preference|flexible|dont mind|don't mind)\b/i.test(text)) {
        ack = 'Flexible on ready or under construction!';
      } else if (text.includes('ready')) {
        ack = 'Ready to move in, excellent!';
      } else if (text.includes('under') || text.includes('construction') || text.includes('launch')) {
        ack = 'Under construction, noted!';
      }

      this.currentStep = ScriptStep.Q8_BOOKING_TIMELINE;
      return {
        handled: true,
        response: `${ack} How soon are you looking to book?`,
        step: ScriptStep.Q8_BOOKING_TIMELINE,
      };
    }

    // Step 9 -> Step 10 (Q8 answered -> Best time to reach)
    if (this.currentStep === ScriptStep.Q8_BOOKING_TIMELINE) {
      const hasTimeline = /\b(immediate|immediately|soon|month|months|week|weeks|year|now|days|next|december|january|q1|q2|plan|planning|asap|not decided|sometime|\d+)\b/i.test(text);
      if (!hasTimeline && isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'How soon are you looking to book?',
        };
      }

      this.data.bookingTimeline = raw;
      let ack = `${raw}, perfect!`;
      if (/\b(immediate|immediately|asap|now|this week)\b/i.test(text)) {
        ack = 'Immediate booking, wonderful!';
      } else if (/\b(month|this month|next month)\b/i.test(text)) {
        ack = 'Within the month, got it!';
      }

      this.currentStep = ScriptStep.BEST_TIME_TO_REACH;
      return {
        handled: true,
        response: `${ack} Thank you so much for the information. May I know what is the best time for us to reach you at?`,
        step: ScriptStep.BEST_TIME_TO_REACH,
      };
    }

    // Step 10 -> Step 11 (Best time answered -> Conclusion)
    if (this.currentStep === ScriptStep.BEST_TIME_TO_REACH) {
      const hasTime = /\b(morning|afternoon|evening|night|tomorrow|today|weekend|saturday|sunday|monday|tuesday|wednesday|thursday|friday|\d+\s*(am|pm|o'clock)|call|anytime|any\s*time|later|5pm|6pm|11am|10am|noon|\d+)\b/i.test(text);
      if (!hasTime && isOffScriptQuery(text)) {
        return {
          handled: false,
          response: '',
          step: this.currentStep,
          currentQuestion: 'May I know what is the best time for us to reach you at?',
        };
      }

      this.data.bestTimeToReach = raw;
      this.currentStep = ScriptStep.COMPLETED;
      const perfectPrefix = this.isKnownName() ? `Perfect, ${this.data.clientName}!` : 'Perfect!';
      const summaryParts = [
        this.data.budget ? `budget ${this.data.budget}` : null,
        this.data.preferredLocation ? this.data.preferredLocation : null,
        this.data.bedrooms ? this.data.bedrooms : null,
        this.data.bookingTimeline ? `looking ${this.data.bookingTimeline}` : null,
      ].filter(Boolean);
      const confirmSummary = summaryParts.length > 0
        ? ` Just to confirm - ${summaryParts.join(', ')}.`
        : '';
      return {
        handled: true,
        response: `${perfectPrefix} We will reach out to you then.${confirmSummary} Thank you so much, and have a wonderful day! Goodbye.`,
        step: ScriptStep.COMPLETED,
        shouldClose: true,
      };
    }

    // Completed
    const thankPrefix = this.isKnownName() ? `Thank you for your time, ${this.data.clientName}!` : 'Thank you for your time!';
    return {
      handled: true,
      response: `${thankPrefix} Have a wonderful day. Goodbye!`,
      step: ScriptStep.COMPLETED,
      shouldClose: true,
    };
  }
}
