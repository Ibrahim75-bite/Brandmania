export interface CaseStudyDeliverable {
  label: string;
  description: string;
}

export interface CaseStudyComparisonRow {
  dimension: string;
  standardAgencyApproach: string;
  brandmaniaArchitecture: string;
  commercialImpact: string;
}

export interface CaseStudyDiagnosticLever {
  label: string;
  baselineBottleneck: string;
  targetMechanism: string;
  engagementTrack: string;
}

export interface CaseStudy {
  id: string;
  slug: string;
  catalogNumber: string;
  title: string;
  subtitle: string;
  flagship: string;
  clientSector: string;
  confidentialityStatus: 'ILLUSTRATIVE';
  scenarioDisclosure: string;
  engagementTrack: string;
  qualificationFloor: string;
  executiveSummary: string;
  challenge: string;
  strategicIntervention: string;
  imageSrc: string;
  imageAlt: string;
  imageWidth: number;
  imageHeight: number;
  deliverables: CaseStudyDeliverable[];
  executionTable: CaseStudyComparisonRow[];
  diagnosticLevers: CaseStudyDiagnosticLever[];
  publishedAt: string;
  updatedAt: string;
}

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'cs-01',
    slug: 'brand-mission-and-ethos-architecture',
    catalogNumber: 'ART-01',
    title: 'Brand Mission & Ethos System',
    subtitle: 'Aligning Internal Conviction with Category Prestige',
    flagship: 'Flagship I • Brand Direction',
    clientSector: 'Illustrative Scenario • High-Ticket Advisory & Luxury Goods',
    confidentialityStatus: 'ILLUSTRATIVE',
    scenarioDisclosure:
      'Illustrative non-client architectural model. Demonstrates BRANDMANIA methodology only; active client engagements remain strictly confidential under mutual NDA.',
    engagementTrack: 'Track I • Full Strategic & Performance Engagement',
    qualificationFloor: '$700,000+ Annual Revenue',
    executiveSummary:
      'An illustrative Brand Direction reference model showing how an established enterprise can transform fragmented marketing copy into a cohesive brand manifesto designed to protect pricing power and resist commodity comparison.',
    challenge:
      'In this illustrative scenario, an established business delivers at a high technical tier while its external brand posture reads like a transactional vendor. Disconnected messaging and visual inconsistency weaken perceived authority and push commercial conversations toward price concessions.',
    strategicIntervention:
      'Under Track I (Full Strategic & Performance Engagement) or Track II (Strategic Consultancy) governed by mutual NDA, BRANDMANIA establishes a disciplined visual canon, codifies executive narrative standards, and aligns positioning with high-ticket buyer expectations.',
    imageSrc: '/brand/graphics/artboard-1-our.jpg',
    imageAlt: 'BRANDMANIA Brand Mission and Ethos Master Artboard',
    imageWidth: 1080,
    imageHeight: 1080,
    deliverables: [
      {
        label: 'Brand Canon & Visual System',
        description:
          'Foundational visual standards establishing architectural hairline geometry and immutable typographic hierarchy.',
      },
      {
        label: 'Executive Worldview & Tone Guide',
        description:
          'Lexicon, cadence, and rhetoric standards calibrated for senior decision-makers and affluent buyers.',
      },
      {
        label: 'Commercial Trust Architecture',
        description:
          'Institutional credibility markers, governance framing, and bilateral NDA intake standards.',
      },
    ],
    executionTable: [
      {
        dimension: 'Brand Narrative',
        standardAgencyApproach:
          'Surface-level copywriting, generic buzzwords, and vague emotional appeals',
        brandmaniaArchitecture:
          'Cohesive commercial worldview establishing clear category positioning and executive authority',
        commercialImpact:
          'Elevates perceived stature so pricing is evaluated on value rather than commodity comparison',
      },
      {
        dimension: 'Visual Identity',
        standardAgencyApproach:
          'Trend-chasing templates, generic stock graphics, and inconsistent visual systems',
        brandmaniaArchitecture:
          '0px architectural hairline geometry, disciplined emblem seals, and high-contrast editorial typography',
        commercialImpact:
          'Immediate visual distinction and consistent institutional presentation across all touchpoints',
      },
      {
        dimension: 'Pricing Power',
        standardAgencyApproach:
          'Promotional discounting, reactive concessions, and competitor price-matching',
        brandmaniaArchitecture:
          'Category rarity positioning anchoring commercial structure to strategic business value',
        commercialImpact:
          'Protects gross margin discipline and reduces downward price pressure during procurement',
      },
    ],
    diagnosticLevers: [
      {
        label: 'Perceptual Positioning',
        baselineBottleneck: 'Commodity vendor posture',
        targetMechanism: 'Category authority framing',
        engagementTrack: 'Track I / Track II',
      },
      {
        label: 'Pricing Integrity',
        baselineBottleneck: 'Discount-led negotiation',
        targetMechanism: 'Value-anchored commercial terms',
        engagementTrack: 'Track I',
      },
      {
        label: 'Executive Alignment',
        baselineBottleneck: 'Fragmented messaging',
        targetMechanism: 'Unified Brand Direction canon',
        engagementTrack: 'Track I / Track II',
      },
    ],
    publishedAt: '2026-02-15',
    updatedAt: '2026-12-08',
  },
  {
    id: 'cs-02',
    slug: 'services-and-commercial-branding-blueprint',
    catalogNumber: 'ART-03',
    title: 'Full-Spectrum Brand & Commercial Architecture',
    subtitle: 'Positioning, USP, and Trust Systems',
    flagship: 'Flagship I • Brand Direction',
    clientSector: 'Illustrative Scenario • B2B Advisory & Specialized Services',
    confidentialityStatus: 'ILLUSTRATIVE',
    scenarioDisclosure:
      'Illustrative non-client architectural model. Demonstrates BRANDMANIA methodology only; active client engagements remain strictly confidential under mutual NDA.',
    engagementTrack: 'Track II • Strategic Consultancy',
    qualificationFloor: '$700,000+ Annual Revenue',
    executiveSummary:
      'An illustrative commercial positioning blueprint demonstrating how complex enterprise capabilities can be organized into clear strategic tracks with explicit scope boundaries, transparent governance, and stronger buyer confidence.',
    challenge:
      'In this illustrative scenario, an established firm possesses deep cross-functional capability yet packages its work as unbundled hourly deliverables. Buyers default to comparing rate cards rather than strategic outcomes, slowing executive decisions.',
    strategicIntervention:
      'Through Brand Direction and Margin Recovery diagnostics under mutual NDA, BRANDMANIA restructures fragmented services into clearly scoped strategic tracks—separating full rebuild execution (Track I) from executive diagnostic consultancy (Track II).',
    imageSrc: '/brand/graphics/artboard-2-services-branding.jpg',
    imageAlt: 'Brand Direction and Commercial Architecture Reference Artboard',
    imageWidth: 1400,
    imageHeight: 900,
    deliverables: [
      {
        label: 'Offer & Track Architecture Blueprint',
        description:
          'Structured commercial framing separating Track I full transformation from Track II strategic consultancy.',
      },
      {
        label: 'Diagnostic Methodology Documentation',
        description:
          'Clear visual systems and evaluation frameworks articulating proprietary commercial discipline.',
      },
      {
        label: 'B2B Governance & Proposal Kit',
        description:
          'Executive briefing decks, mutual NDA onboarding protocols, and non-binding qualification workflows.',
      },
    ],
    executionTable: [
      {
        dimension: 'Offering Structure',
        standardAgencyApproach:
          'Unbundled hourly rate cards, vague statements of work, and recurring scope drift',
        brandmaniaArchitecture:
          'Codified flagship disciplines with defined institutional scope and explicit boundaries',
        commercialImpact:
          'Reduces procurement ambiguity and aligns expectations before execution begins',
      },
      {
        dimension: 'Value Articulation',
        standardAgencyApproach:
          'Listing tactical deliverables, hours expended, and software toolsets used',
        brandmaniaArchitecture:
          'Framing commercial durability, margin protection, and strategic risk mitigation',
        commercialImpact:
          'Positions strategic advisory as a disciplined investment rather than a commodity expense',
      },
      {
        dimension: 'Executive Enablement',
        standardAgencyApproach:
          'Generic slide decks filled with feature bullets and unverified marketing claims',
        brandmaniaArchitecture:
          'Structured diagnostic artboards and confidential briefing materials governed by NDA',
        commercialImpact:
          'Supports informed C-suite evaluation without sensationalized promises',
      },
    ],
    diagnosticLevers: [
      {
        label: 'Commercial Packaging',
        baselineBottleneck: 'Hourly rate-card comparison',
        targetMechanism: 'Two-track engagement clarity',
        engagementTrack: 'Track II',
      },
      {
        label: 'Margin Governance',
        baselineBottleneck: 'Scope drift & silent leakage',
        targetMechanism: '6-stage Margin Recovery audit',
        engagementTrack: 'Track I / Track II',
      },
      {
        label: 'Decision Friction',
        baselineBottleneck: 'Ambiguous buyer journey',
        targetMechanism: 'Confidential executive briefing',
        engagementTrack: 'Track II',
      },
    ],
    publishedAt: '2026-02-20',
    updatedAt: '2026-12-08',
  },
  {
    id: 'cs-03',
    slug: 'social-and-conversion-campaign-system',
    catalogNumber: 'ART-04',
    title: 'High-Contrast Campaign & Consumer Scope System',
    subtitle: 'Visual Stop-Power Engineered for Margin Discipline',
    flagship: 'Flagship III • Consumer Scope',
    clientSector: 'Illustrative Scenario • Luxury Retail & High-Ticket Commerce',
    confidentialityStatus: 'ILLUSTRATIVE',
    scenarioDisclosure:
      'Illustrative non-client architectural model. Demonstrates BRANDMANIA methodology only; active client engagements remain strictly confidential under mutual NDA.',
    engagementTrack: 'Track I • Full Strategic & Performance Engagement',
    qualificationFloor: '$700,000+ Annual Revenue',
    executiveSummary:
      'An illustrative Consumer Scope campaign architecture showing how high-ticket brands can arrest attention in saturated channels through disciplined visual contrast, behavioral economics, and full-price conversion framing rather than discount urgency.',
    challenge:
      'In this illustrative scenario, rising acquisition costs squeeze operating margin while promotional campaigns rely on seasonal markdowns and urgent gimmicks that erode brand equity among discerning buyers.',
    strategicIntervention:
      'Applying Consumer Scope behavioral dimensions alongside Margin Recovery checks, BRANDMANIA replaces discount-heavy creatives with editorial visual pacing, clearer value contrast, and friction-reduced purchase pathways prior to scaling paid media.',
    imageSrc: '/brand/graphics/artboard-3-services-social.jpg',
    imageAlt: 'Performance Content and Consumer Scope Architecture Artboard',
    imageWidth: 1400,
    imageHeight: 900,
    deliverables: [
      {
        label: 'High-Contrast Content Grid Canon',
        description:
          'Multi-ratio visual framework designed for immediate editorial clarity across mobile and desktop feeds.',
      },
      {
        label: 'Consumer Scope Messaging Matrix',
        description:
          'Behavioral economics narrative architecture calibrated for high-ticket buyer psychology.',
      },
      {
        label: 'Conversion Journey Pacing Framework',
        description:
          'Structured touchpoint sequence guiding qualified attention toward full-price commitment.',
      },
    ],
    executionTable: [
      {
        dimension: 'Creative Direction',
        standardAgencyApproach:
          'Short-lived social trends, noisy overlays, and algorithmic gimmick imitation',
        brandmaniaArchitecture:
          'Editorial visual contrast, disciplined negative space, and architectural typography',
        commercialImpact:
          'Signals institutional restraint and separates the brand from discount competitors',
      },
      {
        dimension: 'Conversion Mechanics',
        standardAgencyApproach:
          'Countdown timers, exit-intent popups, and recurring coupon promotions',
        brandmaniaArchitecture:
          'Perceived value contrast, risk insulation, and clear decision architecture',
        commercialImpact:
          'Supports full-price buying behavior without training customers to wait for markdowns',
      },
      {
        dimension: 'Media Discipline',
        standardAgencyApproach:
          'Scaling ad spend into leaky funnels with broad, unqualified targeting',
        brandmaniaArchitecture:
          'Auditing commercial leakage first and qualifying buyer intent through messaging precision',
        commercialImpact:
          'Protects capital efficiency before expanding paid distribution volume',
      },
    ],
    diagnosticLevers: [
      {
        label: 'Discount Dependency',
        baselineBottleneck: 'Markdown-driven campaigns',
        targetMechanism: 'Full-price value contrast',
        engagementTrack: 'Track I',
      },
      {
        label: 'Acquisition Efficiency',
        baselineBottleneck: 'Leaky pre-checkout journey',
        targetMechanism: 'Margin Recovery pre-scale audit',
        engagementTrack: 'Track I / Track II',
      },
      {
        label: 'Buyer Confidence',
        baselineBottleneck: 'Unresolved checkout hesitation',
        targetMechanism: '7-dimension Consumer Scope',
        engagementTrack: 'Track I',
      },
    ],
    publishedAt: '2026-03-01',
    updatedAt: '2026-12-08',
  },
  {
    id: 'cs-04',
    slug: 'the-brand-eye-identity-monograph',
    catalogNumber: 'ART-05',
    title: 'The BrandEye Cultural Seal',
    subtitle: 'Geometric Identity & Tactile Print Monograph',
    flagship: 'Flagship I • Brand Direction',
    clientSector: 'Illustrative Scenario • Fine Jewelry & Heritage Houses',
    confidentialityStatus: 'ILLUSTRATIVE',
    scenarioDisclosure:
      'Illustrative non-client architectural model. Demonstrates BRANDMANIA methodology only; active client engagements remain strictly confidential under mutual NDA.',
    engagementTrack: 'Track I • Full Strategic & Performance Engagement',
    qualificationFloor: '$700,000+ Annual Revenue',
    executiveSummary:
      'BRANDMANIA’s own parametric BrandEye identity monograph, illustrating how golden-ratio circular geometry and restrained physical-digital materiality establish recognizable visual permanence across touchpoints.',
    challenge:
      'In this illustrative identity scenario, heritage or luxury enterprises frequently rely on fragmented graphic marks that fail to scale cleanly across digital interfaces, packaging embossment, and executive documentation.',
    strategicIntervention:
      'Constructed the BrandEye vector seal using concentric geometric proportions, hairline calibration, and optical balance—demonstrating the visual rigor applied during Brand Direction mandates.',
    imageSrc: '/brand/graphics/artboard-4-brand-eye.jpg',
    imageAlt: 'The Brand Eye Category Rarity and Perception Emblem Artboard',
    imageWidth: 1200,
    imageHeight: 1200,
    deliverables: [
      {
        label: 'Parametric BrandEye Vector Seal',
        description:
          'Mathematically calibrated emblem engineered for crisp legibility across micro and architectural scales.',
      },
      {
        label: 'Tactile Monograph Specification',
        description:
          'Print production guidelines detailing foil stamping, debossing, and archival paper stocks.',
      },
      {
        label: 'Digital Architectural Iconography Suite',
        description:
          'Cohesive visual tokens and hairline geometry across web and editorial surfaces.',
      },
    ],
    executionTable: [
      {
        dimension: 'Emblem Geometry',
        standardAgencyApproach:
          'Trend-driven decorative icons with inconsistent proportions and stroke weights',
        brandmaniaArchitecture:
          'Calibrated geometric construction with disciplined hairline precision',
        commercialImpact:
          'Consistent reproduction across digital screens, packaging, and executive collateral',
      },
      {
        dimension: 'Tactile Production',
        standardAgencyApproach:
          'Standard commodity printing on generic coated stocks',
        brandmaniaArchitecture:
          'Archival paper stocks, controlled foil debossing, and disciplined color contrast',
        commercialImpact:
          'Reinforces perceived craftsmanship at every physical customer touchpoint',
      },
      {
        dimension: 'Brand Longevity',
        standardAgencyApproach:
          'Frequent visual trend resets that dilute recognition and require constant re-education',
        brandmaniaArchitecture:
          'Restrained architectural identity engineered to endure across product cycles',
        commercialImpact:
          'Compounds long-term brand recognition and protects equity over time',
      },
    ],
    diagnosticLevers: [
      {
        label: 'Visual Recognition',
        baselineBottleneck: 'Generic or fragmented marks',
        targetMechanism: 'Parametric identity canon',
        engagementTrack: 'Track I',
      },
      {
        label: 'Touchpoint Consistency',
        baselineBottleneck: 'Disconnected digital & print',
        targetMechanism: 'Unified Brand Direction system',
        engagementTrack: 'Track I',
      },
      {
        label: 'Perceived Craftsmanship',
        baselineBottleneck: 'Commoditized presentation',
        targetMechanism: 'Consumer Scope status cues',
        engagementTrack: 'Track I / Track II',
      },
    ],
    publishedAt: '2026-03-10',
    updatedAt: '2026-12-08',
  },
];

export function getAllCaseStudies(): CaseStudy[] {
  return CASE_STUDIES;
}

export function getCaseStudyBySlug(slug: string): CaseStudy | undefined {
  return CASE_STUDIES.find((cs) => cs.slug === slug);
}
