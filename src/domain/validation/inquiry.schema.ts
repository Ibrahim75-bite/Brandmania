import { z } from 'zod';
import { isSafeExternalUrl } from '../rules/ssrf-guard';

export {
  normalizeWebsiteUrl,
  normalizePhoneNumber,
  normalizeEmailAddress,
} from './normalize';

import { normalizeWebsiteUrl, normalizePhoneNumber } from './normalize';

export const websiteValidator = z
  .string()
  .trim()
  .max(500, 'Website URL cannot exceed 500 characters')
  .transform(normalizeWebsiteUrl)
  .refine(
    (val) => {
      if (!val) return true;
      return isSafeExternalUrl(val);
    },
    { message: 'Please provide a valid public brand website (e.g. brand.com or https://brand.com)' }
  );

export const submitInquirySchema = z
  .object({
    clientName: z
      .string()
      .trim()
      .min(2, 'Executive name must be at least 2 characters')
      .max(100, 'Executive name cannot exceed 100 characters'),
    roleTitle: z.string().trim().max(120, 'Role title cannot exceed 120 characters').optional(),
    companyName: z
      .string()
      .trim()
      .min(2, 'Company or brand name must be at least 2 characters')
      .max(100, 'Company name cannot exceed 100 characters'),
    email: z
      .string()
      .trim()
      .max(254, 'Email address cannot exceed 254 characters')
      .toLowerCase()
      .email('Please provide a valid corporate email address'),
    phone: z
      .string()
      .trim()
      .max(40, 'Phone number cannot exceed 40 characters')
      .transform(normalizePhoneNumber)
      .optional(),
    website: websiteValidator.optional(),
    companyTier: z.enum(
      ['EMERGING_ENTERPRISE', 'MID_MARKET', 'GLOBAL_ENTERPRISE', 'HAUTE_LUXURY'],
      { error: () => 'Please select a valid annual commercial revenue tier' }
    ),
    budgetRange: z.enum(
      ['TIER_50K_100K', 'TIER_100K_250K', 'TIER_250K_500K', 'TIER_500K_PLUS'],
      { error: () => 'Please select a valid advisory budget allocation' }
    ),
    services: z
      .array(z.string().trim().min(1).max(64))
      .min(1, 'Please select at least one strategic focus discipline')
      .max(10, 'Cannot select more than 10 disciplines'),
    message: z
      .string()
      .trim()
      .min(10, 'Diagnostic context must be at least 10 characters')
      .max(2000, 'Message cannot exceed 2000 characters'),
    preferredTimes: z.string().max(500).optional(),
    topics: z.string().max(1000).optional(),
    questions: z.string().max(1000).optional(),
    company_fax_number: z.string().max(200).optional(),
    submissionDurationMs: z.number().min(0).max(86400000).optional(),
    consentAccepted: z
      .boolean()
      .default(true)
      .refine((val) => val === true, {
        message: 'You must confirm corporate authorization (18+) and accept the Privacy Policy and Terms of Engagement.',
      }),
  })
  .strip();

export type SubmitInquirySchemaInput = z.infer<typeof submitInquirySchema>;
export const STRIPPED_BROWSER_KEYS = ['price', 'discount', 'priorityScore'] as const;
