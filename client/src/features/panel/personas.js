/*
 * SAMPLE persona library for the customer panel — labelled as sample in the UI.
 * Replace with the team's sourced audience pack (same shape). Prices are multiples of the idea's likely price,
 * so the panel works for any idea of that type. `wouldTry` = chance this person would ever try it.
 */
const P = (name, who, segment, [tooCheap, cheap, expensive, tooExpensive], wouldTry) =>
  ({ name, who, segment, prices: { tooCheap, cheap, expensive, tooExpensive }, wouldTry })

export const LIBRARY = {
  kitchen: [
    P('Karthik, 27', 'Software engineer, orders lunch at his desk 4 days a week', 'Office workers', [0.55, 0.75, 1.15, 1.45], 0.7),
    P('Divya, 31', 'Product manager, tracks calories, gym after work', 'Health-focused', [0.6, 0.85, 1.3, 1.65], 0.8),
    P('Arun, 24', 'Fresher in a shared flat, watches every rupee', 'Budget', [0.4, 0.55, 0.85, 1.05], 0.35),
    P('Meena, 38', 'Team lead, orders for her team of six on Fridays', 'Group orders', [0.55, 0.8, 1.2, 1.5], 0.55),
    P('Rahul, 29', 'Sales executive, eats on the move', 'Office workers', [0.5, 0.7, 1.05, 1.35], 0.45),
    P('Sneha, 26', 'Designer, vegetarian, tries new places', 'Health-focused', [0.55, 0.8, 1.25, 1.55], 0.65),
    P('Prakash, 45', 'Senior manager, doctor told him to cut rice', 'Health-focused', [0.65, 0.9, 1.4, 1.8], 0.6),
    P('Lakshmi, 33', 'HR executive, brings lunch from home most days', 'Occasional', [0.5, 0.65, 0.95, 1.2], 0.25),
    P('Vignesh, 28', 'Data analyst, orders late dinners', 'Office workers', [0.5, 0.75, 1.1, 1.4], 0.5),
    P('Fathima, 30', 'Teacher turned ed-tech, budget-aware but health-curious', 'Budget', [0.45, 0.65, 1.0, 1.25], 0.4),
  ],
  d2c: [
    P('Ananya, 24', 'First job, follows skincare creators on Instagram', 'Trend-led', [0.45, 0.65, 1.05, 1.35], 0.6),
    P('Ritika, 29', 'Marketing manager, buys clean beauty', 'Ingredient-aware', [0.55, 0.8, 1.3, 1.7], 0.7),
    P('Kavya, 22', 'College student, buys minis and samples', 'Budget', [0.35, 0.5, 0.8, 1.0], 0.35),
    P('Shreya, 34', 'New mother, sensitive skin, reads every label', 'Ingredient-aware', [0.6, 0.85, 1.35, 1.75], 0.55),
    P('Nikhil, 27', 'Engineer, just started a routine', 'Men’s grooming', [0.5, 0.7, 1.1, 1.4], 0.4),
    P('Pooja, 31', 'Consultant, trusts Ayurveda brands her mother used', 'Ayurveda loyal', [0.55, 0.8, 1.25, 1.6], 0.65),
    P('Isha, 26', 'Content writer, swaps brands every few months', 'Trend-led', [0.45, 0.7, 1.1, 1.45], 0.5),
    P('Deepa, 36', 'Doctor, sceptical of claims, wants proof', 'Ingredient-aware', [0.6, 0.9, 1.4, 1.85], 0.3),
    P('Aman, 30', 'Founder, buys online only, hates crowded stores', 'Convenience', [0.5, 0.75, 1.2, 1.55], 0.45),
    P('Sana, 23', 'Intern, saves for one good product a month', 'Budget', [0.4, 0.6, 0.9, 1.15], 0.4),
  ],
  saas: [
    P('Dr. Ramesh, 52', 'GP with one clinic, receptionist uses a diary', 'Solo clinic', [0.4, 0.6, 1.0, 1.35], 0.35),
    P('Dr. Priya, 38', 'Dentist, two chairs, missed appointments hurt', 'Dental', [0.5, 0.8, 1.35, 1.8], 0.7),
    P('Dr. Senthil, 45', 'Physiotherapist, 40 patients a day', 'Therapy', [0.5, 0.75, 1.2, 1.6], 0.6),
    P('Dr. Anitha, 34', 'Paediatrician, parents call all day', 'Solo clinic', [0.45, 0.7, 1.15, 1.5], 0.55),
    P('Mr. Joseph, 41', 'Manages a 3-doctor polyclinic', 'Multi-doctor', [0.6, 0.9, 1.5, 2.0], 0.65),
    P('Dr. Farhan, 29', 'Just opened his own clinic, tight cash', 'New clinic', [0.35, 0.5, 0.85, 1.1], 0.45),
    P('Dr. Lakshmi, 58', 'Gynaecologist, happy with paper, wary of apps', 'Solo clinic', [0.4, 0.55, 0.9, 1.2], 0.15),
    P('Dr. Vivek, 40', 'Dermatologist, books via WhatsApp already', 'Specialist', [0.55, 0.85, 1.4, 1.85], 0.5),
    P('Ms. Kavitha, 35', 'Front-desk lead at an eye clinic', 'Multi-doctor', [0.5, 0.8, 1.3, 1.7], 0.6),
    P('Dr. Suresh, 47', 'Ortho surgeon, OPD twice a week', 'Specialist', [0.5, 0.75, 1.25, 1.65], 0.4),
  ],
}

export const QUESTIONS = [
  ['tooCheap', 'At what price would it be so cheap that you would doubt the quality?'],
  ['cheap', 'At what price would it feel like a bargain?'],
  ['expensive', 'At what price would it start to feel expensive, but you would still consider it?'],
  ['tooExpensive', 'At what price would it be too expensive to consider?'],
]

/** Answers in ₹ for one idea: persona multiples × the idea's likely price, rounded like real people answer. */
export function panelFor(venture) {
  const list = LIBRARY[venture.template] || LIBRARY.d2c
  const price = venture.assumptions.find((a) => a.key === 'price').likely
  const step = price >= 1000 ? 100 : price >= 300 ? 50 : 10
  const r = (m) => Math.max(step, Math.round((price * m) / step) * step)
  return list.map((p) => ({ ...p, answers: Object.fromEntries(Object.entries(p.prices).map(([k, m]) => [k, r(m)])) }))
}
