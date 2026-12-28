import type { QuizQuestion } from '../types';

export const QUESTION_BANK: QuizQuestion[] = [
  // PHYSICS
  {
    id: 'phy-1', subjectId: 'physics', topic: 'Mechanics', difficulty: 'beginner', type: 'mcq',
    prompt: 'According to Newton’s Second Law, force equals:',
    options: ['Mass × Velocity', 'Mass × Acceleration', 'Mass ÷ Acceleration', 'Velocity × Time'],
    correctAnswer: 'Mass × Acceleration',
    explanation: 'Newton’s Second Law states F = m × a, meaning net force produces acceleration proportional to force and inversely proportional to mass.',
  },
  {
    id: 'phy-2', subjectId: 'physics', topic: 'Optics', difficulty: 'intermediate', type: 'mcq',
    prompt: 'Which law relates the angles of incidence and refraction across two optical media?',
    options: ['Ohm’s Law', 'Snell’s Law', 'Boyle’s Law', 'Hooke’s Law'],
    correctAnswer: 'Snell’s Law',
    explanation: 'Snell’s Law gives n₁ sin(θ₁) = n₂ sin(θ₂), describing how light bends when crossing a refractive boundary.',
  },
  {
    id: 'phy-3', subjectId: 'physics', topic: 'Mechanics', difficulty: 'beginner', type: 'true_false',
    prompt: 'Kinetic energy increases linearly with speed when mass is constant.',
    options: ['True', 'False'],
    correctAnswer: 'False',
    explanation: 'Kinetic energy is KE = ½mv², so it increases with the square of speed, not linearly.',
  },
  {
    id: 'phy-4', subjectId: 'physics', topic: 'Electromagnetism', difficulty: 'intermediate', type: 'fill_blank',
    prompt: 'The SI unit of electrical resistance is the ____.',
    correctAnswer: 'ohm',
    explanation: 'Electrical resistance is measured in ohms (Ω), equal to one volt per ampere.',
  },
  {
    id: 'phy-5', subjectId: 'physics', topic: 'Thermodynamics', difficulty: 'advanced', type: 'mcq',
    prompt: 'Which thermodynamic law implies that the entropy of an isolated system never decreases?',
    options: ['Zeroth Law', 'First Law', 'Second Law', 'Third Law'],
    correctAnswer: 'Second Law',
    explanation: 'The Second Law states ΔS ≥ 0 for an isolated system, defining the direction of spontaneous processes.',
  },
  {
    id: 'phy-6', subjectId: 'physics', topic: 'Quantum Basics', difficulty: 'expert', type: 'mcq',
    prompt: 'The de Broglie wavelength of a particle with momentum p is given by:',
    options: ['λ = h · p', 'λ = h / p', 'λ = p / h', 'λ = h² / p'],
    correctAnswer: 'λ = h / p',
    explanation: 'Louis de Broglie proposed λ = h / p, linking wave-like properties to particle momentum using Planck’s constant h.',
  },
  {
    id: 'phy-7', subjectId: 'physics', topic: 'Mechanics', difficulty: 'intermediate', type: 'match',
    prompt: 'Match each physical quantity with its SI unit.',
    matchPairs: [
      { left: 'Force', right: 'Newton (N)' },
      { left: 'Work / Energy', right: 'Joule (J)' },
      { left: 'Power', right: 'Watt (W)' },
    ],
    correctAnswer: 'matched',
    explanation: 'Force is in newtons, energy/work in joules (N·m), and power in watts (J/s).',
  },
  {
    id: 'phy-8', subjectId: 'physics', topic: 'Optics', difficulty: 'beginner', type: 'short_answer',
    prompt: 'Briefly explain why a straw appears bent in a glass of water.',
    correctAnswer: 'Light bends (refracts) as it travels from water into air because its speed changes across the boundary.',
    keywords: ['refract', 'bend', 'speed', 'boundary', 'water', 'air'],
    explanation: 'Refraction shifts the apparent direction of light rays entering your eyes from the submerged part of the straw.',
  },

  // DATA ANALYTICS
  {
    id: 'da-1', subjectId: 'data_analytics', topic: 'Data Preprocessing', difficulty: 'beginner', type: 'mcq',
    prompt: 'What is the primary goal of data preprocessing?',
    options: ['Deleting all numerical columns', 'Cleaning and transforming raw data for reliable analysis', 'Increasing file size', 'Hiding missing values permanently'],
    correctAnswer: 'Cleaning and transforming raw data for reliable analysis',
    explanation: 'Data preprocessing handles missing values, duplicates, outliers, encoding, and scaling so downstream analysis and models are trustworthy.',
  },
  {
    id: 'da-2', subjectId: 'data_analytics', topic: 'Data Preprocessing', difficulty: 'intermediate', type: 'mcq',
    prompt: 'Which scaling method transforms features to have mean 0 and standard deviation 1?',
    options: ['Min-Max Scaling', 'Z-score Standardization', 'One-Hot Encoding', 'Label Encoding'],
    correctAnswer: 'Z-score Standardization',
    explanation: 'Standardization computes z = (x - μ) / σ, centering the feature at 0 with unit variance.',
  },
  {
    id: 'da-3', subjectId: 'data_analytics', topic: 'Exploratory Analysis', difficulty: 'beginner', type: 'true_false',
    prompt: 'The median is usually less sensitive to extreme outliers than the arithmetic mean.',
    options: ['True', 'False'],
    correctAnswer: 'True',
    explanation: 'Because the median depends only on middle rank rather than exact magnitudes, extreme values barely shift it.',
  },
  {
    id: 'da-4', subjectId: 'data_analytics', topic: 'Visualization', difficulty: 'intermediate', type: 'mcq',
    prompt: 'Which chart best visualizes the relationship between two continuous numeric variables?',
    options: ['Pie Chart', 'Scatter Plot', 'Stacked Bar Chart', 'Gauge'],
    correctAnswer: 'Scatter Plot',
    explanation: 'Scatter plots display paired (x, y) observations directly, revealing correlations, clusters, and outliers.',
  },
  {
    id: 'da-5', subjectId: 'data_analytics', topic: 'Hypothesis Testing', difficulty: 'advanced', type: 'fill_blank',
    prompt: 'Rejecting a true null hypothesis is known as a Type ____ error.',
    correctAnswer: 'I',
    explanation: 'A Type I error (false positive) occurs when you reject H₀ even though H₀ is actually true; its rate is bounded by α.',
  },

  // AI & MACHINE LEARNING
  {
    id: 'ai-1', subjectId: 'ai', topic: 'Search & Heuristics', difficulty: 'intermediate', type: 'mcq',
    prompt: 'In A* search, the evaluation function f(n) is defined as:',
    options: ['g(n) - h(n)', 'g(n) + h(n)', 'g(n) × h(n)', 'h(n) / g(n)'],
    correctAnswer: 'g(n) + h(n)',
    explanation: 'A* combines exact path cost so far g(n) with an admissible heuristic estimate h(n) to the goal.',
  },
  {
    id: 'ai-2', subjectId: 'ai', topic: 'Intelligent Agents', difficulty: 'beginner', type: 'true_false',
    prompt: 'An admissible heuristic never overestimates the true minimum cost to reach the goal.',
    options: ['True', 'False'],
    correctAnswer: 'True',
    explanation: 'Admissibility guarantees A* finds an optimal path when expanding nodes in order of f(n).',
  },
  {
    id: 'ml-1', subjectId: 'ml', topic: 'Overfitting & Regularization', difficulty: 'intermediate', type: 'mcq',
    prompt: 'A model with near-zero training error but very high validation error is most likely:',
    options: ['Underfitting', 'Overfitting', 'Properly regularized', 'Missing a learning rate'],
    correctAnswer: 'Overfitting',
    explanation: 'Overfitting happens when a model memorizes training noise instead of learning generalizable patterns.',
  },
  {
    id: 'ml-2', subjectId: 'ml', topic: 'Classification', difficulty: 'advanced', type: 'mcq',
    prompt: 'Which metric combines precision and recall using their harmonic mean?',
    options: ['Accuracy', 'F1 Score', 'R² Score', 'Mean Squared Error'],
    correctAnswer: 'F1 Score',
    explanation: 'F1 = 2 · (Precision · Recall) / (Precision + Recall), especially informative on imbalanced classes.',
  },

  // COMPUTER SCIENCE & DBMS & CYBERSECURITY
  {
    id: 'cs-1', subjectId: 'cs', topic: 'Big-O Complexity', difficulty: 'beginner', type: 'mcq',
    prompt: 'What is the time complexity of binary search on a sorted array of n elements?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctAnswer: 'O(log n)',
    explanation: 'Binary search halves the remaining search interval on every comparison, yielding logarithmic complexity.',
  },
  {
    id: 'cs-2', subjectId: 'cs', topic: 'Sorting & Searching', difficulty: 'intermediate', type: 'fill_blank',
    prompt: 'Merge sort has a guaranteed worst-case time complexity of O(n ____ n).',
    correctAnswer: 'log',
    explanation: 'Merge sort divides the array into halves recursively (log n levels) and merges linearly at each level.',
  },
  {
    id: 'db-1', subjectId: 'dbms', topic: 'ACID Transactions', difficulty: 'intermediate', type: 'mcq',
    prompt: 'In ACID transactions, what does the "A" stand for?',
    options: ['Availability', 'Atomicity', 'Aggregation', 'Authorization'],
    correctAnswer: 'Atomicity',
    explanation: 'Atomicity ensures a transaction executes as an all-or-nothing unit — either every operation commits or all roll back.',
  },
  {
    id: 'cy-1', subjectId: 'cybersecurity', topic: 'CIA Triad', difficulty: 'beginner', type: 'match',
    prompt: 'Match each CIA triad pillar with its purpose.',
    matchPairs: [
      { left: 'Confidentiality', right: 'Prevent unauthorized disclosure' },
      { left: 'Integrity', right: 'Prevent improper alteration' },
      { left: 'Availability', right: 'Ensure reliable authorized access' },
    ],
    correctAnswer: 'matched',
    explanation: 'Together, Confidentiality, Integrity, and Availability anchor foundational security design.',
  },

  // MATHEMATICS: ALGEBRA, CALCULUS, PROBABILITY, STATISTICS
  {
    id: 'alg-1', subjectId: 'algebra', topic: 'Quadratics', difficulty: 'beginner', type: 'mcq',
    prompt: 'Solve for x: 2x + 6 = 18.',
    options: ['4', '6', '8', '12'],
    correctAnswer: '6',
    explanation: 'Subtract 6 to get 2x = 12, then divide both sides by 2 to get x = 6.',
  },
  {
    id: 'alg-2', subjectId: 'algebra', topic: 'Quadratics', difficulty: 'intermediate', type: 'mcq',
    prompt: 'If the discriminant b² - 4ac of a quadratic equation is negative, its roots are:',
    options: ['Two distinct real roots', 'One repeated real root', 'Two complex conjugate roots', 'Zero'],
    correctAnswer: 'Two complex conjugate roots',
    explanation: 'Taking the square root of a negative number produces an imaginary component, yielding a complex conjugate pair.',
  },
  {
    id: 'alg-3', subjectId: 'algebra', topic: 'Linear Equations', difficulty: 'beginner', type: 'fill_blank',
    prompt: 'In slope-intercept form y = mx + b, the letter m represents the ____.',
    correctAnswer: 'slope',
    explanation: 'm is the constant rate of change (rise over run), and b is the y-intercept.',
  },
  {
    id: 'cal-1', subjectId: 'calculus', topic: 'Derivatives', difficulty: 'intermediate', type: 'mcq',
    prompt: 'What is the derivative of f(x) = x³ with respect to x?',
    options: ['x²', '3x²', '3x', '⅓x⁴'],
    correctAnswer: '3x²',
    explanation: 'By the power rule d/dx(xⁿ) = n·xⁿ⁻¹, so d/dx(x³) = 3x².',
  },
  {
    id: 'prob-1', subjectId: 'probability', topic: 'Conditional Probability', difficulty: 'beginner', type: 'mcq',
    prompt: 'When flipping two fair coins, what is the probability of getting two heads?',
    options: ['1/2', '1/3', '1/4', '3/4'],
    correctAnswer: '1/4',
    explanation: 'The four equally likely outcomes are HH, HT, TH, TT; only one is HH (1/4).',
  },
  {
    id: 'stat-1', subjectId: 'statistics', topic: 'Normal Distribution', difficulty: 'advanced', type: 'mcq',
    prompt: 'In a normal distribution, roughly what percentage of values lie within ±1 standard deviation of the mean?',
    options: ['50%', '68%', '95%', '99.7%'],
    correctAnswer: '68%',
    explanation: 'The empirical 68–95–99.7 rule captures approximately 68% within 1σ, 95% within 2σ, and 99.7% within 3σ.',
  },
  {
    id: 'geo-1', subjectId: 'geometry', topic: 'Triangles', difficulty: 'beginner', type: 'mcq',
    prompt: 'A right triangle has legs of 6 cm and 8 cm. What is the length of its hypotenuse?',
    options: ['9 cm', '10 cm', '12 cm', '14 cm'],
    correctAnswer: '10 cm',
    explanation: 'By the Pythagorean theorem: c = √(6² + 8²) = √(36 + 64) = √100 = 10 cm.',
  },

  // CHEMISTRY & BIOLOGY
  {
    id: 'chem-1', subjectId: 'chemistry', topic: 'Acids & Bases', difficulty: 'beginner', type: 'mcq',
    prompt: 'A neutral aqueous solution at 25°C has a pH of:',
    options: ['0', '5', '7', '14'],
    correctAnswer: '7',
    explanation: 'Pure water at 25°C has [H⁺] = [OH⁻] = 10⁻⁷ M, giving pH = 7.',
  },
  {
    id: 'bio-1', subjectId: 'biology', topic: 'Cell Structure', difficulty: 'beginner', type: 'mcq',
    prompt: 'Which organelle is primarily responsible for producing ATP via cellular respiration?',
    options: ['Ribosome', 'Mitochondrion', 'Golgi apparatus', 'Lysosome'],
    correctAnswer: 'Mitochondrion',
    explanation: 'Mitochondria carry out oxidative phosphorylation to generate the bulk of cellular ATP.',
  },
  {
    id: 'bio-2', subjectId: 'biology', topic: 'Photosynthesis', difficulty: 'beginner', type: 'true_false',
    prompt: 'Chloroplasts absorb sunlight to synthesize glucose during photosynthesis.',
    options: ['True', 'False'],
    correctAnswer: 'True',
    explanation: 'Chlorophyll inside chloroplasts captures light energy to drive the conversion of CO₂ and H₂O into sugars.',
  },

  // LANGUAGES & GENERAL
  {
    id: 'tam-1', subjectId: 'tamil', topic: 'எழுத்து இலக்கணம்', difficulty: 'beginner', type: 'mcq',
    prompt: 'தமிழ் மொழியில் மொத்த எழுத்துக்களின் எண்ணிக்கை எவ்வளவு?',
    options: ['216', '246', '247', '250'],
    correctAnswer: '247',
    explanation: 'உயிர் (12) + மெய் (18) + உயிர்மெய் (216) + ஆய்தம் (1) = 247 எழுத்துக்கள்.',
  },
  {
    id: 'eng-1', subjectId: 'grammar', topic: 'Subject-Verb Agreement', difficulty: 'beginner', type: 'mcq',
    prompt: 'Choose the grammatically correct sentence:',
    options: [
      'Neither the notes nor the textbook are missing.',
      'Neither the notes nor the textbook is missing.',
      'Neither the notes nor the textbook were missing.',
      'Neither the notes nor the textbook be missing.',
    ],
    correctAnswer: 'Neither the notes nor the textbook is missing.',
    explanation: 'With "neither...nor", the verb agrees with the nearer subject ("textbook", singular).',
  },
  {
    id: 'apt-1', subjectId: 'aptitude', topic: 'Percentages', difficulty: 'beginner', type: 'mcq',
    prompt: 'A book priced at $40 is discounted by 25%. What is the sale price?',
    options: ['$25', '$30', '$32', '$35'],
    correctAnswer: '$30',
    explanation: '25% of $40 is $10, so $40 - $10 = $30.',
  },
  {
    id: 'econ-1', subjectId: 'economics', topic: 'Supply & Demand', difficulty: 'beginner', type: 'true_false',
    prompt: 'All else equal, an increase in market supply tends to lower equilibrium price.',
    options: ['True', 'False'],
    correctAnswer: 'True',
    explanation: 'Shifting the supply curve rightward along a downward-sloping demand curve lowers equilibrium price and raises quantity.',
  },
  {
    id: 'web-1', subjectId: 'web_dev', topic: 'Progressive Web Apps', difficulty: 'intermediate', type: 'mcq',
    prompt: 'Which browser event enables a web app to display a custom install prompt?',
    options: ['DOMContentLoaded', 'beforeinstallprompt', 'serviceworkerready', 'popstate'],
    correctAnswer: 'beforeinstallprompt',
    explanation: 'Chromium browsers fire beforeinstallprompt when a web app meets PWA installability criteria.',
  },
  {
    id: 'ee-1', subjectId: 'electrical', topic: 'Kirchhoff Laws', difficulty: 'intermediate', type: 'mcq',
    prompt: 'Kirchhoff’s Current Law (KCL) is a direct statement of the conservation of:',
    options: ['Momentum', 'Electric charge', 'Magnetic flux', 'Angular speed'],
    correctAnswer: 'Electric charge',
    explanation: 'At any junction, the sum of currents entering equals the sum leaving because charge cannot accumulate indefinitely.',
  },
];
