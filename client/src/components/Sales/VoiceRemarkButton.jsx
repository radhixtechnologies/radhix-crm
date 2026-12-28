import { useEffect, useRef, useState } from 'react';
import { FiMic, FiMicOff } from 'react-icons/fi';
import { parseHinglishRemark } from '../../utils/voiceRemarkParser';
import { toast } from '../../utils/toast';

/**
 * Browser-native Hindi/Hinglish Voice-to-CRM button (Web Speech API).
 * Zero paid API keys required. Calls `onParsed(parsed, rawTranscript)`.
 */
export default function VoiceRemarkButton({ onParsed, compact = false, lang = 'en-IN' }) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors on unmount
      }
    };
  }, []);

  const toggleListening = () => {
    if (!SpeechRecognition) {
      toast.warning('Voice input works best in Chrome/Edge. You can type Hinglish directly too.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error !== 'no-speech') {
        toast.error(`Voice capture error: ${ev.error}`);
      }
    };
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (!transcript.trim()) return;
      const parsed = parseHinglishRemark(transcript);
      onParsed?.(parsed, transcript);
      const tags = [
        parsed.nextFollowUpDate && `Date: ${parsed.nextFollowUpDate}`,
        parsed.nextFollowUpTime && `Time: ${parsed.nextFollowUpTime}`,
        parsed.budget && `Budget: ₹${parsed.budget.toLocaleString('en-IN')}`,
      ].filter(Boolean);
      toast.success(
        tags.length
          ? `Voice captured (${tags.join(' · ')})`
          : 'Voice remark captured! Review & save.'
      );
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setListening(false);
      toast.error('Could not start microphone. Check browser permissions.');
    }
  };

  return (
    <button
      type="button"
      onClick={toggleListening}
      title={listening ? 'Stop voice capture' : 'Speak Hinglish/English note (auto-fills date & time)'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: compact ? '5px 10px' : '7px 12px',
        borderRadius: 999,
        border: `1px solid ${listening ? '#dc2626' : '#c7d2fe'}`,
        background: listening ? '#fef2f2' : '#eef2ff',
        color: listening ? '#b91c1c' : '#4338ca',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
    >
      {listening ? <FiMicOff size={14} /> : <FiMic size={14} />}
      {listening ? 'Listening... Stop' : compact ? 'Voice Note' : 'Speak Remark (AI Parse)'}
    </button>
  );
}
