import { useState } from 'react';
import { salesService } from '../../services/salesService';
import { composeLink, hindiTemplate } from '../../utils/salesActions.mjs';
import './SalesPlanner.css';

export default function Draft({ row, enabled }) {
  const [feedback, setFeedback] = useState('');
  const question = row.status === 'qualified'
    ? 'Would you like to review the proposal and discuss next steps?'
    : row.status === 'new' ? 'Could you share what you are looking for so I can suggest suitable options?'
    : 'Do you have any questions I can help with before we continue?';
  const [draft, setDraft] = useState('Hi ' + (row.name || 'there') + ', ' + question + ' Please let me know a convenient time to talk.');
  const [channel, setChannel] = useState('Email');
  const [language, setLanguage] = useState('English');
  const [email, setEmail] = useState(row.email || '');
  const [phone, setPhone] = useState(row.phone || '');
  const isEmail = channel === 'Email';
  const recipient = isEmail ? email : phone;
  const href = composeLink(channel, recipient, draft);
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState('');
  async function compose() {
    if (busy) return;
    setFeedback('');
    setBusy(true);
    try {
      const { data } = await salesService.draftMessage({ stage: row.status, channel, language });
      setProposal(data.text);
    } catch {
      setFeedback('Draft unavailable. Your current text is unchanged.');
    } finally { setBusy(false); }
  }
  return (
    <details className="sp-draft">
      <summary>Draft follow-up</summary>
      <>
        <div className="sp-controls">
          <select aria-label="Message channel" disabled={busy} value={channel} onChange={event => { setChannel(event.target.value); setProposal(''); }}>
            <option>Email</option><option>WhatsApp</option>
          </select>
          <select aria-label="Draft language" disabled={busy} value={language} onChange={event => { setLanguage(event.target.value); setProposal(''); }}>
            <option>English</option><option>Hindi</option>
          </select>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => {
            setProposal(language === 'Hindi' ? hindiTemplate(row) : 'Hi ' + (row.name || 'there') + ', ' + question);
            setFeedback('');
          }}>Preview template</button>
          {enabled && <button type="button" className="btn btn-outline" disabled={busy} onClick={compose}>{busy ? 'Writing...' : 'Suggest with AI'}</button>}
        </div>
        <small>{enabled ? 'AI uses only stage, channel and language.' : 'Local templates available.'} Preview and apply to replace your draft.</small>
        {proposal && <div className="sp-suggestion">
          <p>{proposal}</p>
          <button type="button" className="btn btn-outline" onClick={() => { setDraft(proposal); setProposal(''); setFeedback(''); }}>Use suggestion</button>
        </div>}
      </>
      <label>{isEmail ? 'Recipient email' : 'WhatsApp number with country code (+...)'}
        <input type={isEmail ? 'email' : 'tel'} value={recipient} onChange={e => (isEmail ? setEmail : setPhone)(e.target.value)} />
      </label>
      <textarea aria-label={'Draft for ' + row.name} rows={5} value={draft}
        onChange={event => { setDraft(event.target.value); setFeedback(''); }} />
      <button type="button" className="btn btn-outline" disabled={!draft.trim()} onClick={async () => {
        try { await navigator.clipboard.writeText(draft); setFeedback('Copied'); }
        catch { setFeedback('Select the text and copy it manually.'); }
      }}>Copy text</button>
      {href ? <a className="btn btn-primary" href={href} target="_blank" rel="noopener noreferrer">Review in {channel}</a> : <small>Enter a valid recipient and message to continue.</small>}
      <small>Opening shares the draft with the selected app. Send there after review.</small>
      <small role="status">{feedback}</small>
    </details>
  );
}
