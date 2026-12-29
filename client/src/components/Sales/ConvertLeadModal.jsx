import { useState } from 'react';
import { FiX, FiArrowRight, FiCheckCircle, FiDollarSign, FiUserCheck, FiBriefcase, FiAlertCircle } from 'react-icons/fi';
import '../../styles/sales/convert-lead-modal.css';

const ConvertLeadModal = ({ lead, onClose, onConvert }) => {
    const defaultCloseDate = (() => {
        const d = new Date();
        d.setDate(d.getDate() + 30);
        return d.toISOString().split('T')[0];
    })();

    const [conversionMode, setConversionMode] = useState('deal');
    const [accountName, setAccountName] = useState(lead.company || lead.name || '');
    const [dealTitle, setDealTitle] = useState(`${lead.company || lead.name || 'Lead'} — Sales Opportunity`);
    const [dealValue, setDealValue] = useState(lead.value || 0);
    const [currency, setCurrency] = useState(lead.currency || 'INR');
    const [expectedCloseDate, setExpectedCloseDate] = useState(defaultCloseDate);
    const [requirement, setRequirement] = useState(lead.lastRemark?.content || lead.description || 'Sales Opportunity');
    const [converting, setConverting] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const handleConvert = async () => {
        setErrorMsg('');
        if ((conversionMode === 'both' || conversionMode === 'deal') && Number(dealValue) < 0) {
            setErrorMsg('Deal value cannot be negative.');
            return;
        }
        try {
            setConverting(true);

            const nameParts = String(lead.name || 'Lead').trim().split(/\s+/);
            const firstName = nameParts[0] || lead.name;
            const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'Contact';

            const createAccount = conversionMode === 'both' || conversionMode === 'client';
            const createDeal = conversionMode === 'both' || conversionMode === 'deal';

            await onConvert({
                conversionMode,
                createContact: true,
                createAccount,
                createDeal,
                contactFirstName: firstName,
                contactLastName: lastName,
                title: dealTitle.trim() || `${accountName || lead.name} Deal`,
                dealValue: Number(dealValue) || 0,
                currency: currency || 'INR',
                accountName: accountName.trim() || lead.company || lead.name,
                company: accountName.trim() || lead.company || lead.name,
                requirement: requirement.trim() || 'Sales Opportunity',
                expectedCloseDate: expectedCloseDate || defaultCloseDate,
            });
        } catch (error) {
            console.error('Conversion error:', error);
            setErrorMsg(error?.response?.data?.message || error?.message || 'Conversion failed. Please try again.');
            setConverting(false);
        }
    };

    const getCurrencySymbol = (curr) => {
        const symbols = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AUD: 'A$', CAD: 'C$' };
        return symbols[curr] || '₹';
    };

    const isQualified =
        lead.status === 'qualified' ||
        lead.leadTemperature === 'qualified' ||
        lead.leadTemperature === 'hot';

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="convert-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div className="header-content">
                        <div className={`header-icon ${isQualified ? '' : 'warning'}`}>
                            {isQualified ? (
                                <FiCheckCircle className="icon-success" size={24} />
                            ) : (
                                <FiAlertCircle className="icon-warning" size={24} />
                            )}
                        </div>
                        <div className="header-text">
                            <h2>Convert Lead</h2>
                            <p className="header-subtitle">Choose whether to create a Deal, a Client, or both — everything stays linked</p>
                        </div>
                    </div>
                    <button className="btn-close" onClick={onClose} aria-label="Close modal">
                        <FiX size={20} />
                    </button>
                </div>

                <div className="modal-body">
                    {errorMsg && (
                        <div className="clm-error-banner">
                            <FiAlertCircle size={16} />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {!isQualified && (
                        <div className="warning-banner">
                            <FiAlertCircle size={18} />
                            <div>
                                <strong>Lead Not Marked Qualified Yet</strong>
                                <p>You can still convert it now, or nurture it in Follow-ups first.</p>
                            </div>
                        </div>
                    )}

                    {/* Mode Selector */}
                    <div className="clm-mode-section">
                        <h3>Conversion Destination</h3>
                        <div className="clm-mode-grid">
                            <button
                                type="button"
                                className={`clm-mode-card ${conversionMode === 'both' ? 'is-active' : ''}`}
                                onClick={() => setConversionMode('both')}
                            >
                                <div className="clm-mode-icons"><FiUserCheck /> <FiArrowRight size={12} /> <FiBriefcase /></div>
                                <strong>Client + Deal</strong>
                                <span>Creates Prospect Client &amp; active Pipeline Deal</span>
                            </button>
                            <button
                                type="button"
                                className={`clm-mode-card ${conversionMode === 'deal' ? 'is-active' : ''}`}
                                onClick={() => setConversionMode('deal')}
                            >
                                <div className="clm-mode-icons"><FiBriefcase /></div>
                                <strong>Deal Only</strong>
                                <span>Recommended: Client auto-creates when Deal is Won</span>
                            </button>
                            <button
                                type="button"
                                className={`clm-mode-card ${conversionMode === 'client' ? 'is-active' : ''}`}
                                onClick={() => setConversionMode('client')}
                            >
                                <div className="clm-mode-icons"><FiUserCheck /></div>
                                <strong>Client Only</strong>
                                <span>Direct onboarding for ready-to-bill customers</span>
                            </button>
                        </div>
                    </div>

                    {/* Editable Fields */}
                    <div className="lead-summary-card">
                        <h3>Conversion Details</h3>
                        <div className="clm-form-grid">
                            <div className="clm-field">
                                <label>Company / Account Name</label>
                                <input
                                    type="text"
                                    value={accountName}
                                    onChange={(e) => setAccountName(e.target.value)}
                                    placeholder="Client or company name"
                                />
                            </div>
                            {(conversionMode === 'both' || conversionMode === 'deal') && (
                                <div className="clm-field">
                                    <label>Deal Title</label>
                                    <input
                                        type="text"
                                        value={dealTitle}
                                        onChange={(e) => setDealTitle(e.target.value)}
                                        placeholder="e.g. Website Redesign Deal"
                                    />
                                </div>
                            )}
                            <div className="clm-field">
                                <label>Deal / Account Value ({getCurrencySymbol(currency)})</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={dealValue}
                                    onChange={(e) => setDealValue(e.target.value)}
                                />
                            </div>
                            <div className="clm-field">
                                <label>Currency</label>
                                <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                                    <option value="INR">INR (₹)</option>
                                    <option value="USD">USD ($)</option>
                                    <option value="EUR">EUR (€)</option>
                                    <option value="GBP">GBP (£)</option>
                                    <option value="AUD">AUD (A$)</option>
                                    <option value="CAD">CAD (C$)</option>
                                </select>
                            </div>
                            {(conversionMode === 'both' || conversionMode === 'deal') && (
                                <div className="clm-field">
                                    <label>Expected Close Date</label>
                                    <input
                                        type="date"
                                        value={expectedCloseDate}
                                        onChange={(e) => setExpectedCloseDate(e.target.value)}
                                    />
                                </div>
                            )}
                            <div className="clm-field clm-span-2">
                                <label>Requirement / Summary Note</label>
                                <textarea
                                    rows={2}
                                    value={requirement}
                                    onChange={(e) => setRequirement(e.target.value)}
                                    placeholder="Key scope or notes carried over to Deal/Client..."
                                />
                            </div>
                        </div>
                    </div>

                    {/* Lifecycle Path */}
                    <div className="info-box">
                        <FiDollarSign size={16} />
                        <div>
                            <strong>Complete Lifecycle Linked</strong>
                            <p>
                                Lead becomes read-only &quot;Converted&quot; with direct links to the new {conversionMode === 'both' ? 'Client & Deal' : conversionMode === 'deal' ? 'Deal (auto-creates Client on Closed-Won)' : 'Client'}. Open lead follow-ups are completed automatically.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button
                        className="btn btn-secondary"
                        onClick={onClose}
                        disabled={converting}
                    >
                        Cancel
                    </button>
                    <button
                        className="btn btn-primary"
                        onClick={handleConvert}
                        disabled={converting}
                    >
                        {converting ? (
                            <>
                                <span className="spinner"></span>
                                Converting...
                            </>
                        ) : (
                            <>
                                <FiCheckCircle />
                                {conversionMode === 'both' ? 'Convert to Client + Deal' : conversionMode === 'deal' ? 'Convert to Deal' : 'Convert to Client'}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConvertLeadModal;
