/** The made-up guest the browser tests check out as. The teardown deletes their orders. */
export const E2E_NAME = "E2E Test Shopper";

/** Numbers 90000 001xx are reserved for the tests: one per browser project and test. */
export const E2E_PHONE_PREFIX = "90000001";

export function e2ePhone(project: string, n: number): string {
  const p = project === "mobile" ? 5 : 0;
  return `${E2E_PHONE_PREFIX}${p}${n}`;
}
