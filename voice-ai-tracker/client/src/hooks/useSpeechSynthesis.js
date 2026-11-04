import { useCallback } from 'react';

// Voice OUT: browser SpeechSynthesis. Resolves when the sentence finishes.
export function useSpeechSynthesis({ lang, enabled }) {
  return useCallback(
    (text) => {
      if (!enabled || !('speechSynthesis' in window)) return Promise.resolve();
      return new Promise((resolve) => {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = /[\u0900-\u097F]/.test(text) ? 'hi-IN' : lang;
        u.onend = u.onerror = () => resolve();
        window.speechSynthesis.speak(u);
      });
    },
    [lang, enabled]
  );
}
