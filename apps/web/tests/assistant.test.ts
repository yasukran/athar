import { detectIntent, parseListing } from "../src/lib/assistant";
const P = [{ key: "cucumbers", name_en: "Cucumbers", name_ar: "خيار", unit: "kg" as const, category_id: "vegetables", keywords: ["cucumber", "خيار"] }];
const cases: [string, string][] = [
  ["How much should I sell my cucumbers for?", "price"], ["I have 40 kilograms of fresh cucumbers available tomorrow at 3 dirhams per kilogram.", "listing"],
  ["What produce is currently in demand?", "demand"], ["What should I do with my remaining tomatoes?", "surplus"], ["How can I reduce irrigation expenses?", "irrigation"],
  ["What crops are suitable for this season in the UAE?", "season"], ["When should I prepare for my next harvest?", "season"], ["What is the weather this week?", "weather"],
  ["بكم أبيع الطماطم؟", "price"], ["عندي ٤٠ كيلو خيار طازج بسعر 3 دراهم للكيلو", "listing"], ["ما المنتجات المطلوبة الآن؟", "demand"], ["كيف أخفّض تكاليف الري؟", "irrigation"], ["hello", "unknown"],
];
for (const [q, want] of cases) { const got = detectIntent(q); if (got !== want) throw new Error(`${q} -> ${got}, wanted ${want}`); }
const d = parseListing("I have 40 kilograms of fresh cucumbers available tomorrow at 3 dirhams per kilogram.", P);
if (d.name !== "Cucumbers" || d.quantity !== 40 || d.unit !== "kg" || d.price !== 3) throw new Error(JSON.stringify(d));
const ar = parseListing("عندي ٤٠ كيلو خيار طازج بسعر 3 دراهم للكيلو", P);
if (ar.quantity !== 40 || ar.price !== 3 || ar.product?.key !== "cucumbers") throw new Error(JSON.stringify(ar));
const free = parseListing("we have 12 boxes of mangoes for 25 aed", P);
if (free.quantity !== 12 || free.unit !== "box" || free.price !== 25 || free.name !== "Mangoes") throw new Error(JSON.stringify(free));
console.log("ASSISTANT PARSING TESTS PASSED");
