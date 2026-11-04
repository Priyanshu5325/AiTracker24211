const CATEGORIES = {
  Food: /lunch|dinner|breakfast|snack|tea|chai|coffee|canteen|food|pizza|biryani|samosa|maggi|juice|mess|meal|khana/i,
  Travel: /auto|bus|metro|cab|uber|ola|taxi|petrol|train|ticket|fuel|rickshaw/i,
  Study: /book|notebook|xerox|print|stationery|pen\b|course|fees|exam|photocopy/i,
  Shopping: /shirt|shoes|clothes|bag|shopping|amazon|flipkart|gift/i,
  Bills: /recharge|bill|rent|wifi|electricity|subscription|netflix|spotify/i,
  Fun: /movie|game|party|concert|outing/i,
};

export const CATEGORY_NAMES = [...Object.keys(CATEGORIES), 'Other'];

export function guessCategory(text = '') {
  for (const [name, re] of Object.entries(CATEGORIES)) if (re.test(text)) return name;
  return 'Other';
}
