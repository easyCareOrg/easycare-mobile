import { Q } from '@nozbe/watermelondb';
import { getCurrentAccessToken, notifyUnauthorized, refreshAccessToken } from '@/api/client';
import type { PrescriptionScanResponse } from '@/api/endpoints/prescriptionScans';
import { env } from '@/config/env';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type {
  PrescriptionScan,
  PrescriptionScanProcessingStatus,
  PrescriptionScanUrlType,
} from '@/database/models/PrescriptionScan';
import { statusRank } from '@/domain/prescriptionScan';
import { syncManager } from '@/services/syncService';

const INITIAL_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

/**
 * Applies a server-authoritative PrescriptionScan update to the local record
 * without marking it as a dirty local edit when it was already synced.
 */
export async function applyServerPrescriptionScanUpdate(
  payload: PrescriptionScanResponse,
  options?: { localImagePath?: string },
): Promise<boolean> {
  const matches = await database
    .get<PrescriptionScan>('prescription_scans')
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

      if (options?.localImagePath) {
        r.localImagePath = options.localImagePath;
      }
      if (payload.imageUrl) {
        r.imageUrl = payload.imageUrl;
      }
      const nextUrlType: PrescriptionScanUrlType = payload.urlType ?? r.urlType ?? 'REMOTE';
      r.urlType = nextUrlType;

      const currentRank = statusRank(r.processingStatus, r.urlType);
      const incomingStatus = payload.processingStatus as PrescriptionScanProcessingStatus;
      const incomingRank = statusRank(incomingStatus, nextUrlType);
      const isServerRetry =
        r.processingStatus === 'ERROR' &&
        (incomingStatus === 'UPLOADED' ||
          incomingStatus === 'PROCESSING' ||
          incomingStatus === 'EXTRACTING');
      if (incomingRank >= currentRank || isServerRetry) {
        r.processingStatus = incomingStatus;
      }

      if ('failureCode' in payload) {
        r.failureCode = payload.failureCode;
      }
      if ('failureMessage' in payload) {
        r.failureMessage = payload.failureMessage;
      }

      if (wasSynced) {
        r._raw._status = 'synced';
        r._raw._changed = prevChanged;
      }
    });
  });

  return true;
}

export async function hasInFlightServerPrescriptionScans(): Promise<boolean> {
  try {
    const count = await database
      .get<PrescriptionScan>('prescription_scans')
      .query(Q.where('processing_status', Q.oneOf(['UPLOADED', 'PROCESSING', 'EXTRACTING'])))
      .fetchCount();
    return count > 0;
  } catch {
    return false;
  }
}

class PrescriptionScanSseClient {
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

    xhr.open('GET', `${env.apiUrl}/api/prescription-scans/events`, true);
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
      void hasInFlightServerPrescriptionScans().then((hasInFlight) => {
        if (hasInFlight) {
          syncManager.poll();
        }
      });
      return;
    }

    if (eventName === 'prescription_scan_updated' && dataLines.length > 0) {
      const rawJson = dataLines.join('\n');
      try {
        const payload = JSON.parse(rawJson) as PrescriptionScanResponse;
        void applyServerPrescriptionScanUpdate(payload)
          .then((updatedLocally) => {
            // Pull when the scan is new to this device or completed (so extracted scan items arrive).
            if (payload.processingStatus === 'COMPLETED') {
              // Ensure a fresh pull runs even if another sync pass was already in flight.
              void syncManager.requestSync(false).finally(() => {
                syncManager.poll();
              });
            } else if (!updatedLocally) {
              syncManager.poll();
            }
          })
          .catch((err) => {
            console.warn('[prescriptionScanSse] Failed to apply SSE update locally:', err);
          });
      } catch (err) {
        console.warn('[prescriptionScanSse] Failed to parse SSE payload:', err);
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

export const prescriptionScanSseClient = new PrescriptionScanSseClient();
