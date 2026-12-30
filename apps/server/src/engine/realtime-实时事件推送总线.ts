import { EventEmitter } from 'node:events';
import type { LivePlatformEvent } from '@riskshield/shared';

class RealtimeEventBus {
  private readonly emitter = new EventEmitter();
  private subscriberCount = 0;

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  publish(event: LivePlatformEvent): void {
    this.emitter.emit('event', event);
  }

  subscribe(listener: (event: LivePlatformEvent) => void): () => void {
    this.subscriberCount++;
    this.emitter.on('event', listener);
    return () => {
      this.subscriberCount = Math.max(0, this.subscriberCount - 1);
      this.emitter.off('event', listener);
    };
  }

  getSubscriberCount(): number {
    return this.subscriberCount;
  }
}

export const realtimeBus = new RealtimeEventBus();
