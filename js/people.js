// Frequentadores do bar: agora todos usam o corpo do avatar (avatar.js) com o visual de cada um.
// Frente = +z local. API: { group, head, torso, arms, tag, headWorld(), lookAt(v), update(t) }
import { createAvatar } from './avatar.js';

// opts: { name, seated, table (altura da mesa), reach (distância até a borda da mesa), look: {...} }
export function buildPerson(opts = {}) {
  const { name = null, seated = true, table = 0.76, reach = 0.3, look = {} } = opts;
  return createAvatar(look, { seated, table, reach, name, ambient: opts.ambient ?? true });
}
