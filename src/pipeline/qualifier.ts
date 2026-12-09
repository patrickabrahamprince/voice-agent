import { sheetsService } from '../tools/sheets.js';
import { getCallerMemory, CallerMemoryContext } from '../tools/db.js';
import { isValidName } from './script_engine.js';

export interface LeadQualificationState {
  callId: number | null;
  callerPhone: string;
  callerName: string;
  config: string | null;
  propertyType: string | null;
  sizeInMind: string | null;
  preferredLocation: string | null;
  intent: 'Self-use' | 'Investment' | null;
  budget: string | null;
  constructionStatus: string | null;
  bookingTimeline: string | null;
  followUpTime: string | null;
  isDnd: boolean;
  isQualified: boolean;
  leadQuality: 'Good Lead' | 'Bad Lead' | null;
  qualificationReason: string | null;
}

export class QualificationEngine {
  private state: LeadQualificationState;
  private memory: CallerMemoryContext;
  private persona: string = 'nisha';

  constructor(callId: number | null, callerPhone: string, persona: string = 'nisha') {
    this.memory = getCallerMemory(callerPhone);
    const existing = this.memory.existingLead;
    this.persona = persona;

    const existingName = existing?.callerName && isValidName(existing.callerName)
      ? existing.callerName
      : 'Eric Dsouza';

    this.state = {
      callId,
      callerPhone,
      callerName: existingName,
      config: null,
      propertyType: null,
      sizeInMind: null,
      preferredLocation: null,
      intent: null,
      budget: null,
      constructionStatus: null,
      bookingTimeline: null,
      followUpTime: null,
      isDnd: false,
      isQualified: false,
      leadQuality: null,
      qualificationReason: null,
    };
  }

  public setPersona(persona: string): void {
    this.persona = persona;
  }

  public setCallerName(name: string): void {
    if (name && name.trim() && isValidName(name.trim())) {
      this.state.callerName = name.trim();
    }
  }

  public setFollowUpTime(timeStr: string | null | undefined): void {
    if (timeStr && timeStr.trim()) {
      const cleaned = timeStr.trim();
      this.state.followUpTime = /ist/i.test(cleaned) ? cleaned : `${cleaned} (IST)`;
      this.state.isQualified = true;
      this.state.leadQuality = this.state.leadQuality || 'Good Lead';
    }
  }

  public markDnd(): void {
    this.state.isDnd = true;
    this.state.isQualified = false;
    this.state.leadQuality = 'Bad Lead';
    this.state.qualificationReason = 'Caller requested DND / Opt-Out (TRAI Compliance)';
  }

  public applyScriptData(data: {
    clientName?: string;
    propertyType?: string | null;
    bedrooms?: string | null;
    sizeInMind?: string | null;
    purpose?: string | null;
    budget?: string | null;
    preferredLocation?: string | null;
    constructionStatus?: string | null;
    bookingTimeline?: string | null;
    bestTimeToReach?: string | null;
  }): void {
    if (data.clientName && !['Eric', 'Eric Dsouza'].includes(data.clientName) && (isValidName(data.clientName) || /^[a-zA-Z]+\d+$/.test(data.clientName))) {
      this.state.callerName = data.clientName;
    }
    if (data.propertyType) this.state.propertyType = data.propertyType;
    if (data.bedrooms) {
      this.state.config = data.bedrooms;
      this.state.isQualified = true;
    } else if (data.propertyType && !this.state.config) {
      this.state.config = data.propertyType;
    }
    if (data.sizeInMind) this.state.sizeInMind = data.sizeInMind;
    if (data.purpose) {
      if (/self|live/i.test(data.purpose)) this.state.intent = 'Self-use';
      else if (/invest|rent/i.test(data.purpose)) this.state.intent = 'Investment';
    }
    if (data.budget) {
      this.state.budget = data.budget;
      this.state.isQualified = true;
    }
    if (data.preferredLocation) this.state.preferredLocation = data.preferredLocation;
    if (data.constructionStatus) this.state.constructionStatus = data.constructionStatus;
    if (data.bookingTimeline) this.state.bookingTimeline = data.bookingTimeline;
    if (data.bestTimeToReach) this.setFollowUpTime(data.bestTimeToReach);

    if (this.state.config || this.state.budget || this.state.followUpTime) {
      this.state.leadQuality = this.state.isDnd ? 'Bad Lead' : 'Good Lead';
      this.state.qualificationReason = `Real estate inquiry (${this.state.config || this.state.propertyType || 'Property'}, Budget: ${this.state.budget || 'Flexible'})`;
    }
  }

  public getState(): LeadQualificationState {
    return { ...this.state };
  }

  public hydrateFromHistory(messages: { role: string; content?: string | null }[]): void {
    if (!messages || !Array.isArray(messages)) return;
    for (const msg of messages) {
      if (msg.role === 'user' && msg.content) {
        this.extractEntities(msg.content.toLowerCase());
      }
    }
  }

  public extractEntities(text: string): void {
    const isNegation = /\b(never|not|no|don't|dont|didn't|didnt|wrong|neither|nor)\b/i.test(text);

    // If caller explicitly denies or corrects an assumed budget ("I never told you my budget is X", "that is not my budget")
    if (isNegation && (text.includes('budget') || text.includes('crore') || text.includes('cr') || text.includes('lakh'))) {
      this.state.budget = null;
      return;
    }

    // Caller Name
    const nameMatch = text.match(/(?:my name is|this is|i am|myself)\s+([a-z]+)/i);
    if (nameMatch && nameMatch[1]) {
      const candidate = nameMatch[1].charAt(0).toUpperCase() + nameMatch[1].slice(1).toLowerCase();
      if (isValidName(candidate)) {
        this.state.callerName = candidate;
      }
    }

    // 2 vs 3 BHK
    if (!this.state.config && !isNegation) {
      if (/\b(2\s*bhk|2bhk|two\s*bhk|2\s*bed|two\s*bed)\b/i.test(text)) {
        this.state.config = '2 BHK';
        this.state.isQualified = true;
      } else if (/\b(3\s*bhk|3bhk|three\s*bhk|3\s*bed|three\s*bed)\b/i.test(text)) {
        this.state.config = '3 BHK';
        this.state.isQualified = true;
      }
    }

    // Size
    if (!this.state.sizeInMind && !isNegation) {
      const sizeMatch = text.match(/([0-9,]+)\s*(?:sq\s*ft|sqft|square\s*feet|sft)/i);
      if (sizeMatch) {
        this.state.sizeInMind = `${sizeMatch[1]} sq.ft`;
      }
    }

    // Location
    const locMatch = text.match(/\b(jakkur|hebbal|manyata|yelahanka|hennur(?:\s*road)?|thanisandra|whitefield|sarjapur(?:\s*road)?|marathahalli|bellandur|koramangala|hsr(?:\s*layout)?|indiranagar|electronic city|jp nagar|jayanagar|banashankari|north bangalore|east bangalore|south bangalore|west bangalore|anywhere in bangalore)\b/i);
    if (locMatch && locMatch[1]) {
      this.state.preferredLocation = locMatch[1].replace(/\b\w/g, (c) => c.toUpperCase());
    }

    // Intent (Self-use vs Investment)
    if (!this.state.intent && !isNegation) {
      if (text.includes('self') || text.includes('live') || text.includes('family') || text.includes('own') || text.includes('shifting')) {
        this.state.intent = 'Self-use';
      } else if (text.includes('invest') || text.includes('rent') || text.includes('roi') || text.includes('appreciation')) {
        this.state.intent = 'Investment';
      }
    }

    // Budget
    if (!this.state.budget && !isNegation) {
      const budgetMatch = text.match(/(?:around|budget|under|upto|approx)?\s*([0-9.]+\s*(?:crore|crores|cr|lakh|lakhs|lac|lacs))/i);
      if (budgetMatch) {
        this.state.budget = budgetMatch[1];
        this.state.isQualified = true;
      }
    }

    // Follow-up / Visit scheduling (supports "5pm", "5:30 pm", "tomorrow 5pm", etc.)
    const isVisitDelay = /\b(before|not yet|don't want|dont want|can't|cant|cannot|more info|details first)\b/i.test(text);
    if (!isVisitDelay && /\b(visit|tomorrow|today|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|morning|afternoon|evening|am|pm)\b/i.test(text)) {
      const timeMatch = text.match(/\b(tomorrow|today|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|morning|afternoon|evening|\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/gi);
      if (timeMatch) {
        this.state.followUpTime = `${timeMatch.join(' ')} (IST)`;
      }
    }

    // Lead quality assessment
    if (this.state.config || this.state.budget || this.state.followUpTime) {
      this.state.leadQuality = 'Good Lead';
      this.state.qualificationReason = `Real estate investment inquiry (${this.state.config || 'Apartment/Villa/Plot'}, Budget: ${this.state.budget || 'Flexible'})`;
    }
  }

  public async syncLeadRecord(recordingUrl?: string, transcript?: string): Promise<void> {
    try {
      await sheetsService.qualifyAndSyncLead({
        call_id: this.state.callId,
        caller_name: this.state.callerName,
        phone_number: this.state.callerPhone,
        configuration: this.state.config || this.state.propertyType || 'Apartment/Villa/Plot',
        location_preference: this.state.preferredLocation || 'Open',
        budget_bracket: this.state.budget || 'Flexible',
        intent: this.state.intent || 'Investment',
        possession_timeline: this.state.bookingTimeline || this.state.constructionStatus || 'Open',
        site_visit_day: this.state.followUpTime || 'Follow-up',
        lead_quality: this.state.isDnd ? 'Bad Lead' : (this.state.leadQuality || 'Good Lead'),
        lead_status: this.state.isDnd
          ? 'DND / Opt-Out'
          : (this.state.followUpTime ? 'Qualified Lead - Callback Scheduled' : 'In Discussion'),
        qualification_reason: this.state.qualificationReason || 'Real estate inquiry with Nisha Prasad',
        recording_url: recordingUrl,
        transcript: transcript,
      });
    } catch (err: any) {
      console.warn('[Qualifier] Lead sync notice:', err.message);
    }
  }
}
