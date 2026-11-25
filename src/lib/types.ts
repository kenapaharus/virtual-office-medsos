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

export interface PlatformAlgorithmPack {
  tiktok: {
    caption: string;
    hashtags: string[];
    searchKeywords: string[];
    algorithmFitNote: string;
  };
  youtube: {
    title: string;
    description: string;
    hashtags: string[];
    algorithmFitNote: string;
  };
  facebook: {
    caption: string;
    hashtags: string[];
    shareTriggerQuestion: string;
    algorithmFitNote: string;
  };
}

export interface ScriptSceneBeat {
  timeRange: string;
  voiceoverLine: string;
  visualDirection: string;
  retentionTrigger: string;
}

export interface ThemeScriptPackage {
  id: string;
  themeTitle: string;
  hookLine: string;
  status: "suggested_theme" | "script_ready" | "queued_to_upload";
  sourceLabel: string;
  audienceDemandSummary: string;
  threePlatformSignals: {
    tiktok: string;
    youtube: string;
    facebook: string;
  };
  psychologicalAngle: string;
  scriptScenes: ScriptSceneBeat[];
  fullVoiceoverText: string;
  uploadPack: PlatformAlgorithmPack;
  createdAt: string;
}

export type CommentIntentType =
  | "question"
  | "praise"
  | "debate"
  | "topic_request";

export type CommentReplyStatus =
  | "pending_review"
  | "auto_replied"
  | "replied"
  | "copied";

export interface SocialCommentItem {
  id: string;
  videoId: string;
  videoTitle: string;
  platform: PlatformId;
  externalCommentId?: string;
  authorName: string;
  commentText: string;
  intentType: CommentIntentType;
  draftReply: string;
  finalReply?: string;
  antiSlopScore: number;
  antiSlopNotes: string;
  replyStatus: CommentReplyStatus;
  isAudienceRequest: boolean;
  createdAt: string;
  repliedAt?: string;
}

export interface ChiefBriefingItem {
  id: string;
  slot: "morning" | "afternoon";
  reportDate: string;
  timeWibLabel: string;
  headline: string;
  summaryText: string;
  teamWorkRecap: {
    behaviorLab: string;
    uploadAgent: string;
    tiktokAgent: string;
    youtubeAgent: string;
    facebookAgent: string;
  };
  uploadResults: {
    videoTitle: string;
    tiktokStatus: string;
    youtubeStatus: string;
    facebookStatus: string;
    topPerformerNote: string;
  };
  commentStats: {
    incomingCount: number;
    repliedCount: number;
    newTopicRequests: string[];
  };
  nextActions: string[];
  createdAt: string;
}

export interface VideoPostSummary {
  id: string;
  title: string;
  hookLine: string;
  publishedAt: string;
  status: "published" | "scheduled" | "draft_inbox";
  scheduledFor?: string;
  scriptText?: string;
  uploadPack?: PlatformAlgorithmPack;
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
  themePackages: ThemeScriptPackage[];
  comments: SocialCommentItem[];
  chiefBriefings: ChiefBriefingItem[];
}
