import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiChevronRight, FiCompass, FiEye, FiEyeOff } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import '../Sales/SalesWorkflowStepper.css';

const HIDE_HINT_KEY = 'radhix_hide_hrm_flow_hint';

export default function HrmWorkflowStepper({ active = 'employees' }) {
  const { hasModuleAccess } = useAuth();
  const canFinance = hasModuleAccess ? hasModuleAccess('finance') : true;
  const payrollPath = canFinance ? '/finance/payroll' : '/hrm/statutory-loans';

  const STEPS = [
    {
      id: 'hiring',
      num: 1,
      label: 'Hiring',
      path: '/hrm/recruitment/jobs',
      hint: 'Job post karo, candidates shortlist karo, interview lo aur Offer letter bhejo → hire hone par Onboarding me bhejo.',
      nextLabel: 'Go to Onboarding',
      nextPath: '/hrm/onboarding',
    },
    {
      id: 'onboarding',
      num: 2,
      label: 'Onboarding',
      path: '/hrm/onboarding',
      hint: 'Naye hire ki joining checklist, documents aur tasks yahin complete karo → sab done hone par Employees directory me manage karo.',
      nextLabel: 'Go to Employees',
      nextPath: '/hrm/directory',
    },
    {
      id: 'employees',
      num: 3,
      label: 'Employees',
      path: '/hrm/directory',
      hint: 'Saare employees ka master data, department, designation, login invite aur Org Chart yahin se ek click me manage hota hai.',
      nextLabel: 'Go to Attendance',
      nextPath: '/hrm/attendance',
    },
    {
      id: 'attendance',
      num: 4,
      label: 'Attendance',
      path: '/hrm/attendance',
      hint: 'Daily check-in/out track karo (11:59 PM IST auto-checkout enabled). Miss hone par Regularisations tab se turant fix approve karo.',
      nextLabel: 'Go to Leaves',
      nextPath: '/hrm/leaves',
    },
    {
      id: 'leaves',
      num: 5,
      label: 'Leaves',
      path: '/hrm/leaves',
      hint: 'Employee leave requests ko filter, bulk approve ya reject karo — balance aur payroll automatically sync rehte hain.',
      nextLabel: 'Go to Performance',
      nextPath: '/hrm/performance',
    },
    {
      id: 'performance',
      num: 6,
      label: 'Performance',
      path: '/hrm/performance',
      hint: 'Goals/OKRs, appraisals, Skills matrix aur Training/LMS progress ek hi flow me track karo.',
      nextLabel: 'Go to Payroll',
      nextPath: payrollPath,
    },
    {
      id: 'payroll',
      num: 7,
      label: 'Payroll',
      path: payrollPath,
      hint: 'Attendance + leaves ke basis par salary, PF/ESI, loans aur payslips generate karo — Finance me dhoondhne ki zaroorat nahi.',
      nextLabel: 'Go to Exit',
      nextPath: '/hrm/exit',
    },
    {
      id: 'exit',
      num: 8,
      label: 'Exit',
      path: '/hrm/exit',
      hint: 'Resignation, handover, asset return aur F&F clearance ek hi screen par track karke clean offboarding complete karo.',
      nextLabel: 'Open Full Flow Guide',
      nextPath: '/hrm/workflow',
    },
  ];

  const [hideHint, setHideHint] = useState(() => {
    try {
      return localStorage.getItem(HIDE_HINT_KEY) === '1';
    } catch {
      return false;
    }
  });

  const currentStep = STEPS.find((s) => s.id === active) || STEPS[2];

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
    <div className="swf-bar-wrap no-print" aria-label="HRM workflow navigation">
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
        <Link to="/hrm/workflow" className="swf-guide-pill" title="Open full interactive HRM Flow & Super Admin Control Map">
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
