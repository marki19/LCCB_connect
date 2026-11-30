const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const nativeAuth = require("../services/nativeAuth");
const authController = require("../controllers/authController");

describe("Privileged 24h session cap & MFA elevation", () => {
  it("gives privileged roles a 24h session_exp in both access and refresh tokens, and 30d without session_exp for students", async () => {
    const nowSec = Math.floor(Date.now() / 1000);

    for (const role of ["departmentAdmin", "admin", "superadmin"]) {
      const tokens = await nativeAuth.signTokens({ id: `user-${role}`, role }, { aal: "aal1" });
      const access = nativeAuth.verifyAccessToken(tokens.access_token);
      const refresh = nativeAuth.verifyRefreshToken(tokens.refresh_token);

      assert.ok(access, `${role} access token should verify`);
      assert.ok(typeof access.session_exp === "number", `${role} verifyAccessToken must preserve session_exp`);
      assert.equal(access.session_exp, refresh.session_exp, `${role} access and refresh session_exp must match`);
      const ttl = refresh.session_exp - nowSec;
      assert.ok(ttl > 23 * 3600 && ttl <= 24 * 3600 + 5, `expected ~24h TTL for ${role}, got ${ttl}s`);
    }

    const studentTokens = await nativeAuth.signTokens({ id: "user-student", role: "student" }, { aal: "aal1" });
    const studentAccess = nativeAuth.verifyAccessToken(studentTokens.access_token);
    const studentRefresh = nativeAuth.verifyRefreshToken(studentTokens.refresh_token);
    assert.equal(studentAccess.session_exp, undefined);
    assert.equal(studentRefresh.session_exp, undefined);
    const studentTtl = studentRefresh.exp - nowSec;
    assert.ok(studentTtl > 29 * 24 * 3600, `expected ~30d TTL for student, got ${studentTtl}s`);
  });

  it("never extends session_exp past an earlier anchor on re-signing", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const earlierAnchor = nowSec + 3600; // 1 hour remaining from initial login

    const initial = await nativeAuth.signTokens(
      { id: "admin-1", role: "admin" },
      { aal: "aal1", sessionExp: earlierAnchor }
    );
    const verifiedUser = nativeAuth.verifyAccessToken(initial.access_token);
    assert.equal(verifiedUser.session_exp, earlierAnchor);

    const elevated = await nativeAuth.signTokens(
      { id: "admin-1", role: "admin" },
      { aal: "aal2", sessionExp: verifiedUser.session_exp }
    );
    const access = nativeAuth.verifyAccessToken(elevated.access_token);
    const refresh = nativeAuth.verifyRefreshToken(elevated.refresh_token);

    assert.equal(access.aal, "aal2");
    assert.equal(access.session_exp, earlierAnchor);
    assert.equal(refresh.session_exp, earlierAnchor);
    assert.equal(refresh.exp, earlierAnchor);
  });

  it("mfaElevate rejects with 401 when real verified access token carries expired session_exp", async () => {
    const pastSec = Math.floor(Date.now() / 1000) - 60;
    const initial = await nativeAuth.signTokens(
      { id: "admin-1", role: "admin" },
      { aal: "aal1", sessionExp: pastSec }
    );
    const verifiedUser = nativeAuth.verifyAccessToken(initial.access_token);
    assert.equal(verifiedUser.session_exp, pastSec);

    const req = {
      user: verifiedUser,
      profile: { id: "admin-1", role: "admin" },
      body: { code: "123456" },
    };
    let statusCode = 200;
    let payload = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        payload = body;
        return this;
      },
    };

    await authController.mfaElevate(req, res, (err) => {
      throw err;
    });

    assert.equal(statusCode, 401);
    assert.match(payload?.error || "", /expired/i);
  });
});
