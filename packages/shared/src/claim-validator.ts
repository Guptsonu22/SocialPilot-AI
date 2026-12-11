export type ClaimWarningSeverity = 'HIGH' | 'MEDIUM';

export type ClaimWarningCategory =
  | 'PROHIBITED_CLAIM'
  | 'UNVERIFIED_PRICE'
  | 'UNVERIFIED_STATISTIC'
  | 'GUARANTEE_CLAIM'
  | 'AWARD_OR_CERTIFICATION'
  | 'TESTIMONIAL_OR_SUPERLATIVE';

export interface ClaimWarning {
  id: string;
  severity: ClaimWarningSeverity;
  category: ClaimWarningCategory;
  matchedText: string;
  reason: string;
  suggestion: string;
}

export interface ClaimValidationProfileContext {
  businessName: string;
  description: string;
  productsAndServices: string;
  prohibitedClaims: string[];
  approvedFacts: string[];
}

export interface ClaimValidationResult {
  warnings: ClaimWarning[];
  requiresReview: boolean;
  disclaimer: string;
}

export const CLAIM_VALIDATION_DISCLAIMER =
  'Automated claim checking flags prohibited terms and common unverified patterns against your Business Profile, but does not guarantee factual accuracy. Explicit human review is required before approval.';

const PRICE_REGEX = /(?:[$₹€£]\s?\d+(?:[.,]\d+)?(?:\+)?|\b\d+(?:[.,]\d+)?\s?(?:USD|INR|EUR|GBP|off|discount)\b|\bfree\s+trial\b)/gi;
const STATISTIC_REGEX = /\b(?:\d+(?:\.\d+)?%|\d+x\b|\d{1,3}(?:,\d{3})+\+?|\d+\+?\s*(?:million|billion|thousand|users|customers|clients|companies|brands|years)\b)/gi;
const GUARANTEE_REGEX = /\b(?:guaranteed|money[- ]back|risk[- ]free|100%\s*(?:effective|accurate|safe|working)|instant\s+results|never\s+fails|always\s+works|lifetime\s+warranty)\b/gi;
const AWARD_CERT_REGEX = /\b(?:award[- ]winning|iso\s*\d+|soc\s*2|hipaa\s*compliant|fda\s*approved|gdpr\s*certified|certified\s+leader|#1\s*(?:rated|platform|choice|tool)|best\s+in\s+class|industry[- ]leading|world'?s\s+best)\b/gi;
const TESTIMONIAL_REGEX = /\b(?:5[- ]star\s*(?:rating|reviews?)|thousands\s+(?:of\s+)?(?:teams|customers|users)\s+trust|customers\s+say|proven\s+by\s+studies|clinical(?:ly)?\s+proven)\b/gi;

function isGroundedInApprovedText(snippet: string, corpus: string): boolean {
  const cleanSnippet = snippet.trim().toLowerCase();
  if (!cleanSnippet) return true;
  if (corpus.includes(cleanSnippet)) return true;

  // Check if numeric core is explicitly mentioned in approved facts
  const numbers = cleanSnippet.match(/\d+(?:[.,]\d+)?/g);
  if (numbers && numbers.length > 0) {
    return numbers.every((num) => corpus.includes(num));
  }
  return false;
}

export function validateContentClaims(
  content: { caption: string; headline: string; cta: string },
  profile: ClaimValidationProfileContext,
): ClaimValidationResult {
  const combinedText = `${content.headline}\n${content.caption}\n${content.cta}`;
  const lowerCombined = combinedText.toLowerCase();

  const groundedCorpus = [
    profile.description,
    profile.productsAndServices,
    ...profile.approvedFacts,
  ]
    .join('\n')
    .toLowerCase();

  const warnings: ClaimWarning[] = [];
  const seenKeys = new Set<string>();

  const addWarning = (warning: Omit<ClaimWarning, 'id'>) => {
    const dedupeKey = `${warning.category}:${warning.matchedText.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    warnings.push({
      id: `cw_${warnings.length + 1}_${warning.category.toLowerCase()}`,
      ...warning,
    });
  };

  // 1. Check Business Profile prohibited claims
  for (const prohibited of profile.prohibitedClaims) {
    const term = prohibited.trim();
    if (!term) continue;
    if (lowerCombined.includes(term.toLowerCase())) {
      addWarning({
        severity: 'HIGH',
        category: 'PROHIBITED_CLAIM',
        matchedText: term,
        reason: `Matches prohibited claim configured on ${profile.businessName}: "${term}".`,
        suggestion: 'Remove or rephrase this claim before submitting for approval.',
      });
    }
  }

  // 2. Check prices/discounts not grounded in profile facts
  for (const match of combinedText.matchAll(PRICE_REGEX)) {
    const token = match[0].trim();
    if (!isGroundedInApprovedText(token, groundedCorpus)) {
      addWarning({
        severity: 'HIGH',
        category: 'UNVERIFIED_PRICE',
        matchedText: token,
        reason: `Pricing or promotional offer "${token}" was not found in approved Business Profile facts.`,
        suggestion: 'Verify exact pricing in Approved Facts or remove unverified pricing.',
      });
    }
  }

  // 3. Check statistics/percentages/quantities
  for (const match of combinedText.matchAll(STATISTIC_REGEX)) {
    const token = match[0].trim();
    if (!isGroundedInApprovedText(token, groundedCorpus)) {
      addWarning({
        severity: 'MEDIUM',
        category: 'UNVERIFIED_STATISTIC',
        matchedText: token,
        reason: `Numeric metric or claim "${token}" is not backed by Approved Facts.`,
        suggestion: 'Add supporting evidence to Approved Facts or replace with qualitative wording.',
      });
    }
  }

  // 4. Check guarantees
  for (const match of combinedText.matchAll(GUARANTEE_REGEX)) {
    const token = match[0].trim();
    if (!isGroundedInApprovedText(token, groundedCorpus)) {
      addWarning({
        severity: 'HIGH',
        category: 'GUARANTEE_CLAIM',
        matchedText: token,
        reason: `Absolute guarantee phrase "${token}" is not explicitly authorized in Approved Facts.`,
        suggestion: 'Replace guarantee language with accurate, verifiable outcomes.',
      });
    }
  }

  // 5. Check awards, compliance badges, and certifications
  for (const match of combinedText.matchAll(AWARD_CERT_REGEX)) {
    const token = match[0].trim();
    if (!isGroundedInApprovedText(token, groundedCorpus)) {
      addWarning({
        severity: 'HIGH',
        category: 'AWARD_OR_CERTIFICATION',
        matchedText: token,
        reason: `Award or compliance claim "${token}" is not present in Approved Facts.`,
        suggestion: 'Only reference verified certifications listed in your Business Profile.',
      });
    }
  }

  // 6. Check testimonials & superlatives
  for (const match of combinedText.matchAll(TESTIMONIAL_REGEX)) {
    const token = match[0].trim();
    if (!isGroundedInApprovedText(token, groundedCorpus)) {
      addWarning({
        severity: 'MEDIUM',
        category: 'TESTIMONIAL_OR_SUPERLATIVE',
        matchedText: token,
        reason: `Social proof or study claim "${token}" could not be verified against Business Profile data.`,
        suggestion: 'Cite only documented feedback or remove unverifiable social proof.',
      });
    }
  }

  return {
    warnings,
    requiresReview: warnings.length > 0,
    disclaimer: CLAIM_VALIDATION_DISCLAIMER,
  };
}
