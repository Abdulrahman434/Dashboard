/**
 * CareInn Central Administration — data model.
 *
 * Global resources (assets, channels, templates, services, software) exist
 * once. Organizations reference them through assignment records
 * (OrgAsset, OrgChannel, OrgTemplate, OrgService, OrgCategory), so removing
 * an assignment never deletes the global resource.
 *
 * TODO(backend): these map 1:1 to the logical tables in the brief
 * (organizations, subscriptions, devices, assets, organization_assets, …).
 */

export type ID = string;

export type DeviceType = 'bedside' | 'nurse-station' | 'tv' | 'signage' | 'set-top-box';
export type Product = 'careinn' | 'nurse-station' | 'caretv';
export type DeploymentType = 'cloud' | 'on-premise' | 'hybrid';
export type SyncState = 'pending' | 'delivered' | 'applied' | 'failed';

export interface Organization {
  id: ID;
  code: string;
  name: string;
  nameAr: string;
  city: string;
  status: 'active' | 'trial' | 'suspended';
  deploymentType: DeploymentType;
  createdAt: string;
  demo?: boolean;
  /** Hidden sites are kept with all their data but left out of lists. Sites are never deleted. */
  hidden?: boolean;
}

export interface Subscription {
  id: ID;
  orgId: ID;
  product: DeviceType;
  allowedDevices: number;
  startDate: string;
  expiryDate: string;
}

export interface Device {
  id: ID;
  deviceId: string;
  serial: string;
  type: DeviceType;
  model: string;
  androidVersion: string;
  careinnVersion: string;
  ip: string;
  orgId: ID | null;
  registered: boolean;
  online: boolean;
  /** true = Local (registered on the site's proxy / on-premise server), false = Cloud. */
  proxyRegistered: boolean;
  /** false until the device reports its installed app; the type is then set from that app. */
  typeKnown?: boolean;
  lastSeen: string | null;
  building: string;
  floor: string;
  room: string;
  bed: string;
  groupIds: ID[];
}

export type AssetType = 'android-app' | 'apk' | 'pdf' | 'url' | 'web-app';

export interface Asset {
  id: ID;
  type: AssetType;
  nameEn: string;
  nameAr: string;
  description: string;
  icon: string; // emoji or image URL
  packageName?: string;
  version?: string;
  source: string; // file name or URL
  available: boolean;
}

export interface OrgAsset { orgId: ID; assetId: ID; active: boolean }

export interface AssetCategory {
  id: ID;
  key: string;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  icon: string;
  active: boolean;
  order: number;
  assetIds: ID[]; // global default assignment
}

export interface OrgCategory {
  orgId: ID;
  categoryId: ID;
  active: boolean;
  descEn?: string;
  descAr?: string;
  assetIds: ID[]; // ordered, org-specific
}

export interface Channel {
  id: ID;
  logo: string;
  nameEn: string;
  nameAr: string;
  category: string;
  streamUrl: string;
  available: boolean;
}

export interface OrgChannel { orgId: ID; channelId: ID; active: boolean }

export interface ThirdPartyService {
  id: ID;
  name: string;
  type: string;
  endpoint: string;
  authType: 'none' | 'api-key' | 'basic' | 'oauth2';
  hasSecret: boolean; // the secret itself is never stored in the browser
  enabled: boolean;
  connection: 'unknown' | 'ok' | 'failed';
  lastSuccess: string | null;
}

export interface OrgService { orgId: ID; serviceId: ID; enabled: boolean }

export interface TourStep {
  id: ID;
  orgId: ID;
  order: number;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  mediaUrl: string;
  active: boolean;
}

export interface Template {
  id: ID;
  name: string;
  deviceType: DeviceType;
  thumbnail: string;
  description: string;
}

export interface OrgTemplate { orgId: ID; templateId: ID; active: boolean; groupIds: ID[] }

export type PackageType = 'apk' | 'apk-tv' | 'url';

export interface SoftwareVersion {
  id: ID;
  product: Product;
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  fileName: string;
  uploadedAt: string;
  uploadedBy: string;
  channel: 'stable' | 'testing' | 'deprecated';
  minAndroid: string;
  releaseNotes: string;
  /** APK (bedside), APK TV or a URL package. Missing = 'apk'. */
  packageType?: PackageType;
  url?: string;
  /** Where the APK can be downloaded from (e.g. /apps/careinn_1.6.3.apk). */
  downloadUrl?: string;
}

export type DeploymentDeviceStatus =
  | 'pending' | 'queued' | 'downloading' | 'installing' | 'successful'
  | 'failed' | 'waiting-connection' | 'cancelled';

export interface Deployment {
  id: ID;
  orgId: ID;
  versionId: ID;
  createdAt: string;
  createdBy: string;
  scheduledFor: string | null;
  pilot: boolean;
  targets: { deviceId: ID; status: DeploymentDeviceStatus; updatedAt: string; error?: string }[];
}

export type ConfigKind = 'boolean' | 'text' | 'number' | 'select' | 'reference';

export interface ConfigDefinition {
  key: string;
  label: string;
  description: string;
  kind: ConfigKind;
  options?: string[];
  reference?: 'asset' | 'server';
  defaultValue: string | number | boolean | null;
}

export interface OrgConfig {
  orgId: ID;
  key: string;
  value: string | number | boolean | null;
  version: number;
  updatedAt: string;
  sync: SyncState;
}

export interface Server {
  id: ID;
  orgId: ID;
  kind: 'on-premise' | 'backup';
  name: string;
  role: string;
  host: string;
  port: number | null;
  active: boolean;
  priority: number;
  health: 'unknown' | 'up' | 'down';
  lastCheck: string | null;
}

export interface PatientField {
  id: ID;
  code: string;
  nameEn: string;
  nameAr: string;
  /** Needed for identification/admission — display can be hidden but never disabled. */
  required: boolean;
  children?: PatientField[];
}

export interface PatientSegment {
  id: ID;
  code: string;
  nameEn: string;
  nameAr: string;
  required: boolean;
  fields: PatientField[];
}

/** Display flag per org for a segment or field id. Missing = inherits default (active). */
export interface OrgPatientSetting { orgId: ID; itemId: ID; active: boolean }

export interface Group {
  id: ID;
  orgId: ID;
  code: string;
  name: string;
  description: string;
  active: boolean;
}

export type Role =
  | 'super-admin' | 'org-admin' | 'it-admin' | 'content-manager' | 'support' | 'read-only';

export interface PortalUser {
  id: ID;
  username?: string;
  /** Demo only until the backend owns accounts; becomes the dashboard.careinn.com admin login. */
  password?: string;
  email: string;
  name: string;
  orgIds: ID[]; // empty for central roles
  role: Role;
  active: boolean;
  invitedAt: string;
}

export interface AuditLog {
  id: ID;
  at: string;
  actor: string;
  orgId: ID | null;
  action: string;
  resource: string;
  result: 'success' | 'failure';
  detail?: string;
}

export interface AdminDb {
  version: number;
  organizations: Organization[];
  subscriptions: Subscription[];
  devices: Device[];
  assets: Asset[];
  orgAssets: OrgAsset[];
  categories: AssetCategory[];
  orgCategories: OrgCategory[];
  channels: Channel[];
  channelCategories: string[];
  orgChannels: OrgChannel[];
  services: ThirdPartyService[];
  orgServices: OrgService[];
  tourSteps: TourStep[];
  templates: Template[];
  orgTemplates: OrgTemplate[];
  software: SoftwareVersion[];
  deployments: Deployment[];
  configDefs: ConfigDefinition[];
  orgConfigs: OrgConfig[];
  servers: Server[];
  patientSegments: PatientSegment[];
  orgPatientSettings: OrgPatientSetting[];
  groups: Group[];
  users: PortalUser[];
  audit: AuditLog[];
  /** Per-organization on/off switches (services, allowed stream types), keyed like 'service:games'. */
  orgToggles: OrgToggle[];
}

export interface OrgToggle { orgId: ID; key: string; active: boolean }
