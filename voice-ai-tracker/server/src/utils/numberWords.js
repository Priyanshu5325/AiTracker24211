// Turns spoken numbers into digits so the offline parser can read them.
// English: "forty" -> 40, "two fifty" -> 250, "one hundred and twenty" -> 120.
// Hinglish: "do sau" -> 200, "paanch sau" -> 500, "ek hazaar" -> 1000.
// A lone small word ("one", "five") is left alone: "bought one coffee" must not become an amount.

const UNITS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const HI_UNITS = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10,
  dedh: 1.5, dhai: 2.5, adhai: 2.5,
};

const isNum = (w) => w in UNITS || w in TENS || w === 'hundred' || w === 'thousand';

function parseRun(words) {
  // "two fifty" is how people say 250: a 1-9 followed straight by a tens word, with no hundred.
  if (words.length >= 2 && UNITS[words[0]] >= 1 && UNITS[words[0]] <= 9 && words[1] in TENS && !words.includes('hundred') && !words.includes('thousand')) {
    return UNITS[words[0]] * 100 + parseRun(words.slice(1));
  }
  let total = 0;
  let current = 0;
  for (const w of words) {
    if (w in UNITS) current += UNITS[w];
    else if (w in TENS) current += TENS[w];
    else if (w === 'hundred') current = (current || 1) * 100;
    else if (w === 'thousand') { total += (current || 1) * 1000; current = 0; }
  }
  return total + current;
}

export function wordsToDigits(text) {
  // "one hundred and fifty": drop the "and" so it stays one number
  let out = String(text).replace(/\b(hundred|thousand)\s+and\s+/gi, '$1 ');

  // Hinglish: "paanch sau" -> 500, "ek hazaar" -> 1000
  out = out.replace(/\b(ek|do|teen|char|chaar|paanch|panch|chhe|chhah|saat|aath|nau|das|dedh|dhai|adhai)\s+(sau|hazaar|hazar)\b/gi,
    (m, u, big) => String(HI_UNITS[u.toLowerCase()] * (big.toLowerCase() === 'sau' ? 100 : 1000)));

  // English runs of number words
  const tokens = out.split(/(\s+)/);
  const res = [];
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i].toLowerCase().replace(/[-,]/g, ' ').trim();
    const parts = w.split(/\s+/).filter(Boolean);
    if (!parts.length || !parts.every(isNum)) { res.push(tokens[i]); continue; }
    // collect the run: number word, spaces, number word...
    const run = [...parts];
    let j = i;
    while (tokens[j + 1] !== undefined && /^\s+$/.test(tokens[j + 1]) && tokens[j + 2] !== undefined) {
      const nxt = tokens[j + 2].toLowerCase().replace(/[-,]/g, ' ').trim().split(/\s+/).filter(Boolean);
      if (!nxt.length || !nxt.every(isNum)) break;
      run.push(...nxt);
      j += 2;
    }
    const loneSmall = run.length === 1 && UNITS[run[0]] !== undefined && UNITS[run[0]] < 10;
    if (loneSmall) { res.push(...tokens.slice(i, j + 1)); }
    else res.push(String(parseRun(run)));
    i = j;
  }
  return res.join('');
}
