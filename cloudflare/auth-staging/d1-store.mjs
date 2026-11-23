// D1 implementation of the auth store contract (tables in schema.sql).
export function d1Store(db) {
  const one = (sql, ...a) => db.prepare(sql).bind(...a).first();
  const run = (sql, ...a) => db.prepare(sql).bind(...a).run();
  return {
    getUserByEmail: (e) => one("SELECT * FROM auth_users WHERE email=?", e),
    getUserById: (id) => one("SELECT * FROM auth_users WHERE id=?", id),
    insertUser: (u) => run("INSERT INTO auth_users(id,email,password_hash,source,parent_id,created_at) VALUES(?,?,?,?,?,?)", u.id, u.email, u.password_hash, u.source, u.parent_id, u.created_at),
    setPasswordHash: (id, h, s) => run("UPDATE auth_users SET password_hash=?, source=? WHERE id=?", h, s, id),
    addRole: (u, r) => run("INSERT OR IGNORE INTO auth_user_roles(user_id,role) VALUES(?,?)", u, r),
    getRoles: async (u) => ((await db.prepare("SELECT role FROM auth_user_roles WHERE user_id=?").bind(u).all()).results ?? []).map((r) => r.role),
    insertSession: (s) => run("INSERT INTO auth_sessions(id,user_id,family,created_at,last_seen_at,expires_at) VALUES(?,?,?,?,?,?)", s.id, s.user_id, s.family, s.created_at, s.last_seen_at, s.expires_at),
    getSession: (id) => one("SELECT * FROM auth_sessions WHERE id=?", id),
    touchSession: (id, t) => run("UPDATE auth_sessions SET last_seen_at=? WHERE id=? AND revoked_at IS NULL", t, id),
    markRotated: (id, t) => run("UPDATE auth_sessions SET revoked_at=?, rotated=1 WHERE id=? AND revoked_at IS NULL", t, id),
    revokeSession: (id, t) => run("UPDATE auth_sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL", t, id),
    revokeFamily: (f, t) => run("UPDATE auth_sessions SET revoked_at=? WHERE family=? AND revoked_at IS NULL", t, f),
    revokeUserSessions: (u, t) => run("UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL", t, u),
    countFailures: async (e, since) => (await one("SELECT COUNT(*) n FROM auth_login_failures WHERE email=? AND at>=?", e, since))?.n ?? 0,
    recordFailure: (e, at) => run("INSERT INTO auth_login_failures(email,at) VALUES(?,?)", e, at),
    clearFailures: (e) => run("DELETE FROM auth_login_failures WHERE email=?", e),
    insertRecovery: (r) => run("INSERT INTO auth_recovery_tokens(id,user_id,expires_at) VALUES(?,?,?)", r.id, r.user_id, r.expires_at),
    getRecovery: (id) => one("SELECT * FROM auth_recovery_tokens WHERE id=?", id),
    useRecovery: async (id, t) => ((await run("UPDATE auth_recovery_tokens SET used_at=? WHERE id=? AND used_at IS NULL", t, id)).meta?.changes ?? 0) === 1,
  };
}
