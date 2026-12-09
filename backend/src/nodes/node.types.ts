// ENG-EXT — the common interface every node type implements.
//
// A connector author writes ONE file in `connectors/` that exports a
// `Connector`, and adds it to the list in `connectors/index.ts`. Nothing else
// changes: the registry, about.json, the validator and the executor all read
// these declarations. No dynamic loading of third-party code.
//
// Procedure for contributors: backend/HOWTOCONTRIBUTE.md

export type ParamType = 'string' | 'integer' | 'boolean' | 'enum';
export type ValueType = 'string' | 'integer' | 'boolean';

export interface ParamSpec {
  id: string;
  type: ParamType;
  required: boolean;
  /** Only for `enum`. */
  options?: string[];
  description?: string;
}

/** A key a node may publish for later nodes: `{{ node_id.<id> }}`. */
export interface PublishSpec {
  id: string;
  type: ValueType;
}

/** What a node gets when it runs. Params are already substituted. */
export interface NodeContext {
  userId: string;
  workflowId: string;
  nodeId: string;
  params: Record<string, string>;
  /**
   * A valid access token for this node's service, refreshed if needed.
   * Throws SERVICE_NOT_CONNECTED when the user has not authorised it.
   */
  accessToken(): Promise<string>;
}

/** An Action occurrence found by a hook. `id` is what deduplicates it. */
export interface Occurrence {
  id: string;
  values: Record<string, string>;
}

export interface ActionType {
  id: string;
  name: string;
  description?: string;
  params: ParamSpec[];
  publishes: PublishSpec[];
  /**
   * Detection, called by the hook scheduler (M19). Returns occurrences newer
   * than what the scheduler already saw; the scheduler deduplicates on
   * `Occurrence.id`. Absent until the connector's hook is written.
   */
  poll?(ctx: NodeContext): Promise<Occurrence[]>;
}

export interface ReactionType {
  id: string;
  name: string;
  description?: string;
  params: ParamSpec[];
  publishes: PublishSpec[];
  /** Performs the task. Returns the published values. */
  execute(ctx: NodeContext): Promise<Record<string, string>>;
}

export interface ConditionType {
  id: string;
  name: string;
  description?: string;
  params: ParamSpec[];
  /** Pure function of its (substituted) params. No side effect, no I/O. */
  evaluate(params: Record<string, string>): boolean;
}

export interface Connector {
  service: { id: string; name: string; auth: 'oauth2' | 'none' };
  actions: ActionType[];
  reactions: ReactionType[];
}

/** Thrown by a node whose behaviour is not written yet (recorded on the run). */
export class NodeNotImplementedError extends Error {
  readonly code = 'NOT_IMPLEMENTED';
  constructor(nodeTypeId: string) {
    super(`${nodeTypeId} is declared but not implemented yet`);
  }
}
