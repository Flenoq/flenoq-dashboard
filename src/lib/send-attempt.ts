// Keep the same key after an uncertain response, but never reuse it for changed content.
export type SendAttempt = { body: string; key: string };
export function sendAttempt(previous: SendAttempt | null, body: string, issueKey: () => string): SendAttempt {
  return previous?.body === body ? previous : { body, key: issueKey() };
}
