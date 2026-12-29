const STANDARD_KEYS = new Set([
  'email', 'e-mail', 'email_address', 'work_email',
  'first_name', 'firstname',
  'last_name', 'lastname',
  'full_name', 'fullname', 'name',
  'phone_number', 'phone', 'mobile_number', 'mobile', 'whatsapp_number', 'contact_number',
  'company_name', 'company', 'business_name', 'organization', 'org_name',
  'industry', 'sector',
]);

function humanizeValue(raw = '') {
  const str = String(raw ?? '').trim();
  if (!str) return '';
  if (str.includes('@') || str.includes('://') || /^www\./i.test(str)) return str;
  const cleaned = str.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  // Preserve rupee ranges nicely: "₹10,000 - ₹25,000"
  return cleaned.replace(/\s*-\s*/g, ' – ').replace(/\s*–\s*/g, ' – ');
}

function humanizeLabel(rawName = '') {
  const cleaned = String(rawName || '')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Response';
}

function formatServiceLabel(raw = '') {
  const text = humanizeValue(raw);
  if (!text) return '';
  return text
    .split(' ')
    .map((w) => {
      const lw = w.toLowerCase();
      if (['crm', 'hrm', 'erp', 'saas', 'ui', 'ux', 'seo', 'api', 'ai', 'b2b'].includes(lw)) return lw.toUpperCase();
      if (w.length <= 1 || ['/', '&', '–'].includes(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

/**
 * Extracts a numeric INR estimate from Meta Instant Form budget answers
 * such as "₹10,000 - ₹25,000", "below ₹10,000", "₹50,000 - ₹1,00,000", "not decided yet".
 */
function parseBudgetValueInr(raw = '') {
  const str = String(raw || '').toLowerCase();
  if (!str || /not\s*decided|unknown|unsure|n\/a/.test(str)) return 0;

  const numMatches = [...str.replace(/,/g, '').matchAll(/(\d+(?:\.\d+)?)\s*(k|lakh|lac|lacs|lakhs)?/g)];
  if (!numMatches.length) return 0;

  const amounts = numMatches
    .map((m) => {
      let n = Number(m[1]);
      if (!Number.isFinite(n)) return 0;
      const unit = m[2] || '';
      if (unit === 'k') n *= 1000;
      else if (['lakh', 'lac', 'lacs', 'lakhs'].includes(unit)) n *= 100000;
      return Math.round(n);
    })
    .filter((n) => n >= 1000);

  if (!amounts.length) return 0;
  // Use upper bound for ranges (e.g. 10k-25k -> 25000, below 10k -> 10000)
  return Math.max(...amounts);
}

function classifyQuestionKey(rawKey = '') {
  const k = String(rawKey || '').toLowerCase();
  if (/service|looking\s*for|interested\s*in|product|requirement\s*type/.test(k)) return 'service';
  if (/budget|price|cost|invest|spend/.test(k)) return 'budgetRange';
  if (/when\s*do\s*you|start|timeline|how\s*soon|urgency/.test(k)) return 'timeline';
  if (/tell\s*us\s*about|project|describe|details|message|requirement/.test(k)) return 'projectDetails';
  return null;
}

/**
 * Parses Meta Graph API field_data array into structured Lead columns + raw readable answers.
 */
function parseMetaFormFields(fieldData = []) {
  const result = {
    service: '',
    budgetRange: '',
    timeline: '',
    projectDetails: '',
    value: 0,
    leadTemperature: '',
    formAnswers: [],
  };

  if (!Array.isArray(fieldData)) return result;

  for (const field of fieldData) {
    const rawKey = String(field?.name || '').trim();
    const keyLower = rawKey.toLowerCase();
    if (!keyLower || STANDARD_KEYS.has(keyLower)) continue;

    const rawValues = Array.isArray(field?.values) ? field.values : [];
    const valStr = rawValues
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .map((v) => humanizeValue(v))
      .join(', ');
    if (!valStr) continue;

    const label = humanizeLabel(rawKey);
    const slot = classifyQuestionKey(rawKey);

    if (slot === 'service') {
      result.service = formatServiceLabel(valStr);
      result.formAnswers.push({ key: keyLower, label, value: result.service });
    } else if (slot === 'budgetRange') {
      result.budgetRange = valStr;
      result.value = parseBudgetValueInr(valStr);
      result.formAnswers.push({ key: keyLower, label, value: valStr });
    } else if (slot === 'timeline') {
      result.timeline = valStr.charAt(0).toUpperCase() + valStr.slice(1);
      if (/immediate|urgent|asap|right\s*now|today/i.test(valStr)) {
        result.leadTemperature = 'hot';
      } else if (/1\s*month|within.*week/i.test(valStr)) {
        result.leadTemperature = 'warm';
      }
      result.formAnswers.push({ key: keyLower, label, value: result.timeline });
    } else if (slot === 'projectDetails') {
      result.projectDetails = valStr;
      result.formAnswers.push({ key: keyLower, label, value: valStr });
    } else {
      result.formAnswers.push({ key: keyLower, label, value: valStr });
    }
  }

  return result;
}

/**
 * Retroactively extracts structured fields from existing Lead notes created with
 * "Meta Instant Form Responses:\n• Question: Answer"
 */
function extractMetaFieldsFromNotes(notes = []) {
  const synthFieldData = [];
  for (const n of Array.isArray(notes) ? notes : []) {
    const content = String(n?.content || '');
    if (!content.includes('Meta Instant Form Responses:')) continue;
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^[•\-*]\s*([^:]+):\s*(.+)$/);
      if (!m) continue;
      const q = m[1].trim();
      const a = m[2].trim();
      if (!q || !a) continue;
      synthFieldData.push({ name: q, values: [a] });
    }
  }
  return parseMetaFormFields(synthFieldData);
}

module.exports = {
  STANDARD_KEYS,
  humanizeValue,
  humanizeLabel,
  formatServiceLabel,
  parseBudgetValueInr,
  parseMetaFormFields,
  extractMetaFieldsFromNotes,
};
