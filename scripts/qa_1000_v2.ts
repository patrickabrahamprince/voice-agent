import 'dotenv/config';
import { ScriptEngine, ScriptStep, repairRealEstateStt, normalizeBudgetSpeech } from '../src/pipeline/script_engine.js';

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
