/*
 * Assumption catalogue + sample startups.
 * Sample numbers are illustrative, labelled as sample data in the UI, and every one has a source tag
 * so the Evidence Score starts honest (mostly guesses).
 */

// what each assumption means, how to show it, and which direction is good
export const CATALOG = {
  price:            { label: 'Price', unit: '₹', per: 'unit', better: 'high', hint: 'What a customer pays per order, unit or month.' },
  unitCost:         { label: 'Cost per unit', unit: '₹', per: 'unit', better: 'low', hint: 'Ingredients, product, packaging, delivery, hosting — whatever each unit costs you.' },
  platformFee:      { label: 'Platform and payment fees', unit: '%', better: 'low', hint: 'Aggregator commission, marketplace cut, gateway fees — as a share of revenue.' },
  ordersPerCustomer:{ label: 'Purchases per customer', unit: '×', per: 'month', better: 'high', hint: 'How often an active customer buys in a month.' },
  cac:              { label: 'Cost to win a customer', unit: '₹', better: 'low', hint: 'Marketing spend ÷ new paying customers (CAC).' },
  churn:            { label: 'Customers lost each month', unit: '%', better: 'low', hint: 'Share of active customers who stop buying each month.' },
  referral:         { label: 'Word of mouth', unit: '%', better: 'high', hint: 'New customers each month brought in by every 100 active ones.' },
  marketSize:       { label: 'Reachable customers', unit: '#', better: 'high', hint: 'People or businesses you can realistically reach, not the whole country.' },
  capacity:         { label: 'Capacity', unit: '#', per: 'month', better: 'high', hint: 'Most units you can deliver in a month with the current setup.' },
  fixedCosts:       { label: 'Fixed costs', unit: '₹', per: 'month', better: 'low', hint: 'Rent, salaries, software, utilities.' },
  startupCost:      { label: 'Launch cost', unit: '₹', better: 'low', hint: 'One-time: setup, equipment, deposits, first inventory.' },
}
export const ORDER = Object.keys(CATALOG)

const A = (key, low, likely, high, source, note) => ({ key, ...CATALOG[key], low, likely, high, source, note })

export const SOURCES = {
  user: { label: 'You', tone: 'soft', help: 'Your own estimate' },
  ai: { label: 'AI guess', tone: 'warn', help: 'Drafted by the AI — treat as a guess until tested' },
  benchmark: { label: 'Benchmark', tone: 'soft', help: 'From a published benchmark or a comparable business' },
  test: { label: 'Tested', tone: 'up', help: 'Measured in a real experiment' },
  sample: { label: 'Sample', tone: 'warn', help: 'Starting figure from a similar sample business — replace it' },
}

export const TEMPLATES = [
  {
    id: 'kitchen',
    kind: 'Local B2C',
    name: 'Millet bowl cloud kitchen',
    city: 'Chennai',
    oneLiner: 'Healthy millet bowls for office workers in OMR, sold on Swiggy, Zomato and our own WhatsApp line.',
    unit: 'order',
    paymentLag: 0,
    elasticity: 2.2,
    levers: { priceMult: 1, marketing: 60000, capital: 1500000 },
    competitors: [
      { name: 'EatFit', note: 'Healthy bowls on every aggregator; strong brand, higher price.' },
      { name: 'Local tiffin services', note: 'Cheaper home-style meals, weak on delivery speed.' },
      { name: 'Freshmenu', note: 'Rotating menu, mostly non-millet.' },
    ],
    assumptions: [
      A('price', 199, 229, 269, 'user', 'Priced just under the EatFit bowl.'),
      A('unitCost', 95, 110, 130, 'benchmark', 'Ingredients + packaging, from two supplier quotes.'),
      A('platformFee', 0.15, 0.2, 0.25, 'benchmark', 'Aggregator commission is 18–25%; our own WhatsApp orders pay ~2%.'),
      A('ordersPerCustomer', 2, 3.2, 5, 'ai', 'Office lunch: a few times a week at best.'),
      A('cac', 120, 220, 400, 'ai', 'Aggregator ads + flyers in 3 tech parks.'),
      A('churn', 0.12, 0.18, 0.28, 'ai', 'Food delivery customers drift often.'),
      A('referral', 0.04, 0.08, 0.12, 'ai', 'Office teams order together.'),
      A('marketSize', 15000, 30000, 60000, 'user', 'Office workers within 5 km delivery radius.'),
      A('capacity', 4500, 6000, 7500, 'user', 'One kitchen, two shifts, ~200 orders a day.'),
      A('fixedCosts', 160000, 190000, 230000, 'user', 'Rent, 3 cooks, 1 manager, gas and power.'),
      A('startupCost', 600000, 800000, 1100000, 'user', 'Kitchen fit-out, equipment, FSSAI, deposit.'),
    ],
  },
  {
    id: 'd2c',
    kind: 'D2C product',
    name: 'Natural skincare brand',
    city: 'Bengaluru',
    oneLiner: 'Ayurvedic face care for 22–35 year olds, sold on our own site and Nykaa.',
    unit: 'order',
    paymentLag: 0,
    elasticity: 1.8,
    levers: { priceMult: 1, marketing: 120000, capital: 2000000 },
    competitors: [
      { name: 'Minimalist', note: 'Science-led, strong on price-for-value.' },
      { name: 'Kama Ayurveda', note: 'Premium Ayurveda, much higher price.' },
      { name: 'Plum', note: 'Mass-premium, everywhere online.' },
    ],
    assumptions: [
      A('price', 599, 699, 849, 'user', 'Average order: one serum + one cleanser now and then.'),
      A('unitCost', 180, 220, 280, 'benchmark', 'Contract manufacturing + packaging + shipping.'),
      A('platformFee', 0.03, 0.05, 0.08, 'benchmark', 'Gateway on our site; Nykaa margin on a share of orders.'),
      A('ordersPerCustomer', 0.35, 0.5, 0.7, 'ai', 'A bottle lasts about two months.'),
      A('cac', 350, 550, 900, 'ai', 'Instagram and creator campaigns.'),
      A('churn', 0.1, 0.15, 0.22, 'ai', 'Skincare buyers switch brands often.'),
      A('referral', 0.02, 0.04, 0.07, 'ai', 'Reviews and friends.'),
      A('marketSize', 50000, 120000, 250000, 'ai', 'Reachable through our channels in year one.'),
      A('capacity', 3000, 4000, 5000, 'user', 'Batch size the manufacturer will run monthly.'),
      A('fixedCosts', 140000, 170000, 210000, 'user', 'Two people, a small warehouse, tools.'),
      A('startupCost', 400000, 500000, 700000, 'user', 'First inventory, formulation, branding.'),
    ],
  },
  {
    id: 'saas',
    kind: 'Simple SaaS',
    name: 'Clinic scheduling SaaS',
    city: 'Coimbatore',
    oneLiner: 'Appointment booking and WhatsApp reminders for small clinics, billed monthly.',
    unit: 'clinic',
    paymentLag: 1,
    elasticity: 1.4,
    levers: { priceMult: 1, marketing: 150000, capital: 6000000 },
    competitors: [
      { name: 'Practo Ray', note: 'Full practice software, heavier and pricier.' },
      { name: 'Paper diary + WhatsApp', note: 'What most small clinics really use — free.' },
      { name: 'Generic booking tools', note: 'Not built for Indian clinic workflows.' },
    ],
    assumptions: [
      A('price', 1499, 1999, 2999, 'user', 'Per clinic per month.'),
      A('unitCost', 250, 350, 500, 'benchmark', 'Hosting, WhatsApp messages, support time.'),
      A('platformFee', 0.02, 0.02, 0.03, 'benchmark', 'Payment gateway.'),
      A('ordersPerCustomer', 1, 1, 1, 'user', 'One subscription a month.'),
      A('cac', 4000, 6000, 10000, 'ai', 'Sales visits plus local doctor associations.'),
      A('churn', 0.02, 0.035, 0.06, 'ai', 'Small clinics close or switch.'),
      A('referral', 0.005, 0.01, 0.02, 'ai', 'Doctors talk to doctors.'),
      A('marketSize', 3000, 6000, 12000, 'ai', 'Small clinics in Tamil Nadu tier-2 cities.'),
      A('capacity', 2000, 3000, 4000, 'user', 'Clinics one support person can handle × team.'),
      A('fixedCosts', 350000, 420000, 500000, 'user', '3 developers, 1 salesperson, tools.'),
      A('startupCost', 200000, 300000, 400000, 'user', 'Build-out before launch.'),
    ],
  },
]

/** Cheap, real experiments for each assumption. The founder enters the result; the range narrows. */
export const EXPERIMENTS = {
  price: { title: 'Pre-order page at the target price', how: 'Put up a one-page offer with the price and a pay-now button. Send ₹3,000 of ads to it.', cost: 3000, days: 7, metric: 'Highest price at which at least 3% paid', pass: 'At least 3% of visitors pay at your likely price.' },
  cac: { title: '₹5,000 ad test', how: 'Run 7 days of Instagram or Google ads to a landing page. Divide spend by the people who actually pay.', cost: 5000, days: 7, metric: 'Spend ÷ paying customers (₹)', pass: 'Cost per paying customer at or below your likely CAC.' },
  churn: { title: 'Four-week pilot with 20 customers', how: 'Serve 20 real customers for a month. Count who stops buying.', cost: 8000, days: 28, metric: 'Share who stopped in the month', pass: 'Fewer stop than your likely churn.' },
  ordersPerCustomer: { title: 'Track pilot customers for a month', how: 'Log every purchase from your first 20 customers for four weeks.', cost: 0, days: 28, metric: 'Average purchases per customer per month', pass: 'They buy at least as often as you assumed.' },
  unitCost: { title: 'Three supplier quotes', how: 'Ask three suppliers for written quotes at your month-3 volume. Add packaging and delivery.', cost: 0, days: 3, metric: 'Real cost per unit (₹)', pass: 'Quoted cost at or below your likely cost.' },
  referral: { title: 'Referral code for pilot customers', how: 'Give each pilot customer a code worth a small reward. Count new customers who use it.', cost: 2000, days: 21, metric: 'New customers per 100 active, per month', pass: 'At least your likely word-of-mouth rate.' },
  marketSize: { title: 'Count who you can actually reach', how: 'List the offices, clinics or communities in range and count them. Use maps, directories, LinkedIn.', cost: 0, days: 2, metric: 'Reachable customers', pass: 'The count supports your likely market.' },
  capacity: { title: 'Run one peak day', how: 'Simulate your busiest day with the real team and setup. Count units delivered on time.', cost: 4000, days: 1, metric: 'Units per month (peak day × 26)', pass: 'Capacity covers your realistic demand.' },
  fixedCosts: { title: 'Get rent and salary quotes', how: 'Two real rent quotes and salary offers for each role you need.', cost: 0, days: 5, metric: 'Fixed costs per month (₹)', pass: 'Quotes at or below your likely figure.' },
  platformFee: { title: 'Read the actual contracts', how: 'Get the aggregator or marketplace commission sheet and gateway rates in writing.', cost: 0, days: 2, metric: 'Fees as a share of revenue (%)', pass: 'Fees at or below your likely figure.' },
  startupCost: { title: 'Quotes for the launch list', how: 'Price every item you need before day one, with written quotes.', cost: 0, days: 4, metric: 'Total launch cost (₹)', pass: 'Total at or below your likely figure.' },
}

export function fromTemplate(t, overrides = {}) {
  return {
    id: `${t.id}-${Date.now().toString(36)}`,
    template: t.id,
    sample: true,
    name: t.name, city: t.city, kind: t.kind, oneLiner: t.oneLiner, unit: t.unit,
    paymentLag: t.paymentLag, elasticity: t.elasticity,
    levers: { ...t.levers },
    refMarketing: t.levers.marketing,
    shocks: [],
    competitors: t.competitors,
    assumptions: t.assumptions.map((a) => ({ ...a })),
    experiments: [],
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

/** Pick the closest template for an idea, used when no AI key is configured. */
export function guessTemplate(text = '') {
  const s = text.toLowerCase()
  if (/\b(kitchen|food|caf[eé]|restaurant|meals?|lunch|dinner|bakery|tiffin|juice|tea|coffee|catering|bowls?|biryani|thali|dosa|swiggy|zomato)\b/.test(s)) return TEMPLATES[0]
  if (/\b(saas|software|app|platform|b2b|crm|dashboard|tool|api|clinics?|schools?)\b/.test(s)) return TEMPLATES[2]
  return TEMPLATES[1]
}
