import 'dotenv/config';
import { ScriptEngine, ScriptStep, repairRealEstateStt, normalizeBudgetSpeech, getScriptGreeting } from '../src/pipeline/script_engine.js';
import { sanitizeBeforeTts } from '../src/pipeline/session.js';

interface TestCase {
  id: number;
  category: string;
  run: () => { pass: boolean; reason?: string };
}

const MUST_NOT_CONTAIN = ['Got it, noted', 'Open to either', 'Actually', 'Directly', 'there'];

function checkMustNot(resp: string, extraAllowed: string[] = []): string | null {
  for (const bad of MUST_NOT_CONTAIN) {
    if (extraAllowed.includes(bad)) continue;
    // Allow "there" inside "are there" or "there?" only if not "with there"
    if (bad === 'there') {
      if (/\bwith there\b/i.test(resp)) return `Contains "with there": "${resp}"`;
      continue;
    }
    if (resp.toLowerCase().includes(bad.toLowerCase())) {
      return `Contains forbidden "${bad}": "${resp}"`;
    }
  }
  return null;
}

function advanceTo(step: ScriptStep): ScriptEngine {
  const e = new ScriptEngine('Eric Dsouza');
  if (step >= ScriptStep.CONFIRM_INTEREST) e.getNextScriptLine('Yes');
  if (step >= ScriptStep.Q1_PROPERTY_TYPE) e.getNextScriptLine('Yes, I am looking');
  if (step >= ScriptStep.Q2_BEDROOMS) e.getNextScriptLine('Apartment');
  if (step >= ScriptStep.Q3_SIZE) e.getNextScriptLine('2 BHK');
  if (step >= ScriptStep.Q4_PURPOSE) e.getNextScriptLine('1200 sq ft');
  if (step >= ScriptStep.Q5_BUDGET) e.getNextScriptLine('Investment');
  if (step >= ScriptStep.Q6_LOCATION) e.getNextScriptLine('1.5 Cr');
  if (step >= ScriptStep.Q7_CONSTRUCTION_STATUS) e.getNextScriptLine('North Bangalore');
  if (step >= ScriptStep.Q8_BOOKING_TIMELINE) e.getNextScriptLine('Ready to move in');
  if (step >= ScriptStep.BEST_TIME_TO_REACH) e.getNextScriptLine('Within a month');
  return e;
}

const cases: TestCase[] = [];
let nextId = 1;

// ============================================================================
// 1. NAME CHAOS (150 cases)
// ============================================================================
{
  const adverbs = [
    'Directly...', 'Actually...', 'Basically...', 'Honestly...', 'Frankly...',
    'Clearly...', 'Literally...', 'Really...', 'Usually...', 'Probably...',
    'Definitely...', 'Seriously...', 'Totally...', 'Exactly...', 'Simply...'
  ];
  for (let i = 0; i < 45; i++) {
    const adv = adverbs[i % adverbs.length];
    cases.push({
      id: nextId++,
      category: '1. Name Chaos',
      run: () => {
        const e = new ScriptEngine('Eric Dsouza');
        const r = e.getNextScriptLine(adv);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        const name = e.getClientName();
        return name === 'Eric'
          ? { pass: true }
          : { pass: false, reason: `Adverb "${adv}" -> clientName="${name}"` };
      },
    });
  }

  const nameNegations = [
    "my name is Patrick I'm not direct",
    'my name is Patrick not Direct',
    "I'm Patrick, I'm not direct",
  ];
  for (let i = 0; i < 30; i++) {
    const inp = nameNegations[i % nameNegations.length];
    cases.push({
      id: nextId++,
      category: '1. Name Chaos',
      run: () => {
        const e = new ScriptEngine('Eric Dsouza');
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return e.getClientName() === 'Patrick'
          ? { pass: true }
          : { pass: false, reason: `"${inp}" -> "${e.getClientName()}"` };
      },
    });
  }

  const nameExtra = [
    "my name is Patrick and I'm looking for 2 BHK",
    "I'm Patrick, call me Pat",
    'This is Patrick speaking, yeah',
  ];
  for (let i = 0; i < 30; i++) {
    const inp = nameExtra[i % nameExtra.length];
    cases.push({
      id: nextId++,
      category: '1. Name Chaos',
      run: () => {
        const e = new ScriptEngine('Eric Dsouza');
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return e.getClientName() === 'Patrick'
          ? { pass: true }
          : { pass: false, reason: `"${inp}" -> "${e.getClientName()}"` };
      },
    });
  }

  const corrections = [
    "No, I'm Patrick not Eric",
    'Not Eric, Patrick',
    "You got the wrong person, I'm Patrick",
  ];
  for (let i = 0; i < 25; i++) {
    const inp = corrections[i % corrections.length];
    cases.push({
      id: nextId++,
      category: '1. Name Chaos',
      run: () => {
        const e = new ScriptEngine('Eric Dsouza');
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return e.getClientName() === 'Patrick'
          ? { pass: true }
          : { pass: false, reason: `"${inp}" -> "${e.getClientName()}"` };
      },
    });
  }

  const noNames = ['Hmm', 'Yeah?', 'Who is this?', 'Hello?'];
  for (let i = 0; i < 20; i++) {
    const inp = noNames[i % noNames.length];
    cases.push({
      id: nextId++,
      category: '1. Name Chaos',
      run: () => {
        const e = new ScriptEngine('Eric Dsouza');
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return e.getClientName() === 'Eric'
          ? { pass: true }
          : { pass: false, reason: `"${inp}" -> "${e.getClientName()}"` };
      },
    });
  }
}

// ============================================================================
// 2. UNSURE / VAGUE / FRUSTRATED (150 cases)
// ============================================================================
{
  const firstVague = [
    'actually I am not sure',
    "I don't know",
    'not sure',
    'maybe',
    'depends',
    'let me see',
    'will think',
  ];
  for (let i = 0; i < 70; i++) {
    const step = ((i % 7) + ScriptStep.Q1_PROPERTY_TYPE) as ScriptStep;
    const inp = firstVague[i % firstVague.length];
    cases.push({
      id: nextId++,
      category: '2. Unsure / Vague / Frustrated',
      run: () => {
        const e = advanceTo(step);
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return r.step === step && r.intent === 'DONT_KNOW'
          ? { pass: true }
          : { pass: false, reason: `1st vague "${inp}" at step ${step} -> step=${r.step}, intent=${r.intent}, resp=${r.response}` };
      },
    });
  }

  const frustrated = [
    'I said I am not sure',
    'I already told you',
    "don't keep asking same thing",
    "you're repeating",
  ];
  for (let i = 0; i < 80; i++) {
    const step = ((i % 7) + ScriptStep.Q1_PROPERTY_TYPE) as ScriptStep;
    const inp = frustrated[i % frustrated.length];
    cases.push({
      id: nextId++,
      category: '2. Unsure / Vague / Frustrated',
      run: () => {
        const e = advanceTo(step);
        e.getNextScriptLine('not sure'); // 1st clarification
        const r = e.getNextScriptLine(inp); // 2nd / frustrated
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        const movedOn = r.step > step;
        const apologized = /sorry|apologize|no worries/i.test(r.response);
        return movedOn && apologized
          ? { pass: true }
          : { pass: false, reason: `Frustrated "${inp}" at step ${step} -> step=${r.step}, resp=${r.response}` };
      },
    });
  }
}

// ============================================================================
// 3. INTENT CHAOS (200 cases)
// ============================================================================
{
  const intentTests: Array<{ inp: string; check: (r: any, e: ScriptEngine) => boolean; desc: string }> = [
    { inp: 'call me tomorrow', check: (r) => r.intent === 'CALLBACK' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'callback' },
    { inp: 'your agent call me', check: (r) => r.intent === 'CALLBACK' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'agent call me' },
    { inp: 'have someone call me', check: (r) => r.intent === 'CALLBACK' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'have someone call' },
    { inp: 'call me later', check: (r) => r.intent === 'CALLBACK' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'call me later' },
    { inp: 'call me in evening', check: (r) => r.intent === 'CALLBACK' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'call evening' },
    { inp: 'connect to human', check: (r) => r.intent === 'TRANSFER', desc: 'connect human' },
    { inp: 'talk to real person', check: (r) => r.intent === 'TRANSFER', desc: 'real person' },
    { inp: 'I want manager', check: (r) => r.intent === 'TRANSFER', desc: 'manager' },
    { inp: "I'm driving", check: (r) => r.intent === 'BUSY' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'driving' },
    { inp: 'in meeting', check: (r) => r.intent === 'BUSY' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'meeting' },
    { inp: "can't talk now", check: (r) => r.intent === 'BUSY' && r.step === ScriptStep.BEST_TIME_TO_REACH, desc: 'cant talk' },
    { inp: 'stop calling', check: (r) => r.intent === 'STOP_DND' && r.shouldClose === true, desc: 'stop calling' },
    { inp: 'remove my number', check: (r) => r.intent === 'STOP_DND' && r.shouldClose === true, desc: 'remove number' },
    { inp: "don't call again", check: (r) => r.intent === 'STOP_DND' && r.shouldClose === true, desc: 'dont call again' },
    { inp: 'already bought', check: (r) => r.intent === 'ALREADY_BOUGHT' && r.shouldClose === true, desc: 'already bought' },
    { inp: 'already booked flat', check: (r) => r.intent === 'ALREADY_BOUGHT' && r.shouldClose === true, desc: 'already booked' },
    { inp: "I'm a broker", check: (r) => r.intent === 'BROKER' && r.shouldClose === true, desc: 'broker' },
    { inp: "I'm channel partner", check: (r) => r.intent === 'BROKER' && r.shouldClose === true, desc: 'channel partner' },
    { inp: 'too expensive', check: (r) => r.intent === 'PRICE_OBJECTION' && r.step === ScriptStep.Q5_BUDGET, desc: 'too expensive' },
    { inp: 'too high', check: (r) => r.intent === 'PRICE_OBJECTION' && r.step === ScriptStep.Q5_BUDGET, desc: 'too high' },
    { inp: 'out of budget', check: (r) => r.intent === 'PRICE_OBJECTION' && r.step === ScriptStep.Q5_BUDGET, desc: 'out of budget' },
    { inp: 'what?', check: (r) => r.intent === 'REPEAT', desc: 'what?' },
    { inp: 'pardon?', check: (r) => r.intent === 'REPEAT', desc: 'pardon?' },
    { inp: 'say again', check: (r) => r.intent === 'REPEAT', desc: 'say again' },
    { inp: 'speak Hindi', check: (r) => r.intent === 'LANGUAGE_SWITCH' && r.response.includes('Hindi'), desc: 'speak Hindi' },
    { inp: 'speak Kannada', check: (r) => r.intent === 'LANGUAGE_SWITCH' && r.response.includes('Kannada'), desc: 'speak Kannada' },
    { inp: 'do you know Tamil?', check: (r) => r.intent === 'LANGUAGE_SWITCH' && r.response.includes('Tamil'), desc: 'know Tamil' },
    { inp: 'what is price?', check: (r) => r.handled === false && r.intent === 'QUESTION_BACK', desc: 'what is price' },
    { inp: 'which project?', check: (r) => r.handled === false && r.intent === 'QUESTION_BACK', desc: 'which project' },
    { inp: 'where is it?', check: (r) => r.handled === false && r.intent === 'QUESTION_BACK', desc: 'where is it' },
    { inp: 'is it RERA?', check: (r) => r.handled === false && r.intent === 'QUESTION_BACK', desc: 'is it RERA' },
    { inp: '1 to 1.5 Cr and call me tomorrow', check: (r, e) => r.intent === 'CALLBACK' && !!e.getData().budget && e.getData().budget!.includes('1.5'), desc: 'multi budget+callback' },
    { inp: 'North Bangalore, call me evening', check: (r, e) => r.intent === 'CALLBACK' && (e.getData().preferredLocation || '').toLowerCase().includes('north bangalore'), desc: 'multi loc+callback' },
    { inp: '2 BHK, too expensive, call me', check: (r, e) => r.intent === 'CALLBACK' && (e.getData().bedrooms || '').includes('2 BHK'), desc: 'multi bhk+callback' },
  ];

  for (let i = 0; i < 200; i++) {
    const t = intentTests[i % intentTests.length];
    const step = ((i % 7) + ScriptStep.Q1_PROPERTY_TYPE) as ScriptStep;
    cases.push({
      id: nextId++,
      category: '3. Intent Chaos',
      run: () => {
        const e = advanceTo(step);
        const r = e.getNextScriptLine(t.inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return t.check(r, e)
          ? { pass: true }
          : { pass: false, reason: `${t.desc} ("${t.inp}") at step ${step} -> intent=${r.intent}, step=${r.step}, handled=${r.handled}, data=${JSON.stringify(e.getData())}` };
      },
    });
  }
}

// ============================================================================
// 4. STT ERRORS / INDIAN ENGLISH (150 cases)
// ============================================================================
{
  const budgetStt = [
    ['two cross', '2 crore'],
    ['2 cross', '2 crore'],
    ['1.5 cross', '1.5 crore'],
    ['one point five cross', '1.5 crore'],
    ['1 to 1.5 ya', '1 to 1.5'],
    ['around 80 lakhs', '80'],
    ['eighty lakh', '80'],
    ['1 crore 20 lakh', '1 crore 20 lakh'],
  ];
  for (let i = 0; i < 50; i++) {
    const [inp, expected] = budgetStt[i % budgetStt.length];
    cases.push({
      id: nextId++,
      category: '4. STT Errors / Indian English',
      run: () => {
        const e = advanceTo(ScriptStep.Q5_BUDGET);
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        const b = (e.getData().budget || '').toLowerCase();
        return r.step === ScriptStep.Q6_LOCATION && (b.includes(expected) || repairRealEstateStt(inp).toLowerCase().includes(expected))
          ? { pass: true }
          : { pass: false, reason: `Budget STT "${inp}" -> budget="${b}", step=${r.step}` };
      },
    });
  }

  const bhkStt = ['2 B H K', 'two B H K', '2 bhk ya', 'three bhk', 'actually 2 BHK', 'directly 2 BHK'];
  for (let i = 0; i < 40; i++) {
    const inp = bhkStt[i % bhkStt.length];
    cases.push({
      id: nextId++,
      category: '4. STT Errors / Indian English',
      run: () => {
        const e = advanceTo(ScriptStep.Q2_BEDROOMS);
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return r.step === ScriptStep.Q3_SIZE && (r.response.includes('BHK') || r.response.includes('bedrooms'))
          ? { pass: true }
          : { pass: false, reason: `BHK STT "${inp}" -> resp="${r.response}"` };
      },
    });
  }

  const locStt = [
    ['Whitefield', 'Whitefield'],
    ['white field', 'Whitefield'],
    ['Hennur', 'North Bangalore'],
    ['hennur road', 'North Bangalore'],
    ['North Bangalore', 'North Bangalore'],
    ['north banglore', 'North Bangalore'],
    ['Hebbal', 'North Bangalore'],
    ['Yelahanka', 'North Bangalore'],
    ['Electronic City', 'South Bangalore'],
    ['basically North Bangalore', 'North Bangalore'],
  ];
  for (let i = 0; i < 40; i++) {
    const [inp, expected] = locStt[i % locStt.length];
    cases.push({
      id: nextId++,
      category: '4. STT Errors / Indian English',
      run: () => {
        const e = advanceTo(ScriptStep.Q6_LOCATION);
        const r = e.getNextScriptLine(inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return r.step === ScriptStep.Q7_CONSTRUCTION_STATUS && r.response.toLowerCase().includes(expected.toLowerCase())
          ? { pass: true }
          : { pass: false, reason: `Loc STT "${inp}" -> resp="${r.response}"` };
      },
    });
  }

  const validNames = ['Patrick', 'Patric', 'Pratik', 'Eric', 'Erik'];
  for (let i = 0; i < 20; i++) {
    const n = validNames[i % validNames.length];
    cases.push({
      id: nextId++,
      category: '4. STT Errors / Indian English',
      run: () => {
        const e = new ScriptEngine('Eric Dsouza');
        const r = e.getNextScriptLine(`My name is ${n}`);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return e.getClientName() === n ? { pass: true } : { pass: false, reason: `Name "${n}" -> "${e.getClientName()}"` };
      },
    });
  }
}

// ============================================================================
// 5. EMOTIONAL / RUDE / SARCASM (100 cases)
// ============================================================================
{
  const emotional = [
    { inp: 'are you a robot?', check: (r: any) => !/as an ai/i.test(r.response) && r.handled === false },
    { inp: 'are you real?', check: (r: any) => !/as an ai/i.test(r.response) && r.handled === false },
    { inp: 'you sound like robot', check: (r: any) => !/as an ai/i.test(r.response) },
    { inp: 'stop wasting my time', check: (r: any) => r.shouldClose === true },
    { inp: 'why are you calling me?', check: (r: any) => !/as an ai/i.test(r.response) && r.handled === false },
    { inp: 'how did you get my number?', check: (r: any) => !/as an ai/i.test(r.response) && r.handled === false },
    { inp: "don't fool me", check: (r: any) => !/as an ai/i.test(r.response) },
    { inp: 'this is scam?', check: (r: any) => !/as an ai/i.test(r.response) && r.handled === false },
    { inp: 'is this fraud?', check: (r: any) => !/as an ai/i.test(r.response) && r.handled === false },
    { inp: 'shut up', check: (r: any) => r.shouldClose === true },
    { inp: "don't call", check: (r: any) => r.shouldClose === true },
  ];
  for (let i = 0; i < 100; i++) {
    const t = emotional[i % emotional.length];
    cases.push({
      id: nextId++,
      category: '5. Emotional / Rude / Sarcasm',
      run: () => {
        const e = advanceTo(ScriptStep.Q2_BEDROOMS);
        const r = e.getNextScriptLine(t.inp);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return t.check(r)
          ? { pass: true }
          : { pass: false, reason: `Emotional "${t.inp}" -> handled=${r.handled}, close=${r.shouldClose}, resp=${r.response}` };
      },
    });
  }
}

// ============================================================================
// 6. HAPPY PATH + EDGE Q1-Q8 (150 cases)
// ============================================================================
{
  for (let i = 0; i < 75; i++) {
    cases.push({
      id: nextId++,
      category: '6. Happy Path + Edge Q1-Q8',
      run: () => {
        const e = advanceTo(ScriptStep.BEST_TIME_TO_REACH);
        const r = e.getNextScriptLine('tomorrow morning');
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return r.shouldClose === true && r.response.includes('1.5') && r.response.toLowerCase().includes('north bangalore')
          ? { pass: true }
          : { pass: false, reason: `Happy path confirm -> "${r.response}"` };
      },
    });
  }

  for (let i = 0; i < 75; i++) {
    cases.push({
      id: nextId++,
      category: '6. Happy Path + Edge Q1-Q8',
      run: () => {
        const e = advanceTo(ScriptStep.Q3_SIZE);
        const r = e.getNextScriptLine('No, I meant 3 BHK not 2 BHK');
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return (e.getData().bedrooms || '').includes('3 BHK')
          ? { pass: true }
          : { pass: false, reason: `Correction failed -> bedrooms="${e.getData().bedrooms}"` };
      },
    });
  }
}

// ============================================================================
// 7. TIMELINE / BUDGET / LOCATION COMBOS (100 cases)
// ============================================================================
{
  const timelines = ['in 3 months', 'within a month', '6 months plus', 'next year', 'immediately', 'urgent', 'no hurry'];
  for (let i = 0; i < 50; i++) {
    const tl = timelines[i % timelines.length];
    cases.push({
      id: nextId++,
      category: '7. Timeline / Budget / Location Combos',
      run: () => {
        const e = advanceTo(ScriptStep.Q8_BOOKING_TIMELINE);
        const r = e.getNextScriptLine(tl);
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        return r.step === ScriptStep.BEST_TIME_TO_REACH
          ? { pass: true }
          : { pass: false, reason: `Timeline "${tl}" -> step=${r.step}, resp=${r.response}` };
      },
    });
  }

  for (let i = 0; i < 50; i++) {
    cases.push({
      id: nextId++,
      category: '7. Timeline / Budget / Location Combos',
      run: () => {
        const e = advanceTo(ScriptStep.Q1_PROPERTY_TYPE);
        const r = e.getNextScriptLine('I want 3 BHK in Whitefield under 1.5 Cr');
        const bad = checkMustNot(r.response);
        if (bad) return { pass: false, reason: bad };
        const d = e.getData();
        return d.propertyType === 'Apartment' && d.bedrooms === '3 BHK' && (d.preferredLocation || '').toLowerCase() === 'whitefield' && (d.budget || '').includes('1.5')
          ? { pass: true }
          : { pass: false, reason: `Combo extract -> ${JSON.stringify(d)}` };
      },
    });
  }
}

// Run all 1000
// ============================================================================
// 8. PERMANENT LIVE-CALL REGRESSION SUITE (26 cases: Correction, Recall, 3-way, DONT_KNOW)
// ============================================================================
{
  // 8 Correction cases (Thanisandra x3, Range x2, Change-to x2, No-i-said x1)
  const corrCases: Array<{ desc: string; fn: () => boolean }> = [
    {
      desc: 'Correction Thanisandra 1 (no, i said anywhere near tani sandra)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q8_BOOKING_TIMELINE);
        const r = e.getNextScriptLine('no, i said anywhere near tani sandra');
        return (e.getData().preferredLocation || '').includes('Thanisandra') && r.response.includes('Sorry') && r.step === ScriptStep.Q8_BOOKING_TIMELINE;
      },
    },
    {
      desc: 'Correction Thanisandra 2 (no, i said anywhere near thani sandra, north bangalore)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q7_CONSTRUCTION_STATUS);
        const r = e.getNextScriptLine('no, i said anywhere near thani sandra, north bangalore');
        return e.getData().preferredLocation === 'Thanisandra, North Bangalore' && r.response.includes('Sorry') && r.step === ScriptStep.Q7_CONSTRUCTION_STATUS;
      },
    },
    {
      desc: 'Correction Thanisandra 3 (Whitefield -> No, Thanisandra)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q6_LOCATION);
        e.getNextScriptLine('Whitefield');
        e.getNextScriptLine('No, Thanisandra');
        return (e.getData().preferredLocation || '').includes('Thanisandra') && !e.getClosingSummary().includes('Whitefield');
      },
    },
    {
      desc: 'Correction Range 1 (no, i shared anywhere between 2000 to 3000 square feet)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q3_SIZE);
        const r = e.getNextScriptLine('no, i shared anywhere between 2000 to 3000 square feet');
        return e.getData().sizeInMind === '2000-3000 sq ft' && r.response.includes('Sorry') && r.step === ScriptStep.Q3_SIZE;
      },
    },
    {
      desc: 'Correction Range 2 (2x in a row stays on size Q)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q3_SIZE);
        const r1 = e.getNextScriptLine('no, i said 2000 to 3000 sq ft');
        const r2 = e.getNextScriptLine('no, i meant 2500 to 3500 sq ft');
        return r1.step === ScriptStep.Q3_SIZE && r2.step === ScriptStep.Q3_SIZE && e.getData().sizeInMind === '2500-3500 sq ft';
      },
    },
    {
      desc: 'Correction Change-to 1 (Whitefield -> Change it to HSR)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q6_LOCATION);
        e.getNextScriptLine('Whitefield');
        const r = e.getNextScriptLine('Change it to HSR');
        return (e.getData().preferredLocation || '').includes('HSR') && /changing location from Whitefield.*to HSR/i.test(r.response);
      },
    },
    {
      desc: 'Correction Change-to 2 (2 Cr -> Change it to 1.5 Cr)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q5_BUDGET);
        e.getNextScriptLine('2 Cr');
        const r = e.getNextScriptLine('Change it to 1.5 Cr');
        return e.getData().budget === '1.5 Crore' && /changing budget from 2 Crore to 1\.5 Crore/i.test(r.response);
      },
    },
    {
      desc: 'Correction No-i-said (no no I said 3 BHK Yelahanka)',
      fn: () => {
        const e = advanceTo(ScriptStep.Q3_SIZE);
        const r = e.getNextScriptLine('no, i said 3 BHK Yelahanka');
        return e.getData().bedrooms === '3 BHK' && (e.getData().preferredLocation || '').includes('Yelahanka') && r.response.includes('Sorry');
      },
    },
  ];
  for (const c of corrCases) {
    cases.push({
      id: nextId++,
      category: '8. Permanent Live-Call Regression',
      run: () => (c.fn() ? { pass: true } : { pass: false, reason: c.desc }),
    });
  }

  // 8 Recall cases
  const recallCases: Array<{ desc: string; fn: () => boolean }> = [
    {
      desc: 'Recall Yelahanka when asked what locations do you offer',
      fn: () => {
        const e = new ScriptEngine();
        e.setStep(ScriptStep.CONFIRM_INTEREST);
        e.getNextScriptLine('3 BHK in Yelahanka');
        e.getNextScriptLine('1500 sq ft');
        const r = e.getNextScriptLine('what locations do you offer?');
        return r.response.includes('You mentioned Yelahanka earlier') && !/Which location do you prefer/i.test(r.response);
      },
    },
    {
      desc: 'Recall budget on I already told you budget',
      fn: () => {
        const e = advanceTo(ScriptStep.Q1_PROPERTY_TYPE);
        e.getNextScriptLine('Apartment 2 BHK 1200 sq ft under 2 Cr');
        const r = e.getNextScriptLine('I already told you budget');
        return r.response.includes("You're right, you mentioned") && r.response.includes('2 Crore');
      },
    },
    {
      desc: 'Recall change-to HSR preserves HSR in closing summary',
      fn: () => {
        const e = advanceTo(ScriptStep.Q6_LOCATION);
        e.getNextScriptLine('Whitefield');
        e.getNextScriptLine('Change it to HSR');
        return e.getClosingSummary().includes('HSR') && !e.getClosingSummary().includes('Whitefield');
      },
    },
    {
      desc: 'Recall Same as before restores previous budget',
      fn: () => {
        const e = advanceTo(ScriptStep.Q5_BUDGET);
        e.getNextScriptLine('2 Cr');
        e.getNextScriptLine('Change it to 1.5 Cr');
        e.setStep(ScriptStep.Q5_BUDGET);
        const r = e.getNextScriptLine('Same as before');
        return e.getData().budget === '2 Crore' && r.step !== ScriptStep.Q5_BUDGET;
      },
    },
    {
      desc: 'Recall What about that resolves lastMentionedSlot Thanisandra',
      fn: () => {
        const e = advanceTo(ScriptStep.Q6_LOCATION);
        e.getNextScriptLine('Thanisandra');
        const r = e.getNextScriptLine('What about that?');
        return r.response.includes('Thanisandra');
      },
    },
    {
      desc: 'Recall I already told you location',
      fn: () => {
        const e = advanceTo(ScriptStep.Q6_LOCATION);
        e.getNextScriptLine('Hebbal');
        const r = e.getNextScriptLine('I already told you location');
        return r.response.includes('Hebbal');
      },
    },
    {
      desc: 'Recall as I said earlier size',
      fn: () => {
        const e = advanceTo(ScriptStep.Q3_SIZE);
        e.getNextScriptLine('1800 sq ft');
        const r = e.getNextScriptLine('as I said earlier size');
        return r.response.includes('1800 sq ft');
      },
    },
    {
      desc: 'Summary uses latest overwritten slots, not old ones',
      fn: () => {
        const e = advanceTo(ScriptStep.Q5_BUDGET);
        e.getNextScriptLine('2 Cr');
        e.getNextScriptLine('Change it to 1.5 Cr');
        return e.getClosingSummary().includes('1.5 Crore') && !e.getClosingSummary().includes('2 Crore');
      },
    },
  ];
  for (const c of recallCases) {
    cases.push({
      id: nextId++,
      category: '8. Permanent Live-Call Regression',
      run: () => (c.fn() ? { pass: true } : { pass: false, reason: c.desc }),
    });
  }

  // 5 3-way & cutoff cases
  const threeWayCases: Array<{ desc: string; fn: () => boolean }> = [
    {
      desc: '3 way -> Did you mean 3 BHK, no 3-way option',
      fn: () => {
        const e = new ScriptEngine();
        e.setStep(ScriptStep.CONFIRM_INTEREST);
        const g = e.checkHardGuardrails('i am looking for a 3 way');
        return !!g && /did you mean 3 bhk/i.test(g.response) && !/3-way option/i.test(g.response);
      },
    },
    {
      desc: '2 way -> Did you mean 2 BHK, no 2-way option',
      fn: () => {
        const e = advanceTo(ScriptStep.Q2_BEDROOMS);
        const r = e.getNextScriptLine('2 way');
        return /did you mean 2 bhk/i.test(r.response) && !/2-way option/i.test(r.response);
      },
    },
    {
      desc: '3 way leaves bedrooms and propertyType EMPTY',
      fn: () => {
        const e = advanceTo(ScriptStep.Q1_PROPERTY_TYPE);
        e.getNextScriptLine('3 way');
        return e.getData().bedrooms === null && e.getData().propertyType === null;
      },
    },
    {
      desc: '3 weigh STT variant asks Did you mean 3 BHK',
      fn: () => {
        const e = advanceTo(ScriptStep.Q1_PROPERTY_TYPE);
        const r = e.getNextScriptLine('3 weigh');
        return /did you mean 3 bhk/i.test(r.response) && e.getData().bedrooms === null;
      },
    },
    {
      desc: 'Cutoff "I a" and "3-way option" stripped by sanitizeBeforeTts',
      fn: () => {
        const s1 = sanitizeBeforeTts("Got it, I'll note that you're looking for a 3-way option. I a");
        const s2 = sanitizeBeforeTts('Hi a');
        return s1 === "Sorry, didn't catch that - could you say again?" && s2 === "Sorry, didn't catch that - could you say again?";
      },
    },
  ];
  for (const c of threeWayCases) {
    cases.push({
      id: nextId++,
      category: '8. Permanent Live-Call Regression',
      run: () => (c.fn() ? { pass: true } : { pass: false, reason: c.desc }),
    });
  }

  // 5 DONT_KNOW & bench ke & greeting cases
  const dkCases: Array<{ desc: string; fn: () => boolean }> = [
    {
      desc: 'DONT_KNOW 1st time on Q1 uses examples without repeating Q1 verbatim',
      fn: () => {
        const e = advanceTo(ScriptStep.Q1_PROPERTY_TYPE);
        const r = e.checkHardGuardrails('not sure');
        return !!r && r.response.includes('apartment is a flat') && !r.response.includes('Are you looking for an apartment, plot or villas?');
      },
    },
    {
      desc: 'DONT_KNOW 2nd time on Q1 marks Undecided and advances',
      fn: () => {
        const e = advanceTo(ScriptStep.Q1_PROPERTY_TYPE);
        e.checkHardGuardrails('not sure');
        const r2 = e.checkHardGuardrails('not sure');
        return !!r2 && r2.response.includes('mark that as undecided') && r2.step !== ScriptStep.Q1_PROPERTY_TYPE;
      },
    },
    {
      desc: 'DONT_KNOW 3rd time never asks Q1 again',
      fn: () => {
        const e = advanceTo(ScriptStep.Q1_PROPERTY_TYPE);
        e.checkHardGuardrails('not sure');
        e.checkHardGuardrails('not sure');
        const r3 = e.checkHardGuardrails('not sure');
        return !!r3 && r3.step !== ScriptStep.Q1_PROPERTY_TYPE && !r3.response.includes('Are you looking for an apartment, plot or villas?');
      },
    },
    {
      desc: '3 bench ke yelahanka -> BHK=3, Location=Yelahanka, Purpose=null, no for investment',
      fn: () => {
        const e = new ScriptEngine();
        e.setStep(ScriptStep.CONFIRM_INTEREST);
        const r = e.getNextScriptLine('yes i am looking for a 3 bench ke yelahanka');
        const d = e.getData();
        return d.bedrooms === '3 BHK' && (d.preferredLocation || '').includes('Yelahanka') && d.purpose === null && !/for investment/i.test(r.response);
      },
    },
    {
      desc: 'Exact greeting matches verbatim without tod or Property Advisor',
      fn: () => {
        return getScriptGreeting() === 'Hi, I am Nisha Prasad, just wanted to know are you currently looking for any investment options in Real Estate?';
      },
    },
  ];
  for (const c of dkCases) {
    cases.push({
      id: nextId++,
      category: '8. Permanent Live-Call Regression',
      run: () => (c.fn() ? { pass: true } : { pass: false, reason: c.desc }),
    });
  }
}

// === AUTO-GENERATED FAILURES ===
// Auto-captured from Call #902 (PARROT_PROFANITY): "1.2 CM bro are you fucking mad"
// Auto-captured from Call #902 (ANGER_IGNORED): "1.2 CM bro are you fucking mad"
// Auto-captured from Call #902 (STT_NOT_NORMALIZED): "1.2 CM bro are you fucking mad"

const catStats: Record<string, { pass: number; total: number }> = {};
const failures: Array<{ id: number; category: string; reason: string }> = [];

for (const tc of cases) {
  if (!catStats[tc.category]) catStats[tc.category] = { pass: 0, total: 0 };
  catStats[tc.category].total++;
  const res = tc.run();
  if (res.pass) {
    catStats[tc.category].pass++;
  } else {
    failures.push({ id: tc.id, category: tc.category, reason: res.reason || 'Failed' });
  }
}

const totalPass = Object.values(catStats).reduce((s, c) => s + c.pass, 0);
console.log(`=== QA_1000_V2 RESULTS (${cases.length} SCENARIOS) ===`);
for (const [cat, st] of Object.entries(catStats)) {
  console.log(`${cat}: ${st.pass}/${st.total}`);
}
console.log(`TOTAL: ${totalPass}/${cases.length} PASS (${((totalPass / cases.length) * 100).toFixed(1)}%)`);
if (failures.length > 0) {
  console.log('\n=== SAMPLE FAILURES PER CATEGORY ===');
  const seenPerCat: Record<string, number> = {};
  for (const f of failures) {
    seenPerCat[f.category] = (seenPerCat[f.category] || 0) + 1;
    if (seenPerCat[f.category] <= 5) {
      console.log(`[#${f.id} ${f.category}] ${f.reason}`);
    }
  }
  process.exit(1);
}
