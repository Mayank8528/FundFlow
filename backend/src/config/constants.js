export const APP_NAME = 'FundFlow';

export const TECH_INDUSTRIES = [
  'Artificial Intelligence',
  'Generative AI',
  'Machine Learning',
  'SaaS',
  'Developer Tools',
  'Backend Infrastructure',
  'Cloud Computing',
  'Cybersecurity',
  'FinTech',
  'DeepTech',
  'Data Analytics',
  'Robotics',
  'Enterprise Software',
  'HealthTech',
  'EdTech',
  'Web3',
  'B2B Technology',
  'E-commerce Technology',
];

export const HIGH_RELEVANCE_INDUSTRIES = [
  'Artificial Intelligence',
  'Generative AI',
  'Machine Learning',
  'SaaS',
  'Developer Tools',
  'Backend Infrastructure',
  'Cloud Computing',
  'Enterprise Software',
  'Data Analytics',
  'Cybersecurity',
];

export const INDIA_CITIES = [
  'Bengaluru',
  'Bangalore',
  'Delhi',
  'New Delhi',
  'Noida',
  'Gurugram',
  'Gurgaon',
  'Delhi NCR',
  'Hyderabad',
  'Pune',
  'Mumbai',
  'Chennai',
  'Kolkata',
  'Ahmedabad',
  'Jaipur',
  'Kochi',
  'Indore',
  'India',
];

export const FUNDING_STAGES = [
  'Pre-Seed',
  'Seed',
  'Series A',
  'Series B',
  'Series C',
  'Series D+',
  'Undisclosed',
];

export const DEFAULT_SCORING_WEIGHTS = {
  recency: 25,
  stage: 20,
  techRelevance: 20,
  hiringSignals: 15,
  geography: 10,
  sourceReliability: 10,
};

export const DEFAULT_CANDIDATE_PROFILE = {
  headline: 'Final-year B.Tech Computer Science student',
  focusAreas: ['Backend Development', 'Software Engineering', 'Full Stack Development'],
  skills: ['C++', 'JavaScript', 'Node.js', 'Express.js', 'MongoDB', 'SQL', 'REST APIs', 'Backend Development'],
  experienceSummary:
    'Experience building full-stack and backend-oriented projects, with hackathon experience and team collaboration.',
  targetRoles: [
    'Software Engineer',
    'Backend Developer',
    'Full Stack Developer',
    'Software Development Internship',
  ],
};

export const PRIORITY_BANDS = {
  HIGH: 'High Priority',
  MEDIUM: 'Medium Priority',
  LOW: 'Low Priority',
};

export function getPriorityBand(score) {
  if (score >= 80) return PRIORITY_BANDS.HIGH;
  if (score >= 60) return PRIORITY_BANDS.MEDIUM;
  return PRIORITY_BANDS.LOW;
}

export const FUNDING_KEYWORDS_REGEX =
  /\b(raises?|raised|secures?|secured|closes?|closed|bags?|bagged|nabs?|nabbed|locks?|lands?|funding|funded|seed\s+round|pre-seed|series\s+[a-f]|venture\s+capital|vc\s+funding|emerges?\s+from\s+stealth|capital\s+raise|investment\s+round|led\s+by|fresh\s+funding|new\s+round)\b/i;

export const EXCLUSION_KEYWORDS_REGEX =
  /\b(acquired\s+by|acquisition\s+of|acquires|merges?\s+with|merger|quarterly\s+revenue|annual\s+revenue|arr\s+milestone|profit\s+jumps|ipo\s+listing|lays?\s+off|layoffs|shuts?\s+down|shutting\s+down|bankrupt|grant\s+of|government\s+grant|subsidy|debt\s+financing\s+only)\b/i;

export const RUMOR_KEYWORDS_REGEX =
  /\b(in\s+talks\s+to\s+raise|reportedly\s+seeking|looks?\s+to\s+raise|plans?\s+to\s+raise|eyes?\s+raising|mulls?\s+raising|rumoured|rumored|likely\s+to\s+raise|sources\s+say.*raise)\b/i;

export const CURRENCY_TO_USD_APPROX = {
  USD: 1,
  INR: 0.012,
  EUR: 1.08,
  GBP: 1.27,
  SGD: 0.75,
  CAD: 0.73,
  AUD: 0.65,
};
