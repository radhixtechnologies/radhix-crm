import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCalendar, FiRefreshCw, FiSliders, FiTrendingUp } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { salesService } from '../../services/salesService';
import { formatCurrency } from '../../utils/format';
import ScheduleFollowUpModal from '../../components/Sales/ScheduleFollowUpModal';
import SalesWorkflowStepper from '../../components/Sales/SalesWorkflowStepper';
import Draft from './FollowUpDraft';
import { targetProgress } from '../../utils/salesActions.mjs';
import './SalesPlanner.css';

const widgets = { brief: 'Daily briefing', leads: 'Priority leads', forecast: 'Forecast', deals: 'Upcoming deals' };
const initial = { days: 30, order: Object.keys(widgets), showDeals: true, showHistory: true, targets: {}, showForecast: true, showBrief: true, showLeads: true };
const priorityLabels = { 40: 'Overdue', 30: 'Today', 10: 'Unscheduled', 0: 'Upcoming' };
const dayLabel = value => new Date(value).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

function preferences(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return {
      days: [7, 30, 90].includes(data.days) ? data.days : 30,
      order: Array.isArray(data.order) && data.order.length === 4 && new Set(data.order).size === 4 &&
        data.order.every(key => Object.hasOwn(widgets, key)) ? data.order :
        data.leadFirst === false ? ['brief','forecast','deals','leads'] : initial.order,
      targets: data.targets && typeof data.targets === 'object' ? data.targets : {},
      showForecast: data.showForecast !== false,
      showBrief: data.showBrief !== false,
      showLeads: data.showLeads !== false,
      showDeals: data.showDeals !== false,
      showHistory: data.showHistory !== false,
    };
  } catch {
    return initial;
  }
}

function Forecast({ plan, targets, update }) {
  return (
    <section className="sp-block">
      <h2>Expected revenue</h2>
      <p>Open deals due {dayLabel(plan.start)} to {dayLabel(new Date(plan.endExclusive).getTime() - 86400000)}. Each value is multiplied by its closing probability.</p>
      <div className="sp-currencies">
        {plan.forecast.map(row => {
          const key = plan.days + '-' + row._id;
          const progress = targetProgress(row.weighted, targets[key]);
          return (
          <article key={row._id}>
            <span>{row._id} · {row.count} {row.count === 1 ? 'deal' : 'deals'}</span>
            <strong>{formatCurrency(row.weighted, row._id)}</strong>
            <progress value={row.weighted} max={row.gross || 1} aria-label={row._id + ' weighted share of pipeline'} />
            <small>Full value {formatCurrency(row.gross, row._id)}</small>
            <label>Target for {plan.days} days ({row._id})
              <input type="number" min="0" step="0.01" placeholder="Set target" value={targets[key] ?? ''}
                onChange={e => update({ targets: { ...targets, [key]: e.target.value } })} />
            </label>
            {progress && <small>{progress.percent}% forecast coverage / {progress.gap ? formatCurrency(progress.gap, row._id) + ' remaining' : 'Target covered'}</small>}
          </article>
          );
        })}
      </div>
      {!plan.forecast.length && <p>No open deals are due in this window.</p>}
      <footer>
        <span>Excluded from forecast · {plan.overdue} past due · {plan.undated} without a close date</span>
        <Link to="/sales/deals">Review deals</Link>
      </footer>
    </section>
  );
}

function SalesBrief({ insights, showHistory }) {
  if (!insights) return null;
  const { workload, count, wins, sources } = insights;
  const first = workload.overdue ? 'Start with overdue follow-ups.'
    : workload.today ? 'Work through scheduled calls for today.'
    : workload.unscheduled ? 'Set a date for leads without a follow-up.'
    : workload.active ? 'Review upcoming calls and closing dates.' : 'No active leads to review.';
  return (
    <section className="sp-block">
      <h2>Daily briefing</h2>
      <p>{first} Across all {workload.active} active leads.</p>
      <div className="sp-brief">
        {[[workload.overdue, 'Overdue'], [workload.today, 'Due today'], [workload.unscheduled, 'No date'],
          [count ? Math.round(wins / count * 100) + '%' : 'N/A', 'Won out of ' + count + ' closed']].map(([value, label]) =>
          <div key={label}><strong>{value}</strong><small>{label}</small></div>)}
      </div>
      {showHistory && <details>
        <summary>Conversion estimates by source</summary>
        <p>Based on all visible closed leads. Estimates require 30 outcomes overall and 10 per source.
          Each source includes ten extra observations at the overall rate, calculated with one extra win and loss.
          This reduces the influence of small samples. Estimates describe groups, not individual customers.</p>
        {sources.length ? sources.map(item => (
          <div className="sp-source" key={item.source}>
            <span>{item.source}<small>{item.wins} won of {item.count}</small></span>
            <progress value={item.estimate} max="100" aria-label={item.source + ' estimated conversion'} />
            <strong>{item.estimate}%</strong>
          </div>
        )) : <p>More closed leads are needed before showing estimates.</p>}
      </details>}
    </section>
  );
}

function LeadQueue({ plan, schedule, showHistory }) {
  return (
    <section className="sp-block">
      <h2>Priority leads</h2>
      <p>Top 10 active leads across all dates. Scores rank follow-up priority, not conversion probability.</p>
      <details>
        <summary>How priorities are calculated</summary>
        <p>Overdue follow-ups earn 40 points, today’s earn 30, unscheduled leads earn 10 and later dates earn 0.
          Qualification adds up to 60 points. For the 100 largest sources with at least {plan.minimumOutcomes} closed leads,
          qualification contributes 45 points and the source conversion rate contributes up to 15. When available, the adjusted estimate replaces the raw rate.
          Only visible, non-institute sales leads are counted.</p>
      </details>
      {plan.leads.length ? (
        <ol className="sp-queue">
          {plan.leads.map(row => (
            <li key={row._id}>
              <strong className="sp-score" aria-label={'Priority score ' + row.score}>{row.score}</strong>
              <div className="sp-lead">
                <Link to={'/sales/leads/' + row._id}>{row.name || 'Unnamed lead'}</Link>
                <small>{row.status} · Qualification {row.qualification}/100</small>
                {row.action && <small>{row.action}</small>}
                {showHistory && row.estimate != null && <small>Source estimate {row.estimate}%</small>}
                {showHistory && row.history && <small>{row.source} · {row.history.wins} of {row.history.count} converted</small>}
                <Draft row={row} enabled={plan.assistantEnabled} />
              </div>
              <div className="sp-due" data-urgency={row.urgency}>
                {priorityLabels[row.urgency]}
                {row.followUpDate && <small>{dayLabel(row.followUpDate)}</small>}
              </div>
              <button type="button" className="btn btn-outline" onClick={() => schedule(row)}
                aria-label={'Schedule follow-up for ' + row.name}><FiCalendar /> Schedule</button>
            </li>
          ))}
        </ol>
      ) : <p>No active sales leads. <Link to="/sales/leads">Open leads</Link></p>}
    </section>
  );
}

function ClosingDeals({ rows }) {
  return (
    <section className="sp-block">
      <h2>Next deals to close</h2>
      <div className="table-responsive">
        <table className="ep-table">
          <thead><tr><th>Deal</th><th>Close date</th><th>Probability</th><th>Full value</th><th>Weighted value</th></tr></thead>
          <tbody>
            {rows.map(item => (
              <tr key={item._id}>
                <td><Link to={'/sales/deals/' + item._id}>{item.title || 'View deal'}</Link></td>
                <td>{dayLabel(item.expectedCloseDate)}</td><td>{item.probability}%</td>
                <td>{formatCurrency(item.value, item.currency)}</td>
                <td>{formatCurrency(item.weighted, item.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Planner({ storageKey }) {
  const [options, setOptions] = useState(() => preferences(storageKey));
  const [plan, setPlan] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState(null);
  const { days, order, showDeals, showHistory } = options;
  const move = (from, to) => {
    if (from < 0 || to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    next.splice(to, 0, next.splice(from, 1)[0]);
    changeOptions({ order: next });
  };
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    setPlan(null);
    setError(false);
    salesService.getSalesPlan(days, controller.signal)
      .then(({ data }) => {
        if (!data?.success || !Array.isArray(data.data?.forecast)) throw new Error('Invalid response');
        if (!controller.signal.aborted) setPlan(data.data);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [days, revision]);

  const changeOptions = changes => {
    const next = { ...options, ...changes };
    setOptions(next);
    setMessage('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setMessage('Settings apply only for this visit. Browser storage is unavailable.');
    }
  };

  return (
    <main className="sales-planner">
      <SalesWorkflowStepper active="planner" />
      <header>
        <div>
          <h1 className="page-title"><FiTrendingUp /> Sales planner</h1>
          <p>{plan?.personal ? 'My records' : plan ? 'Team records' : 'Sales records'} · Dates follow India time</p>
        </div>
        <div className="sp-controls">
          <select aria-label="Forecast window" value={days} onChange={e => changeOptions({ days: Number(e.target.value) })}>
            {[7, 30, 90].map(n => <option key={n} value={n}>Next {n} days</option>)}
          </select>
          <button type="button" className="btn btn-outline" onClick={refresh}><FiRefreshCw /> Refresh</button>
        </div>
      </header>
      <details className="sp-options">
        <summary><FiSliders /> Customize view</summary>
        <p>Drag panels or use the arrows to change their order on this device.</p>
        <div className="sp-arrange">
          {order.map((key, index) => <div draggable key={key}
            onDragStart={event => event.dataTransfer.setData('application/x-sales-panel', key)}
            onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); move(order.indexOf(event.dataTransfer.getData('application/x-sales-panel')), index); }}>
            <span>{widgets[key]}</span>
            <button type="button" aria-label={'Move up ' + widgets[key]} disabled={!index} onClick={() => move(index,index-1)}>&uarr;</button>
            <button type="button" aria-label={'Move down ' + widgets[key]} disabled={index === order.length - 1} onClick={() => move(index,index+1)}>&darr;</button>
          </div>)}
        </div>
        <div className="sp-controls">
          {Object.entries({ showBrief: 'Daily briefing', showLeads: 'Priority leads', showForecast: 'Forecast', showDeals: 'Upcoming deals', showHistory: 'Source history' }).map(([key, label]) => (
            <label key={key}><input type="checkbox" checked={options[key]} onChange={e => changeOptions({ [key]: e.target.checked })} /> {label}</label>
          ))}
          <button type="button" className="btn btn-outline" onClick={() => changeOptions(initial)}>Reset view</button>
        </div>
      </details>
      {!options.showBrief && !options.showForecast && !options.showLeads && !showDeals && <p>All widgets are hidden. Use the view settings to restore them.</p>}
      {message && <p role="status">{message}</p>}
      {error ? (
        <div role="alert" className="workspace-empty">Could not load sales data.
          <button type="button" className="btn btn-primary" onClick={refresh}>Retry</button>
        </div>
      ) : !plan ? <p role="status">Loading sales plan...</p> : (
        <>
          {order.map(key => {
            if (key === 'brief') return options.showBrief && <SalesBrief key={key} insights={plan.insights} showHistory={showHistory} />;
            if (key === 'forecast') return options.showForecast && <Forecast key={key} plan={plan} targets={options.targets} update={changeOptions} />;
            if (key === 'leads') return options.showLeads && <LeadQueue key={key} plan={plan} schedule={setTarget} showHistory={showHistory} />;
            return showDeals && plan.closing.length > 0 ? <ClosingDeals key={key} rows={plan.closing} /> : null;
          })}
        </>
      )}
      {target && <ScheduleFollowUpModal
        isOpen onClose={() => setTarget(null)}
        prefilledData={{ type: 'lead', relatedId: target._id, entity: target, assignedTo: target.assignedTo || '', title: 'Follow up with ' + target.name, scheduledDate: target.urgency ? plan.start : target.followUpDate?.slice(0, 10) }}
        onSuccess={() => { setMessage('Follow-up scheduled for ' + target.name); setTarget(null); refresh(); }}
      />}
    </main>
  );
}

export default function SalesPlanner() {
  const { user } = useAuth();
  const key = ['radhix', 'planner', user.company?._id || user.company?.id || user.company, user._id || user.id].join(':');
  return <Planner key={key} storageKey={key} />;
}
