import { BusinessProfile } from '@prisma/client';
import {
  AIGenerateInput,
  AIStructuredOutput,
  aiStructuredOutputSchema,
  validateContentClaims,
  ClaimWarning,
} from '@socialpilot/shared';
import { env } from '../../config/env';

export interface AIGenerationResult {
  output: AIStructuredOutput;
  claimWarnings: ClaimWarning[];
  claimDisclaimer: string;
  provider: 'gemini' | 'openai' | 'demo';
  model: string;
  isDemoMode: boolean;
  providerNotice: string;
}

export interface AIProvider {
  readonly providerName: 'gemini' | 'openai' | 'demo';
  readonly modelName: string;
  readonly isDemoMode: boolean;
  generate(
    input: AIGenerateInput,
    profile: BusinessProfile,
    regenerationFeedback?: string,
  ): Promise<AIStructuredOutput>;
}

function buildSystemAndUserPrompt(
  input: AIGenerateInput,
  profile: BusinessProfile,
  regenerationFeedback?: string,
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt = [
    'You are a careful, truthful social media strategist writing brand-safe posts.',
    'STRICT FACTUALITY RULES:',
    '1. Use ONLY the business description, products/services, and approved facts supplied below.',
    '2. NEVER invent prices, discounts, percentages, performance multipliers, customer counts, awards, certifications, medical/legal claims, or testimonials.',
    '3. NEVER include any phrase listed under Prohibited Claims.',
    '4. Output strictly valid JSON matching this schema:',
    '   { "caption": string, "headline": string, "hashtags": string[], "cta": string, "contentRationale": string, "suggestedPostingTime": string, "factualClaimWarnings": string[] }',
    '5. If the requested topic asks for claims not present in Approved Facts, avoid inventing them and note the gap in factualClaimWarnings.',
  ].join('\n');

  const userPrompt = JSON.stringify(
    {
      businessProfile: {
        businessName: profile.businessName,
        industry: profile.industry,
        description: profile.description,
        website: profile.website,
        productsAndServices: profile.productsAndServices,
        targetAudience: profile.targetAudience,
        brandVoice: profile.brandVoice,
        location: profile.location,
        approvedFacts: profile.approvedFacts,
        prohibitedClaims: profile.prohibitedClaims,
        brandGuidelines: profile.brandGuidelines,
      },
      request: {
        platform: input.platform,
        topic: input.topic,
        objective: input.objective,
        targetAudience: input.targetAudience,
        tone: input.tone,
        language: input.language,
        keywords: input.keywords,
        desiredLength: input.desiredLength,
        additionalContext: input.additionalContext || undefined,
        regenerationFeedback: regenerationFeedback || undefined,
      },
    },
    null,
    2,
  );

  return { systemPrompt, userPrompt };
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const jsonText = fencedMatch ? fencedMatch[1] : trimmed;
  return JSON.parse(jsonText);
}

class GeminiAIProvider implements AIProvider {
  readonly providerName = 'gemini' as const;
  readonly modelName = env.GEMINI_MODEL;
  readonly isDemoMode = false;

  async generate(
    input: AIGenerateInput,
    profile: BusinessProfile,
    regenerationFeedback?: string,
  ): Promise<AIStructuredOutput> {
    const { systemPrompt, userPrompt } = buildSystemAndUserPrompt(
      input,
      profile,
      regenerationFeedback,
    );

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.modelName,
    )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.6,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Gemini API request failed (${response.status}): ${errorBody.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Gemini API returned an empty response payload');
    }

    return aiStructuredOutputSchema.parse(extractJsonObject(rawText));
  }
}

class OpenAIProvider implements AIProvider {
  readonly providerName = 'openai' as const;
  readonly modelName = env.OPENAI_MODEL;
  readonly isDemoMode = false;

  async generate(
    input: AIGenerateInput,
    profile: BusinessProfile,
    regenerationFeedback?: string,
  ): Promise<AIStructuredOutput> {
    const { systemPrompt, userPrompt } = buildSystemAndUserPrompt(
      input,
      profile,
      regenerationFeedback,
    );

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`OpenAI API request failed (${response.status}): ${errorBody.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new Error('OpenAI API returned an empty response payload');
    }

    return aiStructuredOutputSchema.parse(extractJsonObject(rawText));
  }
}

class DemoAIProvider implements AIProvider {
  readonly providerName = 'demo' as const;
  readonly modelName = 'demo-grounded-fallback-v1';
  readonly isDemoMode = true;

  async generate(
    input: AIGenerateInput,
    profile: BusinessProfile,
    regenerationFeedback?: string,
  ): Promise<AIStructuredOutput> {
    const primaryFact =
      profile.approvedFacts[0] ||
      `${profile.businessName} serves ${input.targetAudience} in ${profile.industry}.`;
    const secondaryFact =
      profile.approvedFacts[1] ||
      `Core focus: ${profile.productsAndServices.split(',')[0]?.trim() || profile.industry}.`;

    const toneOpeners: Record<string, string> = {
      PROFESSIONAL: `For ${input.targetAudience}, clarity on ${input.topic} matters.`,
      FRIENDLY: `Let us talk about ${input.topic} in plain, helpful terms!`,
      CONVERSATIONAL: `Quick thought for ${input.targetAudience}: ${input.topic} does not have to feel complicated.`,
      EDUCATIONAL: `Understanding ${input.topic}: what ${input.targetAudience} should keep in mind.`,
      PROMOTIONAL: `Discover how ${profile.businessName} approaches ${input.topic}.`,
      HUMOROUS: `Skipping the guesswork on ${input.topic} beats another spreadsheet tab.`,
      INSPIRATIONAL: `Steady progress on ${input.topic} starts with dependable habits.`,
      FORMAL: `An operational overview on ${input.topic} for ${input.targetAudience}.`,
    };

    const objectiveCtas: Record<string, string> = {
      BRAND_AWARENESS: `Follow ${profile.businessName} for grounded updates on ${profile.industry}.`,
      PRODUCT_PROMOTION: `Explore ${profile.productsAndServices.split(',')[0]?.trim() || profile.businessName} on our website.`,
      ENGAGEMENT: `How is your team handling ${input.topic} this quarter? Share below.`,
      LEAD_GENERATION: `Visit ${profile.website || 'our profile'} to connect with the ${profile.businessName} team.`,
      EDUCATIONAL: `Save this note for your next team planning session.`,
      ANNOUNCEMENT: `Read the full update from ${profile.businessName} in our latest post.`,
    };

    const opener = toneOpeners[input.tone] ?? toneOpeners.PROFESSIONAL;
    const cta = objectiveCtas[input.objective] ?? objectiveCtas.BRAND_AWARENESS;
    const contextNote = input.additionalContext
      ? ` Focus point: ${input.additionalContext.trim()}.`
      : '';
    const feedbackNote = regenerationFeedback
      ? ` [Refined per instruction: ${regenerationFeedback.trim()}]`
      : '';

    let captionBody = `${opener} At ${profile.businessName}, ${primaryFact}.`;
    if (input.desiredLength === 'MEDIUM') {
      captionBody += ` ${secondaryFact}.${contextNote}`;
    } else if (input.desiredLength === 'LONG') {
      captionBody += ` ${secondaryFact}. Designed with a ${profile.brandVoice.toLowerCase()} approach for ${input.targetAudience}.${contextNote}`;
    }

    if (input.language && input.language.toLowerCase() !== 'english') {
      captionBody += ` (Demo Mode note: requested language "${input.language}" requires a live AI API key for full translation.)`;
    }

    if (feedbackNote) {
      captionBody += feedbackNote;
    }

    const baseTags = [
      ...input.keywords,
      profile.businessName.replace(/[^a-zA-Z0-9]/g, ''),
      profile.industry.split(/[&\s]+/)[0] || 'Business',
      input.platform === 'INSTAGRAM' ? 'ContentStudio' : 'BrandUpdate',
    ]
      .map((kw) => kw.replace(/[^a-zA-Z0-9]/g, ''))
      .filter((kw) => kw.length >= 2)
      .slice(0, input.platform === 'INSTAGRAM' ? 8 : 4)
      .map((kw) => `#${kw}`);

    const uniqueTags = Array.from(new Set(baseTags));
    if (uniqueTags.length === 0) {
      uniqueTags.push('#SocialPilotAI', '#BrandContent');
    }

    const suggestedPostingTime =
      input.platform === 'INSTAGRAM'
        ? 'Wednesday 11:30 AM local audience time (demo heuristic)'
        : 'Tuesday 10:00 AM local audience time (demo heuristic)';

    return aiStructuredOutputSchema.parse({
      headline: `${profile.businessName}: ${input.topic}`.slice(0, 180),
      caption: captionBody.trim(),
      hashtags: uniqueTags,
      cta,
      contentRationale: `DEMO MODE OUTPUT: Generated deterministically from ${profile.businessName}'s supplied Business Profile (${profile.approvedFacts.length} approved facts) with zero live LLM API calls.${regenerationFeedback ? ' Applied regeneration refinement note.' : ''}`,
      suggestedPostingTime,
      factualClaimWarnings: [
        'Generated in Demo Fallback Mode (no external Gemini/OpenAI API key configured). Review copy before submitting for approval.',
      ],
    });
  }
}

export function getAIProviderStatus(): {
  configuredProvider: 'gemini' | 'openai' | 'demo';
  activeProvider: 'gemini' | 'openai' | 'demo';
  isDemoMode: boolean;
  model: string;
  reason: string;
} {
  if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY.trim().length > 0) {
    return {
      configuredProvider: 'gemini',
      activeProvider: 'gemini',
      isDemoMode: false,
      model: env.GEMINI_MODEL,
      reason: 'Gemini API credentials detected on backend.',
    };
  }
  if (env.AI_PROVIDER === 'openai' && env.OPENAI_API_KEY.trim().length > 0) {
    return {
      configuredProvider: 'openai',
      activeProvider: 'openai',
      isDemoMode: false,
      model: env.OPENAI_MODEL,
      reason: 'OpenAI API credentials detected on backend.',
    };
  }
  // If requested provider has no key, check if the other provider has a key?
  // No: honor explicit AI_PROVIDER selection and cleanly fall back to labelled Demo Mode when its key is absent.
  return {
    configuredProvider: env.AI_PROVIDER,
    activeProvider: 'demo',
    isDemoMode: true,
    model: 'demo-grounded-fallback-v1',
    reason:
      env.AI_PROVIDER === 'demo'
        ? 'AI_PROVIDER is explicitly set to demo mode.'
        : `No API key configured for ${env.AI_PROVIDER.toUpperCase()}; using labelled Demo Fallback Generator.`,
  };
}

export function resolveAIProvider(): AIProvider {
  const status = getAIProviderStatus();
  if (status.activeProvider === 'gemini') {
    return new GeminiAIProvider();
  }
  if (status.activeProvider === 'openai') {
    return new OpenAIProvider();
  }
  return new DemoAIProvider();
}

export async function generateGroundedContent(
  input: AIGenerateInput,
  profile: BusinessProfile,
  regenerationFeedback?: string,
): Promise<AIGenerationResult> {
  const provider = resolveAIProvider();
  const output = await provider.generate(input, profile, regenerationFeedback);

  const claimCheck = validateContentClaims(
    {
      headline: output.headline,
      caption: output.caption,
      cta: output.cta,
    },
    profile,
  );

  return {
    output,
    claimWarnings: claimCheck.warnings,
    claimDisclaimer: claimCheck.disclaimer,
    provider: provider.providerName,
    model: provider.modelName,
    isDemoMode: provider.isDemoMode,
    providerNotice: provider.isDemoMode
      ? 'Demo Mode Active: Generated locally from Business Profile facts because no AI API key is configured.'
      : `Live AI Generation via ${provider.providerName.toUpperCase()} (${provider.modelName}).`,
  };
}
