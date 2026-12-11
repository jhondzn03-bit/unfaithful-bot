import { config } from '../config.js';

const buckets = new Map();
const windowMs = 60_000;

export function allowRequest(key, limit = config.maxRequestsPerMinute) {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) {
    for (const [bucket, times] of buckets) {
      if (!times.length || now - times.at(-1) >= windowMs) buckets.delete(bucket);
    }
  }
  return true;
}
