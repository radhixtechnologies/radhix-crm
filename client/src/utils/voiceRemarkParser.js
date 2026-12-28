/**
 * Pure Hindi / Hinglish / English voice transcript parser for CRM follow-up remarks.
 * Zero paid API required — runs 100% deterministically in the browser (and Node tests).
 */

const DAY_NAMES = {
  sunday: 0, sun: 0, ravivar: 0, itwaar: 0, itwar: 0,
  monday: 1, mon: 1, somwar: 1, somvaar: 1,
  tuesday: 2, tue: 2, mangalwar: 2, mangalvaar: 2,
  wednesday: 3, wed: 3, budhwar: 3, budhvaar: 3,
  thursday: 4, thu: 4, guruwar: 4, guruvaar: 4, brihaspatiwar: 4,
  friday: 5, fri: 5, shukrawar: 5, shukravaar: 5,
  saturday: 6, sat: 6, shaniwar: 6, shanivaar: 6,
};

const pad2 = (n) => String(n).padStart(2, '0');
const toIsoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function extractDateFromTranscript(text = '', now = new Date()) {
  const lower = String(text || '').toLowerCase();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (/\b(parso|parson|day after tomorrow)\b/.test(lower)) {
    base.setDate(base.getDate() + 2);
    return toIsoDate(base);
  }
  if (/\b(kal|tomorrow|next day)\b/.test(lower)) {
    base.setDate(base.getDate() + 1);
    return toIsoDate(base);
  }
  if (/\b(aaj|aj|today)\b/.test(lower)) {
    return toIsoDate(base);
  }

  const inDaysMatch = lower.match(/\b(?:in|after)\s+(\d{1,2})\s+days?\b|\b(\d{1,2})\s+din\s+baad\b/);
  if (inDaysMatch) {
    const offset = Number(inDaysMatch[1] || inDaysMatch[2]);
    if (offset >= 1 && offset <= 90) {
      base.setDate(base.getDate() + offset);
      return toIsoDate(base);
    }
  }

  for (const [name, targetDay] of Object.entries(DAY_NAMES)) {
    if (new RegExp(`\\b${name}\\b`).test(lower)) {
      let diff = (targetDay - base.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      base.setDate(base.getDate() + diff);
      return toIsoDate(base);
    }
  }

  return '';
}

export function extractTimeFromTranscript(text = '') {
  const lower = String(text || '').toLowerCase();

  // Explicit 12h time e.g. "4:30 pm", "11 am"
  const ampmMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (ampmMatch) {
    let hr = Number(ampmMatch[1]);
    const min = Number(ampmMatch[2] || 0);
    if (hr >= 1 && hr <= 12 && min >= 0 && min < 60) {
      if (ampmMatch[3] === 'pm' && hr < 12) hr += 12;
      if (ampmMatch[3] === 'am' && hr === 12) hr = 0;
      return `${pad2(hr)}:${pad2(min)}`;
    }
  }

  // Hinglish "baje" e.g. "subah 10 baje", "dopahar 2:30 baje", "shaam 6 baje"
  const bajeMatch = lower.match(/\b(?:(subah|morning|dopahar|afternoon|shaam|sham|evening|raat|night)\s+)?(\d{1,2})(?::(\d{2}))?\s*(?:baje|bj)\b/);
  if (bajeMatch) {
    const part = bajeMatch[1] || '';
    let hr = Number(bajeMatch[2]);
    const min = Number(bajeMatch[3] || 0);
    if (hr >= 0 && hr <= 23 && min >= 0 && min < 60) {
      if (['dopahar', 'afternoon', 'shaam', 'sham', 'evening', 'raat', 'night'].includes(part) && hr >= 1 && hr < 12) {
        hr += 12;
      } else if (!part && hr >= 1 && hr <= 7) {
        // Default ambiguous 1-7 "baje" to PM business hours
        hr += 12;
      }
      return `${pad2(hr)}:${pad2(min)}`;
    }
  }

  // 24h explicit time e.g. "14:30"
  const time24Match = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (time24Match) {
    return `${pad2(Number(time24Match[1]))}:${time24Match[2]}`;
  }

  // Period defaults when no hour specified
  if (/\b(subah|morning)\b/.test(lower)) return '10:30';
  if (/\b(dopahar|afternoon)\b/.test(lower)) return '14:30';
  if (/\b(shaam|sham|evening)\b/.test(lower)) return '17:30';
  return '';
}

export function extractBudgetInr(text = '') {
  const lower = String(text || '').toLowerCase().replace(/,/g, '');
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|lacs|lakhs)\b/);
  if (lakhMatch) return Math.round(Number(lakhMatch[1]) * 100000);
  const kMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:k|hazar|hazaar|thousand)\b/);
  if (kMatch) return Math.round(Number(kMatch[1]) * 1000);
  return null;
}

export function parseHinglishRemark(transcript = '', now = new Date()) {
  const cleaned = String(transcript || '').trim();
  const lower = cleaned.toLowerCase();

  let outcome = 'connected';
  if (/\b(not interested|nahi chahiye|mana kar|decline|no interest)\b/.test(lower)) {
    outcome = 'not_interested';
  } else if (/\b(no answer|not picked|ringing|busy|switch off|switched off|cut kar|nahi uthaya)\b/.test(lower)) {
    outcome = 'no_answer';
  } else if (/\b(whatsapp|message bhej|brochure|pdf bhej|details bhej)\b/.test(lower)) {
    outcome = 'whatsapp';
  } else if (/\b(meeting|demo|visit|site visit|zoom|google meet)\b/.test(lower)) {
    outcome = 'meeting';
  } else if (/\b(callback|call back|call karna|baad me call|wapas call)\b/.test(lower)) {
    outcome = 'callback';
  } else if (/\b(interested|positive|ready|final|deal|payment|confirm)\b/.test(lower)) {
    outcome = 'interested';
  }

  let temperature = '';
  if (/\b(not interested|nahi chahiye|mana kar|cold|baad me dekhenge|next month)\b/.test(lower)) {
    temperature = 'cold';
  } else if (/\b(hot|urgent|turant|final|ready to pay|payment|aaj hi|confirm)\b/.test(lower)) {
    temperature = 'hot';
  } else if (/\b(warm|interested|demo|meeting|budget|proposal|quotation)\b/.test(lower)) {
    temperature = 'warm';
  }

  const nextFollowUpDate = extractDateFromTranscript(cleaned, now);
  const nextFollowUpTime = extractTimeFromTranscript(cleaned);
  const budget = extractBudgetInr(cleaned);

  return {
    content: cleaned,
    outcome,
    temperature,
    nextFollowUpDate,
    nextFollowUpTime,
    budget,
  };
}
