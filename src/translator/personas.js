export const PERSONAS = [
  {
    id: 'healthcare',
    label: 'Healthcare',
    sublabel: 'Asthma & Allergy Care',
    icon: '🩺',
    focus: 'patient risk advisory and clinic readiness',
  },
  {
    id: 'workforce',
    label: 'Outdoor Workforce',
    sublabel: 'Field Crews & Logistics',
    icon: '👷',
    focus: 'crew shift safety, PPE and masking, hydration and heat or dust adjustments',
  },
  {
    id: 'smartcity',
    label: 'Smart City Ops',
    sublabel: 'Public Advisories',
    icon: '🏙️',
    focus: 'public advisory triggers and localized hotspot response',
  },
];

export const personaById = (id) => PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
