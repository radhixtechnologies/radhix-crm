import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { FiCalendar, FiCheckCircle, FiClock, FiShield } from 'react-icons/fi';
import { growthService } from '../../services/growthService';
import './PublicBookingPortal.css';

const getTodayIso = () => new Date().toISOString().slice(0, 10);

const PublicBookingPortal = () => {
  const { vertical } = useParams();
  const [searchParams] = useSearchParams();
  const companyIdParam = searchParams.get('companyId') || '';
  const slugParam = searchParams.get('slug') || '';
  const [loading, setLoading] = useState(true);
  const [company, setCompany] = useState(null);
  const [verticals, setVerticals] = useState([]);
  const [selectedVerticalId, setSelectedVerticalId] = useState(vertical || 'real-estate');
  const [liveOptions, setLiveOptions] = useState([]);

  const [serviceName, setServiceName] = useState('');
  const [preferredDate, setPreferredDate] = useState(getTodayIso);
  const [timeSlot, setTimeSlot] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  const loadConfig = useCallback(async (targetVertical) => {
    try {
      setLoading(true);
      const queryParams = {};
      if (companyIdParam) queryParams.companyId = companyIdParam;
      if (slugParam) queryParams.slug = slugParam;
      const res = await growthService.getPublicBookingConfig(targetVertical, queryParams);
      if (res.data?.success) {
        const d = res.data.data;
        setCompany(d.company);
        const list = d.allVerticals || [];
        setVerticals(list);
        const activePreset =
          d.selectedVertical || list.find((v) => v.id === targetVertical) || list[0];
        if (activePreset) {
          setSelectedVerticalId(activePreset.id);
          const opts = [...(d.liveOptions || []), ...(activePreset.suggestedServices || [])];
          setLiveOptions(opts);
          setServiceName(opts[0] || '');
          setTimeSlot(activePreset.timeSlots?.[0] || '11:00 AM');
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load booking portal.');
    } finally {
      setLoading(false);
    }
  }, [companyIdParam, slugParam]);

  useEffect(() => {
    loadConfig(vertical || 'real-estate');
  }, [vertical, loadConfig]);

  const activePreset =
    verticals.find((v) => v.id === selectedVerticalId) || verticals[0] || null;

  const handleSelectVertical = async (id) => {
    setSelectedVerticalId(id);
    setConfirmedBooking(null);
    await loadConfig(id);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!customerName.trim() || !customerPhone.trim() || !preferredDate || !timeSlot) {
      setError('Please fill your name, phone number, preferred date and time slot.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await growthService.submitPublicBooking({
        vertical: selectedVerticalId,
        serviceName,
        preferredDate,
        timeSlot,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        notes: notes.trim(),
        ...(companyIdParam ? { companyId: companyIdParam } : {}),
        ...(slugParam ? { slug: slugParam } : {}),
      });
      if (res.data?.success) {
        setConfirmedBooking(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit booking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !activePreset) {
    return (
      <div className="booking-portal-shell">
        <div className="booking-portal-card" style={{ padding: '48px', textAlign: 'center', color: '#475569' }}>
          Loading Booking Portal...
        </div>
      </div>
    );
  }

  return (
    <div className="booking-portal-shell">
      <div className="booking-portal-card">
        <div className="booking-portal-banner">
          <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#93c5fd' }}>
            {company?.name || 'Radhix Business Cloud'} • Online Slot Booking
          </div>
          <h1>
            {activePreset?.emoji} {activePreset?.bookingTitle || 'Book Appointment / Trial'}
          </h1>
          <p>{activePreset?.name} • Instant confirmation via WhatsApp & SMS</p>
        </div>

        <div className="booking-portal-body">
          {!vertical && verticals.length > 0 && (
            <div style={{ marginBottom: '18px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', marginBottom: '8px', textTransform: 'uppercase' }}>
                Select Business Service Category
              </div>
              <div className="booking-vertical-pills">
                {verticals.map((v) => (
                  <button
                    type="button"
                    key={v.id}
                    className={`booking-vertical-pill ${selectedVerticalId === v.id ? 'active' : ''}`}
                    onClick={() => handleSelectVertical(v.id)}
                  >
                    {v.emoji} {v.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#fee2e2', color: '#991b1b', marginBottom: '16px', fontSize: '13.5px' }}>
              {error}
            </div>
          )}

          {confirmedBooking ? (
            <div
              style={{
                padding: '28px 22px',
                borderRadius: '14px',
                background: '#f0fdf4',
                border: '1px solid #86efac',
                textAlign: 'center',
              }}
            >
              <FiCheckCircle size={44} color="#16a34a" />
              <h2 style={{ margin: '10px 0 6px', color: '#14532d' }}>Booking Request Confirmed!</h2>
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#166534', marginBottom: '12px' }}>
                Reference Code: {confirmedBooking.confirmationCode}
              </div>
              <p style={{ margin: '0 auto 18px', maxWidth: '460px', fontSize: '14px', color: '#1e293b', lineHeight: 1.55 }}>
                Thank you <strong>{confirmedBooking.customerName}</strong>! Your slot for{' '}
                <strong>{confirmedBooking.serviceName}</strong> on{' '}
                <strong>{new Date(confirmedBooking.preferredDate).toLocaleDateString('en-IN')}</strong> at{' '}
                <strong>{confirmedBooking.timeSlot}</strong> has been received. A confirmation message has been sent to{' '}
                <strong>{confirmedBooking.customerPhone}</strong>.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setConfirmedBooking(null);
                  setNotes('');
                }}
              >
                Book Another Slot
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="booking-field" style={{ marginBottom: '16px' }}>
                <label>Select Service / Property / Course *</label>
                <select value={serviceName} onChange={(e) => setServiceName(e.target.value)}>
                  {liveOptions.map((opt, idx) => (
                    <option key={idx} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="booking-form-grid">
                <div className="booking-field">
                  <label>
                    <FiCalendar style={{ verticalAlign: 'middle' }} /> Preferred Date *
                  </label>
                  <input
                    type="date"
                    min={getTodayIso()}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    required
                  />
                </div>
                <div className="booking-field">
                  <label>
                    <FiClock style={{ verticalAlign: 'middle' }} /> Preferred Time Slot *
                  </label>
                  <div className="booking-slots-grid">
                    {(activePreset?.timeSlots || ['10:30 AM', '02:00 PM', '05:00 PM']).map((slot) => (
                      <button
                        type="button"
                        key={slot}
                        className={`booking-slot-chip ${timeSlot === slot ? 'selected' : ''}`}
                        onClick={() => setTimeSlot(slot)}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="booking-form-grid">
                <div className="booking-field">
                  <label>Your Full Name *</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Rahul Verma"
                    required
                  />
                </div>
                <div className="booking-field">
                  <label>Mobile / WhatsApp Number *</label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    required
                  />
                </div>
                <div className="booking-field">
                  <label>Email Address (Optional)</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                </div>
              </div>

              <div className="booking-field" style={{ marginBottom: '20px' }}>
                <label>Additional Details / Preference (Optional)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any specific doctor, property configuration, car model, or questions..."
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <span style={{ fontSize: '12px', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <FiShield /> Instant WhatsApp Confirmation
                </span>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                  style={{
                    background: 'linear-gradient(135deg, #2563eb 0%, #059669 100%)',
                    border: 'none',
                    padding: '12px 24px',
                    fontSize: '14.5px',
                    fontWeight: 700,
                    borderRadius: '10px',
                  }}
                >
                  {submitting ? 'Confirming...' : activePreset?.bookingCta || 'Confirm Booking'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default PublicBookingPortal;
