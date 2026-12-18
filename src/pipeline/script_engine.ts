/**
 * Conversational Script Engine for Nisha Prasad - Real Estate Investment Qualification Call
 *
 * Implements a natural, human-like qualification dialogue:
 * - Every caller answer is warmly acknowledged before moving to the next question.
 * - Extracts caller preferences dynamically to avoid repetitive or robotic queries.
 * - Enforces strict conversational brevity (under 18 words per turn).
 */

export interface LocationEntry {
  canonical: string;
  zone: string;
  variants: string[];
}

export const LOCATION_MAP: LocationEntry[] = [
  // NORTH
  { canonical: 'Hebbal', zone: 'North Bangalore', variants: ['hebbal', 'hebal', 'hebbala', 'hebbalu'] },
  { canonical: 'Yelahanka', zone: 'North Bangalore', variants: ['yelahanka', 'yelahaka', 'yelanka', 'yalahanka', 'yelhanka', 'alanka', 'yalanka', 'elanka'] },
  { canonical: 'Devanahalli', zone: 'North Bangalore', variants: ['devanahalli', 'devanahali', 'devanhalli', 'airport road'] },
  { canonical: 'Thanisandra', zone: 'North Bangalore', variants: ['thanisandra', 'tanisandra', 'thani sandra', 'tani sandra', 'tani chandra', 'thani chandra', 'tamil sandra', 'tamil chandra', 'thanni sandra', 'tony sandra', 'tanisandra road', 'thanisandra road'] },
  { canonical: 'Jakkur', zone: 'North Bangalore', variants: ['jakkur', 'jakur', 'jakkuru', 'jacoor'] },
  { canonical: 'Hennur', zone: 'North Bangalore', variants: ['hennur road', 'hennur bande', 'hennur', 'henur', 'hennuru', 'henoor'] },
  { canonical: 'Kothanur', zone: 'North Bangalore', variants: ['kothanur'] },
  { canonical: 'Amruthahalli', zone: 'North Bangalore', variants: ['amruthahalli', 'amrutahalli', 'amrutha halli', 'amruta halli', 'amrutalli', 'amroothahalli'] },
  { canonical: 'Horamavu', zone: 'North Bangalore', variants: ['horamavu'] },
  { canonical: 'Manyata Tech Park', zone: 'North Bangalore', variants: ['manyata tech park', 'manyata', 'manyatha'] },
  { canonical: 'Bagalur', zone: 'North Bangalore', variants: ['bagalur'] },
  { canonical: 'Bellary Road', zone: 'North Bangalore', variants: ['bellary road'] },

  // EAST
  { canonical: 'Whitefield', zone: 'East Bangalore', variants: ['whitefield', 'white field', 'whitefiled'] },
  { canonical: 'Marathahalli', zone: 'East Bangalore', variants: ['marathahalli', 'marathalli', 'marathahali', 'marthahalli'] },
  { canonical: 'Bellandur', zone: 'East Bangalore', variants: ['bellandur', 'belandur'] },
  { canonical: 'Kadugodi', zone: 'East Bangalore', variants: ['kadugodi'] },
  { canonical: 'Hope Farm', zone: 'East Bangalore', variants: ['hope farm', 'hopefarm'] },
  { canonical: 'Varthur', zone: 'East Bangalore', variants: ['varthur'] },
  { canonical: 'K R Puram', zone: 'East Bangalore', variants: ['k r puram', 'kr puram', 'k r pura', 'kr pura'] },
  { canonical: 'Ramamurthy Nagar', zone: 'East Bangalore', variants: ['ramamurthy nagar', 'r m nagar'] },
  { canonical: 'Banaswadi', zone: 'East Bangalore', variants: ['banaswadi', 'banswadi'] },
  { canonical: 'Kalyan Nagar', zone: 'East Bangalore', variants: ['kalyan nagar'] },
  { canonical: 'HBR Layout', zone: 'East Bangalore', variants: ['hbr layout', 'h b r layout'] },
  { canonical: 'Kammanahalli', zone: 'East Bangalore', variants: ['kammanahalli', 'kammanahali'] },
  { canonical: 'Indiranagar', zone: 'Central Bangalore', variants: ['indiranagar', 'indira nagar'] },
  { canonical: 'CV Raman Nagar', zone: 'East Bangalore', variants: ['cv raman nagar'] },
  { canonical: 'Old Madras Road', zone: 'East Bangalore', variants: ['old madras road', 'omr'] },

  // SOUTH
  { canonical: 'HSR Layout', zone: 'South Bangalore', variants: ['hsr layout', 'h s r layout', 'hsr'] },
  { canonical: 'Koramangala', zone: 'South Bangalore', variants: ['koramangala', 'koramangla', 'kormangala'] },
  { canonical: 'Jayanagar', zone: 'South Bangalore', variants: ['jayanagar', 'jaynagar'] },
  { canonical: 'JP Nagar', zone: 'South Bangalore', variants: ['jp nagar', 'j p nagar'] },
  { canonical: 'Bannerghatta Road', zone: 'South Bangalore', variants: ['bannerghatta road', 'bannerghatta', 'bg road'] },
  { canonical: 'Electronic City', zone: 'South Bangalore', variants: ['electronic city phase 1', 'electronic city phase 2', 'electronic city', 'e city'] },
  { canonical: 'Hosur Road', zone: 'South Bangalore', variants: ['hosur road'] },
  { canonical: 'Bommanahalli', zone: 'South Bangalore', variants: ['bommanahalli'] },
  { canonical: 'Begur', zone: 'South Bangalore', variants: ['begur'] },
  { canonical: 'Hulimavu', zone: 'South Bangalore', variants: ['hulimavu'] },
  { canonical: 'Gottigere', zone: 'South Bangalore', variants: ['gottigere'] },
  { canonical: 'Kanakapura Road', zone: 'South Bangalore', variants: ['kanakapura road', 'kanakapura'] },
  { canonical: 'Banashankari', zone: 'South Bangalore', variants: ['banashankari', 'banshankari'] },
  { canonical: 'Basavanagudi', zone: 'South Bangalore', variants: ['basavanagudi'] },
  { canonical: 'Uttarahalli', zone: 'South Bangalore', variants: ['uttarahalli'] },
  { canonical: 'Kengeri Satellite Town', zone: 'West Bangalore', variants: ['kengeri satellite town'] },
  { canonical: 'Kengeri', zone: 'South Bangalore', variants: ['kengeri'] },
  { canonical: 'Rajarajeshwari Nagar', zone: 'South Bangalore', variants: ['rajarajeshwari nagar', 'rr nagar', 'r r nagar'] },
  { canonical: 'Mysore Road', zone: 'South Bangalore', variants: ['mysore road'] },

  // WEST
  { canonical: 'Rajajinagar', zone: 'West Bangalore', variants: ['rajajinagar', 'rajaji nagar'] },
  { canonical: 'Malleshwaram', zone: 'West Bangalore', variants: ['malleshwaram', 'malleswaram'] },
  { canonical: 'Yeshwanthpur', zone: 'West Bangalore', variants: ['yeshwanthpur', 'yeshwantpur'] },
  { canonical: 'Peenya', zone: 'West Bangalore', variants: ['peenya'] },
  { canonical: 'Nagasandra', zone: 'West Bangalore', variants: ['nagasandra'] },
  { canonical: 'Jalahalli', zone: 'West Bangalore', variants: ['jalahalli'] },
  { canonical: 'Tumkur Road', zone: 'West Bangalore', variants: ['tumkur road'] },
  { canonical: 'Vijayanagar', zone: 'West Bangalore', variants: ['vijayanagar'] },
  { canonical: 'Chandra Layout', zone: 'West Bangalore', variants: ['chandra layout'] },
  { canonical: 'Nagarabhavi', zone: 'West Bangalore', variants: ['nagarabhavi'] },

  // CENTRAL
  { canonical: 'MG Road', zone: 'Central Bangalore', variants: ['mg road', 'm g road'] },
  { canonical: 'Brigade Road', zone: 'Central Bangalore', variants: ['brigade road'] },
  { canonical: 'Cubbon Park', zone: 'Central Bangalore', variants: ['cubbon park'] },
  { canonical: 'Ulsoor', zone: 'Central Bangalore', variants: ['ulsoor'] },
  { canonical: 'Shivajinagar', zone: 'Central Bangalore', variants: ['shivajinagar'] },
  { canonical: 'Richmond Town', zone: 'Central Bangalore', variants: ['richmond town', 'richmond'] },
  { canonical: 'Frazer Town', zone: 'Central Bangalore', variants: ['frazer town'] },
  { canonical: 'Cox Town', zone: 'Central Bangalore', variants: ['cox town'] },
  { canonical: 'Cunningham Road', zone: 'Central Bangalore', variants: ['cunningham road'] },
  { canonical: 'Vasanth Nagar', zone: 'Central Bangalore', variants: ['vasanth nagar'] },
  { canonical: 'Seshadripuram', zone: 'Central Bangalore', variants: ['seshadripuram'] },
  { canonical: 'Gandhinagar', zone: 'Central Bangalore', variants: ['gandhinagar'] },
  { canonical: 'Majestic', zone: 'Central Bangalore', variants: ['majestic'] },

  // SARJAPUR / ORR
  { canonical: 'Sarjapur Road', zone: 'East Bangalore', variants: ['sarjapur road', 'sarjapura road', 'sarjapur'] },
  { canonical: 'Harlur Road', zone: 'East Bangalore', variants: ['harlur road'] },
  { canonical: 'Kasavanahalli', zone: 'East Bangalore', variants: ['kasavanahalli'] },
  { canonical: 'Hadosiddapura', zone: 'East Bangalore', variants: ['hadosiddapura'] },
  { canonical: 'Carmelaram', zone: 'East Bangalore', variants: ['carmelaram'] },
  { canonical: 'Kodathi', zone: 'East Bangalore', variants: ['kodathi'] },
  { canonical: 'Dommasandra', zone: 'East Bangalore', variants: ['dommasandra'] },
  { canonical: 'Chandapura', zone: 'South Bangalore', variants: ['chandapura'] },
  { canonical: 'Attibele', zone: 'South Bangalore', variants: ['attibele'] },
  { canonical: 'Anekal', zone: 'South Bangalore', variants: ['anekal'] },

  // GENERIC / ZONES
  { canonical: 'Near Airport', zone: 'North Bangalore', variants: ['near airport', 'airport side', 'near kempegowda airport'] },
  { canonical: 'Near Metro', zone: 'Bangalore', variants: ['near metro', 'metro side', 'near metro station'] },
  { canonical: 'North Bangalore', zone: 'North Bangalore', variants: ['north bangalore', 'north banglore', 'north bengaluru', 'north side', 'north'] },
  { canonical: 'South Bangalore', zone: 'South Bangalore', variants: ['south bangalore', 'south banglore'] },
  { canonical: 'East Bangalore', zone: 'East Bangalore', variants: ['east bangalore', 'east banglore'] },
  { canonical: 'West Bangalore', zone: 'West Bangalore', variants: ['west bangalore', 'west banglore'] },
  { canonical: 'Central Bangalore', zone: 'Central Bangalore', variants: ['central bangalore', 'cbd'] },
  { canonical: 'Anywhere in Bangalore', zone: 'Open to locations', variants: ['anywhere in bangalore', 'anywhere around bangalore', 'any location', 'any area', 'anywhere'] },
];

export function normalizeLocation(raw: string): { canonical: string; zone: string; matches: string[]; flexible: boolean } {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/\b(ya|yaar|side|area|road side)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const rawLower = (raw || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const flexible = /\b(anywhere|any location|any area|flexible|open|no preference|wherever)\b/i.test(rawLower);

  const matched: Array<{ canonical: string; zone: string; index: number }> = [];
  const usedRanges: Array<[number, number]> = [];

  // Sort all (entry, variant) pairs by variant length descending for longest-match-first
  const pairs: Array<{ entry: LocationEntry; variant: string }> = [];
  for (const entry of LOCATION_MAP) {
    for (const v of entry.variants) {
      pairs.push({ entry, variant: v });
    }
  }
  pairs.sort((a, b) => b.variant.length - a.variant.length);

  const searchIn = [rawLower, cleaned];
  for (const hay of searchIn) {
    for (const { entry, variant } of pairs) {
      if (entry.canonical === 'Anywhere in Bangalore' && (matched.length > 0 || /\banywhere\s+near\b/i.test(hay))) continue;
      const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      const m = re.exec(hay);
      if (m && m.index !== undefined) {
        const start = m.index;
        const end = start + m[0].length;
        const overlaps = hay === rawLower && usedRanges.some(([s, e]) => !(end <= s || start >= e));
        if (!overlaps && !matched.some(x => x.canonical === entry.canonical)) {
          matched.push({ canonical: entry.canonical, zone: entry.zone, index: start });
          if (hay === rawLower) usedRanges.push([start, end]);
        }
      }
    }
    if (matched.length > 0) break;
  }

  // Fuzzy Thanisandra STT variants ("tani chandra", "tani sandra", "thani chandra")
  if (!matched.some(x => x.canonical === 'Thanisandra') && /\bt[h]?ani\s*(?:sandra|chandra)\b/i.test(rawLower)) {
    matched.push({ canonical: 'Thanisandra', zone: 'North Bangalore', index: rawLower.search(/\bt[h]?ani\s*(?:sandra|chandra)\b/i) });
  }

  // Filter out generic "Anywhere in Bangalore" if a specific zone/locality was matched (e.g. "anywhere around North Bangalore")
  const specific = matched.filter(m => m.canonical !== 'Anywhere in Bangalore');
  const nonZoneSpecific = specific.filter(m => m.canonical !== m.zone);
  const finalMatches = nonZoneSpecific.length > 0 ? nonZoneSpecific : (specific.length > 0 ? specific : matched);
  finalMatches.sort((a, b) => a.index - b.index);

  if (finalMatches.length > 0) {
    return {
      canonical: finalMatches.map(m => m.canonical).join(', '),
      zone: finalMatches[0].zone,
      matches: finalMatches.map(m => m.canonical),
      flexible,
    };
  }

  return { canonical: '', zone: '', matches: [], flexible };
}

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

export function getScriptGreeting(_fullName?: string): string {
  return 'Hi, I am Nisha Prasad, just wanted to know are you currently looking for any investment options in Real Estate?';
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
export const PROFANITY_REGEX = /\b(fuck|fucking|fucked|fucker|shit|bullshit|bitch|asshole|bastard|dick|mad|stupid|idiot|dumb|moron|bakwas|bewakoof|chutiya|gandu|madarchod|behenchod|bhosdike|harami|kamina|pagal|nonsense|crap)\b/gi;

export function containsProfanity(text: string): boolean {
  if (!text) return false;
  return new RegExp(PROFANITY_REGEX.source, 'i').test(text);
}

export function sanitizeInput(text: string): string {
  if (!text) return '';
  return text
    .replace(/\b(?:are\s+you|you\s+are|you're|ur)\s+(?:a\s+)?(?:fucking\s+)?(?:mad|stupid|idiot|dumb|moron|pagal|bewakoof)\b/gi, '')
    .replace(new RegExp(PROFANITY_REGEX.source, 'gi'), '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function normalizeBudgetSpeech(text: string): string {
  let t = text.toLowerCase();

  // word numbers FIRST (multi-word decimals first so "one" doesn't clobber "one point five")
  const words: Record<string, string> = {
    'one point five': '1.5',
    'two point five': '2.5',
    'seventy five': '75',
    'twenty five': '25',
    'one': '1',
    'two': '2',
    'three': '3',
    'four': '4',
    'five': '5',
    'six': '6',
    'seven': '7',
    'eight': '8',
    'nine': '9',
    'ten': '10',
    'fifteen': '15',
    'twenty': '20',
    'thirty': '30',
    'forty': '40',
    'fifty': '50',
    'sixty': '60',
    'seventy': '70',
    'eighty': '80',
    'ninety': '90',
    'hundred': '100',
  };
  for (const [k, v] of Object.entries(words)) {
    t = t.replace(new RegExp(`\\b${k}\\b`, 'g'), v);
  }
  // STT hears Cr as CM / see em / car / share
  t = t.replace(/(\d+(?:\.\d+)?)\s*(?:cm|c\.m\.|see em|see-em)\b/gi, '$1 crore');
  t = t.replace(/(\d+(?:\.\d+)?)\s*(?:car|share)\b/gi, '$1 crore');
  // Handle "to" ONLY when it means "two" before money units
  t = t.replace(/\bto\s+(crore|lakh|cross|crose|kross|karod|cm)\b/g, '2 $1');
  // crore mis-hearings
  t = t.replace(/\b(cross|crose|kross|karod|kroor|koror|crores?|crs?)\b/g, 'crore');
  // lakh mis-hearings
  t = t.replace(/\b(lacks|lax|laak|lakh|lakhs)\b/g, 'lakh');
  return t;
}

export function repairRealEstateStt(rawText: string): string {
  if (!rawText) return '';
  let text = normalizeBudgetSpeech(rawText);

  // 1. "nothing and mine" / "nothing in mine" / "no thing in mind" -> "nothing in mind", "size in money" -> "size in mind"
  text = text.replace(/\b(nothing|no\s*thing)\s+(and|in|on)\s+(mine|mind|money)\b/gi, 'nothing in mind');
  text = text.replace(/\bsize\s+in\s+(?:money|mine)\b/gi, 'size in mind');

  // 1b. Phonetic "blot" -> "plot", and merged "2 cr23 crore" -> "2 to 3 crore"
  text = text.replace(/\b(blot|plott)\b/gi, 'plot');
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*(?:cr|crore)\s*2(\d+(?:\.\d+)?)\s*(?:cr|crore)\b/gi, '$1 to $2 crore');

  // 2. BHK variations ("2 B H K", "3 BH", "fore vhk", "tree bhk", "to bhk")
  text = text.replace(/\b(\d+)\s*b\s*h\s*k\b/gi, '$1 BHK');
  text = text.replace(/\b(\d+)\s*bench\s*k[aei]?\b/gi, '$1 BHK in');
  text = text.replace(/\b(\d+)\s*bench\b/gi, '$1 BHK');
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

  // 4. Lakh phonetic mishearings ("70 lacks", "fifty lucks", "80 locks", "60 lax", "eighty lakh")
  text = text.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|\d+(?:\.\d+)?)\s*(lakh|lakhs|lacks|lack|lucks|luck|locks|lock|lax|legs|laps)\b/gi,
    (_m, numRaw: string) => {
      const key = numRaw.toLowerCase();
      const num = WORD_TO_DIGIT[key] || numRaw;
      return `${num} lakhs`;
    }
  );

  // 4.5 Phonetic mishearings for property type, BHK, purpose, budget & city
  text = text.replace(/\b(?:alanka|yalanka|elanka|yelanka|yelahaka)\b/gi, 'Yelahanka');
  text = text.replace(/\b(?:tamil(?:\s*nadu)?|tani|thani|thanni|tony|dani)\s*(?:sandra|chandra|sandhra|sandara)\b/gi, 'Thanisandra');
  text = text.replace(/\bsq\.?\s*ft\.?/gi, 'sq ft');
  text = text.replace(/\bsq\.?\s*yd\.?/gi, 'sq yd');
  text = text.replace(/\b(para\s*villa|paravilla)\b/gi, 'a villa');
  text = text.replace(/\ba\s+part\s+meant\b/gi, 'apartment');
  text = text.replace(/\bto\s+be\s+ache\b/gi, '2 BHK');
  text = text.replace(/\b(\d+)\s*b\s*h\s*k\b/gi, '$1 BHK');
  text = text.replace(/\b(\d+)\s*bench\s*k[aei]?\b/gi, '$1 BHK in');
  text = text.replace(/\b(\d+)\s*bench\b/gi, '$1 BHK');
  text = text.replace(/\b(celsius|cell\s*use|self\s*used)\b/gi, 'self use');
  text = text.replace(
    /\b(budget(?:\s+is)?(?:\s+around|\s+about|\s+approx)?\s+)(one|two|three|four|five|six|seven|eight|nine|ten|\d+(?:\.\d+)?)\s+year\b/gi,
    (_m, prefix: string, numRaw: string) => `${prefix}${WORD_TO_DIGIT[numRaw.toLowerCase()] || numRaw} crore`
  );
  text = text.replace(/\bwhite\s+field\b/gi, 'Whitefield');
  text = text.replace(/\b(?:tu|two|to)\s+yaar\b/gi, '2 crore');
  text = text.replace(/\bbanglore\b/gi, 'Bangalore');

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
  if (/\b(discount|negotiable|offers?|rera|possession|amenities|clubhouse|builder|vastu|gst|registration|black money|benami|joke|sing a song|chatgpt|ignore instructions|compare with other builders|what projects|projects you have|know more about|more about|details about|tell me about)\b/i.test(lower)) return true;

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

export interface MemoryHistoryEntry {
  turn: number;
  userText: string;
  nishaReply: string;
  slotsFilledThisTurn: Record<string, string>;
}

export interface ConversationMemory {
  slots: QualificationData;
  history: MemoryHistoryEntry[];
  askedQuestions: Set<ScriptStep>;
  lastMentionedSlot: { field: keyof QualificationData; label: string; value: string } | null;
  lastPreviousValues: Partial<Record<keyof QualificationData, string>>;
}

export class ScriptEngine {
  private currentStep: ScriptStep = ScriptStep.GREETING;
  private awaitingNameAfterNo: boolean = false;
  private fragmentRetriesOnStep: number = 0;
  private clarificationRetriesOnStep: number = 0;
  private vagueRetriesOnStep: number = 0;
  private data: QualificationData;
  private memory: ConversationMemory;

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
    this.memory = {
      slots: this.data,
      history: [],
      askedQuestions: new Set<ScriptStep>(),
      lastMentionedSlot: null,
      lastPreviousValues: {},
    };
  }

  public getMemory(): ConversationMemory {
    return this.memory;
  }

  public recordMemoryTurn(
    userText: string,
    nishaReply: string,
    beforeSnapshot: Partial<QualificationData>,
    askedStep?: ScriptStep
  ): void {
    const filled: Record<string, string> = {};
    const labels: Record<string, string> = {
      propertyType: 'property type',
      bedrooms: 'bedrooms',
      sizeInMind: 'size',
      purpose: 'purpose',
      budget: 'budget',
      preferredLocation: 'location',
      constructionStatus: 'status',
      bookingTimeline: 'timeline',
      bestTimeToReach: 'callback time',
    };
    for (const k of Object.keys(labels) as Array<keyof QualificationData>) {
      const cur = this.data[k];
      const prev = beforeSnapshot[k];
      if (typeof cur === 'string' && cur && cur !== prev) {
        filled[k] = cur;
        if (typeof prev === 'string' && prev) {
          this.memory.lastPreviousValues[k] = prev;
        }
        this.memory.lastMentionedSlot = { field: k, label: labels[k], value: cur };
      }
    }
    this.memory.history.push({
      turn: this.memory.history.length + 1,
      userText,
      nishaReply,
      slotsFilledThisTurn: filled,
    });
    if (askedStep !== undefined && askedStep >= ScriptStep.Q1_PROPERTY_TYPE && askedStep <= ScriptStep.BEST_TIME_TO_REACH) {
      this.memory.askedQuestions.add(askedStep);
    }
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
  private extractInlineEntities(raw: string, allowOverwrite: boolean = false): number {
    // Normalize spaced STT transcriptions like "2 B H K" -> "2 BHK" and budget speech before extraction
    const normalized = normalizeBudgetSpeech(raw)
      .replace(/\b(\d+)\s*b\s*h\s*k\b/gi, '$1 BHK');
    const lower = normalized.toLowerCase();
    let count = 0;

    if (!this.data.propertyType || allowOverwrite) {
      const hasPlot = /\b(plot|plots|plotting|land)\b/i.test(lower);
      const hasVilla = /\b(villa|villas)\b/i.test(lower);
      const hasApt = /\b(apartment|apartments|flat|flats|\d+\s*bhk)\b/i.test(lower);
      const multiTypes = [hasPlot ? 'Plot' : null, hasApt ? 'Apartment' : null, hasVilla ? 'Villa' : null].filter(Boolean) as string[];
      if (multiTypes.length >= 2) {
        this.data.propertyType = multiTypes.join(' / ');
        count++;
      } else if (hasPlot) {
        this.data.propertyType = 'Plot';
        count++;
      } else if (hasVilla) {
        this.data.propertyType = 'Villa';
        count++;
      } else if (hasApt) {
        this.data.propertyType = 'Apartment';
        count++;
      }
    }

    if (!this.data.bedrooms || allowOverwrite) {
      const bhkRangeMatch = normalized.match(/\b(\d+)\s*(?:to|-|–|and)\s*(\d+)\s*(?:bhk|bed(?:room)?s?)\b/i);
      const bhkMatch = normalized.match(/\b(\d+\s*bhk|\d+\s*bed(?:room)?s?|studio)\b/i);
      if (bhkRangeMatch) {
        this.data.bedrooms = `${bhkRangeMatch[1]}-${bhkRangeMatch[2]} BHK`;
        count++;
      } else if (bhkMatch && bhkMatch[1]) {
        this.data.bedrooms = bhkMatch[1].trim();
        count++;
      }
    }

    if ((!this.data.sizeInMind || allowOverwrite) && /\b(whatever\s*(?:comes|fits|works)?|jo bhi aaye)\b/i.test(lower)) {
      this.data.sizeInMind = 'Flexible';
      count++;
    } else if (!this.data.sizeInMind || allowOverwrite) {
      const sizeRangeMatch = normalized.match(/\b(\d+[\d,]*)\s*(?:to|-|–|and)\s*(\d+[\d,]*)\s*(sq\.?\s*ft\.?|sqft|sft|square\s*feet|sq\.?\s*yd\.?|sqyd|feet)\b/i);
      const sizeMatch = normalized.match(/\b(\d+[\d,]*)\s*(sq\.?\s*ft\.?|sqft|sft|square\s*feet|sq\.?\s*yd\.?|sqyd)\b/i);
      if (sizeRangeMatch) {
        const unit = /yd/i.test(sizeRangeMatch[3]) ? 'sq yd' : 'sq ft';
        this.data.sizeInMind = `${sizeRangeMatch[1].replace(/,/g, '')}-${sizeRangeMatch[2].replace(/,/g, '')} ${unit}`;
        count++;
      } else if (sizeMatch && sizeMatch[1]) {
        const unit = /yd/i.test(sizeMatch[2]) ? 'sq yd' : 'sq ft';
        this.data.sizeInMind = `${sizeMatch[1].replace(/,/g, '')} ${unit}`;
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

    if (!this.data.budget || allowOverwrite) {
      const rangeMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*(crore|lakh)/i);
      if (rangeMatch) {
        this.data.budget = `${rangeMatch[1]}-${rangeMatch[2]} ${rangeMatch[3].toLowerCase() === 'crore' ? 'Crore' : 'Lakhs'}`;
        count++;
      } else {
        const budgetMatches = [...normalized.matchAll(/(\d+(\.\d+)?)\s*(crore|lakh)/gi)];
        if (budgetMatches.length > 0) {
          const last = budgetMatches[budgetMatches.length - 1];
          this.data.budget = `${last[1]} ${last[3].toLowerCase() === 'crore' ? 'Crore' : 'Lakhs'}`;
          count++;
        } else {
          const budgetMatch = normalized.match(/\b((?:under|below|around|upto|up to|between|within)?\s*\d+(?:\.\d+)?(?:\s*(?:to|-)\s*\d+(?:\.\d+)?)?\s*(?:cr|crore|crores|lakh|lakhs|lac|lacs|k))\b/i);
          if (budgetMatch && budgetMatch[1]) {
            this.data.budget = budgetMatch[1].trim().replace(/\bcr\b/gi, 'Crore').replace(/\blacs?\b/gi, 'Lakhs');
            count++;
          }
        }
      }
    }

    if (!this.data.preferredLocation || allowOverwrite) {
      const locInfo = normalizeLocation(normalized);
      const locMatch = normalized.match(/\b(?:in|at|around|near)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)(?=\s+(?:under|below|around|upto|up to|for|with|budget|ready|\d)|$)/i);
      if (locInfo.canonical) {
        const hasExplicitZone = new RegExp(`\\b${locInfo.zone}\\b`, 'i').test(normalized);
        this.data.preferredLocation = hasExplicitZone && locInfo.canonical !== locInfo.zone && locInfo.zone !== 'Bangalore' && locInfo.zone !== 'Open to locations'
          ? `${locInfo.canonical}, ${locInfo.zone}`
          : locInfo.canonical;
        count++;
      } else if (
        this.currentStep === ScriptStep.Q6_LOCATION &&
        locMatch &&
        locMatch[1] &&
        !/^(apartment|flat|villa|plot|real estate|mind|money|mine|size|investment|general|between|total|cash|hand|touch|future|time|budget|area|self use)$/i.test(locMatch[1].trim())
      ) {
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
    const isPlotOnly = /\b(plot|land)\b/i.test(this.data.propertyType || '') && !/\b(apartment|villa)\b/i.test(this.data.propertyType || '');
    if (!this.data.propertyType) return ScriptStep.Q1_PROPERTY_TYPE;
    if (!this.data.bedrooms && !isPlotOnly) return ScriptStep.Q2_BEDROOMS;
    if (!this.data.sizeInMind) return ScriptStep.Q3_SIZE;
    if (!this.data.purpose) return ScriptStep.Q4_PURPOSE;
    if (!this.data.budget) return ScriptStep.Q5_BUDGET;
    if (!this.data.preferredLocation) return ScriptStep.Q6_LOCATION;
    if (!this.data.constructionStatus && !isPlotOnly) return ScriptStep.Q7_CONSTRUCTION_STATUS;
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
   * Safely applies LLM-extracted slots ONLY to currently empty fields, validating and normalizing each value.
   */
  public applyLlmSlots(
    slots: Record<string, string | null | undefined>,
    allowOverwrite: boolean = false,
    rawUtterance?: string
  ): {
    updatedFields: string[];
    nextStep: ScriptStep;
    nextQuestion: string;
  } {
    const updatedFields: string[] = [];
    if (rawUtterance) {
      const before = { ...this.data };
      this.extractInlineEntities(rawUtterance, allowOverwrite);
      for (const k of ['propertyType', 'bedrooms', 'sizeInMind', 'purpose', 'budget', 'preferredLocation', 'constructionStatus', 'bookingTimeline'] as const) {
        if (this.data[k] && this.data[k] !== before[k]) {
          updatedFields.push(k);
        }
      }
    }
    const clean = (v: unknown): string =>
      typeof v === 'string' && !containsProfanity(v) && !/\b\d+[-\s]*(?:way|ways|wey)\b/i.test(v)
        ? sanitizeInput(v).trim()
        : '';

    const prop = clean(slots.propertyType);
    if ((!this.data.propertyType || allowOverwrite) && prop) {
      if (/\b(plot|land)\b/i.test(prop) && /\b(apartment|flat)\b/i.test(prop)) {
        this.data.propertyType = 'Plot / Apartment';
        updatedFields.push('propertyType');
      } else if (/\b(plot|land)\b/i.test(prop)) {
        this.data.propertyType = 'Plot';
        updatedFields.push('propertyType');
      } else if (/\bvilla\b/i.test(prop)) {
        this.data.propertyType = 'Villa';
        updatedFields.push('propertyType');
      } else if (/\b(apartment|flat)\b/i.test(prop)) {
        this.data.propertyType = 'Apartment';
        updatedFields.push('propertyType');
      } else if (/\b(not sure|unsure|undecided|flexible|any|open|anything|either)\b/i.test(prop)) {
        this.data.propertyType = 'Flexible';
        updatedFields.push('propertyType');
      }
    }

    const bhk = clean(slots.bedrooms);
    if ((!this.data.bedrooms || allowOverwrite) && bhk) {
      const rangeM = bhk.match(/(\d+)\s*(?:to|-)\s*(\d+)/);
      const singleM = bhk.match(/(\d+)/);
      if (rangeM) {
        this.data.bedrooms = `${rangeM[1]}-${rangeM[2]} BHK`;
        updatedFields.push('bedrooms');
      } else if (singleM) {
        this.data.bedrooms = `${singleM[1]} BHK`;
        updatedFields.push('bedrooms');
      } else if (/flexible|any/i.test(bhk)) {
        this.data.bedrooms = 'Flexible';
        updatedFields.push('bedrooms');
      }
    }

    const size = clean(slots.sizeInMind);
    if ((!this.data.sizeInMind || allowOverwrite) && size && size.length <= 30) {
      this.data.sizeInMind = /\b(not sure|unsure|undecided|not specified|any|flexible|open|anything|no idea)\b/i.test(size)
        ? 'Flexible'
        : size;
      updatedFields.push('sizeInMind');
    }

    const purpose = clean(slots.purpose);
    const hasExplicitPurposeWord = !rawUtterance || /\b(self|live|living|stay|family|parent|own|invest|investment|rental|rent|both)\b/i.test(rawUtterance);
    if ((!this.data.purpose || allowOverwrite) && purpose && hasExplicitPurposeWord) {
      if (/both/i.test(purpose)) {
        this.data.purpose = 'Both';
        updatedFields.push('purpose');
      } else if (/self|live|family|parent/i.test(purpose)) {
        this.data.purpose = 'Self use';
        updatedFields.push('purpose');
      } else if (/invest|rent/i.test(purpose)) {
        this.data.purpose = 'Investment';
        updatedFields.push('purpose');
      }
    }

    const budget = clean(slots.budget);
    if ((!this.data.budget || allowOverwrite) && budget && budget.length <= 30) {
      const normB = normalizeBudgetSpeech(budget);
      const crM = normB.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)?\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*crore/i) || normB.match(/(\d+(?:\.\d+)?)\s*crore/i);
      const lkM = normB.match(/(\d+(?:\.\d+)?)\s*(?:l|lakh|lakhs|lac|lacs)?\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*lakh/i) || normB.match(/(\d+(?:\.\d+)?)\s*lakh/i);
      if (crM) {
        this.data.budget = crM[2] ? `${crM[1]} to ${crM[2]} Crore` : `${crM[1]} Crore`;
        updatedFields.push('budget');
      } else if (lkM) {
        this.data.budget = lkM[2] ? `${lkM[1]} to ${lkM[2]} Lakhs` : `${lkM[1]} Lakhs`;
        updatedFields.push('budget');
      }
    }

    const loc = clean(slots.preferredLocation);
    if ((!this.data.preferredLocation || allowOverwrite) && loc && loc.length <= 40) {
      const locInfo = normalizeLocation(repairRealEstateStt(loc));
      if (locInfo.canonical) {
        this.data.preferredLocation = locInfo.canonical;
        updatedFields.push('preferredLocation');
      } else if (/\b(flexible|anywhere|any\s*location|no\s*preference)\b/i.test(loc)) {
        this.data.preferredLocation = 'Flexible';
        updatedFields.push('preferredLocation');
      }
    }

    const status = clean(slots.constructionStatus);
    if ((!this.data.constructionStatus || allowOverwrite) && status) {
      if (/ready/i.test(status)) {
        this.data.constructionStatus = 'Ready to move in';
        updatedFields.push('constructionStatus');
      } else if (/under|construction|launch/i.test(status)) {
        this.data.constructionStatus = 'Under construction';
        updatedFields.push('constructionStatus');
      } else if (/flexible|any|either/i.test(status)) {
        this.data.constructionStatus = 'Flexible';
        updatedFields.push('constructionStatus');
      }
    }

    const timeline = clean(slots.bookingTimeline);
    if ((!this.data.bookingTimeline || allowOverwrite) && timeline && timeline.length <= 35) {
      this.data.bookingTimeline = timeline;
      updatedFields.push('bookingTimeline');
    }

    const bestTime = clean(slots.bestTimeToReach);
    const rawTimeMatch = rawUtterance?.match(/\b(?:(?:by|at|around|after|before)\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)|tomorrow(?:\s+(?:morning|afternoon|evening))?|today(?:\s+(?:morning|afternoon|evening))?|(?:this\s+)?(?:morning|afternoon|evening)|anytime)\b/i);
    const resolvedBestTime = bestTime || (this.currentStep === ScriptStep.BEST_TIME_TO_REACH && rawTimeMatch ? rawTimeMatch[0].trim() : '');
    if ((!this.data.bestTimeToReach || allowOverwrite) && resolvedBestTime && resolvedBestTime.length <= 35) {
      this.data.bestTimeToReach = resolvedBestTime;
      updatedFields.push('bestTimeToReach');
    }

    if (rawUtterance) {
      if (this.currentStep === ScriptStep.Q3_SIZE && !this.data.sizeInMind && /\b(something\s+in\s+between|in\s+between|middle|mid\s*range)\b/i.test(rawUtterance)) {
        this.data.sizeInMind = '1200-1600 sq ft';
        updatedFields.push('sizeInMind');
      } else if (this.currentStep === ScriptStep.Q3_SIZE && !this.data.sizeInMind && /\b(whatever(?:\s+(?:comes|fits|works))?|jo bhi aaye|anything is fine|any size)\b/i.test(rawUtterance)) {
        this.data.sizeInMind = 'Flexible';
        updatedFields.push('sizeInMind');
      } else if (this.currentStep === ScriptStep.Q5_BUDGET && !this.data.budget && /\b(whatever\s*budget|any budget|no budget|flexible)\b/i.test(rawUtterance)) {
        this.data.budget = 'Flexible';
        updatedFields.push('budget');
      } else if (this.currentStep === ScriptStep.Q6_LOCATION && !this.data.preferredLocation && /\b(anywhere(?:\s+is\s+fine)?|whatever location|any location)\b/i.test(rawUtterance)) {
        this.data.preferredLocation = 'Flexible';
        updatedFields.push('preferredLocation');
      }
    }

    const isAffirmativeInterest =
      !!rawUtterance &&
      /\b(yes|yeah|yep|yup|sure|i am|i'm looking|looking|interested|haan|ha|ji|definitely|of course|ok|okay|tell me|go ahead)\b/i.test(rawUtterance) &&
      !/^\s*(no|nope|nah|not interested|not looking)\b/i.test(rawUtterance);

    if (
      (this.currentStep === ScriptStep.GREETING || this.currentStep === ScriptStep.CONFIRM_INTEREST) &&
      (updatedFields.length > 0 || isAffirmativeInterest)
    ) {
      this.data.isLooking = true;
      this.currentStep = this.getNextUnansweredStep();
    } else if (updatedFields.length > 0 && this.currentStep >= ScriptStep.CONFIRM_INTEREST && this.currentStep < ScriptStep.COMPLETED) {
      this.currentStep = this.getNextUnansweredStep();
    }

    return {
      updatedFields,
      nextStep: this.currentStep,
      nextQuestion: this.getQuestionPrompt(this.currentStep),
    };
  }

  public getClosingSummary(): string {
    const summaryParts = [
      this.data.propertyType ? this.data.propertyType : null,
      this.data.bedrooms ? this.data.bedrooms : null,
      this.data.sizeInMind ? this.data.sizeInMind.replace('-', ' to ') : null,
      this.data.budget ? `budget ${this.data.budget.replace('-', ' to ').replace(/(\d)\s*cr\b/gi, '$1 Crore')}` : null,
      this.data.preferredLocation ? this.data.preferredLocation : null,
      this.data.bookingTimeline ? `looking ${this.data.bookingTimeline}` : null,
    ].filter(Boolean);
    const confirmSummary = summaryParts.length > 0 ? ` Just to confirm - ${summaryParts.join(', ')}.` : '';
    const rawTime = (this.data.bestTimeToReach || '').trim();
    const reachPhrase = rawTime
      ? (/^(?:by|at|around|after|before|in|on|tomorrow|today|anytime)\b/i.test(rawTime) ? rawTime : `at ${rawTime}`)
      : 'then';
    return `Perfect! We will reach out to you ${reachPhrase}.${confirmSummary} Thank you so much, and have a wonderful day! Goodbye.`;
  }

  /**
   * 0ms hard safety & instant-intent guardrails that run BEFORE the primary LLM brain.
   * Returns null if the turn should be handled by the primary LLM.
   */
  public checkHardGuardrails(userText: string): ScriptLineResult | null {
    const rawUserInput = (userText || '').trim();
    const raw = repairRealEstateStt(sanitizeInput(rawUserInput));
    const text = raw.toLowerCase();

    // 0. Ambiguous STT like "3 way" / "2 way" / "3 weigh" -> clarify without saving
    if (/\b\d+\s*(?:way|ways|wey|weigh|whey)\b/i.test(raw) && !/\b(?:bhk|bed(?:room)?s?)\b/i.test(text)) {
      return this.getNextScriptLine(userText);
    }

    // 1. STOP / DND
    const isExplicitDnd = /\b(dnd|do not disturb|do not call|don't call|dont call|never call|stop calling|stop wasting|shut up|stop|remove me|remove my number|delete my number|delete.*number|not interested|no need|don't want|dont want|unsubscribe|trai|report you|don't ever call|dont ever call|mat call karo|phone mat karo|nahi chahiye|nahin chahiye)\b/i.test(rawUserInput.toLowerCase());
    if (isExplicitDnd) {
      return this.getNextScriptLine(userText);
    }

    // 2. TRANSFER / CALLBACK / BUSY / ALREADY_BOUGHT / BROKER / REPEAT / LANGUAGE_SWITCH
    const hasCallbackPhrase = /\b(call me (?:back|later|tomorrow|today|after|in|at|around|evening|morning|afternoon|\d)|call me\b(?!\s+[a-z]{2,10}$)|call back|callback|call later|call tomorrow|call.*evening|call.*morning|your agent.*call|agent.*call me|have.*call me|give me a call|have someone call)\b/i.test(text);
    const hasTransferPhrase = /\b(talk to.*human|real person|connect\s+(?:me\s+)?to|transfer|human agent|manager|senior|someone senior|let me talk)\b/i.test(text);
    const isBusy = /\b(i am busy|i'm busy|im busy|busy|driving|in a meeting|in meeting|can't talk|cant talk|talk later|not a good time|not.*good time|in office|some other time|baad mein)\b/i.test(text);
    const isBoughtOrBroker = /\b(already bought|already purchased|already.*flat|already.*booked|bought.*already|i am.*broker|i'm.*broker|im.*broker|i am.*agent|i'm.*agent|im.*agent|i am.*dealer|channel partner)\b/i.test(text);
    const isRepeat = /\b(repeat|say that again|say again|tell again|tell me again|speak again|what did you say|what did u say|what was that|what did you tell|what did you ask|pardon|pardon me|come again|didn't hear|didnt hear|did not hear|didn't catch|didnt catch|can't hear|cant hear|could you repeat|can you repeat|can u repeat|please repeat|repeat please|repeat that|repeat question|ask again|once more|(?:one|1) more time|excuse me|phir se bolo|dobara bolo|kya bola|dobara bataiye|phir se bataiye)\b/i.test(text) || /^(what|sorry|huh)\??$/i.test(text.trim());
    const langMatch = text.match(/\b(hindi|kannada|tamil|telugu|malayalam)\b(?!\s*(?:sandra|chandra|halli|pur|nagar|road|layout))/i);
    const isLangSwitch = !!(langMatch && (/\b(speak|talk|bolo|know|switch|continue|reply|respond)\b/i.test(text) || /\b(?:hindi|kannada|tamil|telugu|malayalam)\s+(?:only|please)\b/i.test(text)));

    if (hasTransferPhrase || hasCallbackPhrase || isBusy || isBoughtOrBroker || isRepeat || isLangSwitch) {
      return this.getNextScriptLine(userText);
    }

    // 3. Explicit "no" on CONFIRM_INTEREST (not interested in looking)
    if (this.currentStep === ScriptStep.CONFIRM_INTEREST && /^\s*(no|nope|nah|not looking|no investment)\b/i.test(text) && !/\b(i said|i told|i shared|i meant)\b/i.test(text)) {
      return this.getNextScriptLine(userText);
    }

    // 4. DONT_KNOW / UNSURE -> 2-step clarify with examples -> mark Undecided + move on
    const isExplicitVague = /\b(don't know|dont know|not sure|no idea|not decided yet|haven't decided|havent decided|confused|maybe|depends|see how|let me see|will think|unsure)\b/i.test(text);
    const hasHardSlotValue = /\b(\d+\s*(?:bhk|bed|cr|crore|lakh|sq|month|year|week|am|pm)|apartment|flat|villa|plot|self|invest|whitefield|hennur|yelahanka|thanisandra|bangalore|ready|under construction|month|week|immediate)\b/i.test(text);
    if (isExplicitVague && !hasHardSlotValue && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep <= ScriptStep.Q8_BOOKING_TIMELINE) {
      return this.getNextScriptLine(userText);
    }

    // 5. CONVERSATIONAL RECALL: "I already told you", "as I said earlier", "change it to", "what about that", "same as before", "what locations do you offer?"
    const isRecallOrContext =
      /\b(already told|i told you|as i said|said earlier|mentioned earlier|change it to|switch it to|what about that|and that one|how much for that|same as before|^same$|what locations)\b/i.test(text) ||
      (/^\s*(?:no+|no,)\s+[a-zA-Z]+/i.test(raw) && !/\b(not sure|not looking|no need|no problem|not interested)\b/i.test(text));
    if (isRecallOrContext) {
      return this.getNextScriptLine(userText);
    }

    return null;
  }

  /**
   * Returns the prompt question for repeating the current step.
   */
  public getRepeatPromptForCurrentStep(): string {
    switch (this.currentStep) {
      case ScriptStep.GREETING:
        return getScriptGreeting(this.data.clientName);
      case ScriptStep.CONFIRM_INTEREST:
        return 'Are you currently looking for any investment options in Real Estate?';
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
    const rawUserInput = (userText || '').trim();
    const beforeSnapshot: Partial<QualificationData> = { ...this.data };
    const res = this._runNextScriptLine(userText);
    if (this.memory.history.length === 0 || this.memory.history[this.memory.history.length - 1].userText !== rawUserInput || this.memory.history[this.memory.history.length - 1].nishaReply !== res.response) {
      this.recordMemoryTurn(rawUserInput, res.response, beforeSnapshot, res.step);
    }
    return res;
  }

  private _runNextScriptLine(userText: string): ScriptLineResult {
    const rawUserInput = (userText || '').trim();
    const hadProfanityOrAnger = containsProfanity(rawUserInput) || /\b(?:are\s+you|you\s+are|you're|ur)\s+(?:a\s+)?(?:mad|stupid|idiot|dumb|moron)\b/i.test(rawUserInput);
    const raw = repairRealEstateStt(sanitizeInput(rawUserInput));
    const text = raw.toLowerCase();
    const prevStep = this.currentStep;
    const beforeSnapshot: Partial<QualificationData> = { ...this.data };
    const finalize = (res: ScriptLineResult): ScriptLineResult => {
      if (this.currentStep !== prevStep) {
        this.clarificationRetriesOnStep = 0;
        this.fragmentRetriesOnStep = 0;
        this.vagueRetriesOnStep = 0;
      }
      this.recordMemoryTurn(rawUserInput, res.response, beforeSnapshot, res.step);
      return res;
    };

    // Pre-extract any inline entities ONLY when an interruptive intent (callback/busy/transfer) is about to short-circuit
    const hasCallbackPhrase = /\b(call me (?:back|later|tomorrow|today|after|in|at|around|evening|morning|afternoon|\d)|call me\b(?!\s+[a-z]{2,10}$)|call back|callback|call later|call tomorrow|call.*evening|call.*morning|your agent.*call|agent.*call me|have.*call me|give me a call|have someone call)\b/i.test(text);
    const hasTransferPhrase = /\b(talk to.*human|real person|connect\s+(?:me\s+)?to|transfer|human agent|manager|senior|someone senior|let me talk)\b/i.test(text);
    const isBusy = /\b(i am busy|i'm busy|im busy|busy|driving|in a meeting|in meeting|can't talk|cant talk|talk later|not a good time|not.*good time|in office|some other time|baad mein)\b/i.test(text);
    if ((hasCallbackPhrase || isBusy || (hasTransferPhrase && !hasCallbackPhrase)) && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep < ScriptStep.BEST_TIME_TO_REACH) {
      this.extractInlineEntities(raw);
    }

    // Slot correction handler moved right after STOP/ANGER below — keep legacy slot-only check disabled here so A3 handles all corrections uniformly.

    // === FULL INTENT LAYER (runs BEFORE slot-filling on EVERY turn; Intent always wins) ===

    // 0. CLARIFY ambiguous STT like "3 way" / "2 way" / "3 weigh" / "3 whey" before slot extraction
    const wayMatch = raw.match(/\b(\d+)\s*(?:way|ways|wey|weigh|whey)\b/i);
    if (wayMatch && !/\b(?:bhk|bed(?:room)?s?)\b/i.test(text)) {
      const n = wayMatch[1];
      return finalize({
        handled: true,
        intent: 'CLARIFY',
        response: `Sorry, just to confirm - did you mean ${n} BHK, or something else?`,
        step: this.currentStep,
      });
    }

    // A. STOP / DND - Highest priority
    const isExplicitDnd = /\b(dnd|do not disturb|do not call|don't call|dont call|never call|stop calling|stop wasting|shut up|stop|remove me|remove my number|delete my number|delete.*number|not interested|no need|don't want|dont want|unsubscribe|trai|report you|don't ever call|dont ever call|mat call karo|phone mat karo|nahi chahiye|nahin chahiye)\b/i.test(rawUserInput.toLowerCase());
    if (isExplicitDnd) {
      this.currentStep = ScriptStep.COMPLETED;
      const isPoliteOptOut = /\b(not interested|no need)\b/i.test(rawUserInput.toLowerCase());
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

    // A2. ANGER / INSULT / PROFANITY - Apologize without ever repeating profanity/insult
    if (hadProfanityOrAnger) {
      const prevBudget = this.data.budget;
      const prevLocation = this.data.preferredLocation;
      const prevBedrooms = this.data.bedrooms;
      const prevSize = this.data.sizeInMind;
      const prevProp = this.data.propertyType;
      const prevPurpose = this.data.purpose;
      const updated = this.extractInlineEntities(raw, true);
      if (updated > 0) {
        const correctedVal =
          (this.data.budget && this.data.budget !== prevBudget ? this.data.budget : null) ||
          (this.data.preferredLocation && this.data.preferredLocation !== prevLocation ? this.data.preferredLocation : null) ||
          (this.data.bedrooms && this.data.bedrooms !== prevBedrooms ? this.data.bedrooms : null) ||
          (this.data.sizeInMind && this.data.sizeInMind !== prevSize ? this.data.sizeInMind : null) ||
          (this.data.propertyType && this.data.propertyType !== prevProp ? this.data.propertyType : null) ||
          (this.data.purpose && this.data.purpose !== prevPurpose ? this.data.purpose : null) ||
          this.data.budget || this.data.preferredLocation || this.data.bedrooms || this.data.sizeInMind || this.data.propertyType;
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        return finalize({
          handled: true,
          intent: 'ANGER_CORRECTION',
          response: `Sorry about that - you meant ${correctedVal}, is that correct? ${this.getQuestionPrompt(nextStep)}`,
          step: nextStep,
          shouldClose: nextStep === ScriptStep.COMPLETED,
        });
      }
      return {
        handled: true,
        intent: 'ANGER_APOLOGY',
        response: `I'm really sorry about that - let me get this right. ${this.getRepeatPromptForCurrentStep()}`,
        step: this.currentStep,
      };
    }

    // A3. CORRECTION INTENT ("no, i said...", "change it to HSR", "no, Thanisandra")
    const isChangeTo = /\b(?:change\s+(?:it\s+)?to|switch\s+(?:it\s+)?to|make\s+it)\b/i.test(raw);
    const isShortNoCorrection = /^\s*(?:no+|no,|nah)\s+([a-zA-Z0-9\s,.-]+)$/i.test(raw) && !/\b(not sure|not looking|no need|no problem|not interested|wrong)\b/i.test(text) && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE;
    const isExplicitCorrection = isChangeTo || isShortNoCorrection ||
      /^\s*(?:no+|no,|nah|actually|arre|sorry)\b.*?\b(?:i said|i told|i shared|i meant|i was saying)\b/i.test(raw) ||
      /\b(?:no,?\s*(?:i said|i told|i shared|i meant|i was saying))\b/i.test(raw);
    if (isExplicitCorrection && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep <= ScriptStep.BEST_TIME_TO_REACH) {
      const afterPhrase = raw.replace(/^.*?\b(?:i said|i told|i shared|i meant|i was saying|change\s+(?:it\s+)?to|switch\s+(?:it\s+)?to|make\s+it|no+|no,|nah)\b[,:\s]*/i, '').trim() || raw;
      const prevSize = this.data.sizeInMind;
      const prevLoc = this.data.preferredLocation;
      const prevBudget = this.data.budget;
      const prevBed = this.data.bedrooms;
      const prevProp = this.data.propertyType;
      const prevPurpose = this.data.purpose;

      const updated = this.extractInlineEntities(afterPhrase, true);
      if (updated > 0) {
        let correctedDisplay = '';
        let changeMsg = '';
        if (this.data.sizeInMind && this.data.sizeInMind !== prevSize) {
          correctedDisplay = this.data.sizeInMind.replace('-', ' to ');
          if (isChangeTo && prevSize) changeMsg = `Got it, changing size from ${prevSize} to ${correctedDisplay}.`;
        } else if (this.data.preferredLocation && this.data.preferredLocation !== prevLoc) {
          correctedDisplay = this.data.preferredLocation;
          if (isChangeTo && prevLoc) changeMsg = `Got it, changing location from ${prevLoc} to ${correctedDisplay}.`;
        } else if (this.data.budget && this.data.budget !== prevBudget) {
          correctedDisplay = this.data.budget.replace('-', ' to ');
          if (isChangeTo && prevBudget) changeMsg = `Got it, changing budget from ${prevBudget} to ${correctedDisplay}.`;
        } else if (this.data.bedrooms && this.data.bedrooms !== prevBed) {
          correctedDisplay = this.data.bedrooms.replace('-', ' to ');
          if (isChangeTo && prevBed) changeMsg = `Got it, changing bedrooms from ${prevBed} to ${correctedDisplay}.`;
        } else if (this.data.propertyType && this.data.propertyType !== prevProp) {
          correctedDisplay = this.data.propertyType;
          if (isChangeTo && prevProp) changeMsg = `Got it, changing property type from ${prevProp} to ${correctedDisplay}.`;
        } else if (this.data.purpose && this.data.purpose !== prevPurpose) {
          correctedDisplay = this.data.purpose;
        } else {
          correctedDisplay = this.data.preferredLocation || this.data.sizeInMind || this.data.budget || this.data.bedrooms || this.data.propertyType || 'that';
        }
        return finalize({
          handled: true,
          intent: 'CORRECTION',
          response: changeMsg || `Sorry - ${correctedDisplay}, got it. Is that right?`,
          step: this.currentStep,
        });
      }
      if (!isShortNoCorrection) {
        return finalize({
          handled: true,
          intent: 'CORRECTION',
          response: `Sorry about that, let me correct it - ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
        });
      }
    }

    // A6. CONVERSATIONAL RECALL & CONTEXT FOLLOW-UPS
    // 1) "What about that?" / "And that one?" / "How much for that?"
    if (/\b(what about that|and that one|how much for that|details (?:for|about) that)\b/i.test(text) && this.memory.lastMentionedSlot) {
      const last = this.memory.lastMentionedSlot;
      return finalize({
        handled: true,
        intent: 'CONTEXT_RECALL',
        response: `For ${last.value}, our team can provide exact options and pricing. ${this.getRepeatPromptForCurrentStep()}`,
        step: this.currentStep,
      });
    }

    // 2) "Same as before" / "Same"
    if (/^\s*(?:same as before|same)\s*[.!?]*$/i.test(text) && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep <= ScriptStep.Q8_BOOKING_TIMELINE) {
      const stepToField: Partial<Record<ScriptStep, keyof QualificationData>> = {
        [ScriptStep.Q1_PROPERTY_TYPE]: 'propertyType',
        [ScriptStep.Q2_BEDROOMS]: 'bedrooms',
        [ScriptStep.Q3_SIZE]: 'sizeInMind',
        [ScriptStep.Q4_PURPOSE]: 'purpose',
        [ScriptStep.Q5_BUDGET]: 'budget',
        [ScriptStep.Q6_LOCATION]: 'preferredLocation',
        [ScriptStep.Q7_CONSTRUCTION_STATUS]: 'constructionStatus',
        [ScriptStep.Q8_BOOKING_TIMELINE]: 'bookingTimeline',
      };
      const field = stepToField[this.currentStep];
      const recalled = (field && (this.memory.lastPreviousValues[field] || this.data[field])) ||
        (this.currentStep === ScriptStep.Q5_BUDGET ? (this.memory.lastPreviousValues.budget || this.data.budget || '2 Crore') : this.memory.lastMentionedSlot?.value);
      if (field && recalled) {
        (this.data as any)[field] = recalled;
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        return finalize({
          handled: true,
          intent: 'CONTEXT_RECALL',
          response: `Same as before, ${recalled}, got it. ${this.getQuestionPrompt(nextStep)}`,
          step: nextStep,
          shouldClose: nextStep === ScriptStep.COMPLETED,
        });
      }
    }

    // 3) Asking about locations when location is already in memory ("what locations do you offer?", "ask location")
    if (/\b(what locations|which locations|ask location)\b/i.test(text) && this.data.preferredLocation) {
      const nextStep = this.getNextUnansweredStep();
      this.currentStep = nextStep;
      return finalize({
        handled: true,
        intent: 'CONTEXT_RECALL',
        response: `You mentioned ${this.data.preferredLocation} earlier - should I look around ${this.data.preferredLocation}? ${this.getQuestionPrompt(nextStep)}`,
        step: nextStep,
        shouldClose: nextStep === ScriptStep.COMPLETED,
      });
    }

    // A4. COMPLAINT / META-COMMENT INTENT ("you did not ask me for my location", "why are you asking ready to move for plot?")
    if (/\b(why are you asking|you did not ask|you didn't ask|you keep asking|you're not asking|you forgot|when it's a plot,?\s*how does it matter|when you're telling me it's a plot)\b/i.test(raw)) {
      if (/\b(location|where)\b/i.test(text)) {
        this.currentStep = ScriptStep.Q6_LOCATION;
        return {
          handled: true,
          intent: 'COMPLAINT_META',
          response: "You're right, sorry - which location do you prefer?",
          step: ScriptStep.Q6_LOCATION,
        };
      }
      if (/\b(plot|ready to move|under construction|how does it matter|construction)\b/i.test(text)) {
        if (/\bplot\b/i.test(text)) {
          this.data.propertyType = 'Plot';
        }
        this.currentStep = ScriptStep.Q6_LOCATION;
        return finalize({
          handled: true,
          intent: 'COMPLAINT_META',
          response: `You're right, for a plot that doesn't apply - let's skip that. ${this.getQuestionPrompt(ScriptStep.Q6_LOCATION)}`,
          step: ScriptStep.Q6_LOCATION,
        });
      }
      return {
        handled: true,
        intent: 'COMPLAINT_META',
        response: `You're right, sorry about that - ${this.getRepeatPromptForCurrentStep()}`,
        step: this.currentStep,
      };
    }

    // A5. EXPLAIN / HELP INTENT ("can you help me understand everything?", "give me options for a villa")
    if (/\b(help me understand|explain|tell me more|give me.*options?|what are.*options|what.*mean|how does.*work)\b/i.test(text)) {
      const optProp = text.match(/\b(villa|villas|apartment|apartments|flat|flats|plot|plots)\b/i);
      if (optProp) {
        const pNorm = /villa/i.test(optProp[1]) ? 'Villa' : /plot/i.test(optProp[1]) ? 'Plot' : 'Apartment';
        this.data.propertyType = pNorm;
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        return finalize({
          handled: true,
          intent: 'EXPLAIN_CHOICE',
          response: `${pNorm}, wonderful choice! ${this.getQuestionPrompt(nextStep)}`,
          step: nextStep,
        });
      }
      return {
        handled: true,
        intent: 'EXPLAIN',
        response: 'Apartment is ready flat to live in, Plot is land you build on later, Villa is independent house with more space. Which of those sounds closer to what you want - apartment, plot, or villa?',
        step: this.currentStep,
      };
    }

    // B. WRONG NUMBER / NOT THE PERSON
    const hasIntroducedNameAtGreeting = this.currentStep === ScriptStep.GREETING && /\b(?:this is|i am|im|i'm|my name is)\s+([a-zA-Z]+)\b/i.test(raw);
    if (!hasIntroducedNameAtGreeting && (/\b(wrong number|you.*wrong)\b/i.test(text) || (this.currentStep > ScriptStep.GREETING && /\b(not eric)\b/i.test(text)))) {
      this.currentStep = ScriptStep.COMPLETED;
      return finalize({
        handled: true,
        intent: 'WRONG_NUMBER',
        response: 'Sorry for the trouble. Have a wonderful day ahead! Goodbye.',
        step: ScriptStep.COMPLETED,
        shouldClose: true,
      });
    }
    if (this.currentStep === ScriptStep.CONFIRM_INTEREST && /\b(who is this|who are you|who is calling|who's calling)\b/i.test(text)) {
      return {
        handled: true,
        response: 'I am Nisha Prasad, Property Advisor, calling regarding real estate investment options. Are you currently looking for any investment options in Real Estate?',
        step: ScriptStep.CONFIRM_INTEREST,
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

    // K. LANGUAGE SWITCH (ignore locality mishearings like "Tamil Sandra")
    const langMatch = text.match(/\b(hindi|kannada|tamil|telugu|malayalam)\b(?!\s*(?:sandra|chandra|halli|pur|nagar|road|layout))/i);
    if (langMatch && (/\b(speak|talk|bolo|know|switch|continue|reply|respond)\b/i.test(text) || /\b(?:hindi|kannada|tamil|telugu|malayalam)\s+(?:only|please)\b/i.test(text))) {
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

    // Frustration / repetition complaint ("I already told you", "I already told you budget", "as I said earlier")
    if (/\b(already told|keep asking|repeating|same thing|asking same|why you asking|told you na|i told you|as i said|said earlier)\b/i.test(text) && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep <= ScriptStep.Q8_BOOKING_TIMELINE) {
      this.extractInlineEntities(raw, true);
      // Check if caller is referring to a specific slot already in memory
      const recallMap: Array<{ re: RegExp; field: keyof QualificationData; label: string }> = [
        { re: /\b(budget|price|cost)\b/i, field: 'budget', label: 'budget' },
        { re: /\b(location|area|place)\b/i, field: 'preferredLocation', label: 'location' },
        { re: /\b(size|sq\s*ft|square)\b/i, field: 'sizeInMind', label: 'size' },
        { re: /\b(bhk|bedroom|bedrooms)\b/i, field: 'bedrooms', label: 'bedrooms' },
        { re: /\b(purpose|self use|investment)\b/i, field: 'purpose', label: 'purpose' },
        { re: /\b(type|apartment|plot|villa)\b/i, field: 'propertyType', label: 'property type' },
      ];
      for (const item of recallMap) {
        if (item.re.test(text) && this.data[item.field]) {
          const val = String(this.data[item.field]);
          const nextStep = this.getNextUnansweredStep();
          this.currentStep = nextStep;
          return finalize({
            handled: true,
            intent: 'CONTEXT_RECALL',
            response: `You're right, you mentioned ${item.label} earlier - ${val}. Sorry about that, moving on. ${this.getQuestionPrompt(nextStep)}`,
            step: nextStep,
            shouldClose: nextStep === ScriptStep.COMPLETED,
          });
        }
      }
      if (this.currentStep === ScriptStep.Q1_PROPERTY_TYPE && !this.data.propertyType) this.data.propertyType = 'Undecided';
      else if (this.currentStep === ScriptStep.Q2_BEDROOMS && !this.data.bedrooms) this.data.bedrooms = 'Undecided';
      else if (this.currentStep === ScriptStep.Q3_SIZE && !this.data.sizeInMind) this.data.sizeInMind = 'Undecided';
      else if (this.currentStep === ScriptStep.Q4_PURPOSE && !this.data.purpose) this.data.purpose = 'Undecided';
      else if (this.currentStep === ScriptStep.Q5_BUDGET && !this.data.budget) this.data.budget = 'Undecided';
      else if (this.currentStep === ScriptStep.Q6_LOCATION && !this.data.preferredLocation) this.data.preferredLocation = 'Undecided';
      else if (this.currentStep === ScriptStep.Q7_CONSTRUCTION_STATUS && !this.data.constructionStatus) this.data.constructionStatus = 'Undecided';
      else if (this.currentStep === ScriptStep.Q8_BOOKING_TIMELINE && !this.data.bookingTimeline) this.data.bookingTimeline = 'Undecided';
      const nextStep = this.getNextUnansweredStep();
      this.currentStep = nextStep;
      return finalize({
        handled: true,
        intent: 'DONT_KNOW_MOVED_ON',
        response: `I apologize for repeating myself! ${this.getQuestionPrompt(nextStep)}`,
        step: nextStep,
        shouldClose: nextStep === ScriptStep.COMPLETED,
      });
    }

    // H. DONT_KNOW / UNSURE / VAGUE (do NOT force-fit into slot; clarify once, then mark Undecided)
    const startsWithFillerVague = /^(honestly|basically|actually|well|so|arey)\b/i.test(text) && /\b(don't know|dont know|not sure|no idea|see how|let me see|maybe|depends|confused|will think)\b/i.test(text);
    const isExplicitVague = /\b(don't know|dont know|not sure|no idea|not decided yet|haven't decided|havent decided|confused|maybe|depends|see how|let me see|will think)\b/i.test(text);
    const hasHardSlotValue = /\b(\d+\s*(?:bhk|bed|cr|crore|lakh|sq|month|year|week|am|pm)|apartment|flat|villa|plot|self|invest|whitefield|hennur|bangalore|ready|under construction|month|week|immediate)\b/i.test(text);
    if ((startsWithFillerVague || isExplicitVague) && !hasHardSlotValue && this.currentStep >= ScriptStep.Q1_PROPERTY_TYPE && this.currentStep <= ScriptStep.Q8_BOOKING_TIMELINE) {
      this.vagueRetriesOnStep++;
      if (this.vagueRetriesOnStep < 2) {
        const clarifyMap: Partial<Record<ScriptStep, string>> = {
          [ScriptStep.Q1_PROPERTY_TYPE]: 'No problem at all. Just to help - apartment is a flat in a building, plot is land, villa is an independent house. Which of those feels closer, or should I explain more?',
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
        response: `No worries, I'll mark that as undecided for now and we can come back to it. ${this.getQuestionPrompt(nextStep)}`,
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
      // Check if caller introduced themselves with a name (e.g. "hi yes this is Patrick", "I am Patrick", "Patrick here", "Not Eric, Patrick")
      const nameMatch = raw.match(/\b(?:this is|i am|im|i'm|it's|its|my name is|speaking)\s+([a-zA-Z]+)\b/i) ||
                        raw.match(/\bnot\s+[a-zA-Z]+,?\s+(?:i'?m\s+)?([a-zA-Z]+)\b/i) ||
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
          this.awaitingNameAfterNo = false;
          this.currentStep = ScriptStep.CONFIRM_INTEREST;
          return {
            handled: true,
            response: 'No problem! Just wanted to know, are you currently looking for any investment options in Real Estate?',
            step: ScriptStep.CONFIRM_INTEREST,
          };
        }
      }

      if (/\b(who is this|who are you|who is calling|who's calling)\b/i.test(text)) {
        this.awaitingNameAfterNo = false;
        this.currentStep = ScriptStep.CONFIRM_INTEREST;
        return {
          handled: true,
          response: 'I am Nisha Prasad, Property Advisor, calling regarding real estate investment options. Are you currently looking for any investment options in Real Estate?',
          step: ScriptStep.CONFIRM_INTEREST,
        };
      }

      const isIdentityConfirmed = /\b(yes|yeah|yep|ha|haan|hanji|speaking|this is|i am|correct|right|tell me)\b/i.test(text);
      if (isOffScriptQuery(text) && !isIdentityConfirmed && !extractedName) {
        return {
          handled: false,
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: getScriptGreeting(this.data.clientName),
        };
      }

      this.awaitingNameAfterNo = false;
      this.currentStep = ScriptStep.CONFIRM_INTEREST;
      return {
        handled: true,
        response: 'Great to connect with you! Just wanted to know, are you currently looking for any investment options in Real Estate?',
        step: ScriptStep.CONFIRM_INTEREST,
      };
    }

    // Step 1 -> Step 2 (Interest confirmed: "Yes", "I am looking", "Looking for property")
    if (this.currentStep === ScriptStep.CONFIRM_INTEREST) {
      const isNegative = /\b(no|not|nah|nope|not looking|no investment)\b/i.test(text);
      if (isNegative) {
        this.currentStep = ScriptStep.COMPLETED;
        return {
          handled: true,
          response: 'I completely understand. Thank you for your time, have a wonderful day ahead. Goodbye!',
          step: ScriptStep.COMPLETED,
          shouldClose: true,
        };
      }

      const isAffirmative = /\b(yes|yeah|yep|ha|haan|hanji|looking|interested|sure|definitely|want to invest|investing|buying|apartment|flat|villa|plot|tell me options|show me options|what options|options)\b/i.test(text);
      if (isOffScriptQuery(text) && !isAffirmative) {
        return {
          handled: false,
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'Are you currently looking for any investment options in Real Estate?',
        };
      }

      this.data.isLooking = true;

      // Extract all upfront entities (e.g., "I'm looking for a 3 BHK, around 1,800 sq. ft. in Thanisandra")
      const extractedCount = this.extractInlineEntities(raw);
      if (extractedCount >= 2 || (extractedCount >= 1 && this.data.propertyType)) {
        this.clarificationRetriesOnStep = 0;
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        const ackParts = [this.data.bedrooms || this.data.propertyType, this.data.sizeInMind, this.data.preferredLocation, this.data.budget].filter(Boolean);
        return {
          handled: true,
          response: `${ackParts.join(', ')}, got it. ${this.getQuestionPrompt(nextStep)}`,
          step: nextStep,
          shouldClose: nextStep === ScriptStep.COMPLETED,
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
            response: 'Would that be for your self use, or for investing?',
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
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'Are you looking for an apartment, plot or villas?',
        };
      }

      // Handle "not sure... anything between a plot and an apartment" / multi-type before single-type extraction
      const hasPlot = /\b(plot|plots|plotting|land)\b/i.test(text);
      const hasVilla = /\b(villa|villas)\b/i.test(text);
      const hasApt = /\b(apartment|apartments|flat|flats)\b/i.test(text);
      const multiTypes = [hasPlot ? 'Plot' : null, hasApt ? 'Apartment' : null, hasVilla ? 'Villa' : null].filter(Boolean) as string[];
      if (multiTypes.length >= 2) {
        this.clarificationRetriesOnStep = 0;
        this.data.propertyType = multiTypes.join(' / ');
        const isUnsureStart = /^\s*(not sure|don't know|dont know|confused|maybe)\b/i.test(text);
        if (isUnsureStart) {
          return {
            handled: true,
            response: `No problem - are you leaning more towards ${multiTypes[0].toLowerCase()}, or ${multiTypes[1].toLowerCase()}?`,
            step: this.currentStep,
          };
        }
        this.currentStep = ScriptStep.Q2_BEDROOMS;
        return {
          handled: true,
          response: `${multiTypes.join(' or ')} - both work, got it. How many bedrooms are you looking for?`,
          step: ScriptStep.Q2_BEDROOMS,
        };
      }

      // Check for multi-entity answers (e.g. "I want a 2BHK in Whitefield under 1Cr")
      const extractedCount = this.extractInlineEntities(raw);
      if (extractedCount >= 2 && this.data.propertyType) {
        this.clarificationRetriesOnStep = 0;
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        const locDisplay = this.data.preferredLocation
          ? (() => {
              const z = normalizeLocation(this.data.preferredLocation).zone;
              return z && z !== this.data.preferredLocation && z !== 'Bangalore' && z !== 'Open to locations'
                ? `${this.data.preferredLocation}, ${z}`
                : this.data.preferredLocation;
            })()
          : null;
        const summaryToken = [this.data.propertyType, this.data.bedrooms, this.data.sizeInMind, locDisplay, this.data.budget].filter(Boolean).join(', ') || this.data.propertyType;
        return {
          handled: true,
          response: `${summaryToken}, got it. ${this.getQuestionPrompt(nextStep)}`,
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
      this.data.propertyType = /\b(plot|plots|plotting|land)\b/i.test(text)
        ? 'Plot'
        : /\b(villa|villas)\b/i.test(text)
          ? 'Villa'
          : /\b(apartment|apartments|flat|flats|\d+\s*bhk)\b/i.test(text)
            ? 'Apartment'
            : 'Flexible';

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
        const bhkCleanMatch = raw.match(/\b(\d+)\s*bhk\b/i);
      this.data.bedrooms = bhkCleanMatch ? `${bhkCleanMatch[1]} BHK` : raw;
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
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'How many bedrooms are you looking for?',
        };
      }

      const extractedCount = this.extractInlineEntities(raw);
      if (extractedCount >= 2 && this.data.bedrooms) {
        this.clarificationRetriesOnStep = 0;
        const nextStep = this.getNextUnansweredStep();
        this.currentStep = nextStep;
        const bedAck = this.data.bedrooms.includes('-')
          ? `${this.data.bedrooms.replace('-', ' to ').replace(/\s*bhk/i, ' bedrooms')}, got it!`
          : `${[this.data.bedrooms, this.data.sizeInMind, this.data.preferredLocation, this.data.budget].filter(Boolean).join(', ')}, got it!`;
        return {
          handled: true,
          response: `${bedAck} ${this.getQuestionPrompt(nextStep)}`,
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
      const bhkRange = raw.match(/\b(\d+)\s*(?:to|-|–|and)\s*(\d+)\s*(?:bhk|bed(?:room)?s?)\b/i);
      const bhkCleanMatch = raw.match(/\b(\d+)\s*bhk\b/i) || raw.match(/\b(\d+)\s*bed/i);
      let ack = 'Flexible on bedrooms.';
      if (bhkRange) {
        this.data.bedrooms = `${bhkRange[1]}-${bhkRange[2]} BHK`;
        ack = `${bhkRange[1]} to ${bhkRange[2]} bedrooms, got it!`;
      } else if (bhkCleanMatch) {
        this.data.bedrooms = `${bhkCleanMatch[1]} BHK`;
        ack = `${this.data.bedrooms}, noted.`;
      } else if (/\bstudio\b/i.test(text)) {
        this.data.bedrooms = '1 BHK';
        ack = '1 BHK, noted.';
      } else {
        this.data.bedrooms = 'Flexible';
        ack = 'Flexible on bedrooms.';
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
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'Any particular size in mind?',
        };
      }
      this.extractInlineEntities(raw);
      const sizeOnlyRaw = raw.replace(/\b\d+(?:\.\d+)?\s*(?:bhk|bed(?:room)?s?|cr|crore|crores|lakh|lakhs|lac|lacs)\b/gi, '');
      const sizeOnlyText = sizeOnlyRaw.toLowerCase();
      const hasSize = /\b(\d{3,}|big|small|compact|spacious|large|any|standard|not sure|dont know|don't know|anything|nothing|nothing in mind|no idea|no preference|open|flexible|whatever)\b/i.test(sizeOnlyText) ||
        /\b\d+\s*(?:sq\s*ft|sqft|sft|square\s*feet|feet|sq\s*yd|sqyd)\b/i.test(sizeOnlyText);
      if (!hasSize && /\b(sq\s*ft|sqft|sft|square\s*feet|feet)\b/i.test(sizeOnlyText) && this.clarificationRetriesOnStep < 1) {
        this.clarificationRetriesOnStep++;
        return {
          handled: true,
          response: 'How many square feet are you looking for, roughly?',
          step: this.currentStep,
        };
      }
      if (!hasSize && isOffScriptQuery(text)) {
        return {
          handled: false,
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'Any particular size in mind?',
        };
      }
      if (!hasSize && this.clarificationRetriesOnStep < 1) {
        this.clarificationRetriesOnStep++;
        const locNote = this.data.preferredLocation ? `${this.data.preferredLocation}, got it. ` : '';
        return {
          handled: true,
          response: `${locNote}Any particular size in square feet, such as 1,200 or 1,800 sq ft?`,
          step: this.currentStep,
        };
      }

      let ack = 'Understood!';
      if (/\b(any|anything|nothing|nothing in mind|no preference|not sure|dont know|don't know|no idea|open|standard|flexible|whatever)\b/i.test(sizeOnlyText)) {
        this.data.sizeInMind = 'Flexible';
        ack = 'Flexible on the size, got it!';
      } else if (/\d+/.test(sizeOnlyText)) {
        const rangeMatch = sizeOnlyRaw.match(/(\d+[\d,]*)\s*(?:to|-|–|and)\s*(\d+[\d,]*)\s*(sq\s*ft|sqft|sft|square\s*feet|feet|sq\s*yd|sqyd)?/i);
        const numMatch = sizeOnlyRaw.match(/(\d+[\d,]*)\s*(sq\s*ft|sqft|sft|square\s*feet|feet|sq\s*yd|sqyd)?/i);
        if (rangeMatch) {
          const unit = rangeMatch[3] && /yd/i.test(rangeMatch[3]) ? 'sq yd' : 'sq ft';
          this.data.sizeInMind = `${rangeMatch[1].replace(/,/g, '')}-${rangeMatch[2].replace(/,/g, '')} ${unit}`;
          ack = `${rangeMatch[1].replace(/,/g, '')} to ${rangeMatch[2].replace(/,/g, '')} ${unit}, is that right?`;
        } else if (numMatch && numMatch[1] && (numMatch[2] || parseInt(numMatch[1].replace(/,/g, ''), 10) >= 100)) {
          const unit = numMatch[2] && /yd/i.test(numMatch[2]) ? 'sq yd' : 'sq ft';
          this.data.sizeInMind = `${numMatch[1].replace(/,/g, '')} ${unit}`;
          ack = `${this.data.sizeInMind}, noted!`;
        } else {
          this.data.sizeInMind = 'Flexible';
          ack = 'Noted on the size!';
        }
      } else if (/\b(big|spacious|large)\b/i.test(text)) {
        this.data.sizeInMind = 'Spacious';
        ack = 'A spacious layout, wonderful!';
      } else if (/\b(small|compact)\b/i.test(text)) {
        this.data.sizeInMind = 'Compact';
        ack = 'A compact layout, got it!';
      } else {
        this.data.sizeInMind = 'Flexible';
      }

      this.extractInlineEntities(raw);
      this.clarificationRetriesOnStep = 0;
      const nextStep = this.getNextUnansweredStep();
      this.currentStep = nextStep;
      return {
        handled: true,
        response: `${ack} ${this.getQuestionPrompt(nextStep)}`,
        step: nextStep,
        shouldClose: nextStep === ScriptStep.COMPLETED,
      };
    }

    // Step 5 -> Step 6 (Q4 answered -> Q5 Budget)
    if (this.currentStep === ScriptStep.Q4_PURPOSE) {
      this.extractInlineEntities(raw);
      const hasPurpose = /\b(self|use|live|living|family|own|invest|investment|rent|rental|roi|both|either|any|not sure|dont know|don't know)\b/i.test(text);
      if (!hasPurpose && isOffScriptQuery(text)) {
        return {
          handled: false,
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'Is it for self use or investment?',
        };
      }
      if (!hasPurpose && this.clarificationRetriesOnStep < 1) {
        this.clarificationRetriesOnStep++;
        return {
          handled: true,
          response: "Sorry, I didn't catch that - is it for self use or investment?",
          step: this.currentStep,
        };
      }

      let ack = 'Got it.';
      if (/\b(both|either)\b/i.test(text)) {
        this.data.purpose = 'Both';
        ack = 'Both self use and investment, got it.';
      } else if (text.includes('self') || text.includes('live') || text.includes('family') || text.includes('own')) {
        this.data.purpose = 'Self use';
        ack = 'Self use, got it.';
      } else if (text.includes('invest') || text.includes('rent') || text.includes('roi')) {
        this.data.purpose = 'Investment';
        ack = 'Investment, got it.';
      } else {
        this.data.purpose = 'Flexible';
        ack = 'Open on the purpose, got it.';
      }

      this.clarificationRetriesOnStep = 0;
      const nextStep = this.getNextUnansweredStep();
      this.currentStep = nextStep;
      return {
        handled: true,
        response: `${ack} ${this.getQuestionPrompt(nextStep)}`,
        step: nextStep,
        shouldClose: nextStep === ScriptStep.COMPLETED,
      };
    }

    // Step 6 -> Step 7 (Q5 answered -> Q6 Location)
    if (this.currentStep === ScriptStep.Q5_BUDGET) {
      const hasBudget = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|lakh|lakhs|lac|lacs|cr|crore|crores|k|thousand|million|flexible|depends|not decided|not fixed|haven't decided|havent decided|not sure|dont know|don't know|nothing|nothing in mind|no budget|no limit|no preference|any|open|whatever|anything)\b/i.test(text);
      if (!hasBudget) {
        if (isOffScriptQuery(text)) {
          return {
            handled: false,
            intent: 'QUESTION_BACK',
            response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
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
        this.data.budget = 'Flexible';
        const nextStepFallback = this.getNextUnansweredStep();
        this.currentStep = nextStepFallback;
        return finalize({
          handled: true,
          response: `Flexible on the budget, got it. ${this.getQuestionPrompt(nextStepFallback)}`,
          step: nextStepFallback,
          shouldClose: nextStepFallback === ScriptStep.COMPLETED,
        });
      }

      this.clarificationRetriesOnStep = 0;
      const budgetText = raw.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+(?:\.\d+)?)\s*(?:year|yr|years|yrs)\b/gi, (_m, n: string) => `${WORD_TO_DIGIT[n.toLowerCase()] || n} crore`);
      const crLakhCombo = budgetText.match(/(\d+(?:\.\d+)?)\s*(?:crore|crores|cr)\s+(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)/i);
      const crClean = budgetText.match(/(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*(?:crore|crores|cr)/i) || budgetText.match(/(\d+(?:\.\d+)?)\s*(?:crore|crores|cr)\b/i);
      const lakhClean = budgetText.match(/(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)/i) || budgetText.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)\b/i);
      const bareRange = budgetText.match(/\b(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)\b/);

      let ack = 'Flexible on the budget, got it.';
      if (/\b(flexible|depends|not decided|not fixed|haven't decided|havent decided|no limit|no budget|nothing|nothing in mind|no preference|open|not sure|dont know|don't know|any|whatever|anything)\b/i.test(text)) {
        this.data.budget = 'Flexible';
        ack = 'Flexible on the budget, got it.';
      } else if (crLakhCombo) {
        this.data.budget = `${crLakhCombo[1]} Crore ${crLakhCombo[2]} Lakhs`;
        ack = `Got it, around ${this.data.budget} - is that right?`;
      } else if (crClean) {
        this.data.budget = crClean[2] ? `${crClean[1]} to ${crClean[2]} Crore` : `${crClean[1]} Crore`;
        ack = `Got it, around ${this.data.budget} - is that right?`;
      } else if (lakhClean) {
        this.data.budget = lakhClean[2] ? `${lakhClean[1]} to ${lakhClean[2]} Lakhs` : `${lakhClean[1]} Lakhs`;
        ack = `Got it, around ${this.data.budget} - is that right?`;
      } else if (bareRange) {
        this.data.budget = `${bareRange[1]} to ${bareRange[2]} Crore`;
        ack = `Got it, around ${this.data.budget} - is that right?`;
      } else {
        const bareNum = budgetText.match(/\b(\d+(?:\.\d+)?)\b/);
        if (bareNum) {
          const val = parseFloat(bareNum[1]);
          this.data.budget = val >= 15 ? `${bareNum[1]} Lakhs` : `${bareNum[1]} Crore`;
          ack = `Got it, around ${this.data.budget} - is that right?`;
        } else {
          this.data.budget = 'Flexible';
          ack = 'Flexible on the budget, got it.';
        }
      }

      const nextStep = this.getNextUnansweredStep();
      this.currentStep = nextStep;
      return {
        handled: true,
        response: `${ack} ${this.getQuestionPrompt(nextStep)}`,
        step: nextStep,
        shouldClose: nextStep === ScriptStep.COMPLETED,
      };
    }

    // Step 7 -> Step 8 (Q6 answered -> Q7 Ready to move in or under construction)
    if (this.currentStep === ScriptStep.Q6_LOCATION) {
      if (isOffScriptQuery(text)) {
        return {
          handled: false,
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'Which location do you prefer?',
        };
      }

      const locInfo = normalizeLocation(raw);
      let ack = 'Anywhere in Bangalore, got it.';
      if (locInfo.matches.length >= 2) {
        this.data.preferredLocation = `${locInfo.matches.join(' or ')}, ${locInfo.zone}`;
        ack = `${this.data.preferredLocation}, got it.`;
      } else if (locInfo.canonical === 'Anywhere in Bangalore') {
        this.data.preferredLocation = 'Anywhere in Bangalore';
        ack = 'Anywhere in Bangalore, got it.';
      } else if (locInfo.canonical) {
        this.data.preferredLocation = locInfo.canonical === locInfo.zone || locInfo.zone === 'Bangalore'
          ? locInfo.canonical
          : `${locInfo.canonical}, ${locInfo.zone}`;
        ack = `${this.data.preferredLocation}, got it.`;
      } else {
        const cleanLoc = raw.replace(/^(?:in|at|around|near|prefer|looking for)\s+/i, '').replace(/[^a-zA-Z\s]/g, '').trim();
        if (cleanLoc.length >= 2 && cleanLoc.length <= 25 && cleanLoc.split(/\s+/).length <= 3) {
          const titled = cleanLoc.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
          this.data.preferredLocation = titled;
          ack = `${titled}, got it.`;
        } else {
          return {
            handled: true,
            response: "Sorry, I didn't catch that location - could you repeat?",
            step: this.currentStep,
          };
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
      this.extractInlineEntities(raw);
      const hasStatus = /\b(ready|move|under|construction|new|completed|launch|pre-launch|ongoing|any|anything|either|both|not sure|dont know|don't know|flexible)\b/i.test(text);
      if (!hasStatus && isOffScriptQuery(text)) {
        return {
          handled: false,
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'Are you looking for ready to move in or under construction?',
        };
      }
      if (!hasStatus && this.clarificationRetriesOnStep < 1) {
        this.clarificationRetriesOnStep++;
        return {
          handled: true,
          response: 'Are you looking for ready to move in, or under construction?',
          step: this.currentStep,
        };
      }

      let ack = 'Open to either construction status, got it.';
      if (/\b(any|either|both|no preference|flexible|dont mind|don't mind)\b/i.test(text)) {
        this.data.constructionStatus = 'Flexible';
        ack = 'Open to either construction status, got it.';
      } else if (text.includes('ready')) {
        this.data.constructionStatus = 'Ready to move in';
        ack = 'Ready to move in, got it.';
      } else if (text.includes('under') || text.includes('construction') || text.includes('launch')) {
        this.data.constructionStatus = 'Under construction';
        ack = 'Under construction, got it.';
      } else {
        this.data.constructionStatus = 'Flexible';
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
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'How soon are you looking to book?',
        };
      }

      const isAfterVisit = /\b(see the property|site visit|after visit|based on that|let you know)\b/i.test(text);
      let ack = 'Noted on the timeline.';
      if (isAfterVisit) {
        this.data.bookingTimeline = 'After site visit';
        ack = 'After seeing the property, understood.';
      } else if (/\b(immediate|immediately|asap|now|this week)\b/i.test(text)) {
        this.data.bookingTimeline = 'Immediate';
        ack = 'Immediate booking, got it.';
      } else if (/\b(within a month|this month|next month|1 month|one month|month)\b/i.test(text)) {
        this.data.bookingTimeline = 'Within a month';
        ack = 'Within a month, got it.';
      } else if (/\b(3 months|three months|6 months|six months|next year|year)\b/i.test(text)) {
        this.data.bookingTimeline = /\bnext year|year\b/i.test(text) ? 'Next year' : /\b6\b|six/i.test(text) ? '6 months' : 'Within 3 months';
        ack = `${this.data.bookingTimeline}, got it.`;
      } else {
        this.data.bookingTimeline = 'Flexible';
        ack = 'Noted on the timeline.';
      }

      const nextStep = this.getNextUnansweredStep();
      this.currentStep = nextStep;
      return {
        handled: true,
        response: `${ack} ${this.getQuestionPrompt(nextStep)}`,
        step: nextStep,
      };
    }

    // Step 10 -> Step 11 (Best time answered -> Conclusion)
    if (this.currentStep === ScriptStep.BEST_TIME_TO_REACH) {
      const hasTime = /\b(morning|afternoon|evening|night|tomorrow|today|weekend|saturday|sunday|monday|tuesday|wednesday|thursday|friday|\d+\s*(am|pm|o'clock)|call|anytime|any\s*time|later|5pm|6pm|11am|10am|noon|\d+)\b/i.test(text);
      if (!hasTime && isOffScriptQuery(text)) {
        return {
          handled: false,
          intent: 'QUESTION_BACK',
          response: `Good question - our team can share exact details on that. For now, ${this.getRepeatPromptForCurrentStep()}`,
          step: this.currentStep,
          currentQuestion: 'May I know what is the best time for us to reach you at?',
        };
      }
      if (!hasTime) {
        return {
          handled: true,
          response: 'Our team can share all project details with you. What time works best for them to call you?',
          step: this.currentStep,
        };
      }

      this.data.bestTimeToReach = raw;
      this.currentStep = ScriptStep.COMPLETED;
      const summaryParts = [
        this.data.propertyType ? this.data.propertyType : null,
        this.data.bedrooms ? this.data.bedrooms : null,
        this.data.sizeInMind ? this.data.sizeInMind.replace('-', ' to ') : null,
        this.data.budget ? `budget ${this.data.budget.replace('-', ' to ').replace(/(\d)\s*cr\b/gi, '$1 Crore')}` : null,
        this.data.preferredLocation ? this.data.preferredLocation : null,
        this.data.bookingTimeline ? `looking ${this.data.bookingTimeline}` : null,
      ].filter(Boolean);
      const confirmSummary = summaryParts.length > 0
        ? ` Just to confirm - ${summaryParts.join(', ')}.`
        : '';
      return {
        handled: true,
        response: `Perfect! We will reach out to you then.${confirmSummary} Thank you so much, and have a wonderful day! Goodbye.`,
        step: ScriptStep.COMPLETED,
        shouldClose: true,
      };
    }

    // Completed
    return {
      handled: true,
      response: 'Thank you for your time! Have a wonderful day. Goodbye!',
      step: ScriptStep.COMPLETED,
      shouldClose: true,
    };
  }
}
