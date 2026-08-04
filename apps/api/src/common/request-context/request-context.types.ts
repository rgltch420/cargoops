export interface RequestContextStore {
  correlationId: string;
  method: string;
  path: string;
  startedAt: number;
}
