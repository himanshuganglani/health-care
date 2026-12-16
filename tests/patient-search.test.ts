import { findPatientsByIdOrName } from "../server/patient-search";

const patients = [
  { id: "SL-10024", name: "Sunita Devi" },
  { id: "SL-10025", name: "Sunita Devi" },
  { id: "SL-10026", name: "Asha Sharma" }
];

describe("patient lookup", () => {
  test("finds a patient by ID or full name, ignoring case and surrounding whitespace", () => {
    expect(findPatientsByIdOrName(patients, " sl-10024 ")).toEqual([patients[0]]);
    expect(findPatientsByIdOrName(patients, "  SUNITA DEVI ")).toEqual([patients[0], patients[1]]);
  });

  test("does not choose arbitrarily when a full name matches multiple patients", () => {
    expect(findPatientsByIdOrName(patients, "Sunita Devi")).toHaveLength(2);
  });

  test("returns no match for blank, partial, or unknown queries", () => {
    expect(findPatientsByIdOrName(patients, " ")).toEqual([]);
    expect(findPatientsByIdOrName(patients, "Sunita")).toEqual([]);
    expect(findPatientsByIdOrName(patients, "SL-99999")).toEqual([]);
  });
});
