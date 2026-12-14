// The occurrences a hook has already handled (M19, contract §8.3). Owner: Alexis.
//
// `record` is the whole deduplication: it answers true only the first time a
// (workflow, occurrence) pair is seen, so an occurrence triggers at most one
// run, across polls, restarts and servers.

export interface HookEventRepository {
  /** True if this occurrence is new for this workflow (and is now recorded). */
  record(workflowId: string, occurrenceId: string): Promise<boolean>;
}

export const HOOK_EVENT_REPOSITORY = Symbol('HOOK_EVENT_REPOSITORY');

export class InMemoryHookEventRepository implements HookEventRepository {
  private readonly seen = new Set<string>();

  async record(workflowId: string, occurrenceId: string): Promise<boolean> {
    const key = `${workflowId} ${occurrenceId}`;
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    return true;
  }
}
