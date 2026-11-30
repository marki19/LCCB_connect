const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

const nativeAuth = require("../services/nativeAuth");
const authController = require("../controllers/authController");

describe("Privileged 24h session cap & MFA elevation", () => {
  it("gives privileged roles a 24h session_exp in both access and refresh tokens, and 30d without session_exp for students", async () => {
    const nowSec = Math.floor(Date.now() / 1000);

    for (const role of ["departmentAdmin", "admin", "superadmin"]) {
      const tokens = await nativeAuth.signTokens({ id: `user-${role}`, role }, { aal: "aal1" });
      const access = jwt.verify(tokens.access_token, nativeAuth.JWT_SECRET);
      const refresh = nativeAuth.verifyRefreshToken(tokens.refresh_token);

      assert.ok(typeof access.session_exp === "number", `${role} access token should include session_exp`);
      assert.equal(access.session_exp, refresh.session_exp, `${role} access and refresh session_exp must match`);
      const ttl = refresh.session_exp - nowSec;
      assert.ok(ttl > 23 * 3600 && ttl <= 24 * 3600 + 5, `expected ~24h TTL for ${role}, got ${ttl}s`);
    }

    const studentTokens = await nativeAuth.signTokens({ id: "user-student", role: "student" }, { aal: "aal1" });
    const studentAccess = jwt.verify(studentTokens.access_token, nativeAuth.JWT_SECRET);
    const studentRefresh = nativeAuth.verifyRefreshToken(studentTokens.refresh_token);
    assert.equal(studentAccess.session_exp, undefined);
    assert.equal(studentRefresh.session_exp, undefined);
    const studentTtl = studentRefresh.exp - nowSec;
    assert.ok(studentTtl > 29 * 24 * 3600, `expected ~30d TTL for student, got ${studentTtl}s`);
  });

  it("never extends session_exp past an earlier anchor on re-signing", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const earlierAnchor = nowSec + 3600; // 1 hour remaining from initial login

    const elevated = await nativeAuth.signTokens(
      { id: "admin-1", role: "admin" },
      { aal: "aal2", sessionExp: earlierAnchor }
    );
    const access = jwt.verify(elevated.access_token, nativeAuth.JWT_SECRET);
    const refresh = nativeAuth.verifyRefreshToken(elevated.refresh_token);

    assert.equal(access.aal, "aal2");
    assert.equal(access.session_exp, earlierAnchor);
    assert.equal(refresh.session_exp, earlierAnchor);
    assert.equal(refresh.exp, earlierAnchor);
  });

  it("mfaElevate rejects with 401 when req.user.session_exp is already expired", async () => {
    const pastSec = Math.floor(Date.now() / 1000) - 60;
    const req = {
      user: { id: "admin-1", session_exp: pastSec },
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
