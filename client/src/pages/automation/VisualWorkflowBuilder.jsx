import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiZap, FiArrowDown, FiSave, FiList, FiFilter, FiClock, FiPlay } from 'react-icons/fi';
import workflowService from '../../services/workflowService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const TRIGGERS = [
  { value: 'lead_created', label: 'New Lead is Created', desc: 'Fires on Meta Ads, Web Form, Manual or API lead intake.' },
  { value: 'lead_status_changed', label: 'Lead Status Changes', desc: 'Fires whenever a lead moves between stages.' },
  { value: 'lead_score_high', label: 'High Lead Score Detected', desc: 'Fires when qualification score hits threshold.' },
  { value: 'deal_won', label: 'Deal Marked Won', desc: 'Fires when a sales deal is converted / won.' },
  { value: 'invoice_overdue', label: 'Invoice Overdue', desc: 'Fires when payment passes due date.' },
];

const ACTIONS = [
  { value: 'round_robin_assign', label: 'Round-Robin Assign Rep', desc: 'Evenly assigns to active sales team members.' },
  { value: 'auto_schedule_followup', label: 'Auto-Schedule Follow-Up', desc: 'Creates a follow-up reminder after delay hours.' },
  { value: 'notify_sales_rep', label: 'Notify Assigned Rep', desc: 'Sends instant in-app alert to sales owner.' },
  { value: 'set_lead_temperature', label: 'Set Lead Temperature', desc: 'Updates lead temperature to Hot / Warm / Cold.' },
  { value: 'send_whatsapp_alert', label: 'Send WhatsApp Alert', desc: 'Dispatches alert via configured WhatsApp API.' },
];

const nodeStyle = (accent) => ({
  padding: 16,
  borderRadius: 14,
  border: `2px solid ${accent}`,
  background: 'rgba(15, 23, 42, 0.03)',
  display: 'grid',
  gap: 8,
});

export default function VisualWorkflowBuilder() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerEvent, setTriggerEvent] = useState('lead_created');
  const [stage, setStage] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [minValue, setMinValue] = useState(0);
  const [followUpHours, setFollowUpHours] = useState(24);
  const [actionType, setActionType] = useState('auto_schedule_followup');
  const [targetTemperature, setTargetTemperature] = useState('hot');
  const [notificationTitle, setNotificationTitle] = useState('Automation Alert');
  const [notificationMessage, setNotificationMessage] = useState('Action required for this CRM record.');
  const [saving, setSaving] = useState(false);

  const selectedTrigger = TRIGGERS.find((t) => t.value === triggerEvent);
  const selectedAction = ACTIONS.find((a) => a.value === actionType);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Enter a workflow name before saving.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        triggerEvent,
        actionType,
        actionConfig: {
          stage,
          minScore: Number(minScore) || 0,
          minValue: Number(minValue) || 0,
          followUpHours: Number(followUpHours) || 24,
          targetTemperature,
          notificationTitle,
          notificationMessage,
        },
        isActive: true,
      };
      const res = await workflowService.createWorkflow(payload);
      toast.success(res.data?.message || `Workflow "${name}" published!`);
      navigate('/automation/workflows');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to publish workflow.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Visual Workflow Canvas Builder</h1>
          <p className="pro-hero-sub">Design connected Trigger → Condition → Delay → Action automations saved live into your engine.</p>
        </div>
        <div className="pro-hero-actions">
          <Link to="/automation/workflows" className="pro-btn pro-btn-ghost"><FiList /> All Rules</Link>
        </div>
      </div>

      <form onSubmit={handleSave} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
        <div className="pro-card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Workflow Settings</h2>
          <label>Workflow Name *<input className="pro-input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Hot Meta Lead → Instant Follow-up" /></label>
          <label>Description<textarea className="pro-input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What business problem does this automate?" /></label>
          <label>1. Trigger Event
            <select className="pro-input" value={triggerEvent} onChange={(e) => setTriggerEvent(e.target.value)}>
              {TRIGGERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>2. Stage Filter
              <select className="pro-input" value={stage} onChange={(e) => setStage(e.target.value)}>
                <option value="">Any stage</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="converted">Converted</option>
                <option value="lost">Lost</option>
              </select>
            </label>
            <label>Min Score (0–100)<input className="pro-input" type="number" min="0" max="100" value={minScore} onChange={(e) => setMinScore(e.target.value)} /></label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>Min Deal Value (₹)<input className="pro-input" type="number" min="0" value={minValue} onChange={(e) => setMinValue(e.target.value)} /></label>
            <label>3. Delay (hours)<input className="pro-input" type="number" min="0" value={followUpHours} onChange={(e) => setFollowUpHours(e.target.value)} /></label>
          </div>
          <label>4. Action to Execute
            <select className="pro-input" value={actionType} onChange={(e) => setActionType(e.target.value)}>
              {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </label>
          {actionType === 'set_lead_temperature' && (
            <label>Target Temperature
              <select className="pro-input" value={targetTemperature} onChange={(e) => setTargetTemperature(e.target.value)}>
                <option value="hot">Hot</option>
                <option value="warm">Warm</option>
                <option value="cold">Cold</option>
                <option value="qualified">Qualified</option>
              </select>
            </label>
          )}
          {(actionType === 'notify_sales_rep' || actionType === 'send_whatsapp_alert') && (
            <>
              <label>Alert Title<input className="pro-input" value={notificationTitle} onChange={(e) => setNotificationTitle(e.target.value)} /></label>
              <label>Alert Message<input className="pro-input" value={notificationMessage} onChange={(e) => setNotificationMessage(e.target.value)} /></label>
            </>
          )}
          <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>
            <FiSave /> {saving ? 'Publishing...' : 'Publish Live Workflow'}
          </button>
        </div>

        <div className="pro-card" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 16 }}>Live Flow Preview</h2>

          <div style={nodeStyle('#4f46e5')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#4f46e5' }}><FiZap /> TRIGGER</div>
            <div style={{ fontWeight: 600 }}>{selectedTrigger?.label}</div>
            <div style={{ fontSize: 12, opacity: 0.75 }}>{selectedTrigger?.desc}</div>
          </div>

          <div style={{ textAlign: 'center', opacity: 0.6 }}><FiArrowDown size={20} /></div>

          <div style={nodeStyle('#0ea5e9')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#0284c7' }}><FiFilter /> CONDITION</div>
            <div style={{ fontSize: 13 }}>
              Stage: <strong>{stage || 'Any'}</strong> · Min Score: <strong>{minScore || 0}</strong> · Min Value: <strong>₹{Number(minValue || 0).toLocaleString('en-IN')}</strong>
            </div>
          </div>

          <div style={{ textAlign: 'center', opacity: 0.6 }}><FiArrowDown size={20} /></div>

          <div style={nodeStyle('#d97706')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#b45309' }}><FiClock /> WAIT / TIMING</div>
            <div style={{ fontSize: 13 }}>
              {Number(followUpHours) > 0 ? `Schedule / wait ${followUpHours} hour(s)` : 'Execute immediately'}
            </div>
          </div>

          <div style={{ textAlign: 'center', opacity: 0.6 }}><FiArrowDown size={20} /></div>

          <div style={nodeStyle('#10b981')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#059669' }}><FiPlay /> ACTION</div>
            <div style={{ fontWeight: 600 }}>{selectedAction?.label}</div>
            <div style={{ fontSize: 12, opacity: 0.75 }}>{selectedAction?.desc}</div>
          </div>
        </div>
      </form>
    </div>
  );
}
