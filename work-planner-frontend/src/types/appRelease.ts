export type AppPlatform = "android" | "ios";
export type AppReleaseChannel = "production" | "beta" | "internal";
export type AppReleaseType = "file" | "store_url" | "direct_url";

export interface AppReleaseAttachment {
  attachment_id?: string;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  storage_path: string;
  url: string;
}

export interface MobileAppRelease {
  _id: string;
  app_name: string;
  package_name: string;
  platform: AppPlatform;
  channel: AppReleaseChannel;
  version_name: string;
  build_number: number;
  min_supported_version?: string;
  is_mandatory: boolean;
  release_type: AppReleaseType;
  download_url?: string;
  file_attachment?: AppReleaseAttachment | null;
  title: string;
  slug?: string;
  release_notes?: string;
  is_active: boolean;
  published_at: string;
  company_id?: string | null;
  created_by: string;
  creator_snapshot?: {
    name?: string;
    email?: string;
  };
  updated_by?: string | null;
  updater_snapshot?: {
    name?: string;
    email?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface ListAppReleasesParams {
  platform?: AppPlatform | "all";
  channel?: AppReleaseChannel | "all";
  is_active?: boolean | "all";
  search?: string;
  page?: number;
  limit?: number;
}

export interface ListAppReleasesResponse {
  success: boolean;
  data: MobileAppRelease[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface LatestAppReleaseResult {
  release: MobileAppRelease | null;
  update_available: boolean;
  force_update: boolean;
}

export interface CreateAppReleasePayload {
  app_name?: string;
  package_name?: string;
  platform: AppPlatform;
  channel?: AppReleaseChannel;
  version_name: string;
  build_number: number;
  min_supported_version?: string;
  is_mandatory?: boolean;
  release_type: AppReleaseType;
  download_url?: string;
  title: string;
  slug?: string;
  release_notes?: string;
  is_active?: boolean;
  published_at?: string;
}

export type UpdateAppReleasePayload = Partial<CreateAppReleasePayload>;
