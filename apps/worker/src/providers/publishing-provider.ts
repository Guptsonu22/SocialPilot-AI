import { Platform } from '@socialpilot/shared';
import crypto from 'crypto';

export interface PublishPostRequest {
  postId: string;
  platform: Platform;
  headline: string;
  caption: string;
  hashtags: string[];
  cta: string;
  idempotencyKey: string;
  attemptNumber: number;
  simulateFailure?: boolean;
}

export interface PublishPostResponse {
  success: true;
  isMock: boolean;
  providerName: string;
  externalPostId: string;
  publishedAt: string;
  durationMs: number;
  metadata: {
    simulated: boolean;
    platform: Platform;
    idempotencyKey: string;
    notice: string;
  };
}

export interface PublishingProvider {
  readonly name: string;
  readonly isMock: boolean;
  publishPost(request: PublishPostRequest): Promise<PublishPostResponse>;
  getPostStatus(externalPostId: string): Promise<{ status: string; isMock: boolean }>;
  validateCredentials(platform: Platform): Promise<{ valid: boolean; isMock: boolean; detail: string }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MockPublishingProvider implements PublishingProvider {
  readonly name = 'MockPublishingProvider';
  readonly isMock = true;

  private readonly minLatencyMs: number;
  private readonly maxLatencyMs: number;

  constructor(options?: { minLatencyMs?: number; maxLatencyMs?: number }) {
    this.minLatencyMs = options?.minLatencyMs ?? Number(process.env.MOCK_PUBLISH_MIN_LATENCY_MS ?? 150);
    this.maxLatencyMs = options?.maxLatencyMs ?? Number(process.env.MOCK_PUBLISH_MAX_LATENCY_MS ?? 350);
  }

  async publishPost(request: PublishPostRequest): Promise<PublishPostResponse> {
    const start = Date.now();
    const latency =
      this.minLatencyMs +
      Math.floor(Math.random() * Math.max(1, this.maxLatencyMs - this.minLatencyMs));
    await sleep(latency);

    const forceFailEnv = process.env.MOCK_PUBLISH_FORCE_FAIL === 'true';
    const captionRequestsFail = request.caption.includes('[SIMULATE_FAILURE]');
    const transientFailOnce =
      request.caption.includes('[SIMULATE_TRANSIENT_FAIL_ONCE]') && request.attemptNumber === 1;

    if (request.simulateFailure || forceFailEnv || captionRequestsFail || transientFailOnce) {
      const reason = transientFailOnce
        ? 'MockPublishingProvider simulated transient 503 failure on attempt 1'
        : 'MockPublishingProvider deterministic failure simulation triggered';
      throw new Error(reason);
    }

    const prefix = request.platform === 'FACEBOOK' ? 'mock_fb' : 'mock_ig';
    const randomSuffix = crypto.randomBytes(4).toString('hex');
    const externalPostId = `${prefix}_${randomSuffix}`;
    const durationMs = Date.now() - start;

    return {
      success: true,
      isMock: true,
      providerName: this.name,
      externalPostId,
      publishedAt: new Date().toISOString(),
      durationMs,
      metadata: {
        simulated: true,
        platform: request.platform,
        idempotencyKey: request.idempotencyKey,
        notice:
          'Simulated publication via MockPublishingProvider. No external Facebook or Instagram post was published.',
      },
    };
  }

  async getPostStatus(externalPostId: string): Promise<{ status: string; isMock: boolean }> {
    return {
      status: externalPostId.startsWith('mock_') ? 'MOCK_PUBLISHED' : 'UNKNOWN',
      isMock: true,
    };
  }

  async validateCredentials(platform: Platform) {
    return {
      valid: true,
      isMock: true,
      detail: `MockPublishingProvider active for ${platform} (simulation mode; no live Meta credentials required).`,
    };
  }
}
