import type {
  ConnectorEntityType,
  EntityType,
  OrganisationSource,
} from "../types/organisation.types";

export interface NormalizedConnectorRecord<
  TRaw = Record<string, unknown>,
  TNorm = Record<string, unknown>,
> {
  sourceName: OrganisationSource;
  sourceRecordId: string;
  entityType: ConnectorEntityType;
  originalData: TRaw;
  normalizedData: TNorm;
  sourceUrl?: string;
  publishedAt?: Date;
  observedAt: Date;
  lastUpdatedAt?: Date;
  license: string;
  attribution: string;
  confidence: number;
}

export interface ConnectorSyncOptions {
  stateCode?: string;
  limit?: number;
  maxPages?: number;
  startOffset?: number;
}

export interface ConnectorFetchPageResult<TRaw = Record<string, unknown>> {
  records: TRaw[];
  total?: number;
  nextOffset?: number;
}

export interface DiscoveryConnector<TRaw = Record<string, unknown>> {
  readonly code: OrganisationSource;
  readonly entityType: EntityType;
  isConfigured(): boolean;
  fetchPage(options: ConnectorSyncOptions): Promise<ConnectorFetchPageResult<TRaw>>;
}
