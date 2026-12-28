import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaWhatsapp } from 'react-icons/fa';
import { FiMail, FiLifeBuoy, FiRefreshCw, FiSearch, FiExternalLink, FiInbox } from 'react-icons/fi';
import { growthService } from '../../services/growthService';
import { marketingService } from '../../services/marketingService';
import { supportService } from '../../services/supportService';
import { formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const CHANNEL_META = {
  whatsapp: { label: 'WhatsApp', badge: 'pro-badge-success', icon: <FaWhatsapp /> },
  email: { label: 'Email', badge: 'pro-badge-info', icon: <FiMail /> },
  ticket: { label: 'Support Ticket', badge: 'pro-badge-warning', icon: <FiLifeBuoy /> },
};

export default function OmnichannelInboxPage() {
  const [items, setItems] = useState([]);
  const [channel, setChannel] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [warnings, setWarnings] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setWarnings([]);
    const [waRes, emRes, tkRes] = await Promise.allSettled([
      growthService.getWhatsAppThreads({}),
      marketingService.getEmails({ limit: 25 }),
      supportService.getTickets({ limit: 25 }),
    ]);

    const combined = [];
    const warns = [];

    if (waRes.status === 'fulfilled' && waRes.value?.data?.success) {
      for (const th of waRes.value.data.data || []) {
        combined.push({
          id: `wa-${th.phoneDigits}`,
          channel: 'whatsapp',
          title: th.contactName || th.phoneDigits,
          preview: th.lastMessage || 'WhatsApp conversation',
          status: th.unreadCount > 0 ? `${th.unreadCount} unread` : 'Synced',
          date: th.lastMessageAt || th.updatedAt || null,
          meta: th.phoneDigits,
          href: `/sales/whatsapp-inbox?phone=${encodeURIComponent(th.phoneDigits)}`,
        });
      }
    } else {
      warns.push('WhatsApp inbox unavailable (check module access or Cloud API keys).');
    }

    if (emRes.status === 'fulfilled' && emRes.value?.data?.success) {
      const emails = emRes.value.data.data?.emails || [];
      for (const em of emails) {
        combined.push({
          id: `em-${em._id}`,
          channel: 'email',
          title: em.subject || em.name || 'Email Campaign',
          preview: em.previewText || em.status || 'Email communication',
          status: em.status || 'draft',
          date: em.sentAt || em.updatedAt || em.createdAt || null,
          meta: `${em.stats?.sent || 0} sent`,
          href: `/marketing/emails/${em._id}`,
        });
      }
    } else {
      warns.push('Email campaigns unavailable.');
    }

    if (tkRes.status === 'fulfilled' && tkRes.value?.data?.success) {
      const tickets = tkRes.value.data.data?.tickets || [];
      for (const tk of tickets) {
        combined.push({
          id: `tk-${tk._id}`,
          channel: 'ticket',
          title: tk.subject || tk.ticketNumber || 'Support Ticket',
          preview: tk.description || tk.priority || 'Customer ticket',
          status: tk.status || 'open',
          date: tk.updatedAt || tk.createdAt || null,
          meta: tk.ticketNumber || tk.priority || '',
          href: `/support/tickets/${tk._id}`,
        });
      }
    } else {
      warns.push('Support tickets unavailable.');
    }

    combined.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    setItems(combined);
    setSelected((prev) => (prev ? combined.find((c) => c.id === prev.id) || combined[0] || null : combined[0] || null));
    setWarnings(warns);
    if (combined.length === 0 && warns.length === 3) {
      toast.error('Could not load any omnichannel stream.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (channel !== 'all' && item.channel !== channel) return false;
      if (!q) return true;
      return `${item.title} ${item.preview} ${item.meta} ${item.status}`.toLowerCase().includes(q);
    });
  }, [items, channel, search]);

  const counts = useMemo(
    () => ({
      all: items.length,
      whatsapp: items.filter((i) => i.channel === 'whatsapp').length,
      email: items.filter((i) => i.channel === 'email').length,
      ticket: items.filter((i) => i.channel === 'ticket').length,
    }),
    [items]
  );

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Unified Omnichannel Inbox</h1>
          <p className="pro-hero-sub">WhatsApp chats, Email campaigns &amp; Support Tickets merged into one fast triage hub.</p>
        </div>
        <div className="pro-hero-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Sync All</button>
          <Link className="pro-btn pro-btn-primary" to="/settings/integrations">Configure Channel APIs</Link>
        </div>
      </div>

      <div className="pro-tabs">
        {[
          { id: 'all', label: `All (${counts.all})` },
          { id: 'whatsapp', label: `WhatsApp (${counts.whatsapp})` },
          { id: 'email', label: `Email (${counts.email})` },
          { id: 'ticket', label: `Tickets (${counts.ticket})` },
        ].map((t) => (
          <button key={t.id} type="button" className={`pro-tab ${channel === t.id ? 'active' : ''}`} onClick={() => setChannel(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {warnings.length > 0 && (
        <div className="pro-card" style={{ marginBottom: 14, borderLeft: '4px solid #d97706', fontSize: 13 }}>
          {warnings.join(' · ')}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
        <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <FiSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', opacity: 0.55 }} />
            <input
              className="pro-input"
              style={{ paddingLeft: 36 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contact, subject, ticket #..."
            />
          </div>
          {loading ? (
            <div className="pro-empty">Syncing channels...</div>
          ) : filtered.length === 0 ? (
            <div className="pro-empty">
              <FiInbox size={26} style={{ opacity: 0.45, marginBottom: 6 }} />
              <div>No conversations match this filter.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 520, overflowY: 'auto' }}>
              {filtered.map((item) => {
                const meta = CHANNEL_META[item.channel];
                const isSel = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelected(item)}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 12,
                      cursor: 'pointer',
                      border: isSel ? '1px solid #4f46e5' : '1px solid rgba(148,163,184,0.28)',
                      background: isSel ? 'rgba(79,70,229,0.08)' : 'transparent',
                      color: 'inherit',
                      display: 'grid',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span className={`pro-badge ${meta.badge}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {meta.icon} {meta.label}
                      </span>
                      <span style={{ fontSize: 11, opacity: 0.7 }}>{item.date ? formatDate(item.date) : ''}</span>
                    </div>
                    <strong style={{ fontSize: 14 }}>{item.title}</strong>
                    <span style={{ fontSize: 12, opacity: 0.75, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.preview}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {selected ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <span className={`pro-badge ${CHANNEL_META[selected.channel].badge}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    {CHANNEL_META[selected.channel].icon} {CHANNEL_META[selected.channel].label}
                  </span>
                  <h2 style={{ margin: 0, fontSize: 18 }}>{selected.title}</h2>
                  <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.7 }}>
                    {selected.meta || '—'} · Status: {selected.status} {selected.date ? `· Updated ${formatDate(selected.date)}` : ''}
                  </p>
                </div>
                <Link className="pro-btn pro-btn-primary" to={selected.href}>
                  Open Full Thread <FiExternalLink />
                </Link>
              </div>
              <div style={{ padding: 16, borderRadius: 12, background: 'rgba(148,163,184,0.1)', fontSize: 14, lineHeight: 1.6 }}>
                {selected.preview}
              </div>
              <div style={{ fontSize: 12, opacity: 0.72, marginTop: 'auto' }}>
                Live Instagram DM &amp; Meta Cloud API auto-ingestion activate as soon as provider webhook tokens are entered in{' '}
                <Link to="/settings/integrations">SMTP, API &amp; Backups</Link>.
              </div>
            </>
          ) : (
            <div className="pro-empty">Select a conversation to preview details and jump straight into replying.</div>
          )}
        </div>
      </div>
    </div>
  );
}
