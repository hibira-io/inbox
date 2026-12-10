/** One stored notification. */
export interface Notification {
  id: string;
  user_id: string;
  key?: string;
  title: string;
  body?: string;
  /** An http(s) URL or a path on your site. */
  url?: string;
  icon?: string;
  category?: string;
  data?: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
  archived_at: string | null;
  expires_at: string;
}

/** '' is the inbox (everything not archived). */
export type InboxStatus = '' | 'unread' | 'read' | 'archived' | 'all';

export interface Labels {
  title: string;
  bell: string;
  unreadCount: string;
  tabs: Partial<Record<InboxStatus, string>>;
  markAllRead: string;
  markRead: string;
  markUnread: string;
  archive: string;
  unarchive: string;
  empty: Partial<Record<InboxStatus, string>>;
  loading: string;
  loadMore: string;
  error: string;
  retry: string;
  prefsTitle: string;
  prefsIntro: string;
  channels: Partial<Record<NotifyChannel, string>>;
  alwaysOn: string;
  prefsEmpty: string;
  prefsError: string;
  prefsLoadError: string;
}

export type LabelOverrides = Partial<Omit<Labels, 'tabs' | 'empty' | 'channels'>> & {
  tabs?: Partial<Record<InboxStatus, string>>;
  empty?: Partial<Record<InboxStatus, string>>;
  channels?: Partial<Record<NotifyChannel, string>>;
};

/** A notification workflow's sending channels. */
export type NotifyChannel = 'in_app' | 'push' | 'email' | 'sms' | 'chat';

/** On/off per channel; "all" sets every channel. */
export type ChannelSwitches = Partial<Record<NotifyChannel | 'all', boolean>>;

/** A user's notification preferences: the most specific setting wins (workflow, then category, then channel). */
export interface Preferences {
  channels?: ChannelSwitches;
  categories?: Record<string, ChannelSwitches>;
  workflows?: Record<string, ChannelSwitches>;
}

/** What a preference center shows: the user's choices and the app's workflows. */
export interface PreferenceView {
  preferences: Preferences;
  workflows: { id: string; name: string; category?: string; critical?: boolean; channels: NotifyChannel[] }[];
  channels: NotifyChannel[];
}

export type Locale = 'en' | 'zh-TW' | 'zh-CN' | 'ja' | 'ko' | 'th' | 'vi' | (string & {});
