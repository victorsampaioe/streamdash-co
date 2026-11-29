// In-memory store with the same contract as d1-store.mjs (used by tests).
export function memoryStore() {
  const users = new Map(), roles = [], sessions = new Map(), failures = [], recov = new Map(), recoveryAttempts=new Map();
  return {
    users, sessions,
    async getUserByEmail(e) { return [...users.values()].find((u) => u.email === e) ?? null; },
    async getUserById(id) { return users.get(id) ?? null; },
    async insertUser(u) { users.set(u.id, { ...u }); },
    async setPasswordHash(id, h, source) { const u = users.get(id); if (!u || u.disabled || u.password_hash != null) return false; u.password_hash = h; u.source = source; return true; },
    async addRole(user_id, role) { if (!roles.some((r) => r.user_id === user_id && r.role === role)) roles.push({ user_id, role }); },
    async getRoles(id) { return roles.filter((r) => r.user_id === id).map((r) => r.role); },
    async insertSession(s) { sessions.set(s.id, { ...s, rotated: 0 }); },
    async getSession(id) { const s = sessions.get(id); return s ? { ...s } : null; },
    async touchSession(id, t) { const s = sessions.get(id); if (s) s.last_seen_at = t; },
    async rotateSession(id, next, t) {
      const s = sessions.get(id);
      if (!s || s.revoked_at !== null || t >= s.expires_at || t - s.last_seen_at >= 30 * 60 * 1000) return false;
      s.revoked_at = t; s.rotated = 1;
      sessions.set(next.id, { ...next, revoked_at: null, rotated: 0 });
      return true;
    },
    async revokeSession(id, t) { const s = sessions.get(id); if (s && !s.revoked_at) s.revoked_at = t; },
    async revokeFamily(f, t) { for (const s of sessions.values()) if (s.family === f && !s.revoked_at) s.revoked_at = t; },
    async revokeUserSessions(u, t) { for (const s of sessions.values()) if (s.user_id === u && !s.revoked_at) s.revoked_at = t; },
    async countFailures(e, since) { return failures.filter((f) => f.email === e && f.at >= since).length; },
    async recordFailure(email, at) { failures.push({ email, at }); },
    async clearFailures(e) { for (let i = failures.length - 1; i >= 0; i--) if (failures[i].email === e) failures.splice(i, 1); },
    async insertRecovery(r) { recov.set(r.id, { ...r }); },
    async getRecovery(id) { return recov.get(id) ?? null; },
    async invalidateRecovery(id,t) {const r=recov.get(id);if(r&&r.used_at===null)r.used_at=t;},
    async recoveryRate(key,window){const k=key+":"+window,n=(recoveryAttempts.get(k)??0)+1;recoveryAttempts.set(k,n);return n;},
    async completeRecovery(id, h, t) {
      const r = recov.get(id), u = r ? users.get(r.user_id) : null;
      if (!r || r.used_at !== null || r.expires_at <= t || !u || u.disabled) return false;
      u.password_hash = h; u.source = "local";
      for(const other of recov.values())if(other.user_id===u.id&&other.used_at===null)other.used_at=t;
      for (const s of sessions.values()) if (s.user_id === u.id && s.revoked_at === null) s.revoked_at = t;
      return true;
    },
  };
}
