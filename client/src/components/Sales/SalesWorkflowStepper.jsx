import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiChevronRight, FiCompass, FiEye, FiEyeOff } from 'react-icons/fi';
import './SalesWorkflowStepper.css';

const STEPS = [
  {
    id: 'leads',
    num: 1,
    label: 'Leads',
    path: '/sales/leads',
    hint: 'Naye inquiry (Meta Ads, Manual, Excel, Web Form) yahan aate hain. Slide/Remark icon se date & time set karo → lead automatically Follow-ups me chali jayegi.',
    nextLabel: 'Go to Follow-ups',
    nextPath: '/sales/followups',
  },
  {
    id: 'followups',
    num: 2,
    label: 'Follow-ups',
    path: '/sales/followups',
    hint: 'Overdue & Today calls yahan dikhte hain. Call/Voice Note log karo aur positive lead par Convert dabao → seedha Pipeline & Deals me ban jayegi.',
    nextLabel: 'Go to Pipeline',
    nextPath: '/sales/pipeline',
  },
  {
    id: 'pipeline',
    num: 3,
    label: 'Pipeline',
    path: '/sales/pipeline',
    hint: 'Converted deals ko drag/update karke stages badlo: New Deal → Proposal → Quotation → Negotiation → Closed-Won (Clients me auto-add).',
    nextLabel: 'Go to Deals',
    nextPath: '/sales/deals',
  },
  {
    id: 'deals',
    num: 4,
    label: 'Deals',
    path: '/sales/deals',
    hint: 'Saari active/won/lost deals ka list, revenue value, quotation aur invoice link yahan manage hota hai.',
    nextLabel: 'Go to Clients',
    nextPath: '/sales/clients',
  },
  {
    id: 'clients',
    num: 5,
    label: 'Clients',
    path: '/sales/clients',
    hint: 'Closed-Won deal wale customers yahan Client 360° me aate hain — payments, pending balance, assets, renewals & documents yahin track hote hain.',
    nextLabel: 'Daily Activity',
    nextPath: '/sales/daily-activity',
  },
  {
    id: 'activity',
    num: 6,
    label: 'Daily Activity',
    path: '/sales/daily-activity',
    hint: 'Har call, remark, follow-up, WhatsApp aur meeting automatically yahan log hoti hai — manager & rep ke daily report ke liye.',
    nextLabel: 'Sales Planner',
    nextPath: '/sales/planner',
  },
  {
    id: 'planner',
    num: 7,
    label: 'Sales Planner',
    path: '/sales/planner',
    hint: 'Aaj ka smart roadmap: priority leads, workload summary, aur expected revenue forecast ek hi jagah.',
    nextLabel: 'Lead Tracking',
    nextPath: '/sales/leads/tracking',
  },
  {
    id: 'tracking',
    num: 8,
    label: 'Lead Tracking',
    path: '/sales/leads/tracking',
    hint: 'Source-wise aur stage-wise conversion funnel dekho — kaunsi lead kis stage me ruki hui hai aur kahan drop ho rahi hai.',
    nextLabel: 'Open Full Flow Guide',
    nextPath: '/sales/workflow',
  },
];

const HIDE_HINT_KEY = 'radhix_hide_sales_flow_hint';

export default function SalesWorkflowStepper({ active = 'leads' }) {
  const [hideHint, setHideHint] = useState(() => {
    try {
      return localStorage.getItem(HIDE_HINT_KEY) === '1';
    } catch {
      return false;
    }
  });

  const currentStep = STEPS.find((s) => s.id === active) || STEPS[0];

  const toggleHint = () => {
    setHideHint((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_HINT_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <div className="swf-bar-wrap no-print" aria-label="Sales CRM workflow navigation">
      <div className="swf-bar-scroll">
        {STEPS.map((step, idx) => (
          <div key={step.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Link
              to={step.path}
              className={`swf-step ${step.id === active ? 'active' : ''}`}
            >
              <span className="swf-step-num">{step.num}</span>
              <span>{step.label}</span>
            </Link>
            {idx < STEPS.length - 1 && <FiChevronRight className="swf-arrow" />}
          </div>
        ))}
        <Link to="/sales/workflow" className="swf-guide-pill" title="Open full interactive Sales Flow & Super Admin Control Map">
          <FiCompass size={13} /> Flow Guide
        </Link>
      </div>

      {!hideHint ? (
        <div className="swf-hint-row">
          <span>
            <strong>Step {currentStep.num} ({currentStep.label}):</strong> {currentStep.hint}
          </span>
          <div className="swf-hint-actions">
            <Link to={currentStep.nextPath} className="swf-hint-next">
              {currentStep.nextLabel} <FiArrowRight size={12} />
            </Link>
            <button type="button" className="swf-hint-close" onClick={toggleHint} title="Hide tip bar">
              <FiEyeOff size={12} style={{ verticalAlign: 'middle' }} /> Hide
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" className="swf-hint-close" onClick={toggleHint}>
            <FiEye size={11} style={{ verticalAlign: 'middle' }} /> Show step guide
          </button>
        </div>
      )}
    </div>
  );
}
