import { useEffect, useState } from 'react';
import { launchService } from '../../services/launchService';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import './PublicSite.css';

const DOCS = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'December 2026',
    sections: [
      { h: '1. Information We Collect', p: 'We collect account details (name, email, phone, company name), workspace business records uploaded by your team, billing metadata, and security audit logs necessary to deliver the SaaS platform.' },
      { h: '2. How We Use Information', p: 'Data is processed strictly to operate your CRM workspace, automate lead intake/notifications you enable (such as Meta Ads, WhatsApp Cloud API, SMTP), prevent fraud, and improve platform reliability.' },
      { h: '3. Multi-Tenant Isolation & Security', p: 'Every company workspace is logically isolated via tenant access controls, bcrypt-hashed passwords, JWT session verification, optional TOTP 2FA, and encrypted integration secrets.' },
      { h: '4. Third-Party Services', p: 'Payments are processed via Razorpay. When you explicitly configure Meta, WhatsApp, SMTP, or AI calling credentials, data is shared only with those providers as required for the action you trigger.' },
      { h: '5. Your Rights (DPDP / GDPR)', p: 'Workspace administrators may export records and submit account/data deletion requests inside Security Center or via our support email.' },
    ],
  },
  terms: {
    title: 'Terms of Service',
    updated: 'December 2026',
    sections: [
      { h: '1. Workspace Accounts', p: 'You are responsible for safeguarding user credentials, role permissions, API keys, and compliance of communications sent from your workspace.' },
      { h: '2. Acceptable Use', p: 'Spam messaging, unlawful scraping, unauthorized access attempts, or misuse of external APIs (WhatsApp/SMTP/webhooks) are prohibited and may result in suspension.' },
      { h: '3. Subscriptions & Billing', p: 'Paid plans renew per selected monthly or yearly cycle. Taxes (GST where applicable) are itemized on downloadable subscription invoices.' },
      { h: '4. Data Ownership', p: 'You retain 100% ownership of all leads, clients, invoices, employee records, and uploaded documents inside your workspace.' },
      { h: '5. Limitation of Liability', p: 'The platform is provided on an as-available basis. Third-party outages (Meta, Razorpay, SMTP, cloud providers) are outside our direct control.' },
    ],
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    updated: 'December 2026',
    sections: [
      { h: '1. Free Trial Period', p: 'New organizations may evaluate the platform during the 14-day free trial without mandatory upfront charges.' },
      { h: '2. Subscription Cancellation', p: 'Admins may stop upcoming renewals anytime from Plans & Quotas. Access remains active until the end of the current paid billing cycle.' },
      { h: '3. Refund Eligibility', p: 'Duplicate charges or accidental billing errors reported within 7 days of transaction date are eligible for review and refund to the original payment method within 7–10 business days.' },
      { h: '4. Non-Refundable Items', p: 'Partial unused days after cancellation, third-party WhatsApp/calling credits, and custom onboarding services are generally non-refundable.' },
    ],
  },
  deletion: {
    title: 'User & Workspace Data Deletion Instructions',
    updated: 'December 2026',
    sections: [
      { h: '1. In-App Self-Service Deletion Request', p: 'Workspace admins can log in, open Settings → Security & Privacy, enter password confirmation, and submit a DPDP Workspace Deletion Request.' },
      { h: '2. Email Request (Meta / External Users)', p: 'If you submitted data via a Meta Lead Form or cannot log in, email our privacy desk with your registered email/phone and workspace name to request verification and permanent removal.' },
      { h: '3. Processing Timeline', p: 'Verified deletion requests are reviewed and permanently purged from active databases within 30 calendar days, excluding records legally required for tax/audit retention.' },
    ],
  },
};

export default function LegalPage({ type = 'privacy' }) {
  const doc = DOCS[type] || DOCS.privacy;
  const [info, setInfo] = useState({ companyName: 'Radhix Technologies', supportEmail: 'support@radhix.com', address: 'India' });

  useEffect(() => {
    launchService.getPublicInfo()
      .then((res) => {
        if (res.data?.data) setInfo((prev) => ({ ...prev, ...res.data.data }));
      })
      .catch(() => {});
  }, []);

  return (
    <div className="pub-shell">
      <PublicNavbar />
      <main className="pub-legal-doc">
        <h1>{doc.title}</h1>
        <p style={{ color: '#64748b', fontSize: 13.5, marginBottom: 24 }}>
          Last updated: {doc.updated} · {info.companyName} ({info.address})
        </p>
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            <p>{s.p}</p>
          </section>
        ))}
        <section>
          <h2>Contact &amp; Grievance Officer</h2>
          <p>
            For questions regarding {doc.title.toLowerCase()}, email{' '}
            <a href={`mailto:${info.supportEmail}`} style={{ color: '#4f46e5', fontWeight: 700 }}>{info.supportEmail}</a>.
          </p>
        </section>
      </main>
      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
