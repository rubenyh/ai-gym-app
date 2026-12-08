import { DurableObject } from 'cloudflare:workers';

interface Env {
  COACH: DurableObjectNamespace<CoachContainer>;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  OPENAI_MODEL: string;
  COACH_CORS_ORIGINS: string;
  OPENAI_API_KEY?: string; // Worker secret; unset -> the service answers 503 coach_unavailable
}

const PORT = 8000;
const IDLE_MS = 15 * 60 * 1000; // stop the container after 15 idle minutes (cost); next request cold-starts it
const BOOT_POLLS = 120; // x 500 ms = 60 s to pass /health

const unavailable = () =>
  Response.json(
    { code: 'coach_unavailable', message: 'The coach is starting. Try again.', retryable: true },
    { status: 503 },
  );

/** One container per Durable Object. The service is stateless (limits live in the database), so one instance is enough. */
export class CoachContainer extends DurableObject<Env> {
  private ready?: Promise<void>;

  async fetch(request: Request): Promise<Response> {
    const container = this.ctx.container;
    if (!container) return unavailable();
    if (!container.running) this.ready = undefined;
    this.ready ??= this.boot(container);
    try {
      await this.ready;
    } catch {
      this.ready = undefined;
      return unavailable();
    }
    return container.getTcpPort(PORT).fetch(request);
  }

  private async boot(container: Container): Promise<void> {
    if (!container.running) {
      const env: Record<string, string> = {
        COACH_PROVIDER: 'openai',
        SUPABASE_URL: this.env.SUPABASE_URL,
        SUPABASE_ANON_KEY: this.env.SUPABASE_ANON_KEY,
        OPENAI_MODEL: this.env.OPENAI_MODEL,
        COACH_CORS_ORIGINS: this.env.COACH_CORS_ORIGINS,
        PORT: String(PORT),
      };
      if (this.env.OPENAI_API_KEY) env.OPENAI_API_KEY = this.env.OPENAI_API_KEY;
      // Internet on: the service calls OpenAI and Supabase. Secrets are read at start; a new secret applies on the next start.
      container.start({ image: container.images.base, instance: 'basic', enableInternet: true, env });
    }
    await container.setInactivityTimeout(IDLE_MS);
    for (let i = 0; i < BOOT_POLLS; i++) {
      try {
        if ((await container.getTcpPort(PORT).fetch('http://container/health')).ok) return;
      } catch {
        // port not open yet
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('coach container did not pass /health');
  }
}

export default {
  fetch(request, env) {
    return env.COACH.getByName('coach').fetch(request);
  },
} satisfies ExportedHandler<Env>;
