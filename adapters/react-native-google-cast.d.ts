import type { SenderTransport } from '../src/index';

export function castChannelTransport(cast: any, namespace?: string): Promise<SenderTransport & { close(): Promise<void> }>;
