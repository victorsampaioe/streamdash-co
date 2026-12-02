// D1 implementation of the auth store contract (tables in schema.sql).
export function d1Store(db) {
  const one = (sql, ...a) => db.prepare(sql).bind(...a).first();
  const run = (sql, ...a) => db.prepare(sql).bind(...a).run();
  return {
    getUserByEmail: (e) => one("SELECT * FROM auth_users WHERE email=?", e),
    getUserById: (id) => one("SELECT * FROM auth_users WHERE id=?", id),
    getProfile: (id) => one("SELECT user_id,username,created_at,credits FROM auth_profiles WHERE user_id=?",id),
    insertUser: (u) => run("INSERT INTO auth_users(id,email,password_hash,source,parent_id,created_at) VALUES(?,?,?,?,?,?)", u.id, u.email, u.password_hash, u.source, u.parent_id, u.created_at),
    setPasswordHash: (id, h, s) => run("UPDATE auth_users SET password_hash=?, source=? WHERE id=?", h, s, id),
    addRole: (u, r) => run("INSERT OR IGNORE INTO auth_user_roles(user_id,role) VALUES(?,?)", u, r),
    getRoles: async (u) => ((await db.prepare("SELECT role FROM auth_user_roles WHERE user_id=?").bind(u).all()).results ?? []).map((r) => r.role),
    insertSession: (s) => run("INSERT INTO auth_sessions(id,user_id,family,created_at,last_seen_at,expires_at) VALUES(?,?,?,?,?,?)", s.id, s.user_id, s.family, s.created_at, s.last_seen_at, s.expires_at),
    getSession: (id) => one("SELECT * FROM auth_sessions WHERE id=?", id),
    touchSession: (id, t) => run("UPDATE auth_sessions SET last_seen_at=? WHERE id=? AND revoked_at IS NULL", t, id),
    rotateSession: async (id, next, t) => {
      const results = await db.batch([
        db.prepare("INSERT INTO auth_sessions(id,user_id,family,created_at,last_seen_at,expires_at) SELECT ?,user_id,family,created_at,?,expires_at FROM auth_sessions WHERE id=? AND revoked_at IS NULL AND expires_at>? AND last_seen_at>?")
          .bind(next.id, t, id, t, t - 30 * 60 * 1000),
        db.prepare("UPDATE auth_sessions SET revoked_at=?,rotated=1 WHERE id=? AND revoked_at IS NULL AND EXISTS(SELECT 1 FROM auth_sessions WHERE id=?)")
          .bind(t, id, next.id),
      ]);
      return results[0]?.meta?.changes === 1 && results[1]?.meta?.changes === 1;
    },
    revokeSession: (id, t) => run("UPDATE auth_sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL", t, id),
    revokeFamily: (f, t) => run("UPDATE auth_sessions SET revoked_at=? WHERE family=? AND revoked_at IS NULL", t, f),
    revokeUserSessions: (u, t) => run("UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL", t, u),
    countFailures: async (e, since) => (await one("SELECT COUNT(*) n FROM auth_login_failures WHERE email=? AND at>=?", e, since))?.n ?? 0,
    recordFailure: (e, at) => run("INSERT INTO auth_login_failures(email,at) VALUES(?,?)", e, at),
    clearFailures: (e) => run("DELETE FROM auth_login_failures WHERE email=?", e),
    insertRecovery: (r) => run("INSERT INTO auth_recovery_tokens(id,user_id,expires_at) VALUES(?,?,?)", r.id, r.user_id, r.expires_at),
    getRecovery: (id) => one("SELECT * FROM auth_recovery_tokens WHERE id=?", id),
    invalidateRecovery: (id,t) => run("UPDATE auth_recovery_tokens SET used_at=? WHERE id=? AND used_at IS NULL",t,id),
    recoveryRate: async (key,window) => (await one("INSERT INTO auth_recovery_attempts(bucket_key,window_ms,attempts) VALUES(?,?,1) ON CONFLICT(bucket_key,window_ms) DO UPDATE SET attempts=attempts+1 RETURNING attempts",key,window))?.attempts ?? Number.MAX_SAFE_INTEGER,
    insertSignup: (r) => run("INSERT INTO auth_signup_tokens(id,email,created_at,expires_at) VALUES(?,?,?,?)",r.id,r.email,r.created_at,r.expires_at),
    getSignup: (id) => one("SELECT * FROM auth_signup_tokens WHERE id=?",id),
    invalidateSignup: (id,t) => run("UPDATE auth_signup_tokens SET used_at=? WHERE id=? AND used_at IS NULL",t,id),
    completeSignup: async (id,userId,passwordHash,t) => {
      const results=await db.batch([
       db.prepare("INSERT INTO auth_users(id,email,password_hash,source,parent_id,created_at) SELECT ?,s.email,?,'local',NULL,? FROM auth_signup_tokens s WHERE s.id=? AND s.used_at IS NULL AND s.expires_at>? AND NOT EXISTS(SELECT 1 FROM auth_users u WHERE u.email=s.email COLLATE NOCASE)").bind(userId,passwordHash,t,id,t),
       db.prepare("INSERT INTO auth_user_roles(user_id,role) SELECT id,'customer' FROM auth_users WHERE id=? AND password_hash=?").bind(userId,passwordHash),
       db.prepare("INSERT INTO auth_profiles(user_id,username,created_at,credits) SELECT id,?,created_at,0 FROM auth_users WHERE id=? AND password_hash=?").bind("cliente_"+userId.replaceAll("-",""),userId,passwordHash),
       db.prepare("UPDATE auth_signup_tokens SET used_at=? WHERE used_at IS NULL AND email=(SELECT email FROM auth_users WHERE id=? AND password_hash=?)").bind(t,userId,passwordHash),
      ]);
      return results[0]?.meta?.changes===1&&results[1]?.meta?.changes===1&&results[2]?.meta?.changes===1&&results[3]?.meta?.changes>=1;
    },
    completeRecovery: async (id, passwordHash, t) => {
      const results = await db.batch([
        db.prepare("UPDATE auth_users SET password_hash=?,source='local' WHERE disabled=0 AND id=(SELECT user_id FROM auth_recovery_tokens WHERE id=? AND used_at IS NULL AND expires_at>?)").bind(passwordHash, id, t),
        db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE revoked_at IS NULL AND user_id=(SELECT r.user_id FROM auth_recovery_tokens r JOIN auth_users u ON u.id=r.user_id WHERE r.id=? AND r.used_at IS NULL AND r.expires_at>? AND u.disabled=0 AND u.password_hash=?)").bind(t, id, t, passwordHash),
        db.prepare("UPDATE auth_recovery_tokens SET used_at=? WHERE id=? AND used_at IS NULL AND expires_at>? AND EXISTS(SELECT 1 FROM auth_users WHERE id=auth_recovery_tokens.user_id AND disabled=0 AND password_hash=?)").bind(t, id, t, passwordHash),
        db.prepare("UPDATE auth_recovery_tokens SET used_at=? WHERE used_at IS NULL AND user_id=(SELECT r.user_id FROM auth_recovery_tokens r JOIN auth_users u ON u.id=r.user_id WHERE r.id=? AND r.used_at=? AND u.disabled=0 AND u.password_hash=?)").bind(t,id,t,passwordHash),
      ]);
      return results[0]?.meta?.changes === 1 && results[2]?.meta?.changes === 1;
    },
  };
}
