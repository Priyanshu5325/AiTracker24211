import { useCallback, useEffect, useRef, useState } from 'react';

// Voice IN: browser Web Speech API (Chrome / Edge).
export function useSpeechRecognition({ lang, onFinal }) {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef(null);
  const finalRef = useRef('');
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const start = useCallback(() => {
    if (!SR) return;
    setError('');
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    finalRef.current = '';

    rec.onstart = () => setListening(true);
    rec.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalRef.current += t;
        else live += t;
      }
      setInterim(finalRef.current + live);
    };
    rec.onerror = (e) => {
      setError(
        e.error === 'not-allowed' ? 'Microphone blocked. Allow mic access in the address bar.'
        : e.error === 'no-speech' ? "Didn't hear anything. Tap and try again."
        : `Mic error: ${e.error}`
      );
    };
    rec.onend = () => {
      setListening(false);
      const text = finalRef.current.trim();
      if (text) onFinalRef.current(text);
    };
    recRef.current = rec;
    try { rec.start(); } catch { /* already started */ }
  }, [SR, lang]);

  const stop = useCallback(() => recRef.current?.stop(), []);

  useEffect(() => () => recRef.current?.abort?.(), []);

  return { supported: Boolean(SR), listening, interim, error, start, stop };
}
