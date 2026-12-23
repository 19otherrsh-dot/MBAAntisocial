import type { OutgoingEvent } from './events';

/** Where events go. Swapping the provider is a new class here. */
export interface AnalyticsSink {
  send(event: OutgoingEvent): Promise<void>;
}

/**
 * PostHog, over its capture endpoint. Sent from the server, so no third-party
 * script or cookie reaches a student's browser and PostHog never sees their IP
 * address. Person profiles and location lookup are switched off.
 */
export class PostHogSink implements AnalyticsSink {
  constructor(
    private readonly apiKey: string,
    private readonly host: string,
    private readonly request: typeof fetch = fetch
  ) {}

  async send(event: OutgoingEvent): Promise<void> {
    const response = await this.request(`${this.host.replace(/\/$/, '')}/i/v0/e/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: this.apiKey,
        event: event.name,
        distinct_id: event.person,
        timestamp: event.at.toISOString(),
        properties: {
          ...event.props,
          campus: event.campus,
          role: event.role,
          $process_person_profile: false,
          $geoip_disable: true,
        },
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`analytics: HTTP ${response.status}`);
  }
}
