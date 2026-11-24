export type PlatformId = "tiktok" | "youtube" | "facebook";

export type AgentId =
  | "chief"
  | "tiktok"
  | "youtube"
  | "facebook"
  | "behavior_lab";

export interface AgentDesk {
  id: AgentId;
  name: string;
  role: string;
  badgeColor: string;
  status: "working" | "analyzing" | "standby";
  currentActivity: string;
  lastRunAt: string;
  kpiLabel: string;
  kpiValue: string;
  kpiDelta: string;
  latestSummary: string;
  actionItems: string[];
}

export interface VideoPostSummary {
  id: string;
  title: string;
  hookLine: string;
  publishedAt: string;
  status: "published" | "scheduled" | "draft_inbox";
  scheduledFor?: string;
  metrics: Record<
    PlatformId,
    {
      views: number;
      likes: number;
      comments: number;
      shares: number;
      retentionPct: number;
      url?: string;
    }
  >;
}

export interface BehaviorPlaybookRule {
  id: string;
  principleName: string;
  psychologyMechanism: string;
  empiricalFinding: string;
  winRateLift: string;
  confidenceScore: number;
  paperCitation: {
    title: string;
    authors: string;
    year: number;
    journal: string;
    doiOrUrl: string;
  };
  status: "proven_winner" | "testing" | "retired";
}

export interface TrendIdea {
  id: string;
  trendTopic: string;
  source: "Google Trends ID" | "YouTube Trending ID" | "Wikipedia ID";
  velocityLabel: string;
  behaviorAngle: string;
  readyHook: string;
  outlineBeats: string[];
}

export interface DashboardPayload {
  isLiveSupabase: boolean;
  updatedAt: string;
  totals: {
    views7d: number;
    viewsDeltaPct: number;
    avgRetentionPct: number;
    totalShares7d: number;
    queuedVideos: number;
  };
  platformBreakdown: Record<
    PlatformId,
    {
      views: number;
      followersDelta: number;
      avgRetentionPct: number;
      topMetricNote: string;
    }
  >;
  agents: AgentDesk[];
  videos: VideoPostSummary[];
  playbook: BehaviorPlaybookRule[];
  trends: TrendIdea[];
}
