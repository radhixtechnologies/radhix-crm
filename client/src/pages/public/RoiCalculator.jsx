import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiTrendingUp, FiClock, FiCheckCircle } from 'react-icons/fi';

/**
 * Interactive Indian ₹ ROI & Savings Calculator for public landing & pricing pages.
 */
export default function RoiCalculator() {
  const [teamSize, setTeamSize] = useState(8);
  const [monthlyLeads, setMonthlyLeads] = useState(400);
  const [avgDealValue, setAvgDealValue] = useState(25000);

  const metrics = useMemo(() => {
    const hoursSavedPerMonth = Math.round(teamSize * 18 + monthlyLeads * 0.08);
    const laborSavingsMonthly = Math.round(hoursSavedPerMonth * 260);
    const extraDealsPerMonth = Math.max(1, Math.round(monthlyLeads * 0.015));
    const extraRevenueMonthly = extraDealsPerMonth * avgDealValue;
    const annualImpact = (laborSavingsMonthly + extraRevenueMonthly) * 12;
    const toolConsolidationAnnual = Math.round(teamSize * 450 * 12);
    return {
      hoursSavedPerMonth,
      laborSavingsMonthly,
      extraDealsPerMonth,
      extraRevenueMonthly,
      annualImpact,
      toolConsolidationAnnual,
    };
  }, [teamSize, monthlyLeads, avgDealValue]);

  return (
    <div className="pub-roi-card">
      <div className="pub-roi-inputs">
        <div style={{ marginBottom: 6 }}>
          <span className="pub-eyebrow" style={{ marginBottom: 10 }}>
            <FiTrendingUp /> Interactive ROI Calculator
          </span>
          <h3 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800 }}>
            Estimate Your Monthly &amp; Annual Savings
          </h3>
          <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>
            Replace separate tools for CRM, WhatsApp, Attendance, Billing &amp; Follow-ups with one workspace.
          </p>
        </div>

        <label className="pub-slider-field">
          <div className="pub-slider-head">
            <span>Team Members</span>
            <strong>{teamSize} users</strong>
          </div>
          <input
            type="range"
            min="2"
            max="100"
            value={teamSize}
            onChange={(e) => setTeamSize(Number(e.target.value))}
          />
        </label>

        <label className="pub-slider-field">
          <div className="pub-slider-head">
            <span>Monthly Leads Handled</span>
            <strong>{monthlyLeads.toLocaleString('en-IN')} leads</strong>
          </div>
          <input
            type="range"
            min="50"
            max="5000"
            step="50"
            value={monthlyLeads}
            onChange={(e) => setMonthlyLeads(Number(e.target.value))}
          />
        </label>

        <label className="pub-slider-field">
          <div className="pub-slider-head">
            <span>Average Deal Value</span>
            <strong>₹{avgDealValue.toLocaleString('en-IN')}</strong>
          </div>
          <input
            type="range"
            min="5000"
            max="250000"
            step="5000"
            value={avgDealValue}
            onChange={(e) => setAvgDealValue(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="pub-roi-results">
        <div className="pub-roi-main">
          <span style={{ fontSize: 12.5, opacity: 0.85, fontWeight: 600 }}>
            Projected Annual Business Impact
          </span>
          <div className="pub-roi-amount">
            ₹{metrics.annualImpact.toLocaleString('en-IN')}
          </div>
          <span style={{ fontSize: 12, opacity: 0.8 }}>
            Conservative estimate based on faster follow-ups &amp; zero missed leads
          </span>
        </div>

        <div className="pub-roi-stat-grid">
          <div className="pub-roi-stat">
            <FiClock />
            <div>
              <strong>{metrics.hoursSavedPerMonth.toLocaleString('en-IN')} hrs/mo</strong>
              <span>Manual follow-up &amp; entry saved</span>
            </div>
          </div>
          <div className="pub-roi-stat">
            <FiTrendingUp />
            <div>
              <strong>+{metrics.extraDealsPerMonth} deals/mo</strong>
              <span>Estimated extra conversions</span>
            </div>
          </div>
          <div className="pub-roi-stat">
            <FiCheckCircle />
            <div>
              <strong>₹{metrics.toolConsolidationAnnual.toLocaleString('en-IN')}/yr</strong>
              <span>Saved on separate HR/Billing apps</span>
            </div>
          </div>
        </div>

        <Link to="/signup" className="pub-btn pub-btn-lg" style={{ background: '#ffffff', color: '#312e81', width: '100%' }}>
          Claim 14-Day Free Trial <FiArrowRight />
        </Link>
      </div>
    </div>
  );
}
