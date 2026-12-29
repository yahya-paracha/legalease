import { getPool } from "@/lib/db/pool";
import type { RagSourceCitation } from "@/lib/rag/service";

export const LAWYER_CATEGORIES = [
  "Criminal Defense",
  "Family Law",
  "Property & Real Estate",
  "Taxation Law",
  "Customs & Trade",
  "Intellectual Property",
  "Civil Litigation",
  "Constitutional & Service Law",
] as const;

export type LawyerCategory = (typeof LAWYER_CATEGORIES)[number];

export interface RecommendedLawyer {
  id: string;
  fullName: string;
  professionalTitle: string | null;
  primarySpecialization: string;
  specializations: string[];
  city: string | null;
  yearsOfExperience: number | null;
  consultationFee: number;
  rating: number;
  reviewCount: number;
  offersVideo: boolean;
  offersInPerson: boolean;
  offersPhone: boolean;
  matchBadge: "Best Match" | "Top Rated" | "Best Value";
  matchScore: number;
  isExactCategoryMatch: boolean;
}

export interface LawyerRecommendationResult {
  predictedCategory: LawyerCategory;
  reason: string;
  confidence: "high" | "medium";
  rankingCriteria: string;
  lawyers: RecommendedLawyer[];
}

interface CategoryRule {
  category: LawyerCategory;
  reason: string;
  keywords: RegExp[];
  specializationTerms: string[];
  fallbackTerms: string[];
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: "Criminal Defense",
    reason: "Your question involves criminal liability, arrest/detention safeguards, investigation, or bail procedures.",
    keywords: [
      /\b(arrest|detention|bail|fir|police|custod(y|ial)|torture|rape|anti-rape|murder|theft|robbery|criminal|penal|crpc|ppc|fia|prison|jail|remand|harassment|assault|forensic|mutual legal assistance)\b/i,
    ],
    specializationTerms: ["criminal", "bail", "defense", "defence", "fia", "nab"],
    fallbackTerms: ["civil litigation", "civil law"],
  },
  {
    category: "Family Law",
    reason: "Your question relates to family rights, domestic violence protection, marriage/divorce, custody, or inheritance/succession.",
    keywords: [
      /\b(family|marriage|nikah|divorce|talaq|khula|custody|maintenance|nafaqa|domestic violence|dowry|inheritance|succession|letters of administration|guardian|child|spouse|wife|husband|minor)\b/i,
    ],
    specializationTerms: ["family", "khula", "custody", "divorce", "succession", "inheritance"],
    fallbackTerms: ["civil litigation", "civil law"],
  },
  {
    category: "Property & Real Estate",
    reason: "Your question involves real estate regulation, property ownership, tenancy, housing authorities, trusts, or waqf property.",
    keywords: [
      /\b(property|real estate|land|plot|tenancy|tenant|landlord|rent|eviction|housing|nphda|fgeha|waqf|trust act|mutation|registry|transfer of property|encroachment|possession|lease)\b/i,
    ],
    specializationTerms: ["property", "real estate", "tenancy", "rented", "land", "civil litigation"],
    fallbackTerms: ["civil law", "family law"],
  },
  {
    category: "Taxation Law",
    reason: "Your question involves FBR tax compliance, Active Taxpayers List (ATL), income/sales tax, or tax disputes.",
    keywords: [
      /\b(tax|fbr|atl|filer|non-filer|ntn|income tax|sales tax|withholding|taxation|audit|wealth statement|return filing|taxpayer)\b/i,
    ],
    specializationTerms: ["tax", "taxation", "fbr", "revenue"],
    fallbackTerms: ["customs", "corporate", "civil law"],
  },
  {
    category: "Customs & Trade",
    reason: "Your question involves commercial trade disputes, customs/ports, foreign investment, banking, or corporate governance.",
    keywords: [
      /\b(customs|import|export|trade dispute|foreign investment|port|single window|maritime|aviation|airport|logistics|cpec|state-owned|corporate|banking|company|secp|commercial)\b/i,
    ],
    specializationTerms: ["customs", "trade", "corporate", "banking", "import", "commercial"],
    fallbackTerms: ["taxation", "civil litigation"],
  },
  {
    category: "Intellectual Property",
    reason: "Your question involves intellectual property, geographical indications, virtual assets, cybercrime/PECA, or technology law.",
    keywords: [
      /\b(intellectual property|trademark|copyright|patent|geographical indication|virtual assets|crypto|cybercrime|peca|online defamation|tech law|technology zone|nitb|digital|data protection|software)\b/i,
    ],
    specializationTerms: ["intellectual property", "tech law", "peca", "cybercrime", "ip"],
    fallbackTerms: ["customs", "civil litigation"],
  },
  {
    category: "Constitutional & Service Law",
    reason: "Your question involves fundamental constitutional rights, writ petitions, civil service rules (Estacode), or minority/media rights.",
    keywords: [
      /\b(constitution|fundamental right|article \d+|writ|high court|supreme court|estacode|civil servant|government employee|service tribunal|pension|promotion|minorities|journalist|media professional|parliament|senate|president|emergency)\b/i,
    ],
    specializationTerms: ["constitutional", "service", "writ", "civil litigation", "civil law"],
    fallbackTerms: ["criminal defense", "civil law"],
  },
  {
    category: "Civil Litigation",
    reason: "Your question involves civil rights, contracts, recovery suits, injunctions, employment/domestic workers, or statutory protections.",
    keywords: [
      /\b(civil|contract|agreement|breach|damages|recovery|cheque|injunction|stay order|defamation|domestic worker|disability|charit|food safety|consumer|medical|nursing|negligence)\b/i,
    ],
    specializationTerms: ["civil litigation", "civil law", "contract", "litigation"],
    fallbackTerms: ["family law", "criminal defense"],
  },
];

/**
 * Extracts an optional `<!-- LAWYER_CATEGORY: ... | REASON: ... -->` tag emitted by the LLM
 * and strips it from the visible answer text.
 */
export function extractAiCategoryAnnotation(rawAnswer: string): {
  cleanAnswer: string;
  aiCategory: LawyerCategory | null;
  aiReason: string | null;
} {
  const tagRegex = /<!--\s*LAWYER_CATEGORY:\s*([^|]+?)(?:\s*\|\s*REASON:\s*([\s\S]*?))?\s*-->/i;
  const match = rawAnswer.match(tagRegex);
  const cleanAnswer = rawAnswer.replace(tagRegex, "").trim();

  if (!match) {
    return { cleanAnswer, aiCategory: null, aiReason: null };
  }

  const rawCat = match[1].trim().toLowerCase();
  const matchedCategory =
    LAWYER_CATEGORIES.find((c) => c.toLowerCase() === rawCat) ||
    LAWYER_CATEGORIES.find(
      (c) => rawCat.includes(c.toLowerCase().split(" ")[0]) || c.toLowerCase().includes(rawCat)
    ) ||
    null;

  const aiReason = match[2]?.trim() || null;
  return { cleanAnswer, aiCategory: matchedCategory, aiReason };
}

/**
 * Deterministic fallback classifier over the citizen's question and retrieved Pakistani statute titles.
 */
export function predictLawyerCategoryFallback(
  question: string,
  sources: RagSourceCitation[]
): { category: LawyerCategory; reason: string; confidence: "high" | "medium" } {
  const combined = `${question} ${sources.map((s) => `${s.title} ${s.sectionHeading ?? ""}`).join(" ")}`;

  let bestRule: CategoryRule | null = null;
  let bestScore = 0;

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const rx of rule.keywords) {
      const qMatches = question.match(new RegExp(rx.source, "gi"));
      if (qMatches) score += qMatches.length * 3;
      const cMatches = combined.match(new RegExp(rx.source, "gi"));
      if (cMatches) score += cMatches.length;
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (bestRule && bestScore > 0) {
    return {
      category: bestRule.category,
      reason: bestRule.reason,
      confidence: bestScore >= 3 ? "high" : "medium",
    };
  }

  return {
    category: "Civil Litigation",
    reason: "A verified Civil Litigation advocate can evaluate your legal matter and advise on the right court forum.",
    confidence: "medium",
  };
}

interface DbLawyerRow {
  id: string;
  full_name: string | null;
  professional_title: string | null;
  primary_specialization: string | null;
  specializations: string[] | null;
  city: string | null;
  years_of_experience: number | null;
  consultation_fee: string | number | null;
  rating: string | number | null;
  review_count: number | null;
  offers_video: boolean | null;
  offers_in_person: boolean | null;
  offers_phone: boolean | null;
}

/**
 * Recommends top verified LegalEase lawyers for the predicted legal category,
 * ranked by specialization fit, Bayesian-smoothed rating, and consultation fee affordability.
 */
export async function recommendLawyersForRagQuery(params: {
  question: string;
  sources: RagSourceCitation[];
  aiCategory?: LawyerCategory | null;
  aiReason?: string | null;
  limit?: number;
}): Promise<LawyerRecommendationResult> {
  const fallback = predictLawyerCategoryFallback(params.question, params.sources);
  const predictedCategory = params.aiCategory ?? fallback.category;
  const reason = params.aiReason || fallback.reason;
  const confidence: "high" | "medium" = params.aiCategory ? "high" : fallback.confidence;
  const limit = params.limit ?? 3;

  const pool = getPool();
  if (!pool) {
    return {
      predictedCategory,
      reason,
      confidence,
      rankingCriteria: "Ranked by specialization match, verified client ratings, and consultation fee",
      lawyers: [],
    };
  }

  const { rows } = await pool.query<DbLawyerRow>(
    `SELECT
       lp.id,
       p.full_name,
       lp.professional_title,
       lp.primary_specialization,
       lp.specializations,
       lp.city,
       lp.years_of_experience,
       lp.consultation_fee,
       lp.rating,
       lp.review_count,
       lp.offers_video,
       lp.offers_in_person,
       lp.offers_phone
     FROM public.lawyer_profiles lp
     JOIN public.profiles p ON p.id = lp.id
     WHERE lp.verification_status = 'verified'
       AND lp.is_published = true
       AND p.full_name IS NOT NULL
       AND lower(p.full_name) NOT LIKE '%tester%'
     LIMIT 60`
  );

  if (rows.length === 0) {
    return {
      predictedCategory,
      reason,
      confidence,
      rankingCriteria: "Ranked by specialization match, verified client ratings, and consultation fee",
      lawyers: [],
    };
  }

  const rule =
    CATEGORY_RULES.find((r) => r.category === predictedCategory) ?? CATEGORY_RULES[CATEGORY_RULES.length - 1];

  const fees = rows
    .map((r) => Number(r.consultation_fee ?? 0))
    .filter((f) => Number.isFinite(f) && f > 0);
  const minFee = fees.length > 0 ? Math.min(...fees) : 1000;
  const maxFee = fees.length > 0 ? Math.max(...fees) : 10000;
  const feeRange = Math.max(1000, maxFee - minFee);

  const scored = rows.map((row) => {
    const primary = (row.primary_specialization ?? "").trim();
    const specs = Array.isArray(row.specializations) ? row.specializations : [];
    const primaryLower = primary.toLowerCase();
    const allSpecsLower = [primaryLower, ...specs.map((s) => s.toLowerCase())].join(" ");

    const isPrimaryMatch = rule.specializationTerms.some((t) => primaryLower.includes(t));
    const isSecondaryMatch =
      !isPrimaryMatch && rule.specializationTerms.some((t) => allSpecsLower.includes(t));
    const isFallbackMatch =
      !isPrimaryMatch &&
      !isSecondaryMatch &&
      rule.fallbackTerms.some((t) => allSpecsLower.includes(t));

    // Specialization relevance tier (0 to 1)
    const specScore = isPrimaryMatch ? 1.0 : isSecondaryMatch ? 0.85 : isFallbackMatch ? 0.45 : 0.15;

    // Bayesian-smoothed rating score (prevents 1-review 5.0 from beating 187-review 4.95)
    const rawRating = Math.min(5, Math.max(0, Number(row.rating ?? 0)));
    const reviewCount = Math.max(0, Number(row.review_count ?? 0));
    const bayesianRating = (rawRating * reviewCount + 4.1 * 5) / (reviewCount + 5);
    const ratingScore = Math.min(1, bayesianRating / 5);

    // Consultation fee affordability score (lower fee = higher score)
    const fee = Number(row.consultation_fee ?? 0);
    const feeScore =
      fee > 0 ? Math.max(0, Math.min(1, 1 - (fee - minFee) / feeRange)) : 0.5;

    // Composite score: 58% specialization fit + 27% client rating + 15% fee value
    const composite = specScore * 0.58 + ratingScore * 0.27 + feeScore * 0.15;

    return {
      row,
      primary: primary || "General Practice",
      specs,
      fee,
      rawRating,
      reviewCount,
      isExactCategoryMatch: isPrimaryMatch || isSecondaryMatch,
      ratingScore,
      feeScore,
      composite,
    };
  });

  // Sort by composite score descending; tie-break by higher rating then lower consultation fee
  scored.sort((a, b) => {
    if (Math.abs(b.composite - a.composite) > 0.005) return b.composite - a.composite;
    if (b.rawRating !== a.rawRating) return b.rawRating - a.rawRating;
    return a.fee - b.fee;
  });

  const top = scored.slice(0, limit);
  const lowestFeeInTop = top.length > 0 ? Math.min(...top.map((t) => t.fee || Infinity)) : 0;
  const highestRatingInTop = top.length > 0 ? Math.max(...top.map((t) => t.rawRating)) : 0;

  const lawyers: RecommendedLawyer[] = top.map((item, idx) => {
    let matchBadge: "Best Match" | "Top Rated" | "Best Value" = "Best Match";
    if (idx > 0 && item.fee > 0 && item.fee === lowestFeeInTop) {
      matchBadge = "Best Value";
    } else if (idx > 0 && item.rawRating >= highestRatingInTop && item.reviewCount >= 10) {
      matchBadge = "Top Rated";
    }

    return {
      id: item.row.id,
      fullName: item.row.full_name || "Verified Advocate",
      professionalTitle: item.row.professional_title,
      primarySpecialization: item.primary,
      specializations: item.specs,
      city: item.row.city,
      yearsOfExperience: item.row.years_of_experience,
      consultationFee: item.fee,
      rating: Number(item.rawRating.toFixed(2)),
      reviewCount: item.reviewCount,
      offersVideo: Boolean(item.row.offers_video),
      offersInPerson: Boolean(item.row.offers_in_person),
      offersPhone: Boolean(item.row.offers_phone),
      matchBadge,
      matchScore: Math.round(item.composite * 100),
      isExactCategoryMatch: item.isExactCategoryMatch,
    };
  });

  return {
    predictedCategory,
    reason,
    confidence,
    rankingCriteria: "Ranked by specialization match, verified client ratings, and consultation fee",
    lawyers,
  };
}
