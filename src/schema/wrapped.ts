import { z } from "zod";

export const SCHEMA_VERSION = "1.0.0";

const confidence = z.enum(["high", "estimated", "unknown", "qualitative"]);

const statValue = z.object({
  value: z.union([z.string(), z.number()]),
  confidence,
});

const platformId = z.enum([
  "chatgpt",
  "claude",
  "claude-code",
  "codex",
  "gemini",
  "cursor",
  "copilot",
  "universal",
]);

const dataCoverageSchema = z.object({
  overallConfidence: z.enum(["high", "medium", "low"]),
  coveragePercentOfYear: z.number().min(0).max(100).optional(),
  dateRangeCovered: z
    .object({ start: z.string(), end: z.string() })
    .optional(),
  limitations: z.array(z.string()).default([]),
});

const topicSchema = z.object({
  label: z.string().max(80),
  weight: z.number().min(0).max(1).optional(),
  confidence,
});

const projectSchema = z.object({
  name: z.string().max(120),
  summary: z.string().max(400).optional(),
  status: z.enum(["started", "completed", "ongoing"]).optional(),
  commits: z.number().int().min(0).optional(),
  linesAdded: z.number().int().min(0).optional(),
});

const codingProfileSchema = z.object({
  isCodingUser: z.boolean(),
  languages: z
    .array(z.object({ name: z.string().max(40), share: z.number().min(0).max(1) }))
    .max(20)
    .default([]),
  codingVsNonCodingShare: z.number().min(0).max(1).optional(),
});

const roastProfileSchema = z.object({
  available: z.boolean(),
  slop: z
    .object({
      generatedVolumeEstimate: z.string().max(200).optional(),
      totalLinesAdded: z.number().int().min(0).optional(),
      keptOrShippedShare: z.number().min(0).max(1).optional(),
      confidence,
    })
    .optional(),
  spend: z
    .object({
      creditsOrCostEstimate: z.string().max(100).nullable().optional(),
      confidence,
    })
    .optional(),
  projects: z
    .object({
      shipped: z.number().int().min(0).default(0),
      abandoned: z.number().int().min(0).default(0),
      ongoing: z.number().int().min(0).default(0),
      abandonedExamples: z.array(z.string().max(120)).max(10).default([]),
    })
    .optional(),
  roastLines: z.array(z.string().max(280)).max(12).default([]),
});

const archetypeScoreSchema = z.object({
  archetype: z.string().max(60),
  score: z.number().min(0).max(1),
  evidence: z.array(z.string().max(200)).max(8).default([]),
});

const insightsSchema = z.object({
  personalityArchetype: z
    .object({
      label: z.string().max(60),
      description: z.string().max(400),
      confidence,
      tag: z.string().max(40).optional(),
      tagExplanation: z.string().max(200).optional(),
      secondary: archetypeScoreSchema.optional(),
      evidence: z.array(z.string().max(200)).max(8).default([]),
      totalPossibleNames: z.number().int().min(1).optional(),
    })
    .optional(),
  oldestTech: z
    .object({
      repoName: z.string().max(120),
      date: z.string(),
      confidence,
    })
    .optional(),
  // Real, cited external comparisons (language usage stats, reputation
  // surveys, ecosystem-growth figures) -- a list because more than one
  // genuine angle can apply to the same person (e.g. a usage-share stat
  // for their top language AND a reputation-survey stat), each one
  // independently sourced and independently skippable if no honest match
  // was found for that specific angle.
  externalContext: z
    .array(
      z.object({
        subject: z.string().max(60),
        claim: z.string().max(300),
        source: z.string().max(120),
        sourceUrl: z.string().max(300).optional(),
        confidence,
      }),
    )
    .max(4)
    .default([]),
  repoStars: z
    .object({
      repoName: z.string().max(120),
      stars: z.number().int().min(0),
      forks: z.number().int().min(0).optional(),
      totalStarsAcrossOwnedRepos: z.number().int().min(0).optional(),
      ownedRepoCount: z.number().int().min(0).optional(),
      confidence,
    })
    .optional(),
  githubActivity: z
    .object({
      contributionsThisYear: z.number().int().min(0),
      confidence,
    })
    .optional(),
  dependencyTrivia: z
    .object({
      packageName: z.string().max(100),
      ecosystem: z.string().max(40),
      downloads: z.number().int().min(0),
      period: z.string().max(60),
      source: z.string().max(120),
      confidence,
    })
    .optional(),
  dayInHistory: z
    .object({
      date: z.string(),
      event: z.string().max(200),
      source: z.string().max(120),
      yourEvent: z.string().max(200),
      confidence,
    })
    .optional(),
  biggestIdeas: z.array(z.string().max(200)).max(10).default([]),
  skillsLearned: z.array(z.string().max(120)).max(10).default([]),
  unexpectedDiscoveries: z.array(z.string().max(200)).max(10).default([]),
  funnyPatterns: z.array(z.string().max(200)).max(10).default([]),
});

const shareableHighlightSchema = z.object({
  type: z.enum(["stat", "quote", "archetype", "roast"]),
  headline: z.string().max(120),
  subtext: z.string().max(200).optional(),
});

export const wrappedSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: z.object({
    year: z.number().int().min(2020).max(2100),
    generatedAt: z.string(),
    platform: platformId,
    platformDetails: z
      .object({
        accessMethod: z.enum([
          "chat-search",
          "memory",
          "local-log-read",
          "manual-user-input",
        ]),
        notes: z.string().max(500).optional(),
      })
      .optional(),
  }),
  dataCoverage: dataCoverageSchema,
  stats: z
    .object({
      totalConversations: statValue.optional(),
      activeMonths: z
        .array(
          z.object({
            month: z.string(),
            conversationCount: z.number().optional(),
            confidence,
          }),
        )
        .max(12)
        .default([]),
      modelsUsed: z
        .array(
          z.object({
            name: z.string().max(60),
            share: z.number().min(0).max(1).optional(),
            confidence,
          }),
        )
        .max(20)
        .default([]),
      activityPatterns: z
        .object({
          commitHourHistogram: z
            .array(z.object({ hour: z.number().int().min(0).max(23), commits: z.number().int().min(0) }))
            .max(24)
            .default([]),
          midnightCommitShare: z.number().min(0).max(1).optional(),
          weekendCommitShare: z.number().min(0).max(1).optional(),
          longestStreakDays: z.number().int().min(0).optional(),
          totalActiveDays: z.number().int().min(0).optional(),
          busiestDay: z.object({ date: z.string(), commits: z.number().int().min(0) }).optional(),
          busiestMonth: z.string().optional(),
          avgCommitsPerActiveDay: z.number().min(0).optional(),
          confidence,
        })
        .optional(),
      commitAnalysis: z
        .object({
          biggestCommit: z
            .object({ repo: z.string().max(120), changedLines: z.number().int().min(0), message: z.string().max(200).optional() })
            .optional(),
          largestAddition: z.number().int().min(0).optional(),
          largestDeletion: z.number().int().min(0).optional(),
          topMessageWords: z.array(z.object({ word: z.string().max(40), count: z.number().int().min(0) })).max(10).default([]),
          topMessagePrefixes: z.array(z.object({ prefix: z.string().max(30), count: z.number().int().min(0) })).max(10).default([]),
          firstCommitOfYear: z.object({ date: z.string(), repo: z.string().max(120) }).optional(),
          lastCommitOfYear: z.object({ date: z.string(), repo: z.string().max(120) }).optional(),
          mergeCommitCount: z.number().int().min(0).optional(),
          activeRepoCount: z.number().int().min(0).optional(),
          confidence,
        })
        .optional(),
    })
    .optional(),
  topics: z.array(topicSchema).max(30).default([]),
  projects: z.array(projectSchema).max(50).default([]),
  codingProfile: codingProfileSchema.optional(),
  roastProfile: roastProfileSchema.optional(),
  insights: insightsSchema.optional(),
  yearOverYear: z
    .object({ available: z.boolean(), previousYear: z.unknown().optional() })
    .optional(),
  shareableHighlights: z.array(shareableHighlightSchema).max(10).default([]),
});

export type Wrapped = z.infer<typeof wrappedSchema>;

export type WrappedValidationResult =
  | { ok: true; data: Wrapped }
  | { ok: false; errors: string[] };

export function parseWrapped(raw: string): WrappedValidationResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ["That's not valid JSON. Make sure you copied the whole fenced code block the AI gave you, with nothing added before or after it."] };
  }

  if (
    typeof json === "object" &&
    json !== null &&
    "schemaVersion" in json &&
    (json as { schemaVersion?: unknown }).schemaVersion !== SCHEMA_VERSION
  ) {
    return {
      ok: false,
      errors: [
        `This JSON was built for schema version "${String((json as { schemaVersion?: unknown }).schemaVersion)}", but this site expects "${SCHEMA_VERSION}". The AI tool's prompt may be out of date — try copying the prompt again from this site.`,
      ],
    };
  }

  const result = wrappedSchema.safeParse(json);
  if (!result.success) {
    const errors = result.error.issues.map(
      (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
    );
    return { ok: false, errors };
  }
  return { ok: true, data: result.data };
}
