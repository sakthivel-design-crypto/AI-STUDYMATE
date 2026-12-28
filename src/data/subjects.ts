import type { SubjectCategory, SubjectInfo } from '../types';

export const SUBJECT_CATEGORIES: SubjectCategory[] = [
  {
    id: 'science',
    name: 'Science',
    description: 'Explore natural laws, matter, living systems, and the universe.',
    imageUrl: '/src/assets/images/subject_science_lab_1798216543365.jpg',
  },
  {
    id: 'cs_tech',
    name: 'Computer & Technology',
    description: 'Master algorithms, AI, systems, security, and cloud engineering.',
    imageUrl: '/src/assets/images/subject_cs_ai_1798216543809.jpg',
  },
  {
    id: 'mathematics',
    name: 'Mathematics',
    description: 'Build rigor across algebra, calculus, statistics, and reasoning.',
    imageUrl: '/src/assets/images/subject_math_geometry_1798216542211.jpg',
  },
  {
    id: 'languages',
    name: 'Languages',
    description: 'Strengthen comprehension, grammar, vocabulary, and expression.',
  },
  {
    id: 'engineering',
    name: 'Engineering',
    description: 'Applied mechanics, circuits, materials, structures, and computing.',
  },
  {
    id: 'general',
    name: 'General Education',
    description: 'Aptitude, economics, history, communication, and current affairs.',
  },
];

export const SUBJECTS: SubjectInfo[] = [
  // SCIENCE
  {
    id: 'physics', categoryId: 'science', name: 'Physics',
    description: 'Classical mechanics, thermodynamics, electromagnetism, optics, and modern physics.',
    topics: ['Mechanics', 'Optics', 'Thermodynamics', 'Electromagnetism', 'Quantum Basics'],
    studyNotes: 'Physics describes motion, energy, and forces quantitatively. Newton’s three laws govern macroscopic motion, conservation of energy and momentum track closed systems, Snell’s law explains refraction across optical media, and Maxwell’s equations unify electricity and magnetism.',
    sampleFormulas: ['F = m · a', 'E = ½mv² + mgh', 'n₁ sin θ₁ = n₂ sin θ₂', 'V = I · R'],
  },
  {
    id: 'chemistry', categoryId: 'science', name: 'Chemistry',
    description: 'Atomic structure, chemical bonding, stoichiometry, kinetics, and organic reactions.',
    topics: ['Atomic Structure', 'Chemical Bonding', 'Acids & Bases', 'Thermochemistry', 'Organic Chemistry'],
    studyNotes: 'Chemistry studies how atoms bond and rearrange during reactions. Covalent bonds share electron pairs, ionic bonds transfer electrons, pH quantifies hydronium concentration logarithmically, and Le Chatelier’s principle predicts equilibrium shifts.',
    sampleFormulas: ['PV = nRT', 'pH = -log₁₀[H⁺]', 'ΔG = ΔH - TΔS'],
  },
  {
    id: 'biology', categoryId: 'science', name: 'Biology',
    description: 'Cell biology, genetics, evolution, human physiology, and ecology.',
    topics: ['Cell Structure', 'Genetics & DNA', 'Photosynthesis', 'Human Physiology', 'Ecology'],
    studyNotes: 'Cells are the fundamental units of life. DNA encodes hereditary instructions transcribed to mRNA and translated at ribosomes into proteins. Photosynthesis converts light energy into glucose in chloroplasts, while cellular respiration harvests ATP in mitochondria.',
  },
  {
    id: 'env_science', categoryId: 'science', name: 'Environmental Science',
    description: 'Ecosystems, biogeochemical cycles, sustainability, and climate science.',
    topics: ['Ecosystems', 'Climate Systems', 'Renewable Energy', 'Pollution Control'],
    studyNotes: 'Focuses on interactions between physical, chemical, and biological components of Earth’s environment, biodiversity conservation, carbon cycles, and sustainable resource management.',
  },
  {
    id: 'biotechnology', categoryId: 'science', name: 'Biotechnology',
    description: 'Genetic engineering, CRISPR, fermentation, and biomedical diagnostics.',
    topics: ['Recombinant DNA', 'PCR & Sequencing', 'CRISPR', 'Bioprocessing'],
    studyNotes: 'Applies living organisms and molecular tools like PCR, restriction enzymes, and CRISPR-Cas9 to develop therapeutics, resilient crops, and industrial enzymes.',
  },
  {
    id: 'astronomy', categoryId: 'science', name: 'Astronomy',
    description: 'Planetary motion, stellar evolution, galaxies, and cosmology.',
    topics: ['Solar System', 'Stellar Life Cycles', 'Black Holes', 'Cosmology'],
    studyNotes: 'Kepler’s laws describe elliptical planetary orbits. Stars fuse hydrogen into helium on the main sequence and evolve according to initial mass into white dwarfs, neutron stars, or black holes.',
  },

  // COMPUTER & TECHNOLOGY
  {
    id: 'cs', categoryId: 'cs_tech', name: 'Computer Science',
    description: 'Data structures, algorithms, complexity theory, and software architecture.',
    topics: ['Arrays & Graphs', 'Sorting & Searching', 'Big-O Complexity', 'Dynamic Programming'],
    studyNotes: 'Algorithm efficiency is analyzed asymptotically with Big-O notation. Hash tables support O(1) average lookup, binary search runs in O(log n) on sorted arrays, and merge sort guarantees O(n log n) time.',
    sampleFormulas: ['T(n) = 2T(n/2) + O(n) ⇒ O(n log n)'],
  },
  {
    id: 'ai', categoryId: 'cs_tech', name: 'Artificial Intelligence',
    description: 'Search algorithms, knowledge representation, reasoning, and intelligent agents.',
    topics: ['Search & Heuristics', 'Intelligent Agents', 'Reasoning', 'Generative AI'],
    studyNotes: 'AI builds systems capable of perception, reasoning, and planning. Informed search like A* balances path cost g(n) with admissible heuristic h(n) to find optimal paths efficiently.',
    sampleFormulas: ['f(n) = g(n) + h(n)'],
  },
  {
    id: 'ml', categoryId: 'cs_tech', name: 'Machine Learning',
    description: 'Supervised, unsupervised, reinforcement learning, and neural networks.',
    topics: ['Linear Models', 'Classification', 'Overfitting & Regularization', 'Neural Networks'],
    studyNotes: 'Models learn parameters by minimizing a loss function via gradient descent. Bias-variance tradeoff governs generalization; cross-validation and regularization (L1/L2) prevent overfitting.',
  },
  {
    id: 'data_analytics', categoryId: 'cs_tech', name: 'Data Analytics',
    description: 'Data preprocessing, exploratory analysis, KPI design, and visualization.',
    topics: ['Data Preprocessing', 'Exploratory Analysis', 'Visualization', 'Hypothesis Testing'],
    studyNotes: 'Data preprocessing converts raw data into clean, reliable datasets through missing-value imputation, deduplication, outlier handling, categorical encoding, and feature scaling before analysis.',
  },
  {
    id: 'data_science', categoryId: 'cs_tech', name: 'Data Science',
    description: 'End-to-end statistical modeling, feature engineering, and experimentation.',
    topics: ['Feature Engineering', 'A/B Testing', 'Statistical Inference', 'Pipelines'],
    studyNotes: 'Combines domain context, statistical rigor, and scalable computing to extract actionable insights and validate causal impact using randomized experiments.',
  },
  {
    id: 'cybersecurity', categoryId: 'cs_tech', name: 'Cybersecurity',
    description: 'Cryptography, network defense, web security, and threat modeling.',
    topics: ['CIA Triad', 'Encryption', 'OWASP Top 10', 'Authentication'],
    studyNotes: 'Security rests on Confidentiality, Integrity, and Availability. Defense in depth pairs least privilege, parameterized queries, strong password hashing (scrypt/Argon2), TLS encryption, and regular audits.',
  },
  {
    id: 'networks', categoryId: 'cs_tech', name: 'Computer Networks',
    description: 'OSI model, TCP/IP, routing, DNS, HTTP, and socket communication.',
    topics: ['OSI Model', 'TCP vs UDP', 'HTTP & TLS', 'Subnetting'],
    studyNotes: 'Layered networking separates physical transmission from application semantics. TCP ensures reliable ordered byte streams with congestion control; UDP favors low-latency datagrams.',
  },
  {
    id: 'dbms', categoryId: 'cs_tech', name: 'Database Management Systems',
    description: 'Relational modeling, SQL, normalization, indexing, and ACID transactions.',
    topics: ['Normalization', 'SQL Queries', 'Indexing', 'ACID Transactions'],
    studyNotes: 'Relational databases enforce Atomicity, Consistency, Isolation, and Durability (ACID). B-Tree indexes accelerate lookup and range queries; normalization reduces update anomalies.',
  },
  {
    id: 'os', categoryId: 'cs_tech', name: 'Operating Systems',
    description: 'Processes, threads, CPU scheduling, memory paging, and deadlocks.',
    topics: ['Process Scheduling', 'Virtual Memory', 'Deadlocks', 'Concurrency'],
    studyNotes: 'Operating systems arbitrate hardware safely among processes. Deadlock requires mutual exclusion, hold and wait, no preemption, and circular wait.',
  },
  {
    id: 'programming', categoryId: 'cs_tech', name: 'Programming',
    description: 'Type systems, modular design, functional patterns, and debugging.',
    topics: ['Core Syntax', 'Functions & Closures', 'OOP Principles', 'Testing'],
    studyNotes: 'Clean programs decompose complexity into testable pure functions and cohesive modules with explicit types and defensive input validation.',
  },
  {
    id: 'web_dev', categoryId: 'cs_tech', name: 'Web Development',
    description: 'HTML semantics, responsive CSS, React architecture, APIs, and PWAs.',
    topics: ['Semantic HTML', 'Responsive Layout', 'REST APIs', 'Progressive Web Apps'],
    studyNotes: 'Modern web apps combine accessible semantic HTML, responsive mobile-first layouts, service-worker offline caching, and clean client-server API boundaries.',
  },
  {
    id: 'cloud', categoryId: 'cs_tech', name: 'Cloud Computing',
    description: 'Containers, serverless compute, scaling, observability, and distributed systems.',
    topics: ['IaaS/PaaS/SaaS', 'Containers', 'Load Balancing', 'High Availability'],
    studyNotes: 'Elastic cloud architectures decouple stateless compute from managed storage, scaling horizontally behind load balancers with fault tolerance.',
  },

  // MATHEMATICS
  {
    id: 'mathematics', categoryId: 'mathematics', name: 'Mathematics',
    description: 'Foundational arithmetic, number theory, proofs, and mathematical modeling.',
    topics: ['Number Theory', 'Functions', 'Sequences & Series', 'Proof Methods'],
    studyNotes: 'Mathematical reasoning transforms abstract definitions into verified theorems using direct proof, contradiction, and induction.',
  },
  {
    id: 'algebra', categoryId: 'mathematics', name: 'Algebra',
    description: 'Linear equations, quadratics, polynomials, matrices, and vector spaces.',
    topics: ['Linear Equations', 'Quadratics', 'Polynomials', 'Matrices'],
    studyNotes: 'Quadratic equations ax² + bx + c = 0 have roots determined by the discriminant Δ = b² - 4ac: two distinct real roots if Δ > 0, one repeated root if Δ = 0, and complex conjugates if Δ < 0.',
    sampleFormulas: ['x = (-b ± √(b² - 4ac)) / (2a)'],
  },
  {
    id: 'geometry', categoryId: 'mathematics', name: 'Geometry',
    description: 'Euclidean shapes, triangles, circles, trigonometry, and coordinate geometry.',
    topics: ['Triangles', 'Circles', 'Coordinate Geometry', '3D Solids'],
    studyNotes: 'The Pythagorean theorem relates right triangle legs to the hypotenuse, while circle circumference and area scale linearly and quadratically with radius.',
    sampleFormulas: ['a² + b² = c²', 'A = πr²'],
  },
  {
    id: 'statistics', categoryId: 'mathematics', name: 'Statistics',
    description: 'Central tendency, variance, distributions, confidence intervals, and p-values.',
    topics: ['Mean & Median', 'Standard Deviation', 'Normal Distribution', 'Regression'],
    studyNotes: 'Mean is sensitive to outliers whereas median reflects the central rank. Standard deviation measures average spread around the mean.',
  },
  {
    id: 'probability', categoryId: 'mathematics', name: 'Probability',
    description: 'Sample spaces, conditional probability, Bayes theorem, and random variables.',
    topics: ['Conditional Probability', 'Bayes Theorem', 'Binomial Trials', 'Expected Value'],
    studyNotes: 'Bayes’ theorem updates prior beliefs using observed likelihoods, essential in diagnostics and machine learning classifiers.',
    sampleFormulas: ['P(A|B) = P(B|A)P(A) / P(B)'],
  },
  {
    id: 'calculus', categoryId: 'mathematics', name: 'Calculus',
    description: 'Limits, derivatives, optimization, integrals, and differential equations.',
    topics: ['Limits', 'Derivatives', 'Integrals', 'Applications'],
    studyNotes: 'Derivatives measure instantaneous rate of change; definite integrals accumulate quantities and equal net change via the Fundamental Theorem of Calculus.',
    sampleFormulas: ['d/dx(xⁿ) = n·xⁿ⁻¹', '∫ₐᵇ f(x)dx = F(b) - F(a)'],
  },
  {
    id: 'logical_reasoning', categoryId: 'mathematics', name: 'Logical Reasoning',
    description: 'Syllogisms, deductive puzzles, pattern sequences, and analytical thinking.',
    topics: ['Deduction', 'Number Series', 'Seating & Order', 'Boolean Logic'],
    studyNotes: 'Valid arguments guarantee the conclusion whenever all premises are true. Break multi-constraint puzzles into explicit truth tables or ordered diagrams.',
  },

  // LANGUAGES
  {
    id: 'english', categoryId: 'languages', name: 'English',
    description: 'Reading fluency, clear writing structure, rhetoric, and comprehension.',
    topics: ['Essay Structure', 'Active Voice', 'Tone & Register', 'Inference'],
    studyNotes: 'Effective writing favors active verbs, concise sentences, clear topic transitions, and audience-appropriate tone.',
  },
  {
    id: 'tamil', categoryId: 'languages', name: 'Tamil',
    description: 'Classical Tamil literature, modern prose, grammar (Ilakkanam), and vocabulary.',
    topics: ['எழுத்து இலக்கணம்', 'சொல் இலக்கணம்', 'திருக்குறள்', 'வாசிப்புப் புரிதல்'],
    studyNotes: 'தமிழ் மொழியில் உயிர் (12), மெய் (18), உயிர்மெய் (216), ஆய்தம் (1) என மொத்தம் 247 எழுத்துக்கள் உள்ளன. திருக்குறள் அறம், பொருள், இன்பம் என்ற முப்பால்களைக் கொண்டது.',
  },
  {
    id: 'hindi', categoryId: 'languages', name: 'Hindi',
    description: 'Devanagari script, Hindi grammar (Vyakaran), prose, and reading skills.',
    topics: ['Vyakaran', 'Sandhi & Samas', 'Muhavare', 'Comprehension'],
    studyNotes: 'Builds fluency in Hindi sentence construction, gender agreement, postpositions, and reading comprehension.',
  },
  {
    id: 'grammar', categoryId: 'languages', name: 'Grammar',
    description: 'Parts of speech, tenses, subject-verb agreement, clauses, and punctuation.',
    topics: ['Tenses', 'Subject-Verb Agreement', 'Modifiers', 'Punctuation'],
    studyNotes: 'Match verb number to the true subject rather than intervening prepositional phrases, and maintain consistent tense within a narrative.',
  },
  {
    id: 'vocabulary', categoryId: 'languages', name: 'Vocabulary',
    description: 'Word roots, prefixes, synonyms, antonyms, and academic usage.',
    topics: ['Etymology', 'Synonyms & Antonyms', 'Context Clues', 'Idioms'],
    studyNotes: 'Recognizing Greek and Latin roots accelerates decoding unfamiliar scientific and academic terminology.',
  },
  {
    id: 'reading_comp', categoryId: 'languages', name: 'Reading Comprehension',
    description: 'Main idea extraction, inference, tone analysis, and evidence evaluation.',
    topics: ['Main Idea', 'Inference', 'Author Purpose', 'Summary'],
    studyNotes: 'Distinguish explicitly stated facts from logical inferences supported by passage tone and evidence.',
  },

  // ENGINEERING
  {
    id: 'mechanical', categoryId: 'engineering', name: 'Mechanical Engineering',
    description: 'Statics, dynamics, fluid mechanics, heat transfer, and manufacturing.',
    topics: ['Statics', 'Thermodynamics', 'Fluid Mechanics', 'Materials'],
    studyNotes: 'Analyzes stress, strain, energy transfer, and motion across solid and fluid systems to design reliable machines.',
  },
  {
    id: 'civil', categoryId: 'engineering', name: 'Civil Engineering',
    description: 'Structural analysis, geotechnics, concrete design, and transportation.',
    topics: ['Structural Load', 'Concrete & Steel', 'Hydrology', 'Surveying'],
    studyNotes: 'Ensures safe, durable infrastructure by balancing dead, live, wind, and seismic loads with soil bearing capacity.',
  },
  {
    id: 'electrical', categoryId: 'engineering', name: 'Electrical Engineering',
    description: 'Circuit theory, power systems, transformers, motors, and control loops.',
    topics: ['Kirchhoff Laws', 'AC Circuits', 'Power Systems', 'Control Systems'],
    studyNotes: 'Kirchhoff’s Current Law conserves charge at nodes; Kirchhoff’s Voltage Law conserves energy around closed loops.',
  },
  {
    id: 'ece', categoryId: 'engineering', name: 'Electronics & Communication',
    description: 'Semiconductors, analog circuits, digital logic, signals, and modulation.',
    topics: ['Diodes & Transistors', 'Digital Logic', 'Signals & Systems', 'Modulation'],
    studyNotes: 'Covers Boolean gates, operational amplifiers, Nyquist sampling, and reliable analog/digital communication links.',
  },
  {
    id: 'computer_eng', categoryId: 'engineering', name: 'Computer Engineering',
    description: 'Computer architecture, pipelines, caches, embedded systems, and Verilog.',
    topics: ['CPU Architecture', 'Cache Hierarchy', 'Embedded I/O', 'Memory'],
    studyNotes: 'Bridges hardware and software via instruction set architectures, pipelining, branch prediction, and low-latency cache design.',
  },

  // GENERAL EDUCATION
  {
    id: 'gk', categoryId: 'general', name: 'General Knowledge',
    description: 'World geography, science milestones, institutions, and civic literacy.',
    topics: ['World Facts', 'Science Milestones', 'Global Institutions', 'Culture'],
    studyNotes: 'Broad multidisciplinary awareness connecting geography, historical turning points, and major scientific discoveries.',
  },
  {
    id: 'aptitude', categoryId: 'general', name: 'Aptitude',
    description: 'Quantitative shortcuts, percentages, ratios, speed-distance, and work problems.',
    topics: ['Percentages', 'Ratios & Proportions', 'Time & Work', 'Profit & Loss'],
    studyNotes: 'Master ratio conversions, fraction-to-percent equivalents, and relative speed formulas for competitive exams.',
    sampleFormulas: ['Distance = Speed × Time', 'Profit % = (Profit / Cost) × 100'],
  },
  {
    id: 'reasoning', categoryId: 'general', name: 'Reasoning',
    description: 'Analytical analogies, coding-decoding, blood relations, and direction tests.',
    topics: ['Analogies', 'Coding-Decoding', 'Direction Sense', 'Data Sufficiency'],
    studyNotes: 'Translate verbal statements into crisp visual diagrams or algebraic constraints before selecting an option.',
  },
  {
    id: 'communication', categoryId: 'general', name: 'Communication Skills',
    description: 'Active listening, presentation craft, professional writing, and teamwork.',
    topics: ['Active Listening', 'Presentations', 'Professional Email', 'Feedback'],
    studyNotes: 'Lead with the main point, structure supporting evidence logically, and adapt depth to your listener’s goals.',
  },
  {
    id: 'economics', categoryId: 'general', name: 'Economics',
    description: 'Supply and demand, inflation, GDP, fiscal policy, and market structures.',
    topics: ['Supply & Demand', 'Inflation & GDP', 'Monetary Policy', 'Elasticity'],
    studyNotes: 'Markets reach equilibrium where quantity demanded equals quantity supplied; central banks steer inflation through policy rates.',
  },
  {
    id: 'history', categoryId: 'general', name: 'History',
    description: 'Ancient civilizations, world revolutions, modern history, and primary sources.',
    topics: ['Ancient Civilizations', 'Industrial Era', 'World Events', 'Constitutions'],
    studyNotes: 'Evaluate cause, consequence, and continuity across political, economic, and social transformations.',
  },
  {
    id: 'geography', categoryId: 'general', name: 'Geography',
    description: 'Landforms, climates, rivers, population patterns, and geopolitics.',
    topics: ['Physical Landforms', 'Climate Zones', 'Rivers & Oceans', 'Human Geography'],
    studyNotes: 'Latitude, elevation, ocean currents, and prevailing winds jointly shape regional biomes and weather.',
  },
  {
    id: 'business', categoryId: 'general', name: 'Business Studies',
    description: 'Strategy, accounting basics, marketing, operations, and entrepreneurship.',
    topics: ['Strategy', 'Financial Basics', 'Marketing', 'Operations'],
    studyNotes: 'Sustainable businesses balance customer value creation, unit economics, cash flow discipline, and operational execution.',
  },
  {
    id: 'current_affairs', categoryId: 'general', name: 'Current Affairs',
    description: 'Global technology shifts, energy transition, science news, and diplomacy.',
    topics: ['Clean Energy', 'Space Missions', 'Digital Policy', 'Global Economy'],
    studyNotes: 'Connect contemporary developments back to foundational economics, science, and civic frameworks.',
  },
];

export function getSubjectById(id: string): SubjectInfo | undefined {
  return SUBJECTS.find((s) => s.id === id);
}
