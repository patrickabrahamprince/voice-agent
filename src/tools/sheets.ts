import { google } from 'googleapis';
import { insertLead, LeadRecord } from './db.js';

const EXPECTED_HEADERS = [
  'Timestamp',
  'Caller Phone',
  'Name',
  'Lead Quality',
  'Config',
  'Intent',
  'Location',
  'Budget',
  'Timeline',
  'Site Visit Day',
  'Status',
  'Qualification Reason',
  'Registered Lead Email',
  'Recording URL',
  'Call Transcript',
];

export interface QualifyLeadParams {
  caller_name: string;
  phone_number: string;
  configuration: string;
  intent: string;
  location_preference: string;
  budget_bracket: string;
  possession_timeline: string;
  site_visit_day: string;
  lead_quality?: 'Good Lead' | 'Bad Lead';
  lead_status: string;
  qualification_reason?: string;
  summary?: string;
  lead_email?: string;
  call_id?: number | null;
  recording_url?: string;
  transcript?: string;
}

class GoogleSheetsService {
  private sheetId: string;
  private clientEmail: string;
  private privateKey: string;
  private sheetsClient: ReturnType<typeof google.sheets> | null = null;
  private headerInitialized: boolean = false;
  private leadLookupCache = new Map<string, { data: { name: string; config?: string; budget?: string }; cachedAt: number }>();

  constructor() {
    this.sheetId = (process.env.GOOGLE_SHEET_ID || '').trim();
    this.clientEmail = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim();
    let rawKey = (process.env.GOOGLE_PRIVATE_KEY || '').trim();
    if ((rawKey.startsWith('"') && rawKey.endsWith('"')) || (rawKey.startsWith("'") && rawKey.endsWith("'"))) {
      rawKey = rawKey.slice(1, -1);
    }
    this.privateKey = rawKey.replace(/\\n/g, '\n');
    this.initClient();
  }

  private initClient(): void {
    const isPlaceholderKey = !this.privateKey || this.privateKey.includes('...') || this.privateKey.includes('your_') || this.privateKey.length < 200;
    const isPlaceholderSheet = !this.sheetId || this.sheetId.includes('your_');
    if (isPlaceholderSheet || !this.clientEmail || isPlaceholderKey) {
      console.warn(
        '[GoogleSheets] Missing or placeholder credentials (GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, or GOOGLE_PRIVATE_KEY). Leads will still be saved to SQLite fallback.'
      );
      return;
    }

    try {
      const auth = new google.auth.JWT({
        email: this.clientEmail,
        key: this.privateKey,
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
      });

      this.sheetsClient = google.sheets({ version: 'v4', auth });
      console.log('[GoogleSheets] Client authenticated successfully.');
    } catch (err) {
      console.error('[GoogleSheets] Failed to initialize Google auth client:', err);
      this.sheetsClient = null;
    }
  }

  /**
   * Automatically verifies and creates header row if the sheet is blank.
   */
  async ensureHeaders(): Promise<void> {
    if (this.headerInitialized || !this.sheetsClient || !this.sheetId) {
      return;
    }

    try {
      const response = await this.sheetsClient.spreadsheets.values.get({
        spreadsheetId: this.sheetId,
        range: 'A1:O1',
      });

      const rows = response.data.values;
      if (!rows || rows.length === 0 || rows[0].length === 0) {
        console.log('[GoogleSheets] Sheet is blank. Inserting header row...');
        await this.sheetsClient.spreadsheets.values.update({
          spreadsheetId: this.sheetId,
          range: 'A1:O1',
          valueInputOption: 'RAW',
          requestBody: {
            values: [EXPECTED_HEADERS],
          },
        });
        console.log('[GoogleSheets] Header row created successfully.');
      }
      this.headerInitialized = true;
    } catch (err: any) {
      console.error('[GoogleSheets] Error checking/creating header row:', err?.message || err);
    }
  }

  /**
   * Appends a lead row into Google Sheet and SQLite backup.
   */
  async qualifyAndSyncLead(params: QualifyLeadParams): Promise<{ success: boolean; leadId: number; syncedToSheets: boolean }> {
    const timestamp = new Date().toISOString();
    const quality =
      params.lead_quality ||
      (params.lead_status.includes('Bad') || params.lead_status.includes('Cold') || params.lead_status.includes('Unqualified')
        ? 'Bad Lead'
        : 'Good Lead');

    const leadEmail = params.lead_email || process.env.LEAD_EMAIL || '';

    const leadRecord: LeadRecord = {
      call_id: params.call_id ?? null,
      caller_phone: params.phone_number,
      caller_name: params.caller_name,
      lead_quality: quality,
      config: params.configuration,
      intent: params.intent,
      location: params.location_preference,
      budget: params.budget_bracket,
      timeline: params.possession_timeline,
      visit_day: params.site_visit_day,
      status: params.lead_status,
      summary: params.qualification_reason || params.summary || '',
      lead_email: leadEmail,
    };

    // 1. Always insert into local SQLite audit table
    const leadId = insertLead(leadRecord);
    console.log(`[Database] Lead #${leadId} (${quality}) stored in SQLite for caller ${params.phone_number} -> Registered: ${leadEmail}`);

    let syncedToSheets = false;

    // 2. Sync to Google Sheets if credentials are present
    if (this.sheetsClient && this.sheetId) {
      try {
        await this.ensureHeaders();

        const rowValues = [
          timestamp,
          params.phone_number,
          params.caller_name,
          quality,
          params.configuration,
          params.intent,
          params.location_preference,
          params.budget_bracket,
          params.possession_timeline,
          params.site_visit_day,
          params.lead_status,
          params.qualification_reason || params.summary || '',
          leadEmail,
          params.recording_url || '',
          params.transcript || '',
        ];

        await this.sheetsClient.spreadsheets.values.append({
          spreadsheetId: this.sheetId,
          range: 'A:O',
          valueInputOption: 'RAW',
          insertDataOption: 'INSERT_ROWS',
          requestBody: {
            values: [rowValues],
          },
        });

        syncedToSheets = true;
        console.log(`[GoogleSheets] Lead #${leadId} synced successfully to Sheet ID: ${this.sheetId} (Registered to ${leadEmail})`);
      } catch (err: any) {
        console.error(`[GoogleSheets] Failed to append row to Google Sheets:`, err?.message || err);
      }
    } else {
      console.log(`[GoogleSheets] Skipping Google Sheets sync (credentials missing). SQLite record saved with Registered Email: ${leadEmail}`);
    }

    return {
      success: true,
      leadId,
      syncedToSheets,
    };
  }

  /**
   * Looks up a lead/contact name by phone number from Google Sheets.
   * Matches the last 10 digits against any phone column, returns the contact name.
   */
  async lookupLeadByPhone(phoneNumber: string): Promise<{ name: string | null; config?: string; budget?: string } | null> {
    if (!this.sheetsClient || !this.sheetId || !phoneNumber) return null;

    const cleanSearch = phoneNumber.replace(/\D/g, '');
    if (!cleanSearch) return null;
    const last10 = cleanSearch.length >= 10 ? cleanSearch.slice(-10) : cleanSearch;

    // Check memory cache first (TTL 5 minutes)
    const cached = this.leadLookupCache.get(last10);
    if (cached && Date.now() - cached.cachedAt < 300000) {
      return cached.data;
    }

    try {
      const response = await this.sheetsClient.spreadsheets.values.get({
        spreadsheetId: this.sheetId,
        range: 'A1:O500',
      });

      const rows = response.data.values;
      if (!rows || rows.length < 2) return null;

      const headers = rows[0].map((h: any) => (h || '').toString().toLowerCase().trim());
      let phoneIdx = headers.findIndex((h: string) => h.includes('phone') || h.includes('mobile') || h.includes('contact'));
      let nameIdx = headers.findIndex((h: string) => h === 'name' || h.includes('caller name') || h.includes('contact name') || h.includes('lead name') || h.includes('full name'));

      if (phoneIdx === -1) phoneIdx = 1; // Default column B
      if (nameIdx === -1) nameIdx = 2;   // Default column C

      // Search from bottom up (most recent entry first)
      for (let i = rows.length - 1; i >= 1; i--) {
        const row = rows[i];
        if (!row || row.length === 0) continue;

        const rowPhone = (row[phoneIdx] || '').toString().replace(/\D/g, '');
        if (rowPhone && (rowPhone.includes(last10) || last10.includes(rowPhone))) {
          const rawName = (row[nameIdx] || '').toString().trim();
          if (rawName && !['unknown', 'valued buyer', 'caller', 'there', 'null', 'undefined'].includes(rawName.toLowerCase())) {
            const data = {
              name: rawName,
              config: (row[4] || '').toString().trim(),
              budget: (row[7] || '').toString().trim(),
            };
            this.leadLookupCache.set(last10, { data, cachedAt: Date.now() });
            return data;
          }
        }
      }
    } catch (err: any) {
      console.warn('[GoogleSheets] lookupLeadByPhone notice:', err?.message || err);
    }

    return null;
  }

  async testConnection(): Promise<{ success: boolean; sheetTitle?: string; error?: string }> {
    if (!this.sheetsClient || !this.sheetId) {
      return {
        success: false,
        error: 'Google Service Account credentials or GOOGLE_SHEET_ID not configured.',
      };
    }

    try {
      const meta = await this.sheetsClient.spreadsheets.get({
        spreadsheetId: this.sheetId,
      });
      return {
        success: true,
        sheetTitle: meta.data.properties?.title || 'Untitled Sheet',
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to authenticate with Google Sheets API.',
      };
    }
  }

  async syncDndNumber(phoneNumber: string, reason: string = 'Caller requested DND / Opt-Out'): Promise<void> {
    if (!this.sheetsClient || !this.sheetId) return;
    try {
      await this.ensureHeaders();
      const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      const row = [
        timestamp,
        String(phoneNumber || ''),
        'DND Opt-Out',
        'N/A',
        'N/A',
        'N/A',
        'N/A',
        'N/A',
        'N/A',
        'Bad Lead',
        'DND',
        reason,
        'DND / Opt-Out',
        '',
        '',
      ];
      await this.sheetsClient.spreadsheets.values.append({
        spreadsheetId: this.sheetId,
        range: 'A:O',
        valueInputOption: 'RAW',
        requestBody: { values: [row] },
      });
    } catch (err: any) {
      console.warn('[GoogleSheets] syncDndNumber warning:', err?.message || err);
    }
  }

  async loadDndNumbers(): Promise<string[]> {
    if (!this.sheetsClient || !this.sheetId) return [];
    try {
      const res = await this.sheetsClient.spreadsheets.values.get({
        spreadsheetId: this.sheetId,
        range: 'A2:O',
      });
      const rows = res.data.values || [];
      const dndNumbers: string[] = [];
      for (const row of rows) {
        const status = (row[10] || '').toString().trim().toLowerCase();
        if (status === 'dnd' || status === 'dnd / opt-out') {
          const digits = (row[1] || '').toString().replace(/\D/g, '');
          const suffix = digits.length >= 10 ? digits.slice(-10) : digits;
          if (suffix) dndNumbers.push(suffix);
        }
      }
      return dndNumbers;
    } catch (err: any) {
      console.warn('[GoogleSheets] loadDndNumbers warning:', err?.message || err);
      return [];
    }
  }

  getSheetUrl(): string {
    return this.sheetId ? `https://docs.google.com/spreadsheets/d/${this.sheetId}` : '';
  }
}

export const sheetsService = new GoogleSheetsService();
