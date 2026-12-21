const XLSX = require('xlsx');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const Lead = require('../../models/Lead');
const Employee = require('../../models/Employee');
const Company = require('../../models/Company');
const SubscriptionPlan = require('../../models/SubscriptionPlan');
const FollowUp = require('../../models/FollowUp');
const {
    applyTenantScope,
    getTenantCompanyId,
    resolveCreatorCompanyId,
    isTeamManagerOrAdmin,
    intersectQuery,
    resolveOwnAssigneeIds,
} = require('../../utils/tenantHelper');
const { ensureEmployeeForUser } = require('../../utils/employeeHelper');
const { parseFollowUpDate } = require('../../utils/followUpSync');
const { asyncHandler } = require('../../utils/asyncHandler');
const AppError = require('../../utils/AppError');

const MAX_TEXT_IMPORT_LENGTH = 500 * 1024;
const MAX_TEXT_IMPORT_ROWS = 1000;

const removeUploadedFile = async (filePath) => {
    if (!filePath) return;
    try {
        await fs.promises.unlink(filePath);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
};

/**
 * Validate email format
 */
const isValidEmail = (email) => {
    if (!email) return false;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(String(email).trim());
};

const VALID_SOURCES = ['website', 'referral', 'social-media', 'email', 'phone', 'campaign', 'meta', 'indiamart', 'justdial', 'tradeindia', 'webhook', 'other'];
const VALID_STATUSES = ['new', 'contacted', 'qualified', 'converted', 'lost'];

const normalizeSource = (source, hasMetaInfo = false) => {
    if (hasMetaInfo) return 'meta';
    if (!source) return 'website';
    const s = String(source).toLowerCase().trim().replace(/\s+/g, '-');
    if (s.includes('meta') || s.includes('facebook') || s.includes('instagram') || s === 'fb' || s === 'ig') return 'meta';
    if (s.includes('justdial') || s === 'jd') return 'justdial';
    if (s.includes('indiamart')) return 'indiamart';
    if (s.includes('tradeindia')) return 'tradeindia';
    return VALID_SOURCES.includes(s) ? s : 'other';
};

const normalizeStatus = (status) => {
    if (!status) return 'new';
    const s = String(status).toLowerCase().trim();
    return VALID_STATUSES.includes(s) ? s : 'new';
};

/**
 * Clean phone number from Meta prefixes (e.g. "p:+919876543210") and reject booleans
 */
const cleanPhone = (phone) => {
    if (!phone) return '';
    let p = String(phone).trim();
    const lower = p.toLowerCase();
    if (lower === 'true' || lower === 'false' || lower === 'null' || lower === 'undefined' || lower === 'n/a') return '';
    p = p.replace(/^p:\s*/i, '');
    p = p.replace(/["']/g, '').trim();
    // Must contain at least 6 digits to be considered a real phone number
    const digits = p.replace(/\D/g, '');
    if (digits.length < 6) return '';
    return p;
};

/**
 * Intelligently maps an arbitrary row object from CSV/Excel into a standardized Lead object
 */
const mapRowToLead = (rawRow) => {
    const data = {};
    let firstName = '';
    let lastName = '';
    let directName = '';
    let companyName = '';
    let email = '';
    let phone = '';
    let source = '';
    let status = '';
    let value = 0;
    let notes = '';
    let industry = '';
    let adName = '';
    let campaignName = '';
    let formName = '';
    let platform = '';
    let metaLeadId = '';

    for (const [rawKey, rawVal] of Object.entries(rawRow)) {
        if (rawVal === undefined || rawVal === null) continue;
        const key = rawKey.toLowerCase().replace(/[^a-z0-9_]/g, '_').trim();
        const val = typeof rawVal === 'string' ? rawVal.trim() : String(rawVal).trim();
        if (!val) continue;

        // Meta specific attribution
        if (key === 'ad_name' || key === 'adname') adName = val;
        else if (key === 'campaign_name' || key === 'campaignname') campaignName = val;
        else if (key === 'form_name' || key === 'formname') formName = val;
        else if (key === 'platform') platform = val;
        else if (key === 'id' && /^\d{10,}$/.test(val)) metaLeadId = val;

        // Company
        else if (key === 'company' || key === 'company_name' || key === 'business_name' || key === 'organization' || key === 'org_name') {
            companyName = val;
        }

        // Person Name (guarded against ad_name, campaign_name, company_name, form_name)
        else if (
            key === 'full_name' || key === 'fullname' || key === 'name' || key === 'lead_name' ||
            key === 'client_name' || key === 'contact_name' || key === 'prospect_name' || key === 'student_name' ||
            (key.includes('name') && !key.includes('ad') && !key.includes('camp') && !key.includes('form') && !key.includes('comp') && !key.includes('org') && !key.includes('business'))
        ) {
            directName = val;
        } else if (key === 'first_name' || key === 'firstname' || key === 'fname') {
            firstName = val;
        } else if (key === 'last_name' || key === 'lastname' || key === 'lname') {
            lastName = val;
        }

        // Email
        else if (key === 'email' || key === 'e_mail' || key === 'email_address' || key === 'mail' || (key.includes('email') && !key.includes('verified') && !key.includes('consent') && !key.includes('status'))) {
            email = val.toLowerCase();
        }

        // Phone (strictly actual phone columns, NEVER status, consent, contacted or boolean columns like is_contacted)
        else if (
            (key.includes('phone') || key.includes('mobile') || key.includes('whatsapp') || key === 'tel' || key === 'contact_number' || key === 'contact_no' || key === 'contact_num') &&
            !key.includes('contacted') && !key.includes('consent') && !key.includes('permission') && !key.includes('status') && !key.includes('opt_in') && !key.includes('verified') && !key.includes('valid') && !key.includes('name')
        ) {
            const cleaned = cleanPhone(val);
            if (cleaned) {
                phone = cleaned;
            }
        }

        // Source
        else if (key === 'source' || key === 'lead_source' || key === 'channel') {
            source = val;
        }

        // Status
        else if (key === 'status' || key === 'lead_status' || key === 'stage') {
            status = val;
        }

        // Value
        else if (key === 'value' || key === 'budget' || key === 'amount' || key === 'revenue' || key === 'price') {
            const num = parseFloat(val.replace(/[^0-9.]/g, ''));
            if (!isNaN(num)) value = num;
        }

        // Industry / Category
        else if (key === 'industry' || key === 'sector' || key === 'category') {
            industry = val;
        }

        // Notes / Query
        else if (key === 'notes' || key === 'note' || key === 'message' || key === 'comments' || key === 'query' || key === 'inquiry' || key === 'requirement') {
            notes = val;
        }
    }

    // Name resolution
    let finalName = directName;
    if (!finalName && (firstName || lastName)) {
        finalName = `${firstName} ${lastName}`.trim();
    }
    if (!finalName) {
        if (companyName) finalName = companyName;
        else if (phone) finalName = `Lead (${phone})`;
        else if (email) finalName = email.split('@')[0];
        else finalName = 'Unnamed Lead';
    }

    const hasMeta = Boolean(adName || campaignName || formName || metaLeadId || (platform && (platform.includes('fb') || platform.includes('ig'))));

    return {
        name: finalName,
        email: email || '',
        phone: phone || '',
        company: companyName || '',
        source: normalizeSource(source, hasMeta),
        status: normalizeStatus(status),
        value: value || 0,
        industry: industry || '',
        notes: notes || '',
        _hasExplicitSource: Boolean(source || hasMeta),
        _hasExplicitStatus: Boolean(status),
        metaLeadId: metaLeadId || undefined,
        metaAttribution: hasMeta ? {
            adName,
            adsetName: campaignName,
            formId: formName,
            platform: platform || (hasMeta ? 'fb' : undefined),
        } : undefined,
    };
};

const DATE_TOKEN_REGEX = /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})$/;
const COMPANY_HINT_REGEX = /\b(pvt|ltd|llp|inc|corp|tech|solutions|services|enterprises|traders|associates|consultancy|institute|academy|clinic|hospital|builders|agency|studio|group)\b/i;
const NOTE_HINT_REGEX = /\b(interested|call|tomorrow|today|demo|budget|price|cost|quote|quotation|urgent|follow|followup|looking|need|wants|require|requirement|inquiry|enquiry|note|remark|whatsapp|callback|evening|morning|please|pls)\b/i;
const KNOWN_KV_LABEL_REGEX = /^(?:full[\s_]?name|lead[\s_]?name|client[\s_]?name|contact[\s_]?name|customer[\s_]?name|student[\s_]?name|name|first[\s_]?name|last[\s_]?name|phone(?:[\s_]?number)?|mobile(?:[\s_]?number|[\s_]?no)?|mob|whatsapp(?:[\s_]?number|[\s_]?no)?|contact(?:[\s_]?number|[\s_]?no|[\s_]?num)?|tel|number|email(?:[\s_]?address|[\s_]?id)?|e-mail|mail|company(?:[\s_]?name)?|business(?:[\s_]?name)?|organization|org(?:[\s_]?name)?|source|lead[\s_]?source|channel|status|lead[\s_]?status|stage|value|budget|amount|price|revenue|industry|sector|category|note|notes|remark|remarks|comment|comments|requirement|query|inquiry|enquiry|message|city|location)$/i;

const applyTextDefaults = (leadData, options = {}) => {
    const { defaultSource, defaultStatus } = options;
    const resolved = { ...leadData };
    if (!resolved._hasExplicitSource && defaultSource) {
        resolved.source = normalizeSource(defaultSource, false);
    }
    if (!resolved._hasExplicitStatus && defaultStatus) {
        resolved.status = normalizeStatus(defaultStatus);
    }
    return resolved;
};

const stripLineListPrefix = (line) => String(line || '')
    .replace(/^\s*(?:(?:#?\d{1,4}[.):\-]\s+)|(?:[•●▪►*]+\s*)|(?:-\s+))/, '')
    .trim();

const parseDelimitedLine = (line, delimiter) => {
    if (delimiter !== ',') {
        return line.split(delimiter).map((cell) => cell.replace(/^["']|["']$/g, '').trim());
    }
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            cells.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    cells.push(current.trim());
    return cells;
};

const parseFreeformLeadLine = (rawLine, options = {}) => {
    let working = stripLineListPrefix(rawLine);

    // 1. Extract email
    let email = '';
    const emailMatch = working.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    if (emailMatch && isValidEmail(emailMatch[0])) {
        email = emailMatch[0].toLowerCase().trim();
        working = working.replace(emailMatch[0], ' ');
    }

    // 2. Extract currency budget/value before scanning phone numbers
    let value = 0;
    const currencyMatch = working.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i);
    if (currencyMatch) {
        const parsedVal = parseFloat(currencyMatch[1].replace(/,/g, ''));
        if (!isNaN(parsedVal)) value = parsedVal;
        working = working.replace(currencyMatch[0], ' ');
    }

    // 3. Extract valid phone number (ignoring calendar dates)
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

    // 4. Clean angle brackets / leftover wrappers and split remaining descriptive segments
    working = working.replace(/[<>()[\]]/g, ' ').trim();
    let segments = working
        .split(/\t|\||;|,|(?:\s+[-–—]\s+)|\s{2,}/)
        .map((s) => s.replace(/^[-–—:,|•\s]+|[-–—:,|•\s]+$/g, '').trim())
        .filter((s) => s.length > 0 && !/^(?:phone|mobile|mob|email|name|company|note|notes|remark|lead)[:.\s]*$/i.test(s));

    // Handle single-space mixed line like "Vikram Singh Interested in CRM"
    if (segments.length === 1 && segments[0].includes(' ')) {
        const noteWordIdx = segments[0].search(/\s+(?:interested|need|needs|looking|want|wants|call|demo|for|regarding|budget|price|about|urgent|please)\b/i);
        if (noteWordIdx > 1) {
            const head = segments[0].slice(0, noteWordIdx).trim();
            const tail = segments[0].slice(noteWordIdx).trim();
            segments = [head, tail].filter(Boolean);
        }
    }

    let name = '';
    let company = '';
    const noteParts = [];

    for (const seg of segments) {
        const wordCount = seg.split(/\s+/).length;
        const looksLikeNote = NOTE_HINT_REGEX.test(seg) || wordCount > 6;
        const looksLikeCompany = COMPANY_HINT_REGEX.test(seg);

        if (!name && !looksLikeNote && /[A-Za-z0-9]/.test(seg) && wordCount <= 5) {
            name = seg;
        } else if (!company && looksLikeCompany && !looksLikeNote) {
            company = seg;
        } else if (!company && name && !looksLikeNote && wordCount <= 4 && !phoneCandidates.includes(seg)) {
            company = seg;
        } else {
            noteParts.push(seg);
        }
    }

    if (!name && company) name = company;
    if (!name) {
        if (phone) name = `Lead (${phone})`;
        else if (email) name = email.split('@')[0];
        else name = segments[0] || '';
    }

    return applyTextDefaults({
        name: name.trim(),
        email,
        phone,
        company,
        source: normalizeSource('', false),
        status: normalizeStatus(''),
        value,
        industry: '',
        notes: noteParts.join(' | '),
        _hasExplicitSource: false,
        _hasExplicitStatus: false,
    }, options);
};

/**
 * Parse raw pasted text (Spreadsheet copy-paste, WhatsApp Key:Value blocks, or Notepad freeform lines)
 */
const parseLeadNotesText = (rawText, options = {}) => {
    const normalizedText = String(rawText || '').replace(/\r\n?/g, '\n').trim();
    if (!normalizedText) return [];

    const nonEmptyLines = normalizedText.split('\n').map((l) => l.trim()).filter(Boolean);
    if (nonEmptyLines.length === 0) return [];
    if (nonEmptyLines.length > MAX_TEXT_IMPORT_ROWS) {
        throw new AppError(`Too many lines in one paste (${nonEmptyLines.length}). Please import up to ${MAX_TEXT_IMPORT_ROWS} rows at a time.`, 400);
    }

    // Strategy 1: Headered Delimited Table (Excel / Google Sheets / CSV paste)
    if (nonEmptyLines.length >= 2) {
        const firstLine = nonEmptyLines[0];
        let delimiter = '';
        if (firstLine.includes('\t')) delimiter = '\t';
        else if ((firstLine.match(/\|/g) || []).length >= 1) delimiter = '|';
        else if ((firstLine.match(/;/g) || []).length >= 1) delimiter = ';';
        else if ((firstLine.match(/,/g) || []).length >= 1) delimiter = ',';

        if (delimiter) {
            const firstCells = parseDelimitedLine(firstLine, delimiter);
            const hasContactInHeader = firstCells.some((c) => isValidEmail(c) || cleanPhone(c));
            const looksLikeHeader = !hasContactInHeader && firstCells.length >= 2 && firstCells.some((c) =>
                /(?:name|phone|mobile|whatsapp|email|mail|company|source|status|note|budget|value|industry)/i.test(c)
            );
            if (looksLikeHeader) {
                const headers = firstCells.map((h) => h.replace(/^["']|["']$/g, '').trim());
                return nonEmptyLines.slice(1).map((line, idx) => {
                    const cells = parseDelimitedLine(line, delimiter);
                    const rawObj = {};
                    headers.forEach((h, cIdx) => {
                        if (h && cells[cIdx] !== undefined) rawObj[h] = cells[cIdx];
                    });
                    return {
                        rowNumber: idx + 2,
                        data: applyTextDefaults(mapRowToLead(rawObj), options),
                        raw: line,
                    };
                });
            }
        }
    }

    // Strategy 2: Multi-line Key:Value blocks (e.g., WhatsApp / Enquiry cards)
    const kvMatches = nonEmptyLines.map((line) => {
        const cleaned = stripLineListPrefix(line);
        const match = cleaned.match(/^([A-Za-z][A-Za-z0-9\s/_.]{1,30}?)\s*[:=\-–]\s+(.+)$/);
        if (match && KNOWN_KV_LABEL_REGEX.test(match[1].trim())) {
            return { key: match[1].trim(), val: match[2].trim(), raw: line };
        }
        return null;
    });

    const kvLineCount = kvMatches.filter(Boolean).length;
    if (kvLineCount >= 2 && kvLineCount >= Math.ceil(nonEmptyLines.length * 0.45)) {
        const blocks = [];
        let currentBlock = {};
        let extraNotes = [];
        let startLineNumber = 1;

        const flushBlock = () => {
            if (Object.keys(currentBlock).length > 0) {
                if (extraNotes.length > 0) {
                    currentBlock.notes = [currentBlock.notes, ...extraNotes].filter(Boolean).join(' | ');
                }
                blocks.push({
                    rowNumber: startLineNumber,
                    data: applyTextDefaults(mapRowToLead(currentBlock), options),
                });
                currentBlock = {};
                extraNotes = [];
            }
        };

        const rawLines = normalizedText.split('\n');
        rawLines.forEach((rawLine, idx) => {
            const line = rawLine.trim();
            if (!line) {
                flushBlock();
                return;
            }
            const cleaned = stripLineListPrefix(line);
            const match = cleaned.match(/^([A-Za-z][A-Za-z0-9\s/_.]{1,30}?)\s*[:=\-–]\s+(.+)$/);
            if (match && KNOWN_KV_LABEL_REGEX.test(match[1].trim())) {
                const rawKey = match[1].trim();
                const normKey = rawKey.toLowerCase().replace(/[^a-z0-9]/g, '');
                const isStarterKey = normKey === 'name' || normKey === 'fullname' || normKey === 'leadname' || normKey === 'clientname';
                const blockAlreadyHasIdentity = Object.keys(currentBlock).some((k) => {
                    const nk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
                    return nk.includes('name') || nk.includes('phone') || nk.includes('mobile') || nk.includes('email');
                });
                if (isStarterKey && blockAlreadyHasIdentity) {
                    flushBlock();
                }
                if (Object.keys(currentBlock).length === 0) startLineNumber = idx + 1;

                if (/^(?:city|location)$/i.test(rawKey)) {
                    extraNotes.push(`${rawKey}: ${match[2].trim()}`);
                } else if (/^(?:note|notes|remark|remarks|comment|comments|requirement|query|inquiry|enquiry|message)$/i.test(rawKey)) {
                    extraNotes.push(match[2].trim());
                } else {
                    currentBlock[rawKey] = match[2].trim();
                }
            } else {
                if (Object.keys(currentBlock).length === 0) {
                    // Standalone line outside a KV block
                    blocks.push({
                        rowNumber: idx + 1,
                        data: parseFreeformLeadLine(line, options),
                        raw: line,
                    });
                } else {
                    extraNotes.push(cleaned);
                }
            }
        });
        flushBlock();

        if (blocks.length > 0) return blocks;
    }

    // Strategy 3: Line-by-line freeform Notepad / Mixed WhatsApp lines
    return nonEmptyLines.map((line, index) => ({
        rowNumber: index + 1,
        data: parseFreeformLeadLine(line, options),
        raw: line,
    }));
};

/**
 * Robust Spreadsheet / CSV Parser using SheetJS with Fallback
 */
const parseSpreadsheetFile = (filePath) => {
    // Strategy 1: SheetJS (XLSX) - handles CSV, XLSX, XLS with any encoding
    try {
        const workbook = XLSX.readFile(filePath, { raw: false, cellDates: true, defval: '' });
        if (workbook && workbook.SheetNames && workbook.SheetNames.length > 0) {
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
            if (Array.isArray(rawRows) && rawRows.length > 0) {
                return rawRows.map((row, index) => ({
                    rowNumber: index + 2, // 1-indexed row number excluding header
                    data: mapRowToLead(row),
                    raw: row
                }));
            }
        }
    } catch (xlsxErr) {
        console.warn('SheetJS read failed, attempting fallback parser:', xlsxErr.message);
    }

    // Strategy 2: Raw Line Parser Fallback (for standard text/CSV)
    try {
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split(/\r?\n/).filter(line => line.trim().length > 0);
        if (lines.length > 1) {
            const firstLine = lines[0];
            let delimiter = ',';
            if ((firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length) delimiter = ';';
            if ((firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length) delimiter = '\t';

            const headers = lines[0].split(delimiter).map(h => h.replace(/^["']|["']$/g, '').trim());
            const parsedRows = [];

            for (let i = 1; i < lines.length; i++) {
                const line = lines[i];
                const cells = line.split(delimiter).map(c => c.replace(/^["']|["']$/g, '').trim());
                const rawObj = {};
                headers.forEach((h, idx) => {
                    if (h && cells[idx] !== undefined) rawObj[h] = cells[idx];
                });

                parsedRows.push({
                    rowNumber: i + 1,
                    data: mapRowToLead(rawObj),
                    raw: rawObj
                });
            }
            return parsedRows;
        }
    } catch (lineErr) {
        console.error('Line fallback parser failed:', lineErr.message);
    }

    return [];
};

/**
 * Validate parsed lead row
 */
const validateRow = (leadData) => {
    const errors = [];
    if (!leadData.name || leadData.name.trim() === '') {
        errors.push('Name is required');
    }

    if (leadData.email && !isValidEmail(leadData.email)) {
        errors.push('Invalid email format');
    }

    // Must have at least phone or email or valid contact
    if (!leadData.phone && !leadData.email) {
        errors.push('Provide at least Phone or Email for contact');
    }

    return {
        isValid: errors.length === 0,
        errors,
    };
};

/**
 * @desc    Download sample import template for Leads
 * @route   GET /api/sales/leads/import/template
 * @access  Private
 */
exports.downloadLeadTemplate = asyncHandler(async (req, res) => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Leads Template');

    worksheet.columns = [
        { header: 'Full Name', key: 'name', width: 25 },
        { header: 'Email', key: 'email', width: 30 },
        { header: 'Phone Number', key: 'phone', width: 20 },
        { header: 'Company Name', key: 'company', width: 25 },
        { header: 'Lead Source', key: 'source', width: 16 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Budget / Value', key: 'value', width: 15 },
        { header: 'Notes', key: 'notes', width: 35 },
    ];

    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE8F0FE' },
    };

    worksheet.addRow({
        name: 'Aarav Sharma',
        email: 'aarav.sharma@example.com',
        phone: '+91 98765 43210',
        company: 'Apex Global Technologies',
        source: 'meta',
        status: 'new',
        value: 75000,
        notes: 'Interested in enterprise subscription & demo.',
    });

    worksheet.addRow({
        name: 'Pooja Verma',
        email: 'pooja.verma@example.com',
        phone: '+91 98111 22334',
        company: 'Verma Healthcare',
        source: 'website',
        status: 'qualified',
        value: 120000,
        notes: 'Inquired from website contact form.',
    });

    const uploadsDir = path.join(__dirname, '../../../uploads/exports');
    if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const filePath = path.join(uploadsDir, 'leads_template.xlsx');
    await workbook.xlsx.writeFile(filePath);

    res.download(filePath, 'leads_template.xlsx');
});

const buildPreviewPayload = (rows) => {
    const preview = rows.map(({ rowNumber, data }) => {
        const validation = validateRow(data);
        return {
            rowNumber,
            data: {
                name: data.name,
                email: data.email,
                phone: data.phone,
                company: data.company,
                source: data.source,
                status: data.status,
                value: data.value,
                notes: data.notes,
            },
            isValid: validation.isValid,
            errors: validation.errors,
        };
    });

    return {
        preview: preview.slice(0, 50),
        totalRows: preview.length,
        validRows: preview.filter((p) => p.isValid).length,
        invalidRows: preview.filter((p) => !p.isValid).length,
        headers: Object.keys(rows[0]?.data || {}).filter((k) => !k.startsWith('_')),
    };
};

const importParsedLeadRows = async ({ rows, user, followUpDate = null }) => {
    const leadCompanyId = await resolveCreatorCompanyId(user);

    // Quota verification
    if (leadCompanyId) {
        const company = await Company.findById(leadCompanyId).populate('subscription.plan');
        if (company) {
            const plan = company.subscription?.plan || await SubscriptionPlan.findOne({ slug: company.subscription?.planSlug || 'starter' });
            const maxLeads = plan?.limits?.maxLeads ?? (company.subscription?.planSlug === 'starter' ? 1000 : 10000);
            const currentCount = await Lead.countDocuments({ tenantCompany: leadCompanyId, isDeleted: { $ne: true } });

            if (currentCount >= maxLeads) {
                throw new AppError(`Subscription Lead Limit Reached: Your current plan (${plan?.name || 'Starter'}) allows up to ${maxLeads.toLocaleString()} active leads. Please upgrade to import more leads.`, 403);
            }
        }
    }

    const parsedFollowUpDate = followUpDate ? parseFollowUpDate(followUpDate) : null;

    // Resolving sales rep / uploader employee (auto-provision if user has no Employee profile yet)
    let assignedTo = undefined;
    let uploaderEmployee = await Employee.findOne({ user: user._id, deletedAt: null });
    if (!uploaderEmployee) {
        uploaderEmployee = await ensureEmployeeForUser(user).catch(() => null);
    }
    if (uploaderEmployee) {
        assignedTo = uploaderEmployee._id;
    } else if (user?._id) {
        assignedTo = user._id;
    }

    const results = { success: [], failed: [], total: rows.length };
    const seenEmails = new Set();
    const seenPhones = new Set();

    for (const { rowNumber, data: leadData } of rows) {
        const validation = validateRow(leadData);

        if (!validation.isValid) {
            results.failed.push({
                row: rowNumber,
                name: leadData.name || 'Unnamed',
                errors: validation.errors,
                reason: validation.errors.join(', '),
            });
            continue;
        }

        try {
            let isDuplicate = false;
            const normalizedEmail = leadData.email ? leadData.email.toLowerCase().trim() : '';
            if (normalizedEmail && isValidEmail(normalizedEmail)) {
                if (seenEmails.has(normalizedEmail)) {
                    isDuplicate = true;
                } else {
                    isDuplicate = await Lead.exists({
                        tenantCompany: leadCompanyId || null,
                        email: normalizedEmail,
                        isDeleted: { $ne: true },
                    });
                }
            }

            const phoneDigits = (leadData.phone || '').replace(/\D/g, '');
            if (!isDuplicate && phoneDigits.length >= 6) {
                if (seenPhones.has(phoneDigits)) {
                    isDuplicate = true;
                } else {
                    isDuplicate = await Lead.exists({
                        tenantCompany: leadCompanyId || null,
                        phone: leadData.phone.trim(),
                        isDeleted: { $ne: true },
                    });
                }
            }

            if (!isDuplicate && leadData.metaLeadId) {
                isDuplicate = await Lead.exists({
                    tenantCompany: leadCompanyId || null,
                    metaLeadId: leadData.metaLeadId,
                    isDeleted: { $ne: true },
                });
            }

            if (isDuplicate) {
                results.failed.push({
                    row: rowNumber,
                    name: leadData.name,
                    errors: ['Duplicate lead (Email or Phone already exists in CRM)'],
                    reason: 'Duplicate Lead',
                });
                continue;
            }

            if (normalizedEmail) seenEmails.add(normalizedEmail);
            if (phoneDigits.length >= 6) seenPhones.add(phoneDigits);

            const payload = {
                name: leadData.name,
                email: normalizedEmail,
                phone: leadData.phone || '',
                company: leadData.company || '',
                source: leadData.source || 'website',
                status: leadData.status || 'new',
                value: leadData.value || 0,
                industry: leadData.industry || '',
                tenantCompany: leadCompanyId || null,
                createdBy: user._id,
                ...(assignedTo ? { assignedTo } : {}),
                ...(parsedFollowUpDate ? { followUpDate: parsedFollowUpDate } : {}),
                ...(leadData.metaLeadId ? { metaLeadId: leadData.metaLeadId } : {}),
                ...(leadData.metaAttribution ? { metaAttribution: leadData.metaAttribution } : {}),
            };

            if (leadData.notes) {
                payload.notes = [{
                    content: leadData.notes,
                    addedBy: user._id,
                    addedAt: new Date(),
                }];
                payload.lastRemark = {
                    content: leadData.notes,
                    remarkType: parsedFollowUpDate ? 'followup' : 'remark',
                    addedBy: user._id,
                    addedByName: user?.name || user?.email || 'Team Member',
                    addedAt: new Date(),
                    ...(parsedFollowUpDate ? { nextFollowUpDate: parsedFollowUpDate } : {}),
                };
            }

            const created = await Lead.create(payload);

            if (parsedFollowUpDate && typeof FollowUp?.create === 'function') {
                await FollowUp.create({
                    company: leadCompanyId || null,
                    type: 'lead',
                    relatedId: created._id,
                    title: `Follow-up: ${created.name}`,
                    description: leadData.notes || 'Initial follow-up from lead import',
                    scheduledDate: parsedFollowUpDate,
                    typeOfFollowUp: 'call',
                    assignedTo: assignedTo || user._id,
                    createdBy: user._id,
                }).catch(() => {});
            }

            results.success.push({
                row: rowNumber,
                id: created._id,
                name: created.name,
            });
        } catch (createErr) {
            results.failed.push({
                row: rowNumber,
                name: leadData.name,
                errors: [createErr.message],
                reason: 'Database Insert Error',
            });
        }
    }

    return results;
};

/**
 * @desc    Preview Leads Import (Validation Only)
 * @route   POST /api/sales/leads/import/preview
 * @access  Private
 */
exports.previewLeads = asyncHandler(async (req, res) => {
    if (!req.file) {
        throw new AppError('No file uploaded. Please select an Excel or CSV file.', 400);
    }

    const filePath = req.file.path;

    try {
        const rows = parseSpreadsheetFile(filePath);

        if (!rows || rows.length === 0) {
            throw new AppError('The uploaded file is empty or could not be read. Please upload a valid CSV or Excel file.', 400);
        }

        const data = buildPreviewPayload(rows);
        await removeUploadedFile(filePath);

        res.status(200).json({
            success: true,
            data,
        });
    } catch (error) {
        await removeUploadedFile(filePath);
        if (error instanceof AppError) throw error;
        throw new AppError(`Preview failed: ${error.message}`, 500);
    }
});

/**
 * @desc    Preview Leads pasted as Notes / Raw Text
 * @route   POST /api/sales/leads/import/text/preview
 * @access  Private
 */
exports.previewTextLeads = asyncHandler(async (req, res) => {
    const { text = '', source = '', status = '' } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
        throw new AppError('Please paste lead notes or text lines to preview.', 400);
    }
    if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_IMPORT_LENGTH) {
        throw new AppError('Pasted text exceeds the 500KB limit. Split into smaller batches.', 400);
    }

    const rows = parseLeadNotesText(text, { defaultSource: source, defaultStatus: status });
    if (!rows || rows.length === 0) {
        throw new AppError('No readable leads were detected in the pasted text.', 400);
    }

    res.status(200).json({
        success: true,
        data: buildPreviewPayload(rows),
    });
});

/**
 * @desc    Import Leads from Excel/CSV
 * @route   POST /api/sales/leads/import
 * @access  Private
 */
exports.importLeads = asyncHandler(async (req, res) => {
    if (!req.file) {
        throw new AppError('No file uploaded. Please select an Excel or CSV file.', 400);
    }

    const filePath = req.file.path;

    try {
        const rows = parseSpreadsheetFile(filePath);

        if (!rows || rows.length === 0) {
            throw new AppError('The file contains no readable data rows.', 400);
        }

        const results = await importParsedLeadRows({ rows, user: req.user });

        await removeUploadedFile(filePath);

        const msg = `${results.total} rows parsed → ${results.success.length} successfully imported → ${results.failed.length} skipped${results.failed.length > 0 ? ' (duplicate or invalid)' : ''}`;

        res.status(200).json({
            success: true,
            message: msg,
            data: results,
        });
    } catch (error) {
        await removeUploadedFile(filePath);
        if (error instanceof AppError) throw error;
        throw new AppError(`Import process failed: ${error.message}`, 500);
    }
});

/**
 * @desc    Import Leads from pasted Notes / Raw Text
 * @route   POST /api/sales/leads/import/text
 * @access  Private
 */
exports.importTextLeads = asyncHandler(async (req, res) => {
    const { text = '', source = '', status = '', followUpDate = '' } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
        throw new AppError('Please paste lead notes or text lines to import.', 400);
    }
    if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_IMPORT_LENGTH) {
        throw new AppError('Pasted text exceeds the 500KB limit. Split into smaller batches.', 400);
    }

    const rows = parseLeadNotesText(text, { defaultSource: source, defaultStatus: status });
    if (!rows || rows.length === 0) {
        throw new AppError('No readable leads were found in the pasted notes.', 400);
    }

    const results = await importParsedLeadRows({
        rows,
        user: req.user,
        followUpDate: followUpDate || null,
    });

    const msg = `${results.total} rows parsed → ${results.success.length} successfully imported → ${results.failed.length} skipped${results.failed.length > 0 ? ' (duplicate or invalid)' : ''}`;

    res.status(200).json({
        success: true,
        message: msg,
        data: results,
    });
});

exports.parseLeadNotesText = parseLeadNotesText;

/**
 * Export Leads to CSV
 */
exports.exportLeads = asyncHandler(async (req, res) => {
    const { assertCsvExportAllowed } = require('../../utils/privacyMask');
    await assertCsvExportAllowed(req.user);
    let baseFilter = { isDeleted: { $ne: true } };
    if (!isTeamManagerOrAdmin(req.user)) {
        const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(req.user);
        const ownerCond = ownUserId
            ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
            : { assignedTo: { $in: assigneeIds } };
        baseFilter = intersectQuery(baseFilter, ownerCond);
    }
    const filter = await applyTenantScope(baseFilter, req.user, 'lead');

    const leads = await Lead.find(filter)
        .populate({
            path: 'assignedTo',
            select: 'user employeeId',
            populate: { path: 'user', select: 'name email' },
        })
        .sort({ createdAt: -1 });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Leads Export');

    worksheet.columns = [
        { header: 'Lead ID', key: 'id', width: 24 },
        { header: 'Full Name', key: 'name', width: 25 },
        { header: 'Email', key: 'email', width: 28 },
        { header: 'Phone', key: 'phone', width: 18 },
        { header: 'Company / Organization', key: 'company', width: 25 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Lead Temperature', key: 'temperature', width: 15 },
        { header: 'Lead Score', key: 'score', width: 12 },
        { header: 'Lead Value (INR)', key: 'value', width: 18 },
        { header: 'Lead Source', key: 'source', width: 18 },
        { header: 'Assigned To', key: 'assignedTo', width: 22 },
        { header: 'Created Date', key: 'createdAt', width: 20 },
    ];

    leads.forEach((l) => {
        worksheet.addRow({
            id: l._id.toString(),
            name: l.name || '',
            email: l.email || '',
            phone: l.phone || '',
            company: l.company || '',
            status: l.status || 'new',
            temperature: l.leadTemperature || 'cold',
            score: l.qualificationScore || 0,
            value: l.value || 0,
            source: l.source || 'website',
            assignedTo: l.assignedTo?.user?.name || l.assignedTo?.name || l.assignedTo?.employeeId || 'Unassigned',
            createdAt: l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN') : '',
        });
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=Leads_Export_${Date.now()}.csv`);

    await workbook.csv.write(res);
    res.end();
});
