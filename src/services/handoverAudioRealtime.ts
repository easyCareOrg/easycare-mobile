import { Q } from '@nozbe/watermelondb';
import { getCurrentAccessToken, notifyUnauthorized, refreshAccessToken } from '@/api/client';
import type { HandoverAudioResponse } from '@/api/endpoints/handoverAudios';
import { env } from '@/config/env';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type {
  AudioProcessingStatus,
  AudioUrlType,
  HandoverAudio,
} from '@/database/models/HandoverAudio';
import { syncManager } from '@/services/syncService';

const INITIAL_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

function statusRank(
  status: AudioProcessingStatus | null | undefined,
  urlType: AudioUrlType,
): number {
  if (!status) {
    return 0;
  }
  if (urlType === 'LOCAL') {
    switch (status) {
      case 'PENDING':
        return 0;
      case 'UPLOADING':
      case 'ERROR':
        return 1;
      case 'UPLOADED':
        return 2;
      case 'PROCESSING':
        return 3;
      case 'EXTRACTING':
        return 4;
      case 'COMPLETED':
        return 5;
    }
  }
  switch (status) {
    case 'PENDING':
      return 0;
    case 'UPLOADING':
      return 1;
    case 'UPLOADED':
      return 2;
    case 'PROCESSING':
      return 3;
    case 'EXTRACTING':
      return 4;
    case 'COMPLETED':
    case 'ERROR':
      return 5;
  }
}

/**
 * Applies a server-authoritative HandoverAudio update to the local WatermelonDB record
 * without marking the record as a dirty local edit (`_status = 'updated'`).
 *
 * Returns `true` if the record existed locally and was updated, or `false` if not found.
 */
export async function applyServerHandoverAudioUpdate(
  payload: HandoverAudioResponse,
  options?: { localAudioPath?: string },
): Promise<boolean> {
  const matches = await database
    .get<HandoverAudio>('handover_audios')
    .query(Q.where('id', payload.id))
    .fetch();

  const record = matches[0];
  if (!record) {
    return false;
  }

  await writeLocal(async () => {
    await record.update((r) => {
      const wasSynced = r._raw._status === 'synced';
      const prevChanged = r._raw._changed;

      if (options?.localAudioPath) {
        r.localAudioPath = options.localAudioPath;
      }
      if (payload.audioUrl) {
        r.audioUrl = payload.audioUrl;
      }
      const nextUrlType: AudioUrlType = payload.urlType ?? r.urlType ?? 'REMOTE';
      r.urlType = nextUrlType;

      const currentRank = statusRank(r.processingStatus, r.urlType);
      const incomingRank = statusRank(payload.processingStatus, nextUrlType);
      if (incomingRank >= currentRank) {
        r.processingStatus = payload.processingStatus;
      }

      if (payload.transcriptionText != null) {
        r.transcriptionText = payload.transcriptionText;
      }
      if (payload.summaryText != null) {
        r.summaryText = payload.summaryText;
      }
      if (payload.extractedTags != null) {
        r.extractedTags = payload.extractedTags;
      }

      if (wasSynced) {
        r._raw._status = 'synced';
        r._raw._changed = prevChanged;
      }
    });
  });

  return true;
}

/**
 * Checks whether any local handover_audios are currently waiting on server AI processing.
 */
export async function hasInFlightServerHandoverAudios(): Promise<boolean> {
  try {
    const count = await database
      .get<HandoverAudio>('handover_audios')
      .query(Q.where('processing_status', Q.oneOf(['UPLOADED', 'PROCESSING', 'EXTRACTING'])))
      .fetchCount();
    return count > 0;
  } catch {
    return false;
  }
}

class HandoverAudioSseClient {
  private enabled = false;
  private active = true;
  private networkConnected: boolean | null = true;
  private xhr: XMLHttpRequest | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = INITIAL_RETRY_MS;
  private connectionId = 0;

  start(): void {
    this.enabled = true;
    this.retryDelay = INITIAL_RETRY_MS;
    this.ensureConnected();
  }

  stop(): void {
    this.enabled = false;
    this.clearReconnectTimer();
    this.closeCurrentStream();
  }

  setActive(active: boolean): void {
    if (this.active === active) {
      return;
    }
    this.active = active;
    if (active) {
      this.retryDelay = INITIAL_RETRY_MS;
      this.ensureConnected();
    } else {
      this.clearReconnectTimer();
      this.closeCurrentStream();
    }
  }

  setNetworkConnected(connected: boolean | null): void {
    const prev = this.networkConnected;
    this.networkConnected = connected;
    if (connected === false) {
      this.clearReconnectTimer();
      this.closeCurrentStream();
    } else if (prev !== connected && connected === true) {
      this.retryDelay = INITIAL_RETRY_MS;
      this.ensureConnected();
    }
  }

  private ensureConnected(): void {
    if (!this.enabled || !this.active || this.networkConnected === false) {
      return;
    }
    if (this.xhr) {
      return;
    }
    this.clearReconnectTimer();
    void this.openStream();
  }

  private canConnect(): boolean {
    return this.enabled && this.active && this.networkConnected !== false && !this.xhr;
  }

  private async openStream(): Promise<void> {
    if (!this.canConnect()) {
      return;
    }

    const token = await getCurrentAccessToken();
    if (!token || !this.canConnect()) {
      return;
    }

    const currentId = ++this.connectionId;
    const xhr = new XMLHttpRequest();
    this.xhr = xhr;

    let processedLength = 0;
    let buffer = '';

    const processNewData = () => {
      if (this.connectionId !== currentId) {
        return;
      }
      const responseText = xhr.responseText ?? '';
      if (responseText.length <= processedLength) {
        return;
      }

      const chunk = responseText.slice(processedLength);
      processedLength = responseText.length;
      buffer += chunk.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

      let boundaryIndex = buffer.indexOf('\n\n');
      while (boundaryIndex !== -1) {
        const rawFrame = buffer.slice(0, boundaryIndex);
        buffer = buffer.slice(boundaryIndex + 2);
        this.handleSseFrame(rawFrame);
        boundaryIndex = buffer.indexOf('\n\n');
      }
    };

    xhr.open('GET', `${env.apiUrl}/api/handover-audios/events`, true);
    xhr.setRequestHeader('Accept', 'text/event-stream');
    xhr.setRequestHeader('Cache-Control', 'no-cache');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.onprogress = () => {
      if (this.connectionId !== currentId) {
        return;
      }
      if (xhr.status === 200) {
        this.retryDelay = INITIAL_RETRY_MS;
        processNewData();
      }
    };

    xhr.onreadystatechange = () => {
      if (this.connectionId !== currentId) {
        return;
      }
      if (xhr.readyState === XMLHttpRequest.LOADING && xhr.status === 200) {
        processNewData();
      } else if (xhr.readyState === XMLHttpRequest.DONE) {
        if (xhr.status === 200) {
          processNewData();
        }
        this.xhr = null;
        if (xhr.status === 401) {
          this.enabled = false;
          void refreshAccessToken()
            .then((refreshed) => {
              if (this.connectionId !== currentId) {
                return;
              }
              if (refreshed) {
                this.enabled = true;
                this.retryDelay = INITIAL_RETRY_MS;
                this.ensureConnected();
              } else {
                this.enabled = false;
                notifyUnauthorized();
              }
            })
            .catch(() => {
              if (this.connectionId === currentId) {
                this.enabled = true;
                this.scheduleReconnect();
              }
            });
          return;
        }
        this.scheduleReconnect();
      }
    };

    xhr.onerror = () => {
      if (this.connectionId !== currentId) {
        return;
      }
      this.xhr = null;
      this.scheduleReconnect();
    };

    xhr.send();
  }

  private handleSseFrame(frame: string): void {
    if (!frame.trim()) {
      return;
    }

    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of frame.split('\n')) {
      if (!line || line.startsWith(':')) {
        continue;
      }
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (eventName === 'connected') {
      // Reconcile any audio that finished processing while the SSE stream was connecting.
      void hasInFlightServerHandoverAudios().then((hasInFlight) => {
        if (hasInFlight) {
          syncManager.poll();
        }
      });
      return;
    }

    if (eventName === 'handover_audio_updated' && dataLines.length > 0) {
      const rawJson = dataLines.join('\n');
      try {
        const payload = JSON.parse(rawJson) as HandoverAudioResponse;
        void applyServerHandoverAudioUpdate(payload)
          .then((updatedLocally) => {
            if (!updatedLocally) {
              // Audio was created on another device; pull it via WatermelonDB sync.
              syncManager.poll();
            }
          })
          .catch((err) => {
            console.warn('[handoverAudioSse] Failed to apply SSE update locally:', err);
          });
      } catch (err) {
        console.warn('[handoverAudioSse] Failed to parse SSE payload:', err);
      }
    }
  }

  private scheduleReconnect(): void {
    if (!this.enabled || !this.active || this.networkConnected === false || this.reconnectTimer) {
      return;
    }
    const delay = this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.ensureConnected();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeCurrentStream(): void {
    this.connectionId += 1;
    if (this.xhr) {
      try {
        this.xhr.abort();
      } catch {
        // Ignore abort errors
      }
      this.xhr = null;
    }
  }
}

export const handoverAudioSseClient = new HandoverAudioSseClient();
