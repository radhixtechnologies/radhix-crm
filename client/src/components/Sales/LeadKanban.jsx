import { stages, useStages } from '../../services/stageSync';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCalendar, FiPhone, FiUser } from 'react-icons/fi';
import { formatCurrency } from '../../utils/format';
import { totals, nextCall } from '../../utils/salesBoard.mjs';
import { salesService } from '../../services/salesService';
import './LeadKanban.css';

const STATUSES = [
    { value: 'new', label: 'New', color: '#6366f1' },
    { value: 'contacted', label: 'Contacted', color: '#8b5cf6' },
    { value: 'qualified', label: 'Qualified', color: '#06b6d4' },
    { value: 'converted', label: 'Won', color: '#10b981' },
    { value: 'lost', label: 'Lost', color: '#ef4444' }
];

export default function LeadKanban({ leads, onUpdate, loading, schedule }) {
  const [drag, setDrag] = useState('');
  const [moving, setMoving] = useState('');
  const [error, setError] = useState('');
  const { rows: queued, busy } = useStages();
  const disabled = loading || !!moving || busy;
  const rows = leads.map(lead => ({ lead, call: nextCall(lead) }))
    .sort((a, b) => (a.call?.rank ?? 4) - (b.call?.rank ?? 4));

  async function move(lead, status) {
    setDrag('');
    if (!lead || disabled || lead.status === status) return;
    setError('');
    if (queued.some(row => row.id === lead._id)) return;
    if (!navigator.onLine) {
      try { stages.enqueue(lead, status); }
      catch (issue) { setError(issue.message || 'Unable to queue this change.'); }
      return;
    }
    setMoving(lead._id);
    try {
      await salesService.changeLeadStatus(lead._id, status, lead.status);
      await onUpdate(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not confirm this change. Refresh before trying again.');
      if (err.response?.status === 409) await onUpdate(false);
    } finally {
      setMoving('');
    }
  }

  return (
    <>
      {error && <p className="lb-error" role="alert">{error}</p>}
      <div className="lb-board" role="region" aria-label="Lead stages" tabIndex={0} aria-busy={disabled}>
        {STATUSES.map(({ value, color, label }) => {
          const cards = rows.filter(row => row.lead.status === value);
          return (
            <section key={value} style={{ '--stage': color }}
              onDragOver={event => { if (drag) event.preventDefault(); }}
              onDrop={event => {
                event.preventDefault();
                move(leads.find(item => item._id === drag), value);
              }}>
              <div className="lb-header"><strong>{label}</strong><span>{cards.length}</span></div>
              <div className="lb-total">{totals(cards.map(row => row.lead)).map(([currency, amount]) =>
                <span key={currency}>{formatCurrency(amount, currency)}</span>)}</div>
              {!cards.length && <p className="lb-empty">No leads on this page</p>}
              {cards.map(({ lead, call }) => (
                <article key={lead._id} draggable={!disabled && !queued.some(row => row.id === lead._id)}
                  data-active={drag === lead._id || moving === lead._id}
                  onDragStart={event => {
                    event.dataTransfer.setData('application/x-lead', lead._id);
                    setDrag(lead._id);
                  }} onDragEnd={() => setDrag('')}>
                  <Link to={'/sales/leads/' + lead._id} draggable={false}>{lead.name}</Link>
                  {lead.company && <small>{lead.company}</small>}
                  {lead.phone && <a href={'tel:' + lead.phone}><FiPhone />{lead.phone}</a>}
                  <small><FiUser />{lead.assignedTo?.user?.name || lead.assignedTo?.name || 'Unassigned'}</small>
                  {call && <div className="lb-due" data-rank={call.rank}>
                    <FiCalendar />{call.label}
                    {call.suggestion && <button type="button" disabled={disabled}
                      onClick={() => schedule({ ...lead, suggestion: call.suggestion })}>Schedule</button>}
                  </div>}
                  {queued.some(row => row.id === lead._id) && <strong>Pending &rarr; {queued.find(row => row.id === lead._id).to}</strong>}
                  <select aria-label={'Stage for ' + lead.name} disabled={disabled || queued.some(row => row.id === lead._id)} value={value}
                    onChange={event => move(lead, event.target.value)}>
                    {STATUSES.map(stage => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
                  </select>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
