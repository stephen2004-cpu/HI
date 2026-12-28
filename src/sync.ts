import { recordDiagnostic } from './StorageDiagnostics';
import { mergeHabitDeletions } from './habits';
import { mergeTaskTombstones } from './taskRecurrence';
import { retainLifeMapTabDeletions } from './lifeMapSync';
import { retainWheelTabDeletions } from './luckyWheel';
import { validTask, type Task } from './tasks';
import {
  acknowledgeHabitDeletions,
  noteHabitSyncPhase,
} from './habitDeletionStatus';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  backupAccount,
  hasCachedWorkspace,
  emptyWorkspace,
  readWorkspace,
  recoverIncoming,
  receiveWorkspace,
  storeWorkspace,
  validWorkspace,
  workspaceFingerprint,
  type Workspace,
} from './workspace';
import {
  readMeta,
  writeMeta,
  documentKeys,
  scopedKey,
} from './workspaceStorage';
export type SyncStatus =
  'loading' | 'synced' | 'pending' | 'error' | 'conflict' | 'remote-waiting';
export const SYNC_READ_TIMEOUT_MS = 12000;
export const SYNC_WRITE_TIMEOUT_MS = 20000;
export const SYNC_MAX_BACKOFF_MS = 60000;
class SyncTimeoutError extends Error {
  constructor(
    readonly operation: string,
    readonly seconds: number,
  ) {
    super('Sync request timed out');
  }
}

// Only show known error codes. Database messages can include user content.
function syncIssue(error: unknown) {
  const code = (error as { code?: unknown })?.code;
  if (error instanceof Error && error.name === 'QuotaExceededError')
    return 'Đã vượt hạn mức lưu trữ của trang web. Hãy kiểm tra chẩn đoán dung lượng và sao lưu dữ liệu.';
  if (code === 'PGRST301' || code === 'PGRST303')
    return 'Phiên đăng nhập hết hạn. Hãy sao lưu trước khi đăng nhập lại.';
  if (code === '42501') return 'Máy chủ từ chối quyền truy cập (42501).';
  if (code === '57014')
    return 'Máy chủ dừng truy vấn do quá thời gian (57014).';
  if (typeof code === 'string' && /^(PGRST[0-9]{3}|[0-9A-Z]{5})$/.test(code))
    return 'Mã máy chủ ' + code + '.';
  if (code === '' || error instanceof TypeError)
    return 'Không kết nối được với máy chủ.';
  if (
    error instanceof Error &&
    error.message === 'Server has not confirmed the deletion marker.'
  )
    return 'Máy chủ chưa xác nhận mục đã xóa.';
  return 'Chưa xác minh được dữ liệu.';
}

type Preferences = Workspace['planner']['preferences'];

function retainTabDeletions(local: Preferences, remote?: Preferences) {
  const lifeMap = retainLifeMapTabDeletions(local.lifeMap, remote?.lifeMap);
  const luckyWheels = retainWheelTabDeletions(
    local.luckyWheels,
    remote?.luckyWheels,
  );
  if (lifeMap === local.lifeMap && luckyWheels === local.luckyWheels)
    return local;
  return { ...local, lifeMap, luckyWheels };
}

export class WorkspaceSync {
  private stopped = false;
  private busy = false;
  private initializing = false;
  private requests = new Set<AbortController>();
  private failures = 0;
  private timeoutFactor = 1;
  private uncertainWrite?: { revision: number; fingerprint: string };
  private nextAutomaticAttempt = 0;
  private serverSnapshot:
    | { revision: number; fingerprint: string; payload: Workspace | null }
    | undefined;
  private acceptedSnapshot:
    { revision: number; fingerprint: string; confirmed: boolean } | undefined;
  private automaticTick = () => {
    if (Date.now() >= this.nextAutomaticAttempt) void this.tick();
  };
  private resumed = () => {
    if (
      typeof document === 'undefined' ||
      document.visibilityState !== 'hidden'
    )
      this.automaticTick();
  };
  private reconnected = () => {
    if (
      typeof document === 'undefined' ||
      document.visibilityState !== 'hidden' ||
      readMeta(this.id).dirty
    ) {
      this.nextAutomaticAttempt = 0;
      void this.tick();
    }
  };
  private timer: ReturnType<typeof setInterval> | undefined;
  status: SyncStatus = 'loading';
  message = 'Đang tải tài khoản…';
  constructor(
    private client: SupabaseClient,
    readonly id: string,
    private changed: (
      status: SyncStatus,
      message: string,
      reload?: boolean,
    ) => void,
  ) {}
  private notify(status: SyncStatus, message: string, reload = false) {
    if (this.stopped) return;
    if (status === 'error') {
      this.failures = Math.min(this.failures + 1, 8);
      this.nextAutomaticAttempt =
        Date.now() + Math.min(SYNC_MAX_BACKOFF_MS, 3000 * 2 ** this.failures);
    } else if (status === 'synced') {
      this.failures = 0;
      this.nextAutomaticAttempt = 0;
    }
    noteHabitSyncPhase(this.id, status);
    this.status = status;
    this.message = message;
    this.changed(status, message, reload);
  }
  private async request<T>(
    work: (signal: AbortSignal) => Promise<T>,
    operation: string,
    milliseconds = SYNC_READ_TIMEOUT_MS,
  ): Promise<T> {
    const limit = Math.min(60000, milliseconds * this.timeoutFactor);
    const controller = new AbortController();
    this.requests.add(controller);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let abort: (() => void) | undefined;
    try {
      return await Promise.race([
        work(controller.signal),
        new Promise<never>((_, reject) => {
          abort = () => reject(new Error('Request stopped'));
          controller.signal.addEventListener('abort', abort, { once: true });
          timeout = setTimeout(() => {
            this.timeoutFactor = Math.min(4, this.timeoutFactor * 2);
            reject(new SyncTimeoutError(operation, limit / 1000));
            controller.abort();
          }, limit);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
      if (abort) controller.signal.removeEventListener('abort', abort);
      this.requests.delete(controller);
    }
  }
  private rpc(
    name: string,
    signal: AbortSignal,
    args?: Record<string, unknown>,
  ) {
    const call = this.client.rpc(name, args);
    return typeof call.abortSignal === 'function'
      ? call.abortSignal(signal)
      : call;
  }
  // Only skip the multi-table RPC when a known server snapshot proves all
  // non-Flashcard fields are identical. RLS and revision CAS still apply.
  private async commit(
    snapshot: Workspace,
    revision: number,
    signal: AbortSignal,
  ) {
    const base = this.serverSnapshot;
    const prefs = snapshot.planner.preferences;
    if (
      base?.payload &&
      base.revision === revision &&
      prefs.flashcards &&
      typeof this.client.from === 'function'
    ) {
      const prior = base.payload.planner.preferences;
      const withoutCardChanges = {
        ...snapshot,
        planner: {
          ...snapshot.planner,
          preferences: {
            ...prefs,
            flashcards: prior.flashcards,
          },
        },
      };
      if (workspaceFingerprint(withoutCardChanges) === base.fingerprint) {
        const result = await this.client
          .from('lbd_workspaces')
          .update({
            preferences: { ...prior, flashcards: prefs.flashcards },
            revision: revision + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', this.id)
          .eq('revision', revision)
          .select('revision')
          .abortSignal(signal);
        if (!result.error) {
          if (
            result.data?.length === 1 &&
            result.data[0].revision === revision + 1
          ) {
            if (signal.aborted || this.stopped) throw Error('Request stopped');
            this.serverSnapshot = {
              revision: revision + 1,
              payload: snapshot,
              fingerprint: workspaceFingerprint(snapshot),
            };
            return { data: revision + 1, error: null };
          }
          return { data: null, error: { code: '40001' } };
        }
        // A deployment can expose RPCs but not direct table updates.
        if (!['42501', 'PGRST205', '42P01'].includes(result.error.code))
          return { data: null, error: result.error };
      }
    }
    return await this.rpc('lbd_commit_workspace', signal, {
      expected_revision: revision,
      payload: snapshot,
    });
  }
  get confirmedCardCount() {
    if (!this.serverSnapshot) return undefined;
    return (
      this.serverSnapshot.payload?.planner.preferences.flashcards?.cards
        .length ?? 0
    );
  }
  private editing() {
    return (
      typeof document !== 'undefined' &&
      (document.querySelector?.('[data-workspace-editing="true"]') ||
        (document.activeElement?.matches(
          'input,textarea,select,[contenteditable=true]',
        ) &&
          document.activeElement.closest('main')))
    );
  }
  private async remote() {
    const { data, error } = await this.request(
      async (signal) => await this.rpc('lbd_read_workspace', signal),
      'tải dữ liệu',
    );
    if (this.stopped) throw Error('Request stopped');
    if (error) throw error;
    if (
      !data ||
      !Number.isSafeInteger(data.revision) ||
      data.revision < 0 ||
      (data.payload !== null && !validWorkspace(data.payload))
    )
      throw Error('Dữ liệu máy chủ không hợp lệ hoặc khác phiên bản.');
    if (
      data.payload &&
      [...data.payload.tasks.tasks, ...readWorkspace(this.id).tasks.tasks].some(
        (t: Task) => t.repeat || t.repeatSeriesId || t.deletedAt !== undefined,
      )
    ) {
      const markers = await this.request(
        async (signal) => await this.rpc('lbd_read_task_deletions', signal),
        'kiểm tra Task đã xóa',
      );
      if (this.stopped) throw Error('Request stopped');
      if (markers.error) {
        if (!['PGRST202', '42883'].includes(markers.error.code))
          throw markers.error;
      } else {
        if (
          !Array.isArray(markers.data) ||
          !markers.data.every((t) => validTask(t) && t.deletedAt !== undefined)
        )
          throw Error('Invalid server Task tombstones.');
        data.payload.tasks.tasks = mergeTaskTombstones(
          data.payload.tasks.tasks,
          markers.data,
        );
      }
    }
    if (!this.stopped) {
      acknowledgeHabitDeletions(this.id, data.payload?.habits.habits ?? []);
      this.serverSnapshot = {
        revision: data.revision,
        fingerprint: workspaceFingerprint(data.payload ?? emptyWorkspace()),
        payload: data.payload,
      };
    }
    return data as { revision: number; payload: Workspace | null };
  }
  private acknowledgeUnchanged(): boolean {
    const meta = readMeta(this.id);
    if (!meta.dirty) return false;
    const fingerprint = workspaceFingerprint(readWorkspace(this.id));
    const server = this.serverSnapshot;
    if (
      server &&
      server.revision >= meta.revision &&
      server.fingerprint === fingerprint
    ) {
      writeMeta(this.id, { revision: server.revision, dirty: false });
    } else if (server && server.revision > meta.revision) {
      return false;
    } else if (
      this.acceptedSnapshot?.confirmed &&
      this.acceptedSnapshot.revision === meta.revision &&
      this.acceptedSnapshot.fingerprint === fingerprint
    ) {
      writeMeta(this.id, { revision: meta.revision, dirty: false });
    } else return false;
    this.notify('synced', 'Đã đồng bộ; không có thay đổi mới cần gửi.');
    return true;
  }
  private retainRemoteDeletions(payload: Workspace | null) {
    if (!payload) return false;
    const local = readWorkspace(this.id);
    const habits = mergeHabitDeletions(
      local.habits.habits,
      payload.habits.habits,
    );
    const tasks = mergeTaskTombstones(local.tasks.tasks, payload.tasks.tasks);
    const preferences = retainTabDeletions(
      local.planner.preferences,
      payload.planner.preferences,
    );
    if (
      JSON.stringify(habits) === JSON.stringify(local.habits.habits) &&
      JSON.stringify(tasks) === JSON.stringify(local.tasks.tasks) &&
      preferences === local.planner.preferences
    )
      return false;
    backupAccount(this.id, local);
    storeWorkspace(this.id, {
      ...local,
      habits: { version: 1, habits },
      tasks: { version: 1, tasks },
      planner: { ...local.planner, preferences },
    });
    return true;
  }
  async start() {
    if (this.stopped || this.busy) return;
    this.busy = true;
    this.initializing = true;
    const cached = hasCachedWorkspace(this.id);
    this.notify(
      'loading',
      cached
        ? 'Đang kiểm tra bản mới trên máy chủ; bạn có thể dùng dữ liệu đã lưu trên thiết bị.'
        : 'Đang tải dữ liệu tài khoản từ máy chủ…',
    );
    try {
      const recovery = recoverIncoming(this.id, () => !this.stopped);
      if (recovery) await recovery;
      if (this.stopped) return;
      if (!cached && hasCachedWorkspace(this.id))
        this.notify(
          'loading',
          'Đang kiểm tra bản mới trên máy chủ; bạn có thể dùng dữ liệu đã lưu trên thiết bị.',
        );
      if (typeof navigator !== 'undefined' && navigator.onLine === false)
        throw new Error('Offline');
      const remote = await this.remote();
      if (this.stopped) return;
      const local = readMeta(this.id);
      const current = readWorkspace(this.id);
      const same =
        hasCachedWorkspace(this.id) &&
        workspaceFingerprint(current) ===
          workspaceFingerprint(remote.payload ?? emptyWorkspace());
      if (local.dirty) {
        const deletedChanged = this.retainRemoteDeletions(remote.payload);
        if (this.acknowledgeUnchanged()) {
          if (deletedChanged)
            this.notify('synced', 'Đã đồng bộ dấu xóa từ máy chủ.', true);
        } else if (remote.revision !== local.revision)
          this.notify(
            'conflict',
            'Có thay đổi trên thiết bị khác. Giữ các thay đổi cục bộ còn lại và dấu xóa vĩnh viễn từ máy chủ.',
            deletedChanged,
          );
        else
          this.notify(
            'pending',
            'Có thay đổi đang chờ đồng bộ.',
            deletedChanged,
          );
      } else if (!same && (current.timer.snapshot.run || this.editing())) {
        this.notify(
          'remote-waiting',
          'Có bản mới trên máy chủ khi bạn đang dùng Timer hoặc chỉnh sửa. Giữ dấu xóa vĩnh viễn; chọn bản cho các thay đổi còn lại.',
          this.retainRemoteDeletions(remote.payload),
        );
      } else if (same) {
        writeMeta(this.id, { revision: remote.revision, dirty: false });
        this.notify('synced', 'Đã kiểm tra: dữ liệu trên thiết bị đã đồng bộ.');
      } else {
        const saving = receiveWorkspace(this.id, remote.payload ?? emptyWorkspace(), () => !this.stopped);
        if (saving) await saving;
        writeMeta(this.id, { revision: remote.revision, dirty: false });
        this.notify('synced', 'Đã tải dữ liệu tài khoản.', true);
      }
    } catch (error) {
      recordDiagnostic(error, 'Khởi tạo đồng bộ', 'sync.ts: start');
      this.notify(
        'error',
        error instanceof SyncTimeoutError
          ? 'Máy chủ phản hồi quá lâu. Bản cục bộ được giữ; có thể thử tải lại khi kết nối ổn định.'
          : `Chưa tải được tài khoản. ${syncIssue(error)} Bản cục bộ được giữ.`,
      );
    } finally {
      this.initializing = false;
      this.busy = false;
    }
    if (!this.stopped) {
      this.timer = setInterval(() => {
        if (
          typeof document !== 'undefined' &&
          document.visibilityState === 'hidden' &&
          !readMeta(this.id).dirty
        )
          return;
        this.automaticTick();
      }, 3000);
      if (typeof document !== 'undefined')
        document.addEventListener('visibilitychange', this.resumed);
      if (typeof window !== 'undefined')
        window.addEventListener('online', this.reconnected);
    }
  }
  localChanged() {
    if (
      this.stopped ||
      this.initializing ||
      this.status === 'conflict' ||
      this.status === 'remote-waiting'
    )
      return;
    this.notify('pending', 'Đang chờ đồng bộ…');
  }
  async tick() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (
      this.stopped ||
      this.busy ||
      this.status === 'conflict' ||
      this.status === 'remote-waiting'
    )
      return;
    this.busy = true;
    let stage = 'Phục hồi dữ liệu trên trình duyệt';
    try {
      const recovery = recoverIncoming(this.id, () => !this.stopped);
      if (recovery) await recovery;
      if (this.stopped) return;
      stage = 'Đọc dữ liệu';
      let meta = readMeta(this.id);
      if (meta.dirty && (!this.serverSnapshot || this.uncertainWrite)) {
        // Never queue a blind write after startup failed to read the server.
        const latest = await this.remote();
        if (this.stopped) return;
        meta = readMeta(this.id);
        // A response can be lost after commit. Advance the base only for the
        // exact snapshot sent, preserving edits made while waiting.
        const sent = this.uncertainWrite;
        if (
          sent &&
          meta.dirty &&
          meta.revision === sent.revision &&
          latest.revision === sent.revision + 1 &&
          this.serverSnapshot?.fingerprint === sent.fingerprint
        ) {
          meta = { revision: latest.revision, dirty: true };
          writeMeta(this.id, meta);
        }
        this.uncertainWrite = undefined;
      }
      if (meta.dirty) {
        if (this.acknowledgeUnchanged()) return;
        stage = 'Gửi dữ liệu';
        this.notify('loading', 'Đang đồng bộ…');
        const snapshot = readWorkspace(this.id),
          serialized = workspaceFingerprint(snapshot);
        const hasDeletions =
          snapshot.habits.habits.some((h) => h.deletedAt !== undefined) ||
          snapshot.tasks.tasks.some((t) => t.deletedAt !== undefined);
        this.uncertainWrite = {
          revision: meta.revision,
          fingerprint: serialized,
        };
        const { data, error } = await this.request(
          (signal) => this.commit(snapshot, meta.revision, signal),
          'gửi dữ liệu',
          SYNC_WRITE_TIMEOUT_MS,
        );
        if (this.stopped) return;
        if (!error || error.code === '40001') this.uncertainWrite = undefined;
        if (error) {
          if (error.code === '40001') {
            const latest = await this.remote();
            if (this.stopped) return;
            if (
              latest.payload &&
              workspaceFingerprint(latest.payload) ===
                workspaceFingerprint(snapshot) &&
              workspaceFingerprint(readWorkspace(this.id)) ===
                workspaceFingerprint(snapshot)
            ) {
              writeMeta(this.id, { revision: latest.revision, dirty: false });
              this.notify(
                'synced',
                'Hai thiết bị đã ghi cùng kết quả; đã đồng bộ, không tạo phiên trùng.',
              );
              return;
            }
            this.notify(
              'conflict',
              'Hai thiết bị có thay đổi khác nhau. Giữ dấu xóa vĩnh viễn; các thay đổi khác chờ lựa chọn.',
              this.retainRemoteDeletions(latest.payload),
            );
            return;
          }
          throw error;
        }
        if (!Number.isSafeInteger(data)) throw Error('Invalid revision');
        this.acceptedSnapshot = {
          revision: data,
          fingerprint: serialized,
          confirmed: !hasDeletions,
        };
        let stillDirty =
          workspaceFingerprint(readWorkspace(this.id)) !== serialized;
        writeMeta(this.id, { revision: data, dirty: stillDirty });
        // A write/revision alone is not a server acknowledgement of this deletion.
        if (!stillDirty && hasDeletions) {
          stage = 'Xác nhận sau khi gửi';
          const readBack = await this.remote();
          if (this.stopped) return;
          const expected = snapshot.habits.habits.filter(
            (h) => h.deletedAt !== undefined,
          );
          if (
            snapshot.tasks.tasks.some(
              (t) =>
                t.deletedAt !== undefined &&
                !readBack.payload?.tasks.tasks.some(
                  (server) =>
                    server.id === t.id && server.deletedAt === t.deletedAt,
                ),
            ) ||
            expected.some(
              (h) =>
                !readBack.payload?.habits.habits.some(
                  (server) =>
                    server.id === h.id &&
                    server.deletedAt === h.deletedAt &&
                    (server.deletedHistory === true) ===
                      (h.deletedHistory === true),
                ),
            )
          ) {
            writeMeta(this.id, { revision: data, dirty: true });
            throw Error('Server has not confirmed the deletion marker.');
          }
          this.acceptedSnapshot.confirmed = true;
          stillDirty =
            workspaceFingerprint(readWorkspace(this.id)) !== serialized;
          writeMeta(this.id, { revision: data, dirty: stillDirty });
        }
        this.notify(
          stillDirty ? 'pending' : 'synced',
          stillDirty ? 'Có thay đổi mới đang chờ gửi.' : 'Đã đồng bộ.',
        );
      } else {
        const remote = await this.remote();
        if (this.stopped) return;
        if (
          remote.revision !== meta.revision ||
          localStorage.getItem(scopedKey(documentKeys[0], this.id)) === null
        ) {
          const current = readMeta(this.id);
          if (current.dirty) {
            this.notify(
              'conflict',
              'Có thay đổi mới trong lúc nhận dữ liệu.',
              this.retainRemoteDeletions(remote.payload),
            );
            return;
          }
          const editing = this.editing();
          if (readWorkspace(this.id).timer.snapshot.run || editing) {
            this.notify(
              'remote-waiting',
              'Thiết bị khác vừa thay đổi dữ liệu khi bạn đang làm việc. Giữ dấu xóa vĩnh viễn; chọn bản cho các thay đổi còn lại.',
              this.retainRemoteDeletions(remote.payload),
            );
            return;
          }
          stage = 'Lưu dữ liệu trên trình duyệt';
          const saving = receiveWorkspace(this.id, remote.payload ?? emptyWorkspace(), () => !this.stopped);
          if (saving) await saving;
          writeMeta(this.id, { revision: remote.revision, dirty: false });
          this.notify('synced', 'Đã nhận dữ liệu từ thiết bị khác.', true);
        } else if (readMeta(this.id).dirty) {
          this.notify('pending', 'Có thay đổi mới đang chờ gửi.');
        } else if (this.status === 'error' || this.status === 'loading')
          this.notify(
            'synced',
            'Đã kiểm tra: dữ liệu trên thiết bị đã đồng bộ.',
          );
      }
    } catch (error) {
      recordDiagnostic(error, stage, 'sync.ts: tick');
      this.notify(
        'error',
        error instanceof SyncTimeoutError
          ? `Máy chủ phản hồi quá lâu khi ${error.operation} (${error.seconds} giây). ${readMeta(this.id).dirty ? 'Thay đổi trên máy đang chờ đồng bộ.' : 'Chưa kiểm tra được bản mới.'} Ứng dụng sẽ tự thử lại.`
          : `${stage} thất bại. ${syncIssue(error)} ${readMeta(this.id).dirty ? 'Còn thay đổi chưa đồng bộ.' : 'Chưa kiểm tra được bản mới.'} Sẽ tự thử lại.`,
      );
    } finally {
      this.busy = false;
    }
  }
  async retry() {
    if (
      this.stopped ||
      this.busy ||
      this.status === 'conflict' ||
      this.status === 'remote-waiting'
    )
      return;
    this.notify('loading', 'Đang thử kết nối lại với máy chủ…');
    await this.tick();
  }
  async useServer() {
    if (this.busy) return;
    this.busy = true;
    try {
      localStorage.setItem(
        `lbd-account:${this.id}:raw-backup:${Date.now()}:${crypto.randomUUID()}`,
        JSON.stringify(
          Object.fromEntries(
            documentKeys.map((k) => [
              k,
              localStorage.getItem(scopedKey(k, this.id)),
            ]),
          ),
        ),
      );
      const remote = await this.remote();
      if (this.stopped) return;
      const saving = receiveWorkspace(this.id, remote.payload ?? emptyWorkspace(), () => !this.stopped);
      if (saving) await saving;
      writeMeta(this.id, { revision: remote.revision, dirty: false });
      this.notify(
        'synced',
        'Đã dùng bản máy chủ; bản cũ được giữ trong sao lưu cục bộ.',
        true,
      );
    } catch {
      this.notify(
        'error',
        'Chưa áp dụng bản máy chủ. Bản cục bộ vẫn được giữ.',
      );
    } finally {
      this.busy = false;
    }
  }
  async useLocal() {
    if (this.busy) return;
    this.busy = true;
    try {
      const remote = await this.remote();
      if (this.stopped) return;
      backupAccount(this.id, remote.payload ?? emptyWorkspace());
      const local = readWorkspace(this.id);
      const habits = mergeHabitDeletions(
        local.habits.habits,
        remote.payload?.habits.habits ?? [],
      );
      const tasks = mergeTaskTombstones(
        local.tasks.tasks,
        remote.payload?.tasks.tasks ?? [],
      );
      const preferences = retainTabDeletions(
        local.planner.preferences,
        remote.payload?.planner.preferences,
      );
      if (
        JSON.stringify(habits) !== JSON.stringify(local.habits.habits) ||
        JSON.stringify(tasks) !== JSON.stringify(local.tasks.tasks) ||
        preferences !== local.planner.preferences
      ) {
        storeWorkspace(this.id, {
          ...local,
          habits: { version: 1, habits },
          tasks: { version: 1, tasks },
          planner: { ...local.planner, preferences },
        });
        this.notify(
          'pending',
          'Giữ dấu xóa vĩnh viễn từ máy chủ khi dùng bản thiết bị.',
          true,
        );
      }
      writeMeta(this.id, { revision: remote.revision, dirty: true });
      this.notify(
        'pending',
        'Sẽ gửi bản cục bộ theo xác nhận của bạn. Bản máy chủ đã được sao lưu trên thiết bị.',
      );
    } catch {
      this.notify(
        'error',
        'Không đọc được bản máy chủ để sao lưu. Chưa ghi đè.',
      );
    } finally {
      this.busy = false;
    }
    await this.tick();
  }
  stop() {
    this.stopped = true;
    clearInterval(this.timer);
    for (const request of this.requests) request.abort();
    if (typeof document !== 'undefined')
      document.removeEventListener('visibilitychange', this.resumed);
    if (typeof window !== 'undefined')
      window.removeEventListener('online', this.reconnected);
  }
}
