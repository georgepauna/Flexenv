// Lands the tests share: made once each, since making one is the slow part.
import { plan, shape, type Land, type Request } from '../../src';

const made = new Map<string, Land>();
export function landOf(request: Request): Land {
  const k = JSON.stringify(request);
  let l = made.get(k);
  if (!l) made.set(k, (l = shape(plan(request).model)));
  return l;
}
