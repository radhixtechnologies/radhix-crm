import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    FiX,
    FiDownload,
    FiUpload,
    FiCheck,
    FiFileText,
    FiAlertCircle,
    FiLoader,
    FiClipboard,
    FiArrowLeft,
    FiZap,
    FiCalendar,
    FiTrash2,
    FiEye,
} from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { convertNotesTextToCsvFile } from '../../utils/leadNotesParser';
import './ImportLeadsModal.css';

const LEAD_SOURCES = [
    { value: 'website', label: 'Website' },
    { value: 'phone', label: 'Phone / Direct Call' },
    { value: 'referral', label: 'Referral' },
    { value: 'meta', label: 'Meta Ads (FB / IG)' },
    { value: 'justdial', label: 'Justdial' },
    { value: 'indiamart', label: 'IndiaMART' },
    { value: 'tradeindia', label: 'TradeIndia' },
    { value: 'social-media', label: 'Social Media' },
    { value: 'email', label: 'Email' },
    { value: 'other', label: 'Other' },
];

const LEAD_STATUSES = [
    { value: 'new', label: 'New' },
    { value: 'contacted', label: 'Contacted' },
    { value: 'qualified', label: 'Qualified' },
];

const SAMPLE_PASTE_TEXT = [
    'Rahul Sharma - 9876543210 - rahul@acmetech.in - Interested in CRM demo',
    'Priya Verma | +91 91234 56789 | Apex Traders | Follow up tomorrow evening',
    'Karan Patel, 9988776655, Budget ₹45000',
    '9113681271',
].join('\n');

const ImportLeadsModal = ({
    isOpen,
    onClose,
    onImportSuccess,
    onLeadsUpdated,
    initialMode = 'file',
}) => {
    const [importMode, setImportMode] = useState(initialMode); // 'file' | 'paste'
    const [step, setStep] = useState(1); // 1: Input, 2: Review, 3: Importing, 4: Complete
    const [file, setFile] = useState(null);
    const [notesText, setNotesText] = useState('');
    const [defaultSource, setDefaultSource] = useState('website');
    const [defaultStatus, setDefaultStatus] = useState('new');
    const [defaultFollowUpDate, setDefaultFollowUpDate] = useState('');
    const [summary, setSummary] = useState(null);
    const [progress, setProgress] = useState(0);
    const [importResults, setImportResults] = useState(null);
    const [error, setError] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [showSkippedDetails, setShowSkippedDetails] = useState(false);
    const closeTimerRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setImportMode(initialMode);
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
            if (closeTimerRef.current) {
                clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
            }
        };
    }, [isOpen, initialMode]);

    if (!isOpen) return null;

    const detectedLinesCount = notesText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean).length;

    const handleModeSwitch = (mode) => {
        setImportMode(mode);
        setError(null);
    };

    const handleFileChange = async (selectedFile) => {
        if (!selectedFile) return;

        setFile(selectedFile);
        setError(null);
        setPreviewLoading(true);

        try {
            const response = await salesService.previewLeadImport(selectedFile);

            if (response.data.success) {
                setSummary(response.data.data);
                setStep(2);
            }
        } catch (err) {
            console.error('Preview error:', err);
            setError(err.response?.data?.message || 'Failed to preview file. Please check that the file is a valid CSV or Excel spreadsheet.');
            setFile(null);
        } finally {
            setPreviewLoading(false);
        }
    };

    const handlePreviewNotes = async () => {
        if (!notesText.trim()) {
            setError('Please paste at least one lead line or note block to preview.');
            return;
        }

        setError(null);
        setPreviewLoading(true);

        try {
            let response;
            try {
                response = await salesService.previewLeadTextImport({
                    text: notesText,
                    source: defaultSource,
                    status: defaultStatus,
                });
            } catch (textErr) {
                // Graceful fallback if local backend has not yet restarted with /leads/import/text routes
                if (textErr?.response?.status === 404) {
                    const csvFile = convertNotesTextToCsvFile(notesText, defaultSource, defaultStatus);
                    response = await salesService.previewLeadImport(csvFile);
                } else {
                    throw textErr;
                }
            }

            if (response?.data?.success && response.data.data) {
                setSummary(response.data.data);
                setStep(2);
            } else {
                setError(response?.data?.message || 'Could not parse pasted notes.');
            }
        } catch (err) {
            console.error('Notes preview error:', err);
            setError(err.response?.data?.message || err.message || 'Could not parse the pasted notes. Check formatting and try again.');
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleImport = async () => {
        setStep(3);
        setProgress(0);
        setError(null);

        let progressInterval = null;
        try {
            progressInterval = setInterval(() => {
                setProgress((prev) => {
                    if (prev >= 90) {
                        clearInterval(progressInterval);
                        return 90;
                    }
                    return prev + 10;
                });
            }, 150);

            let response;
            if (importMode === 'paste') {
                try {
                    response = await salesService.importLeadsFromText({
                        text: notesText,
                        source: defaultSource,
                        status: defaultStatus,
                        followUpDate: defaultFollowUpDate || undefined,
                    });
                } catch (textErr) {
                    if (textErr?.response?.status === 404) {
                        const csvFile = convertNotesTextToCsvFile(notesText, defaultSource, defaultStatus);
                        response = await salesService.importLeads(csvFile);
                    } else {
                        throw textErr;
                    }
                }
            } else {
                response = await salesService.importLeads(file);
            }

            clearInterval(progressInterval);
            progressInterval = null;
            setProgress(100);

            if (response?.data?.success && response.data.data) {
                const results = response.data.data;
                setImportResults(results);
                setStep(4);

                if (onLeadsUpdated) {
                    onLeadsUpdated();
                }

                // Auto-close smoothly only when every row succeeded so skipped details stay readable
                if ((results?.failed?.length || 0) === 0 && onImportSuccess) {
                    closeTimerRef.current = setTimeout(() => {
                        onImportSuccess();
                    }, 1800);
                }
            } else {
                setError(response?.data?.message || 'Failed to import leads.');
                setStep(summary ? 2 : 1);
            }
        } catch (err) {
            if (progressInterval) clearInterval(progressInterval);
            console.error('Import error:', err);
            setError(err.response?.data?.message || err.message || 'Failed to import leads. Please try again.');
            setStep(summary ? 2 : 1);
        }
    };

    const handleDirectImportNotes = async () => {
        if (!notesText.trim()) {
            setError('Please paste at least one lead line or note block to import.');
            return;
        }
        await handleImport();
    };

    const cleanClose = () => {
        if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
        setStep(1);
        setFile(null);
        setNotesText('');
        setDefaultSource('website');
        setDefaultStatus('new');
        setDefaultFollowUpDate('');
        setSummary(null);
        setProgress(0);
        setImportResults(null);
        setError(null);
        setPreviewLoading(false);
        setShowSkippedDetails(false);
        onClose();
    };

    const handleDownloadTemplate = async () => {
        try {
            const response = await salesService.downloadLeadTemplate();
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'leads_template.xlsx';
            link.click();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Template download error:', err);
            setError('Failed to download template. Please try again.');
        }
    };

    return createPortal(
        <div className="import-leads-overlay" onClick={cleanClose}>
            <div className="import-leads-dialog" onClick={(e) => e.stopPropagation()}>
                <div className="import-leads-header">
                    <div className="header-title-row">
                        <div className="header-badge-icon">
                            {importMode === 'paste' ? <FiClipboard /> : <FiUpload />}
                        </div>
                        <div className="header-text">
                            <h2>Import Leads</h2>
                            <p className="modal-subtitle">
                                Upload Excel/CSV or paste notes from WhatsApp, Notepad, or Google Sheets
                            </p>
                        </div>
                    </div>
                    <button type="button" className="import-leads-close" onClick={cleanClose} aria-label="Close modal">
                        <FiX />
                    </button>
                </div>

                <div className="import-leads-body">
                    {error && step !== 1 && (
                        <div className="error-alert" style={{ marginBottom: '12px' }}>
                            <div className="alert-icon"><FiAlertCircle /></div>
                            <span>{error}</span>
                        </div>
                    )}
                    {step === 1 && (
                        <div className="step-content fade-in">
                            <div className="import-mode-tabs" role="tablist" aria-label="Import method">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={importMode === 'file'}
                                    className={`import-mode-tab ${importMode === 'file' ? 'active' : ''}`}
                                    onClick={() => handleModeSwitch('file')}
                                >
                                    <FiUpload /> Upload File (CSV / Excel)
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={importMode === 'paste'}
                                    className={`import-mode-tab ${importMode === 'paste' ? 'active' : ''}`}
                                    onClick={() => handleModeSwitch('paste')}
                                >
                                    <FiClipboard /> Quick Paste / Notes
                                    <span className="tab-pill-badge">
                                        <FiZap size={10} style={{ verticalAlign: '-1px', marginRight: '2px' }} />
                                        Fast
                                    </span>
                                </button>
                            </div>

                            {importMode === 'file' ? (
                                <>
                                    <div className="step-card">
                                        <div className="step-icon-wrapper">
                                            <FiDownload className="step-icon" />
                                        </div>
                                        <div className="step-details">
                                            <h4>Download Sample Template</h4>
                                            <p>Or upload any Meta Ads CSV, Google Sheets, or Excel export directly.</p>
                                            <button type="button" className="btn-link" onClick={handleDownloadTemplate}>
                                                Download Sample Excel
                                            </button>
                                        </div>
                                    </div>

                                    <div className="step-card active-step">
                                        <div className="step-icon-wrapper">
                                            <FiUpload className="step-icon" />
                                        </div>
                                        <div className="step-details full-width">
                                            <h4>Upload Spreadsheet / CSV</h4>
                                            <div
                                                className="file-upload-area compact"
                                                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    const droppedFile = e.dataTransfer.files[0];
                                                    if (droppedFile) {
                                                        handleFileChange(droppedFile);
                                                    }
                                                }}
                                            >
                                                <input
                                                    type="file"
                                                    accept=".csv,.xlsx,.xls,.tsv"
                                                    id="leadFileInput"
                                                    disabled={previewLoading}
                                                    onChange={(e) => handleFileChange(e.target.files[0])}
                                                    style={{ display: 'none' }}
                                                />
                                                <label htmlFor="leadFileInput" className="file-upload-label" style={{ cursor: previewLoading ? 'wait' : 'pointer' }}>
                                                    {previewLoading ? (
                                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#2563eb' }}>
                                                            <FiLoader className="spin" /> Reading and validating file...
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <span className="upload-link">Click to upload</span>
                                                            <span className="upload-hint"> or drag and drop CSV, XLSX, XLS (Up to 50MB)</span>
                                                        </>
                                                    )}
                                                </label>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="info-alert">
                                        <div className="alert-icon"><FiAlertCircle /></div>
                                        <span><strong>Smart Column Detection:</strong> Works with Meta Lead Ads exports, phone numbers with country codes (e.g. <code>p:+91...</code>), and custom column formats. Duplicate emails/numbers are skipped safely.</span>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="defaults-grid">
                                        <div className="default-field">
                                            <label htmlFor="pasteDefaultSource">Default Source</label>
                                            <select
                                                id="pasteDefaultSource"
                                                className="default-input"
                                                value={defaultSource}
                                                onChange={(e) => setDefaultSource(e.target.value)}
                                            >
                                                {LEAD_SOURCES.map((src) => (
                                                    <option key={src.value} value={src.value}>{src.label}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="default-field">
                                            <label htmlFor="pasteDefaultStatus">Default Stage</label>
                                            <select
                                                id="pasteDefaultStatus"
                                                className="default-input"
                                                value={defaultStatus}
                                                onChange={(e) => setDefaultStatus(e.target.value)}
                                            >
                                                {LEAD_STATUSES.map((st) => (
                                                    <option key={st.value} value={st.value}>{st.label}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="default-field">
                                            <label htmlFor="pasteFollowUpDate">
                                                <FiCalendar size={11} /> Follow-up Date
                                            </label>
                                            <input
                                                id="pasteFollowUpDate"
                                                type="date"
                                                className="default-input"
                                                value={defaultFollowUpDate}
                                                onChange={(e) => setDefaultFollowUpDate(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    <div className="notes-editor-card">
                                        <div className="notes-toolbar">
                                            <span className="notes-toolbar-title">
                                                <FiFileText color="#4f46e5" /> Paste Leads / Notes Below
                                            </span>
                                            <div className="notes-toolbar-actions">
                                                <button
                                                    type="button"
                                                    className="notes-mini-btn"
                                                    onClick={() => {
                                                        setNotesText(SAMPLE_PASTE_TEXT);
                                                        setError(null);
                                                    }}
                                                >
                                                    <FiZap size={12} /> Try Sample
                                                </button>
                                                {notesText.trim().length > 0 && (
                                                    <button
                                                        type="button"
                                                        className="notes-mini-btn danger"
                                                        onClick={() => {
                                                            setNotesText('');
                                                            setError(null);
                                                        }}
                                                    >
                                                        <FiTrash2 size={12} /> Clear
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <textarea
                                            className="notes-textarea"
                                            value={notesText}
                                            onChange={(e) => {
                                                setNotesText(e.target.value);
                                                if (error) setError(null);
                                            }}
                                            placeholder={`Paste leads directly here in any format:\n• Rahul Kumar - 9876543210 - rahul@company.com - Interested in ERP\n• Priya Sharma | +91 91234 56789 | Acme Co | Demo tomorrow\n• Name: Amit Verma / Phone: 9988776655 / Note: Call at 4 PM\n• Or copy rows directly from Excel / Google Sheets`}
                                            rows={7}
                                        />

                                        <div className="notes-statusbar">
                                            <div className="format-chips">
                                                <span className="format-chip">Notepad Lines</span>
                                                <span className="format-chip">WhatsApp Blocks</span>
                                                <span className="format-chip">Excel Copy-Paste</span>
                                                <span className="format-chip">Phone-Only Numbers</span>
                                            </div>
                                            <span className="lines-counter-pill">
                                                {detectedLinesCount} {detectedLinesCount === 1 ? 'line' : 'lines'}
                                            </span>
                                        </div>
                                    </div>
                                </>
                            )}

                            {error && (
                                <div className="error-alert">
                                    <div className="alert-icon"><FiAlertCircle /></div>
                                    <span>{error}</span>
                                </div>
                            )}
                        </div>
                    )}

                    {step === 2 && summary && (
                        <div className="step-content review-step fade-in">
                            <h3>Review & Confirm Import</h3>
                            <div className="review-card">
                                <div className="review-item">
                                    <span className="review-label">
                                        {importMode === 'paste' ? 'Import Source' : 'File Name'}
                                    </span>
                                    <div className="review-value">
                                        {importMode === 'paste' ? <FiClipboard /> : <FiFileText />}
                                        {importMode === 'paste'
                                            ? `Pasted Notes (${LEAD_SOURCES.find((s) => s.value === defaultSource)?.label || defaultSource})`
                                            : file?.name}
                                    </div>
                                </div>
                                <div className="review-row">
                                    <div className="review-stat">
                                        <span className="stat-value">{summary.totalRows}</span>
                                        <span className="stat-label">Detected Leads</span>
                                    </div>
                                    <div className="review-stat">
                                        <span className="stat-value" style={{ color: '#10b981' }}>{summary.validRows}</span>
                                        <span className="stat-label">Ready to Import</span>
                                    </div>
                                    {summary.invalidRows > 0 && (
                                        <div className="review-stat">
                                            <span className="stat-value" style={{ color: '#ef4444' }}>{summary.invalidRows}</span>
                                            <span className="stat-label">Needs Fix</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {Array.isArray(summary.preview) && summary.preview.length > 0 && (
                                <div className="preview-table-wrap">
                                    <div className="preview-table-scroll">
                                        <table className="preview-table">
                                            <thead>
                                                <tr>
                                                    <th>#</th>
                                                    <th>Name / Company</th>
                                                    <th>Contact</th>
                                                    <th>Notes / Remarks</th>
                                                    <th>Status</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {summary.preview.map((item) => (
                                                    <tr key={item.rowNumber} className={item.isValid ? '' : 'row-invalid'}>
                                                        <td>{item.rowNumber}</td>
                                                        <td>
                                                            <strong>{item.data?.name || 'Unnamed'}</strong>
                                                            {item.data?.company && (
                                                                <div className="preview-subtext">{item.data.company}</div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <div>{item.data?.phone || '-'}</div>
                                                            {item.data?.email && (
                                                                <div className="preview-subtext">{item.data.email}</div>
                                                            )}
                                                        </td>
                                                        <td className="preview-notes-cell" title={item.data?.notes || ''}>
                                                            {item.data?.notes || '-'}
                                                        </td>
                                                        <td>
                                                            {item.isValid ? (
                                                                <span className="status-pill ready">
                                                                    <FiCheck size={11} /> Ready
                                                                </span>
                                                            ) : (
                                                                <span className="status-pill invalid" title={item.errors?.join(', ')}>
                                                                    <FiAlertCircle size={11} /> {item.errors?.[0] || 'Invalid'}
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            <p className="review-note">
                                {summary.totalRows > 50 ? 'Showing first 50 leads in preview. ' : ''}
                                Duplicates against existing CRM leads are automatically skipped during import.
                            </p>
                        </div>
                    )}

                    {step === 2 && !summary && (
                        <div className="step-content review-step fade-in">
                            <p className="review-note">No parsed leads summary to show. Click "Back to Edit" to try again.</p>
                        </div>
                    )}

                    {step === 3 && (
                        <div className="step-content progress-step fade-in">
                            <h3>Importing Leads...</h3>
                            <div className="progress-container">
                                <div className="progress-bar-track">
                                    <div className="progress-bar-fill" style={{ width: `${progress}%` }}></div>
                                </div>
                                <span className="progress-label">{progress}% Complete</span>
                            </div>
                            <p className="progress-subtext">Parsing details, checking duplicates, and adding leads to your pipeline...</p>
                        </div>
                    )}

                    {step === 4 && importResults && (
                        <div className="step-content complete-step fade-in">
                            <div className="success-icon-wrapper">
                                <FiCheck className="success-icon" />
                            </div>
                            <h3>Import Complete!</h3>
                            <div className="results-card">
                                <div className="result-row">
                                    <span className="result-label">Total Processed:</span>
                                    <span className="result-value">{importResults.total}</span>
                                </div>
                                <div className="result-row success">
                                    <span className="result-label">Successfully Imported:</span>
                                    <span className="result-value" style={{ color: '#10b981', fontWeight: 700 }}>
                                        {importResults.success.length}
                                    </span>
                                </div>
                                {importResults.failed.length > 0 && (
                                    <>
                                        <div className="result-row warning">
                                            <span className="result-label">Skipped (Duplicate / Invalid):</span>
                                            <span className="result-value" style={{ color: '#f59e0b', fontWeight: 600 }}>
                                                {importResults.failed.length}
                                            </span>
                                        </div>
                                        <div style={{ marginTop: '12px' }}>
                                            <button
                                                type="button"
                                                onClick={() => setShowSkippedDetails(!showSkippedDetails)}
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    color: '#2563eb',
                                                    fontSize: '12px',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    textDecoration: 'underline',
                                                    padding: 0,
                                                }}
                                            >
                                                {showSkippedDetails
                                                    ? 'Hide Skipped Reasons ▲'
                                                    : `View ${importResults.failed.length} Skipped Leads Reasons ▼`}
                                            </button>
                                            {showSkippedDetails && (
                                                <div style={{
                                                    maxHeight: '140px',
                                                    overflowY: 'auto',
                                                    background: '#fffbeb',
                                                    border: '1px solid #fef3c7',
                                                    borderRadius: '6px',
                                                    padding: '8px',
                                                    marginTop: '8px',
                                                    fontSize: '11px',
                                                    color: '#92400e',
                                                    textAlign: 'left',
                                                }}>
                                                    {importResults.failed.map((f, i) => (
                                                        <div
                                                            key={i}
                                                            style={{
                                                                padding: '3px 0',
                                                                borderBottom: i < importResults.failed.length - 1 ? '1px dashed #fde68a' : 'none',
                                                            }}
                                                        >
                                                            <strong>Row {f.row} ({f.name}):</strong> {f.reason || f.errors?.join(', ')}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                            <p className="complete-note">Your leads list has been updated in real time.</p>
                        </div>
                    )}
                </div>

                <div className="import-leads-footer">
                    {step === 2 ? (
                        <button
                            type="button"
                            className="notes-mini-btn"
                            onClick={() => {
                                setStep(1);
                                setError(null);
                            }}
                        >
                            <FiArrowLeft size={13} /> Back to Edit
                        </button>
                    ) : <span />}

                    <div className="footer-right-actions">
                        <button type="button" className="btn-ghost" onClick={cleanClose}>
                            {step === 4 ? 'Done' : 'Cancel'}
                        </button>
                        {step === 2 && (
                            <button
                                type="button"
                                className="btn-gradient"
                                disabled={!summary?.validRows || summary.validRows === 0}
                                onClick={handleImport}
                            >
                                <FiUpload size={14} /> Import {summary?.validRows || 0} Leads
                            </button>
                        )}
                        {step === 1 && importMode === 'paste' && (
                            <>
                                <button
                                    type="button"
                                    className="btn-outline-preview"
                                    disabled={!notesText.trim() || previewLoading}
                                    onClick={handlePreviewNotes}
                                >
                                    {previewLoading ? (
                                        <>
                                            <FiLoader className="spin" /> Parsing...
                                        </>
                                    ) : (
                                        <>
                                            <FiEye size={14} /> Preview
                                        </>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    className="btn-gradient"
                                    disabled={!notesText.trim() || previewLoading}
                                    onClick={handleDirectImportNotes}
                                >
                                    <FiUpload size={14} /> Import Leads
                                </button>
                            </>
                        )}
                        {step === 1 && importMode === 'file' && (
                            <button type="button" className="notes-mini-btn" disabled>
                                Select File to Continue
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ImportLeadsModal;
