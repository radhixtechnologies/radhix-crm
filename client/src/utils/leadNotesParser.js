const DATE_TOKEN_REGEX = /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})$/;
const COMPANY_HINT_REGEX = /\b(pvt|ltd|llp|inc|corp|tech|solutions|services|enterprises|traders|associates|consultancy|institute|academy|clinic|hospital|builders|agency|studio|group)\b/i;
const NOTE_HINT_REGEX = /\b(interested|call|tomorrow|today|demo|budget|price|cost|quote|quotation|urgent|follow|followup|looking|need|wants|require|requirement|inquiry|enquiry|note|remark|whatsapp|callback|evening|morning|please|pls)\b/i;
const KNOWN_KV_LABEL_REGEX = /^(?:full[\s_]?name|lead[\s_]?name|client[\s_]?name|contact[\s_]?name|customer[\s_]?name|student[\s_]?name|name|first[\s_]?name|last[\s_]?name|phone(?:[\s_]?number)?|mobile(?:[\s_]?number|[\s_]?no)?|mob|whatsapp(?:[\s_]?number|[\s_]?no)?|contact(?:[\s_]?number|[\s_]?no|[\s_]?num)?|tel|number|email(?:[\s_]?address|[\s_]?id)?|e-mail|mail|company(?:[\s_]?name)?|business(?:[\s_]?name)?|organization|org(?:[\s_]?name)?|source|lead[\s_]?source|channel|status|lead[\s_]?status|stage|value|budget|amount|price|revenue|industry|sector|category|note|notes|remark|remarks|comment|comments|requirement|query|inquiry|enquiry|message|city|location)$/i;

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());

const cleanPhone = (phone) => {
  if (!phone) return '';
  let p = String(phone).trim().replace(/^p:\s*/i, '').replace(/["']/g, '').trim();
  const digits = p.replace(/\D/g, '');
  return digits.length >= 6 ? p : '';
};

const stripLinePrefix = (line) =>
  String(line || '').replace(/^\s*(?:(?:#?\d{1,4}[.):-]\s+)|(?:[•●▪►*]+\s*)|(?:-\s+))/, '').trim();

const parseFreeformLine = (rawLine, defaultSource, defaultStatus) => {
  let working = stripLinePrefix(rawLine);

  let email = '';
  const emailMatch = working.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  if (emailMatch && isValidEmail(emailMatch[0])) {
    email = emailMatch[0].toLowerCase().trim();
    working = working.replace(emailMatch[0], ' ');
  }

  let value = 0;
  const currencyMatch = working.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i);
  if (currencyMatch) {
    const parsedVal = parseFloat(currencyMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(parsedVal)) value = parsedVal;
    working = working.replace(currencyMatch[0], ' ');
  }

  let phone = '';
  const phoneCandidates = working.match(/(?:p:\s*)?(?:\+?\d[\d\s().-]{5,18}\d)/gi) || [];
  for (const candidate of phoneCandidates) {
    const trimmed = candidate.trim();
    if (DATE_TOKEN_REGEX.test(trimmed)) continue;
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length >= 6 && digits.length <= 15) {
      const cleaned = cleanPhone(trimmed);
      if (cleaned) {
        phone = cleaned;
        working = working.replace(candidate, ' ');
        break;
      }
    }
  }

  working = working.replace(/[<>()[\]]/g, ' ').trim();
  let segments = working
    .split(/\t|\||;|,|(?:\s+[-–—]\s+)|\s{2,}/)
    .map((s) => s.replace(/^[-–—:,|•\s]+|[-–—:,|•\s]+$/g, '').trim())
    .filter((s) => s.length > 0 && !/^(?:phone|mobile|mob|email|name|company|note|notes|remark|lead)[:.\s]*$/i.test(s));

  if (segments.length === 1 && segments[0].includes(' ')) {
    const idx = segments[0].search(/\s+(?:interested|need|needs|looking|want|wants|call|demo|for|regarding|budget|price|about|urgent|please)\b/i);
    if (idx > 1) {
      segments = [segments[0].slice(0, idx).trim(), segments[0].slice(idx).trim()].filter(Boolean);
    }
  }

  let name = '';
  let company = '';
  const notes = [];

  for (const seg of segments) {
    const wordCount = seg.split(/\s+/).length;
    const looksLikeNote = NOTE_HINT_REGEX.test(seg) || wordCount > 6;
    const looksLikeCompany = COMPANY_HINT_REGEX.test(seg);
    if (!name && !looksLikeNote && /[A-Za-z0-9]/.test(seg) && wordCount <= 5) {
      name = seg;
    } else if (!company && looksLikeCompany && !looksLikeNote) {
      company = seg;
    } else if (!company && name && !looksLikeNote && wordCount <= 4) {
      company = seg;
    } else {
      notes.push(seg);
    }
  }

  if (!name && company) name = company;
  if (!name) {
    if (phone) name = `Lead (${phone})`;
    else if (email) name = email.split('@')[0];
    else name = segments[0] || '';
  }

  return {
    name: name.trim(),
    phone,
    email,
    company,
    source: defaultSource || 'website',
    status: defaultStatus || 'new',
    value,
    notes: notes.join(' | '),
  };
};

const escapeCsvCell = (val) => {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Fallback CSV builder when backend is running an older build without /leads/import/text routes.
 */
export function convertNotesTextToCsvFile(rawText, defaultSource = 'website', defaultStatus = 'new') {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  const nonEmptyLines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);

  // If already headered CSV/TSV with Name + Phone/Email columns, pass directly
  if (nonEmptyLines.length >= 2) {
    const first = nonEmptyLines[0];
    const hasContact = first.split(/[\t,|;]/).some((c) => isValidEmail(c) || cleanPhone(c));
    if (!hasContact && /(?:name|phone|mobile|email|company)/i.test(first) && /[\t,|;]/.test(first)) {
      const csvText = first.includes('\t')
        ? nonEmptyLines.map((line) => line.split('\t').map(escapeCsvCell).join(',')).join('\n')
        : nonEmptyLines.join('\n');
      return new File([csvText], 'pasted_leads.csv', { type: 'text/csv' });
    }
  }

  // Detect multi-line Key:Value WhatsApp blocks
  const kvHits = nonEmptyLines.filter((line) => {
    const match = stripLinePrefix(line).match(/^([A-Za-z][A-Za-z0-9\s/_.]{1,30}?)\s*[:=\-–]\s+(.+)$/);
    return Boolean(match && KNOWN_KV_LABEL_REGEX.test(match[1].trim()));
  }).length;

  let rows = [];
  if (kvHits >= 2 && kvHits >= Math.ceil(nonEmptyLines.length * 0.45)) {
    let block = {};
    let extraNotes = [];
    const flush = () => {
      if (Object.keys(block).length === 0) return;
      const phone = cleanPhone(block.phone || block.mobile || block.mob || block.whatsapp || block.tel || block.number || block.contactno || block.contactnumber);
      const emailRaw = block.email || block.emailaddress || block.emailid || block.mail || '';
      const email = isValidEmail(emailRaw) ? emailRaw.toLowerCase().trim() : '';
      const name = block.name || block.fullname || block.leadname || block.clientname || block.company || (phone ? `Lead (${phone})` : '');
      rows.push({
        name,
        phone,
        email,
        company: block.company || block.companyname || block.business || block.businessname || '',
        source: block.source || block.leadsource || defaultSource || 'website',
        status: block.status || block.leadstatus || defaultStatus || 'new',
        value: Number(String(block.value || block.budget || block.amount || '0').replace(/[^0-9.]/g, '')) || 0,
        notes: [block.notes || block.note, ...extraNotes].filter(Boolean).join(' | '),
      });
      block = {};
      extraNotes = [];
    };

    for (const rawLine of normalized.split('\n')) {
      const line = rawLine.trim();
      if (!line) {
        flush();
        continue;
      }
      const cleaned = stripLinePrefix(line);
      const match = cleaned.match(/^([A-Za-z][A-Za-z0-9\s/_.]{1,30}?)\s*[:=\-–]\s+(.+)$/);
      if (match && KNOWN_KV_LABEL_REGEX.test(match[1].trim())) {
        const key = match[1].toLowerCase().replace(/[^a-z0-9]/g, '');
        if ((key === 'name' || key === 'fullname' || key === 'leadname') && (block.name || block.fullname || block.phone || block.mobile)) {
          flush();
        }
        if (/^(note|notes|remark|remarks|comment|comments|requirement|query|inquiry|enquiry|message|city|location)$/.test(key)) {
          extraNotes.push(match[2].trim());
        } else {
          block[key] = match[2].trim();
        }
      } else if (Object.keys(block).length === 0) {
        rows.push(parseFreeformLine(line, defaultSource, defaultStatus));
      } else {
        extraNotes.push(cleaned);
      }
    }
    flush();
  } else {
    rows = nonEmptyLines.map((line) => parseFreeformLine(line, defaultSource, defaultStatus));
  }

  const header = 'Full Name,Phone Number,Email,Company Name,Lead Source,Status,Budget / Value,Notes';
  const body = rows.map((r) => [
    r.name,
    r.phone,
    r.email,
    r.company,
    r.source,
    r.status,
    r.value || 0,
    r.notes,
  ].map(escapeCsvCell).join(','));

  return new File([[header, ...body].join('\n')], 'pasted_leads.csv', { type: 'text/csv' });
}
