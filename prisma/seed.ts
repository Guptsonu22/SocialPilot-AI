import 'dotenv/config';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { PrismaClient, Platform } from '@prisma/client';
import { buildCanonicalPostContentString, validateContentClaims } from '../packages/shared/src';

const prisma = new PrismaClient();

function hashPostContent(input: {
  businessProfileId: string;
  headline: string;
  caption: string;
  hashtags: string[];
  cta: string;
  targetPlatforms: Platform[];
}): string {
  return crypto
    .createHash('sha256')
    .update(buildCanonicalPostContentString(input))
    .digest('hex');
}

async function main() {
  console.log('[Seed] Seeding SocialPilot AI database...');

  const adminPass = await bcrypt.hash('DemoAdmin123!', 10);
  const editorPass = await bcrypt.hash('DemoEditor123!', 10);
  const viewerPass = await bcrypt.hash('DemoViewer123!', 10);
  const isolatedPass = await bcrypt.hash('DemoIsolated123!', 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@socialpilot.demo' },
    update: { name: 'Aarav Sharma', passwordHash: adminPass, timezone: 'Asia/Kolkata' },
    create: {
      id: 'usr_demo_admin',
      email: 'admin@socialpilot.demo',
      name: 'Aarav Sharma',
      passwordHash: adminPass,
      timezone: 'Asia/Kolkata',
    },
  });

  const editorUser = await prisma.user.upsert({
    where: { email: 'editor@socialpilot.demo' },
    update: { name: 'Meera Nair', passwordHash: editorPass, timezone: 'UTC' },
    create: {
      id: 'usr_demo_editor',
      email: 'editor@socialpilot.demo',
      name: 'Meera Nair',
      passwordHash: editorPass,
      timezone: 'UTC',
    },
  });

  const viewerUser = await prisma.user.upsert({
    where: { email: 'viewer@socialpilot.demo' },
    update: { name: 'Rohan Kulkarni', passwordHash: viewerPass, timezone: 'UTC' },
    create: {
      id: 'usr_demo_viewer',
      email: 'viewer@socialpilot.demo',
      name: 'Rohan Kulkarni',
      passwordHash: viewerPass,
      timezone: 'UTC',
    },
  });

  const isolatedUser = await prisma.user.upsert({
    where: { email: 'isolated@socialpilot.demo' },
    update: { name: 'Elena Rostova', passwordHash: isolatedPass, timezone: 'America/New_York' },
    create: {
      id: 'usr_demo_isolated',
      email: 'isolated@socialpilot.demo',
      name: 'Elena Rostova',
      passwordHash: isolatedPass,
      timezone: 'America/New_York',
    },
  });

  const primaryWorkspace = await prisma.workspace.upsert({
    where: { slug: 'rudra-brand-studio' },
    update: { name: 'Rudra Brand Studio', defaultTimezone: 'Asia/Kolkata' },
    create: {
      id: 'ws_rudra_studio',
      name: 'Rudra Brand Studio',
      slug: 'rudra-brand-studio',
      defaultTimezone: 'Asia/Kolkata',
    },
  });

  const secondaryWorkspace = await prisma.workspace.upsert({
    where: { slug: 'apex-wellness-co' },
    update: { name: 'Apex Wellness Co', defaultTimezone: 'UTC' },
    create: {
      id: 'ws_apex_wellness',
      name: 'Apex Wellness Co',
      slug: 'apex-wellness-co',
      defaultTimezone: 'UTC',
    },
  });

  const isolatedWorkspace = await prisma.workspace.upsert({
    where: { slug: 'sandbox-isolated-corp' },
    update: { name: 'Sandbox Isolated Corp', defaultTimezone: 'America/New_York' },
    create: {
      id: 'ws_isolated_corp',
      name: 'Sandbox Isolated Corp',
      slug: 'sandbox-isolated-corp',
      defaultTimezone: 'America/New_York',
    },
  });

  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: primaryWorkspace.id, userId: adminUser.id } },
    update: { role: 'ADMIN' },
    create: { workspaceId: primaryWorkspace.id, userId: adminUser.id, role: 'ADMIN' },
  });
  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: primaryWorkspace.id, userId: editorUser.id } },
    update: { role: 'EDITOR' },
    create: { workspaceId: primaryWorkspace.id, userId: editorUser.id, role: 'EDITOR' },
  });
  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: primaryWorkspace.id, userId: viewerUser.id } },
    update: { role: 'VIEWER' },
    create: { workspaceId: primaryWorkspace.id, userId: viewerUser.id, role: 'VIEWER' },
  });
  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: secondaryWorkspace.id, userId: adminUser.id } },
    update: { role: 'ADMIN' },
    create: { workspaceId: secondaryWorkspace.id, userId: adminUser.id, role: 'ADMIN' },
  });
  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: isolatedWorkspace.id, userId: isolatedUser.id } },
    update: { role: 'ADMIN' },
    create: { workspaceId: isolatedWorkspace.id, userId: isolatedUser.id, role: 'ADMIN' },
  });

  const rudraProfile = await prisma.businessProfile.upsert({
    where: { id: 'bp_rudra_cloud' },
    update: {},
    create: {
      id: 'bp_rudra_cloud',
      workspaceId: primaryWorkspace.id,
      businessName: 'Rudra Cloud Suite',
      industry: 'B2B Workflow Automation',
      description:
        'Rudra Cloud Suite helps operations teams coordinate approvals, automate recurring checklists, and audit operational workflows from one collaborative hub.',
      website: 'https://rudraomniverse.example.com',
      productsAndServices:
        'Approval Workflow Engine, Operations Playbook Templates, Role-Based Audit Logs, Slack and Webhook Alerts',
      targetAudience: 'Operations managers, IT leads, and founders at 20 to 250 person technology companies',
      brandVoice: 'Clear, pragmatic, grounded, and transparent',
      preferredTone: 'PROFESSIONAL',
      location: 'Bengaluru, India',
      prohibitedClaims: ['100% uptime guarantee', 'SOC 2 Type II certified', '300% faster'],
      approvedFacts: [
        'Supports role-based access control for Admin, Editor, and Viewer seats',
        'Maintains immutable audit trails for every workflow transition',
        'Integrates with REST webhooks for external notifications',
      ],
      brandGuidelines:
        'Lead with concrete workflow clarity. Never invent performance multipliers, security certifications, or pricing discounts.',
    },
  });

  const verveProfile = await prisma.businessProfile.upsert({
    where: { id: 'bp_verve_botanicals' },
    update: {},
    create: {
      id: 'bp_verve_botanicals',
      workspaceId: primaryWorkspace.id,
      businessName: 'Verve Botanical Skincare',
      industry: 'Personal Care & Skincare',
      description:
        'Small-batch botanical skincare formulated for humid climates with gentle plant-derived cleansers and barrier-supporting moisturizers.',
      website: 'https://vervebotanicals.example.com',
      productsAndServices:
        'Green Tea Gel Cleanser, Ceramide Daily Moisturizer, Mineral Dew Sunscreen SPF 30',
      targetAudience: 'Urban skincare shoppers aged 22 to 40 looking for lightweight daily routines',
      brandVoice: 'Warm, educational, ingredient-honest, never exaggerated',
      preferredTone: 'FRIENDLY',
      location: 'Mumbai, India',
      prohibitedClaims: ['cures eczema', 'FDA approved medicine', 'overnight wrinkle removal'],
      approvedFacts: [
        'Packaged in recyclable glass and aluminum tubes',
        'Formulated without added synthetic fragrance',
        'Ships across major Indian metros within 3 to 5 business days',
      ],
      brandGuidelines:
        'Educate on daily consistency and ingredient transparency. Avoid medical cure claims.',
    },
  });

  const apexProfile = await prisma.businessProfile.upsert({
    where: { id: 'bp_apex_yoga' },
    update: {},
    create: {
      id: 'bp_apex_yoga',
      workspaceId: secondaryWorkspace.id,
      businessName: 'Apex Studio Yoga',
      industry: 'Health & Fitness Studio',
      description:
        'Neighborhood mobility and breathwork studio offering small-group morning and evening classes for desk professionals.',
      website: 'https://apexstudio.example.com',
      productsAndServices: 'Morning Vinyasa Flow, Desk Mobility Reset, Guided Breathwork Sessions',
      targetAudience: 'Working professionals seeking structured mobility and stress recovery',
      brandVoice: 'Calm, welcoming, practical',
      preferredTone: 'CONVERSATIONAL',
      location: 'Pune, India',
      prohibitedClaims: ['cures chronic back disease', 'guaranteed weight loss'],
      approvedFacts: ['Small group classes capped at 14 mats', 'Beginner-friendly evening sessions'],
      brandGuidelines: 'Encourage consistency and mindful movement without medical promises.',
    },
  });

  await prisma.businessProfile.upsert({
    where: { id: 'bp_isolated_brand' },
    update: {},
    create: {
      id: 'bp_isolated_brand',
      workspaceId: isolatedWorkspace.id,
      businessName: 'Sandbox Isolated Brand',
      industry: 'FinTech Advisory',
      description: 'Private workspace profile used to verify strict workspace isolation.',
      website: 'https://isolated.example.com',
      productsAndServices: 'Treasury Analytics',
      targetAudience: 'Finance controllers',
      brandVoice: 'Formal and concise',
      preferredTone: 'FORMAL',
      location: 'New York, USA',
      prohibitedClaims: ['guaranteed returns'],
      approvedFacts: ['Multi-currency reconciliation templates'],
    },
  });

  // Seed AI Content Generation history
  const seededGen1 = await prisma.aIContentGeneration.upsert({
    where: { id: 'aigen_seed_1' },
    update: {},
    create: {
      id: 'aigen_seed_1',
      workspaceId: primaryWorkspace.id,
      businessProfileId: rudraProfile.id,
      userId: editorUser.id,
      platform: 'FACEBOOK',
      topic: 'Why approval audit logs prevent operational handoff mistakes',
      objective: 'EDUCATIONAL',
      targetAudience: rudraProfile.targetAudience,
      tone: 'PROFESSIONAL',
      language: 'English',
      keywords: ['approval workflow', 'audit log', 'operations'],
      additionalContext: 'Highlight role-based access control from approved facts.',
      desiredLength: 'MEDIUM',
      provider: 'demo',
      model: 'demo-grounded-v1',
      isDemoMode: true,
      headline: 'Keep every campaign approval traceable from draft to publish',
      caption:
        'When teams share spreadsheets and chat threads to sign off on operational updates, context gets lost fast. With Rudra Cloud Suite, every step runs through role-based access control for Admin, Editor, and Viewer seats and records an immutable audit trail for every transition.',
      hashtags: ['#WorkflowAutomation', '#OperationsManagement', '#AuditTrail', '#TeamAlignment'],
      cta: 'Explore how structured approvals fit your weekly team review.',
      contentRationale:
        'Grounds the educational post directly in verified role-based access and immutable audit trail capabilities without unverified performance numbers.',
      suggestedPostingTime: 'Tuesday 10:30 AM IST (simulated heuristic)',
      factualClaimWarnings: [],
    },
  });

  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400_000);
  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600_000);

  // 1. PUBLISHED post 1 (3 days ago)
  const pub1Input = {
    businessProfileId: rudraProfile.id,
    headline: 'Keep every campaign approval traceable from draft to publish',
    caption:
      'Operational clarity starts when every draft has a clear owner and review trail. Rudra Cloud Suite supports role-based access control for Admin, Editor, and Viewer seats while maintaining immutable audit logs for every transition.',
    hashtags: ['#Operations', '#WorkflowClarity', '#ApprovalEngine'],
    cta: 'See how your operations team can standardize weekly approvals.',
    targetPlatforms: ['FACEBOOK', 'INSTAGRAM'] as Platform[],
  };
  const pub1Hash = hashPostContent(pub1Input);
  const pub1Warnings = validateContentClaims(pub1Input, rudraProfile);

  const postPub1 = await prisma.post.upsert({
    where: { id: 'post_seed_published_1' },
    update: {},
    create: {
      id: 'post_seed_published_1',
      workspaceId: primaryWorkspace.id,
      businessProfileId: rudraProfile.id,
      createdById: editorUser.id,
      ...pub1Input,
      status: 'PUBLISHED',
      scheduledAt: daysAgo(3),
      publishedAt: daysAgo(3),
      approvedAt: daysAgo(4),
      approvedById: adminUser.id,
      approvedContentHash: pub1Hash,
      claimWarnings: pub1Warnings.warnings as object[],
      claimsReviewed: true,
      claimsReviewedAt: daysAgo(4),
      claimsReviewedById: adminUser.id,
      aiGenerationId: seededGen1.id,
      createdAt: daysAgo(5),
      updatedAt: daysAgo(3),
    },
  });

  // 2. PUBLISHED post 2 (1 day ago)
  const pub2Input = {
    businessProfileId: verveProfile.id,
    headline: 'A 3-step morning skincare routine built for humid days',
    caption:
      'Heavy layers can feel overwhelming in humid weather. Verve Botanical Skincare keeps mornings simple with our Green Tea Gel Cleanser and Ceramide Daily Moisturizer, formulated without added synthetic fragrance and packaged in recyclable glass and aluminum tubes.',
    hashtags: ['#GentleSkincare', '#BotanicalRoutine', '#FragranceFree', '#DailyMoisture'],
    cta: 'Build your lightweight 3-step morning routine today.',
    targetPlatforms: ['INSTAGRAM'] as Platform[],
  };
  const pub2Hash = hashPostContent(pub2Input);
  const postPub2 = await prisma.post.upsert({
    where: { id: 'post_seed_published_2' },
    update: {},
    create: {
      id: 'post_seed_published_2',
      workspaceId: primaryWorkspace.id,
      businessProfileId: verveProfile.id,
      createdById: editorUser.id,
      ...pub2Input,
      status: 'PUBLISHED',
      scheduledAt: daysAgo(1),
      publishedAt: daysAgo(1),
      approvedAt: daysAgo(2),
      approvedById: adminUser.id,
      approvedContentHash: pub2Hash,
      claimWarnings: [],
      claimsReviewed: true,
      claimsReviewedAt: daysAgo(2),
      claimsReviewedById: adminUser.id,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1),
    },
  });

  // 3. FAILED post (for Publishing Queue Failed tab & Retry test)
  const failInput = {
    businessProfileId: verveProfile.id,
    headline: 'Ingredient honesty: what goes inside Mineral Dew SPF 30',
    caption:
      'Daily sun protection works best when it feels weightless on your skin. Our formulas are developed without added synthetic fragrance and ship across major Indian metros within 3 to 5 business days.',
    hashtags: ['#SunCare', '#SkincareFacts', '#VerveBotanical'],
    cta: 'Read our full ingredient glossary on our site.',
    targetPlatforms: ['FACEBOOK'] as Platform[],
  };
  const failHash = hashPostContent(failInput);
  const postFailed = await prisma.post.upsert({
    where: { id: 'post_seed_failed_1' },
    update: {},
    create: {
      id: 'post_seed_failed_1',
      workspaceId: primaryWorkspace.id,
      businessProfileId: verveProfile.id,
      createdById: editorUser.id,
      ...failInput,
      status: 'FAILED',
      scheduledAt: daysAgo(1),
      approvedAt: daysAgo(1),
      approvedById: adminUser.id,
      approvedContentHash: failHash,
      claimWarnings: [],
      claimsReviewed: true,
      claimsReviewedAt: daysAgo(1),
      claimsReviewedById: adminUser.id,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1),
    },
  });

  // 4. SCHEDULED post (upcoming tomorrow)
  const schedInput = {
    businessProfileId: rudraProfile.id,
    headline: 'Webhook alerts for faster incident coordination',
    caption:
      'Connect your approval engine to existing team channels with REST webhooks. Keep engineering and operations aligned without manually checking spreadsheets.',
    hashtags: ['#Webhooks', '#Operations', '#RudraCloudSuite'],
    cta: 'Review our webhook payload guide with your IT lead.',
    targetPlatforms: ['FACEBOOK', 'INSTAGRAM'] as Platform[],
  };
  const schedHash = hashPostContent(schedInput);
  const schedTime = hoursFromNow(26);
  const postScheduled = await prisma.post.upsert({
    where: { id: 'post_seed_scheduled_1' },
    update: {},
    create: {
      id: 'post_seed_scheduled_1',
      workspaceId: primaryWorkspace.id,
      businessProfileId: rudraProfile.id,
      createdById: editorUser.id,
      ...schedInput,
      status: 'SCHEDULED',
      scheduledAt: schedTime,
      approvedAt: now,
      approvedById: adminUser.id,
      approvedContentHash: schedHash,
      claimWarnings: [],
      claimsReviewed: true,
      claimsReviewedAt: now,
      claimsReviewedById: adminUser.id,
    },
  });

  // 5. APPROVED post (ready for scheduling or Publish Now)
  const approvedInput = {
    businessProfileId: verveProfile.id,
    headline: 'Refillable habits: recyclable glass and aluminum packaging',
    caption:
      'Small packaging choices add up across daily routines. Verve Botanical Skincare packs our daily cleansers and moisturizers in recyclable glass and aluminum tubes.',
    hashtags: ['#SustainablePackaging', '#BotanicalSkincare', '#VerveCare'],
    cta: 'Check out our packaging recycling guide.',
    targetPlatforms: ['INSTAGRAM'] as Platform[],
  };
  const approvedHash = hashPostContent(approvedInput);
  const postApproved = await prisma.post.upsert({
    where: { id: 'post_seed_approved_1' },
    update: {},
    create: {
      id: 'post_seed_approved_1',
      workspaceId: primaryWorkspace.id,
      businessProfileId: verveProfile.id,
      createdById: editorUser.id,
      ...approvedInput,
      status: 'APPROVED',
      approvedAt: now,
      approvedById: adminUser.id,
      approvedContentHash: approvedHash,
      claimWarnings: [],
      claimsReviewed: true,
      claimsReviewedAt: now,
      claimsReviewedById: adminUser.id,
    },
  });

  // 6. PENDING_APPROVAL post WITH claim warnings (demonstrates claim validation layer!)
  const pendingFlaggedInput = {
    businessProfileId: rudraProfile.id,
    headline: 'Work 300% faster with our guaranteed automation playbook',
    caption:
      'Switch to Rudra Cloud Suite for $49/month and get a 100% uptime guarantee across every department. Teams love our award-winning workflow templates.',
    hashtags: ['#Automation', '#Productivity', '#RudraCloudSuite'],
    cta: 'Start your risk-free migration today.',
    targetPlatforms: ['FACEBOOK'] as Platform[],
  };
  const pendingFlaggedValidation = validateContentClaims(pendingFlaggedInput, rudraProfile);
  const postPendingFlagged = await prisma.post.upsert({
    where: { id: 'post_seed_pending_flagged' },
    update: {},
    create: {
      id: 'post_seed_pending_flagged',
      workspaceId: primaryWorkspace.id,
      businessProfileId: rudraProfile.id,
      createdById: editorUser.id,
      ...pendingFlaggedInput,
      status: 'PENDING_APPROVAL',
      claimWarnings: pendingFlaggedValidation.warnings as object[],
      claimsReviewed: false,
    },
  });

  // 7. PENDING_APPROVAL clean post
  const pendingCleanInput = {
    businessProfileId: verveProfile.id,
    headline: 'Why gentle cleansing beats harsh scrubbing every morning',
    caption:
      'Your skin barrier thrives on consistency. Our Green Tea Gel Cleanser removes overnight buildup without added synthetic fragrance.',
    hashtags: ['#SkinBarrier', '#GreenTeaCleanser', '#MorningRoutine'],
    cta: 'Save this routine checklist for your next restock.',
    targetPlatforms: ['INSTAGRAM', 'FACEBOOK'] as Platform[],
  };
  const postPendingClean = await prisma.post.upsert({
    where: { id: 'post_seed_pending_clean' },
    update: {},
    create: {
      id: 'post_seed_pending_clean',
      workspaceId: primaryWorkspace.id,
      businessProfileId: verveProfile.id,
      createdById: editorUser.id,
      ...pendingCleanInput,
      status: 'PENDING_APPROVAL',
      claimWarnings: [],
      claimsReviewed: false,
    },
  });

  // 8. REJECTED post
  const rejectedInput = {
    businessProfileId: verveProfile.id,
    headline: 'Overnight skin reset promise',
    caption:
      'Experience overnight wrinkle removal and instant results from day one with our botanical serum.',
    hashtags: ['#Skincare', '#Botanicals'],
    cta: 'Shop now for instant results.',
    targetPlatforms: ['INSTAGRAM'] as Platform[],
  };
  const rejectedValidation = validateContentClaims(rejectedInput, verveProfile);
  const postRejected = await prisma.post.upsert({
    where: { id: 'post_seed_rejected_1' },
    update: {},
    create: {
      id: 'post_seed_rejected_1',
      workspaceId: primaryWorkspace.id,
      businessProfileId: verveProfile.id,
      createdById: editorUser.id,
      ...rejectedInput,
      status: 'REJECTED',
      rejectionReason:
        'Contains prohibited medical/cosmetic guarantee claims ("overnight wrinkle removal", "instant results"). Please rewrite using approved botanical barrier wording.',
      claimWarnings: rejectedValidation.warnings as object[],
      claimsReviewed: true,
      claimsReviewedAt: daysAgo(1),
      claimsReviewedById: adminUser.id,
    },
  });

  // 9. DRAFT post
  const draftInput = {
    businessProfileId: rudraProfile.id,
    headline: 'Checklist: preparing your Q1 operations review',
    caption:
      'Before your quarterly audit, verify seat permissions across Admin, Editor, and Viewer roles and export your workflow transition logs.',
    hashtags: ['#QuarterlyReview', '#OperationsChecklist'],
    cta: 'Download our team checklist template.',
    targetPlatforms: ['FACEBOOK'] as Platform[],
  };
  await prisma.post.upsert({
    where: { id: 'post_seed_draft_1' },
    update: {},
    create: {
      id: 'post_seed_draft_1',
      workspaceId: primaryWorkspace.id,
      businessProfileId: rudraProfile.id,
      createdById: editorUser.id,
      ...draftInput,
      status: 'DRAFT',
      claimWarnings: [],
      claimsReviewed: false,
    },
  });

  // Secondary workspace post (Apex Wellness)
  await prisma.post.upsert({
    where: { id: 'post_seed_apex_draft' },
    update: {},
    create: {
      id: 'post_seed_apex_draft',
      workspaceId: secondaryWorkspace.id,
      businessProfileId: apexProfile.id,
      createdById: adminUser.id,
      headline: '10-minute desk mobility reset between afternoon meetings',
      caption:
        'Long hours at a laptop tighten shoulders and hips. Join our beginner-friendly evening sessions capped at 14 mats for guided mobility recovery.',
      hashtags: ['#DeskMobility', '#Breathwork', '#ApexStudio'],
      cta: 'Reserve your mat for this Thursday evening.',
      targetPlatforms: ['INSTAGRAM'] as Platform[],
      status: 'DRAFT',
      claimWarnings: [],
      claimsReviewed: false,
    },
  });

  // Isolated workspace post (for workspace isolation verification)
  await prisma.post.upsert({
    where: { id: 'post_seed_isolated_secret' },
    update: {},
    create: {
      id: 'post_seed_isolated_secret',
      workspaceId: isolatedWorkspace.id,
      businessProfileId: 'bp_isolated_brand',
      createdById: isolatedUser.id,
      headline: 'Confidential Isolated Workspace Post',
      caption: 'This post belongs exclusively to Sandbox Isolated Corp.',
      hashtags: ['#Isolated'],
      cta: 'Private workspace only.',
      targetPlatforms: ['FACEBOOK'] as Platform[],
      status: 'DRAFT',
      claimWarnings: [],
      claimsReviewed: false,
    },
  });

  // Publishing Jobs & Attempts for seeded Published/Scheduled/Failed posts
  const jobPub1Fb = await prisma.publishingJob.upsert({
    where: { postId_platform: { postId: postPub1.id, platform: 'FACEBOOK' } },
    update: {},
    create: {
      id: 'pjob_seed_pub1_fb',
      workspaceId: primaryWorkspace.id,
      postId: postPub1.id,
      platform: 'FACEBOOK',
      idempotencyKey: `post:${postPub1.id}:platform:FACEBOOK:hash:${pub1Hash.slice(0, 16)}`,
      status: 'PUBLISHED',
      scheduledAt: daysAgo(3),
      attempts: 1,
      maxAttempts: 3,
      lastAttemptAt: daysAgo(3),
      completedAt: daysAgo(3),
      externalPostId: 'mock_fb_seed_901284',
      isMock: true,
    },
  });

  const jobPub1Ig = await prisma.publishingJob.upsert({
    where: { postId_platform: { postId: postPub1.id, platform: 'INSTAGRAM' } },
    update: {},
    create: {
      id: 'pjob_seed_pub1_ig',
      workspaceId: primaryWorkspace.id,
      postId: postPub1.id,
      platform: 'INSTAGRAM',
      idempotencyKey: `post:${postPub1.id}:platform:INSTAGRAM:hash:${pub1Hash.slice(0, 16)}`,
      status: 'PUBLISHED',
      scheduledAt: daysAgo(3),
      attempts: 1,
      maxAttempts: 3,
      lastAttemptAt: daysAgo(3),
      completedAt: daysAgo(3),
      externalPostId: 'mock_ig_seed_784512',
      isMock: true,
    },
  });

  const jobPub2Ig = await prisma.publishingJob.upsert({
    where: { postId_platform: { postId: postPub2.id, platform: 'INSTAGRAM' } },
    update: {},
    create: {
      id: 'pjob_seed_pub2_ig',
      workspaceId: primaryWorkspace.id,
      postId: postPub2.id,
      platform: 'INSTAGRAM',
      idempotencyKey: `post:${postPub2.id}:platform:INSTAGRAM:hash:${pub2Hash.slice(0, 16)}`,
      status: 'PUBLISHED',
      scheduledAt: daysAgo(1),
      attempts: 1,
      maxAttempts: 3,
      lastAttemptAt: daysAgo(1),
      completedAt: daysAgo(1),
      externalPostId: 'mock_ig_seed_339104',
      isMock: true,
    },
  });

  const jobFailFb = await prisma.publishingJob.upsert({
    where: { postId_platform: { postId: postFailed.id, platform: 'FACEBOOK' } },
    update: {},
    create: {
      id: 'pjob_seed_fail_fb',
      workspaceId: primaryWorkspace.id,
      postId: postFailed.id,
      platform: 'FACEBOOK',
      idempotencyKey: `post:${postFailed.id}:platform:FACEBOOK:hash:${failHash.slice(0, 16)}`,
      status: 'FAILED',
      scheduledAt: daysAgo(1),
      attempts: 3,
      maxAttempts: 3,
      lastAttemptAt: daysAgo(1),
      externalPostId: null,
      isMock: true,
      lastError: 'MockPublishingProvider simulated upstream timeout (503 Service Unavailable) after 3 attempts',
    },
  });

  await prisma.publishingJob.upsert({
    where: { postId_platform: { postId: postScheduled.id, platform: 'FACEBOOK' } },
    update: {},
    create: {
      id: 'pjob_seed_sched_fb',
      workspaceId: primaryWorkspace.id,
      postId: postScheduled.id,
      platform: 'FACEBOOK',
      idempotencyKey: `post:${postScheduled.id}:platform:FACEBOOK:hash:${schedHash.slice(0, 16)}`,
      status: 'SCHEDULED',
      scheduledAt: schedTime,
      attempts: 0,
      maxAttempts: 3,
      isMock: true,
    },
  });

  await prisma.publishingJob.upsert({
    where: { postId_platform: { postId: postScheduled.id, platform: 'INSTAGRAM' } },
    update: {},
    create: {
      id: 'pjob_seed_sched_ig',
      workspaceId: primaryWorkspace.id,
      postId: postScheduled.id,
      platform: 'INSTAGRAM',
      idempotencyKey: `post:${postScheduled.id}:platform:INSTAGRAM:hash:${schedHash.slice(0, 16)}`,
      status: 'SCHEDULED',
      scheduledAt: schedTime,
      attempts: 0,
      maxAttempts: 3,
      isMock: true,
    },
  });

  // Seed attempts if empty
  const existingAttempts = await prisma.publishingAttempt.count();
  if (existingAttempts === 0) {
    await prisma.publishingAttempt.createMany({
      data: [
        {
          publishingJobId: jobPub1Fb.id,
          attemptNumber: 1,
          status: 'SUCCESS',
          provider: 'MockPublishingProvider',
          isMock: true,
          externalPostId: 'mock_fb_seed_901284',
          durationMs: 245,
          providerPayload: { simulated: true, platform: 'FACEBOOK', note: 'Seeded mock publication record' },
          createdAt: daysAgo(3),
        },
        {
          publishingJobId: jobPub1Ig.id,
          attemptNumber: 1,
          status: 'SUCCESS',
          provider: 'MockPublishingProvider',
          isMock: true,
          externalPostId: 'mock_ig_seed_784512',
          durationMs: 289,
          providerPayload: { simulated: true, platform: 'INSTAGRAM', note: 'Seeded mock publication record' },
          createdAt: daysAgo(3),
        },
        {
          publishingJobId: jobPub2Ig.id,
          attemptNumber: 1,
          status: 'SUCCESS',
          provider: 'MockPublishingProvider',
          isMock: true,
          externalPostId: 'mock_ig_seed_339104',
          durationMs: 218,
          providerPayload: { simulated: true, platform: 'INSTAGRAM', note: 'Seeded mock publication record' },
          createdAt: daysAgo(1),
        },
        {
          publishingJobId: jobFailFb.id,
          attemptNumber: 1,
          status: 'FAILED',
          provider: 'MockPublishingProvider',
          isMock: true,
          durationMs: 310,
          errorMessage: 'MockPublishingProvider simulated transient rate limit (429)',
          createdAt: daysAgo(1),
        },
        {
          publishingJobId: jobFailFb.id,
          attemptNumber: 2,
          status: 'FAILED',
          provider: 'MockPublishingProvider',
          isMock: true,
          durationMs: 325,
          errorMessage: 'MockPublishingProvider simulated upstream timeout (503)',
          createdAt: daysAgo(1),
        },
        {
          publishingJobId: jobFailFb.id,
          attemptNumber: 3,
          status: 'FAILED',
          provider: 'MockPublishingProvider',
          isMock: true,
          durationMs: 340,
          errorMessage: 'MockPublishingProvider simulated upstream timeout (503 Service Unavailable) after 3 attempts',
          createdAt: daysAgo(1),
        },
      ],
    });
  }

  // Seed Approval History if empty
  const existingHistory = await prisma.approvalHistory.count();
  if (existingHistory === 0) {
    await prisma.approvalHistory.createMany({
      data: [
        {
          workspaceId: primaryWorkspace.id,
          postId: postPub1.id,
          userId: editorUser.id,
          action: 'SUBMITTED',
          previousStatus: 'DRAFT',
          newStatus: 'PENDING_APPROVAL',
          createdAt: daysAgo(4),
        },
        {
          workspaceId: primaryWorkspace.id,
          postId: postPub1.id,
          userId: adminUser.id,
          action: 'APPROVED',
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'APPROVED',
          reason: 'Verified against Rudra Cloud Suite approved facts.',
          claimsAcknowledged: true,
          createdAt: daysAgo(4),
        },
        {
          workspaceId: primaryWorkspace.id,
          postId: postApproved.id,
          userId: adminUser.id,
          action: 'APPROVED',
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'APPROVED',
          reason: 'Clean sustainability messaging grounded in approved profile facts.',
          claimsAcknowledged: true,
          createdAt: daysAgo(1),
        },
        {
          workspaceId: primaryWorkspace.id,
          postId: postPendingFlagged.id,
          userId: editorUser.id,
          action: 'SUBMITTED',
          previousStatus: 'DRAFT',
          newStatus: 'PENDING_APPROVAL',
          createdAt: now,
        },
        {
          workspaceId: primaryWorkspace.id,
          postId: postPendingClean.id,
          userId: editorUser.id,
          action: 'SUBMITTED',
          previousStatus: 'DRAFT',
          newStatus: 'PENDING_APPROVAL',
          createdAt: now,
        },
        {
          workspaceId: primaryWorkspace.id,
          postId: postRejected.id,
          userId: adminUser.id,
          action: 'REJECTED',
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'REJECTED',
          reason:
            'Contains prohibited medical/cosmetic guarantee claims ("overnight wrinkle removal", "instant results"). Please rewrite using approved botanical barrier wording.',
          claimsAcknowledged: true,
          createdAt: daysAgo(1),
        },
      ],
    });
  }

  // Seed Notifications if empty
  const existingNotifs = await prisma.notification.count();
  if (existingNotifs === 0) {
    await prisma.notification.createMany({
      data: [
        {
          workspaceId: primaryWorkspace.id,
          type: 'APPROVAL_REQUESTED',
          title: '2 posts waiting in Approval Center',
          message:
            'Meera Nair submitted "Work 300% faster..." (contains claim warnings) and "Why gentle cleansing..." for Admin review.',
          linkUrl: '/approvals',
          isRead: false,
        },
        {
          workspaceId: primaryWorkspace.id,
          type: 'JOB_FAILED',
          title: 'Mock publishing job failed on Facebook',
          message:
            'Publishing job for "Ingredient honesty: what goes inside Mineral Dew SPF 30" failed after 3 attempts.',
          linkUrl: '/queue',
          isRead: false,
        },
        {
          workspaceId: primaryWorkspace.id,
          type: 'POST_PUBLISHED',
          title: 'Mock publishing succeeded on Instagram',
          message:
            '"A 3-step morning skincare routine built for humid days" completed via MockPublishingProvider (mock_ig_seed_339104).',
          linkUrl: '/history',
          isRead: true,
          readAt: daysAgo(1),
        },
      ],
    });
  }

  console.log('[Seed] Seed complete! Demo credentials:');
  console.log('  Admin:  admin@socialpilot.demo / DemoAdmin123!');
  console.log('  Editor: editor@socialpilot.demo / DemoEditor123!');
  console.log('  Viewer: viewer@socialpilot.demo / DemoViewer123!');
}

main()
  .catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
