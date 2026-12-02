// Verification policy (services/verificationPolicy.js).
//
// Pure functions, no database: the approval matrix and the per-role form shape
// are the two things every other layer reads, so they are pinned here rather
// than inferred from an integration test.
require("./env.helper");

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const policy = require("../services/verificationPolicy");
const controller = require("../controllers/verificationController");

describe("form shape per role", () => {
  it("a student proves a full academic identity", () => {
    assert.deepEqual(policy.fieldsFor("student"), {
      department: true,
      course: true,
      yearLevel: true,
    });
  });

  it("faculty and department admins prove employment, not a course", () => {
    for (const role of ["faculty", "departmentAdmin", "department_admin"]) {
      assert.deepEqual(
        policy.fieldsFor(role),
        { department: true, course: false, yearLevel: false },
        role
      );
    }
  });

  it("admins prove only name, ID and birthdate", () => {
    assert.deepEqual(policy.fieldsFor("admin"), {
      department: false,
      course: false,
      yearLevel: false,
    });
  });

  it("alumni prove the student record they held, not the current catalog", () => {
    assert.deepEqual(policy.fieldsFor("alumni"), {
      department: false,
      course: false,
      yearLevel: false,
    });
  });

  it("superadmins never verify", () => {
    assert.equal(policy.fieldsFor("superadmin"), null);
  });

  it("an unknown role verifies nothing", () => {
    assert.equal(policy.fieldsFor("intern"), null);
    assert.equal(policy.fieldsFor(undefined), null);
  });
});

describe("school accounts only", () => {
  it("accepts the school domain, case-insensitively", () => {
    assert.equal(policy.isSchoolAccount("ana@lccbonline.edu.ph"), true);
    assert.equal(policy.isSchoolAccount("Ana@LCCBOnline.EDU.PH"), true);
    assert.equal(policy.isSchoolAccount("ana@lccb.edu.ph"), true);
    assert.equal(policy.isSchoolAccount("ANA@LCCB.EDU.PH"), true);
  });

  it("rejects everything else", () => {
    assert.equal(policy.isSchoolAccount("ana@gmail.com"), false);
    assert.equal(policy.isSchoolAccount("ana@lccbonline.edu.ph.evil.com"), false);
    assert.equal(policy.isSchoolAccount(""), false);
    assert.equal(policy.isSchoolAccount(null), false);
  });
});

describe("approval matrix", () => {
  const DEPT_A = "dept-a";
  const DEPT_B = "dept-b";

  const review = (reviewerRole, requestRole, { reviewerDept = DEPT_A, requestDept = DEPT_A } = {}) =>
    policy.canReview({
      reviewerRole,
      reviewerDepartmentId: reviewerDept,
      requestRole,
      requestDepartmentId: requestDept,
    });

  it("a superadmin decides admin, department-admin, and alumni requests", () => {
    assert.equal(review("superadmin", "admin"), true);
    assert.equal(review("superadmin", "departmentAdmin", { requestDept: DEPT_B }), true);
    assert.equal(review("superadmin", "alumni", { requestDept: DEPT_B }), true);
  });

  it("a superadmin does not decide student requests without escalation, but decides faculty requests", () => {
    assert.equal(review("superadmin", "student"), false);
    assert.equal(review("superadmin", "faculty"), true);
  });

  it("an admin decides department-admin, faculty, and alumni requests, in any department", () => {
    assert.equal(review("admin", "departmentAdmin"), true);
    assert.equal(review("admin", "departmentAdmin", { requestDept: DEPT_B }), true);
    assert.equal(review("admin", "faculty"), true);
    assert.equal(review("admin", "faculty", { requestDept: DEPT_B }), true);
    assert.equal(review("admin", "alumni"), true);
    assert.equal(review("admin", "alumni", { requestDept: null }), true);
  });

  it("a department admin never decides an alumni request", () => {
    // Alumni have no department, so there is no queue to scope them to.
    assert.equal(review("departmentAdmin", "alumni", { requestDept: null }), false);
    assert.equal(review("departmentAdmin", "alumni"), false);
  });

  it("one admin never decides another admin's request", () => {
    assert.equal(review("admin", "admin"), false);
  });

  it("a department admin decides student and faculty requests inside their department", () => {
    assert.equal(review("departmentAdmin", "student"), true);
    assert.equal(review("departmentAdmin", "faculty"), true);
    assert.equal(
      review("departmentAdmin", "student", { requestDept: DEPT_B }),
      false
    );
  });

  it("a department admin never decides another department admin", () => {
    assert.equal(review("departmentAdmin", "departmentAdmin"), false);
  });

  it("a department admin with no department assigned decides nothing", () => {
    assert.equal(
      review("departmentAdmin", "student", { reviewerDept: null, requestDept: null }),
      false
    );
  });

  it("students and faculty review nothing", () => {
    assert.equal(review("student", "student"), false);
    assert.equal(review("faculty", "student"), false);
  });

  it("an unknown reviewer decides nothing", () => {
    assert.equal(review(undefined, "student"), false);
  });
});

describe("reviewer fan-out", () => {
  it("student requests go to their department admins only; faculty requests also notify campus admins", () => {
    assert.deepEqual(policy.reviewersForRequest("student"), {
      campusRoles: [],
      departmentRoles: ["departmentAdmin"],
    });
    assert.deepEqual(policy.reviewersForRequest("faculty"), {
      campusRoles: ["superadmin", "admin"],
      departmentRoles: ["departmentAdmin"],
    });
  });

  it("department-admin requests go to superadmins and admins", () => {
    assert.deepEqual(policy.reviewersForRequest("departmentAdmin"), {
      campusRoles: ["superadmin", "admin"],
      departmentRoles: [],
    });
  });

  it("admin requests go to superadmins only", () => {
    assert.deepEqual(policy.reviewersForRequest("admin"), {
      campusRoles: ["superadmin"],
      departmentRoles: [],
    });
  });

  it("alumni requests go to campus admins, never to a department", () => {
    assert.deepEqual(policy.reviewersForRequest("alumni"), {
      campusRoles: ["superadmin", "admin"],
      departmentRoles: [],
    });
  });
});

describe("snapshot keeps only what the role proves", () => {
  const body = {
    full_name: "Ana Cruz",
    student_id: "ADM-00123",
    birthdate: "1990-04-02",
    department_id: "11111111-1111-4111-8111-111111111111",
    course_id: "22222222-2222-4222-8222-222222222222",
    year_level: "3rd Year",
  };

  it("drops course and year level for staff", () => {
    const { snapshot } = controller.snapshotFor("faculty", body);
    assert.equal(snapshot.role, "faculty");
    assert.equal(snapshot.department_id, body.department_id);
    assert.equal(snapshot.course_id, null);
    assert.equal(snapshot.year_level, null);
  });

  it("drops the whole catalog for an admin", () => {
    const { snapshot } = controller.snapshotFor("admin", body);
    assert.equal(snapshot.department_id, null);
    assert.equal(snapshot.course_id, null);
    assert.equal(snapshot.year_level, null);
  });

  it("drops the whole catalog for an alumnus, keeping name/ID/birthdate", () => {
    const { snapshot } = controller.snapshotFor("alumni", body);
    assert.equal(snapshot.role, "alumni");
    assert.equal(snapshot.full_name, body.full_name);
    assert.equal(snapshot.student_id, body.student_id);
    assert.equal(snapshot.birthdate, body.birthdate);
    assert.equal(snapshot.department_id, null);
    assert.equal(snapshot.course_id, null);
    assert.equal(snapshot.year_level, null);
  });

  it("requires a course from a student", () => {
    const { error } = controller.snapshotFor("student", { ...body, course_id: undefined });
    assert.equal(error, "Select your course");
  });

  it("requires a department from staff", () => {
    const { error } = controller.snapshotFor("faculty", { ...body, department_id: undefined });
    assert.equal(error, "Select your department");
  });

  it("refuses a role that does not verify", () => {
    const { error } = controller.snapshotFor("superadmin", body);
    assert.equal(error, "This account does not verify");
  });
});

describe("identity completeness follows the role", () => {
  it("a student is incomplete without a course", () => {
    assert.equal(
      controller.identityComplete({
        role: "student",
        full_name: "Ana",
        student_id: "2023-1",
        department_id: "d",
        course_id: null,
        year_level: "1st Year",
      }),
      false
    );
  });

  it("an admin is complete with only name and ID", () => {
    assert.equal(
      controller.identityComplete({
        role: "admin",
        full_name: "Ana",
        student_id: "ADM-00123",
      }),
      true
    );
  });

  it("an alumnus is complete with only name and ID", () => {
    assert.equal(
      controller.identityComplete({
        role: "alumni",
        full_name: "Ana",
        student_id: "2018-12345",
      }),
      true
    );
  });
});

describe("choosing a role", () => {
  it("a new account has not chosen yet", () => {
    assert.equal(policy.needsRoleChoice("user"), true);
    assert.equal(policy.needsRoleChoice(null), true);
    assert.equal(policy.needsRoleChoice(undefined), true);
  });

  it("a granted role is already chosen", () => {
    for (const role of [
      "student",
      "alumni",
      "faculty",
      "departmentAdmin",
      "admin",
      "superadmin",
    ]) {
      assert.equal(policy.needsRoleChoice(role), false, role);
    }
  });

  it("offers exactly the self-selectable roles, never admin or superadmin", () => {
    assert.deepEqual(policy.SELECTABLE_ROLES, [
      "student",
      "alumni",
      "faculty",
      "departmentAdmin",
    ]);
    assert.equal(policy.isSelectable("alumni"), true);
    assert.equal(policy.isSelectable("admin"), false);
    assert.equal(policy.isSelectable("superadmin"), false);
    assert.equal(policy.isSelectable("intern"), false);
  });

  it("a 'user' account with a personal mailbox can pick alumni", () => {
    assert.deepEqual(policy.resolveRequestRole("user", "alumni"), { role: "alumni" });
  });

  it("a 'user' account files the request under the role it picked", () => {
    assert.deepEqual(policy.resolveRequestRole("user", "faculty"), { role: "faculty" });
  });

  it("a 'user' account cannot pick superadmin or nothing", () => {
    assert.equal(
      policy.resolveRequestRole("user", "superadmin").error,
      "Choose an account type to verify"
    );
    assert.equal(
      policy.resolveRequestRole("user", undefined).error,
      "Choose an account type to verify"
    );
  });

  it("a granted account may repeat its role but never change it", () => {
    assert.deepEqual(policy.resolveRequestRole("student", "student"), { role: "student" });
    assert.deepEqual(policy.resolveRequestRole("student", undefined), { role: "student" });
    assert.equal(
      policy.resolveRequestRole("student", "admin").error,
      "Your account type is already set"
    );
  });

  it("every account that has not been granted a role can still get a code", () => {
    assert.equal(policy.canVerify("user"), true);
    assert.equal(policy.canVerify("student"), true);
    assert.equal(policy.canVerify("superadmin"), false);
  });
});

describe("stranded requests climb to campus reviewers", () => {
  const review = (reviewerRole, requestRole, extra = {}) =>
    policy.canReview({
      reviewerRole,
      reviewerDepartmentId: "dept-1",
      requestRole,
      requestDepartmentId: "dept-1",
      ...extra,
    });

  it("a campus admin decides an escalated student request", () => {
    assert.equal(review("admin", "student", { requestEscalated: true }), true);
    assert.equal(review("superadmin", "student", { requestEscalated: true }), true);
  });

  it("a campus admin does not decide an unescalated student request", () => {
    assert.equal(review("admin", "student"), false);
    assert.equal(review("superadmin", "student"), false);
  });

  it("escalation does not widen a department admin", () => {
    assert.equal(
      policy.canReview({
        reviewerRole: "departmentAdmin",
        reviewerDepartmentId: "dept-2",
        requestRole: "student",
        requestDepartmentId: "dept-1",
        requestEscalated: true,
      }),
      false
    );
  });

  it("only campus reviewers pick up escalated roles", () => {
    assert.deepEqual(policy.escalationRolesFor("admin"), ["student", "faculty"]);
    assert.deepEqual(policy.escalationRolesFor("superadmin"), ["student", "faculty"]);
    assert.deepEqual(policy.escalationRolesFor("departmentAdmin"), []);
    assert.deepEqual(policy.escalationRolesFor("student"), []);
  });
});

describe("submission resolves the role before building the snapshot", () => {
  const schoolProfile = (role) => ({ role, email: "ana@lccbonline.edu.ph" });

  it("a 'user' account gets the shape of the role it picked", () => {
    assert.deepEqual(controller.resolveSubmission(schoolProfile("user"), "student"), {
      role: "student",
    });
    assert.deepEqual(controller.resolveSubmission(schoolProfile("user"), "departmentAdmin"), {
      role: "departmentAdmin",
    });
    assert.equal(
      controller.resolveSubmission(schoolProfile("user"), "admin").error,
      "Choose an account type to verify"
    );
  });

  it("a 'user' account is told to choose", () => {
    assert.equal(
      controller.resolveSubmission(schoolProfile("user"), undefined).error,
      "Choose an account type to verify"
    );
  });

  it("resolves the role for a non-school account (other user)", () => {
    assert.deepEqual(
      controller.resolveSubmission({ role: "user", email: "ana@gmail.com" }, "student"),
      { role: "student" }
    );
  });

  it("a superadmin has no verification path", () => {
    assert.equal(
      controller.resolveSubmission(schoolProfile("superadmin"), undefined).error,
      "This account does not verify"
    );
  });
});
