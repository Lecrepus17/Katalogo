export type SupportCategory = 'bug' | 'vision_error' | 'suggestion' | 'contact';

export type SupportSeverity = 'low' | 'medium' | 'high';

export type SupportRoutedChannel = 'errors' | 'improvements' | 'default';

export interface SupportDiagnostics {
  appVersion: string;
  platform: string;
  collectionsCount: number;
  itemsCount: number;
  activePresetId: string;
  aiProvider: string;
  timestamp: string;
}

export interface SupportTicketPayload {
  category: SupportCategory;
  severity: SupportSeverity;
  title: string;
  description: string;
  contactReturn?: string;
  includeDiagnostics: boolean;
  diagnostics?: SupportDiagnostics;
}

export interface SupportTicketRecord extends SupportTicketPayload {
  id: string;
  protocol: string;
  status: 'sent_remote' | 'saved_local';
  channelUsed: 'supabase_proxy' | 'local_fallback';
  routedChannel?: SupportRoutedChannel;
  lastError?: string;
  createdAt: string;
}

export interface SupportSubmitResult {
  ok: boolean;
  deliveredRemotely: boolean;
  protocol: string;
  channelUsed: 'supabase_proxy' | 'local_fallback';
  rateLimited?: boolean;
  message: string;
  ticket: SupportTicketRecord;
}

export interface SupportPrivacyConsent {
  accepted: boolean;
  policyVersion: string;
  updatedAt: string;
}
