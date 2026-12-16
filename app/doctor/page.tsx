"use client";

import { useEffect, useState } from "react";
import { HeartPulse, Search, ShieldCheck, Stethoscope, LogOut } from "lucide-react";

type Patient = { id: string; name: string };
type Clinic = { id: string; name: string; city: string };
type MedicalRecord = {
  id: string;
  title: string;
  summary: string;
  date: string;
  clinician: string;
  version: number;
  category: string;
};
type AccessRequest = { id: string; patientId: string; purpose: string; status: string; endAt: string };
type Version = { version: number; title: string; summary: string; status: string; originalAuthor: string; correctingUser: string | null; correctionReason: string | null };

const categories = [
  "GENERAL",
  "LABORATORY",
  "MEDICATION",
  "MENTAL_HEALTH",
  "HIV_RELATED",
  "SEXUAL_REPRODUCTIVE_HEALTH",
  "OTHER_SENSITIVE"
];

export default function DoctorPortal() {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicId, setClinicId] = useState("");
  const [doctorName, setDoctorName] = useState("Care provider");
  const [query, setQuery] = useState("SL-10024");
  const [requestCategories, setRequestCategories] = useState(["GENERAL", "LABORATORY", "MEDICATION"]);
  const [purpose, setPurpose] = useState("Second opinion");
  const [durationHours, setDurationHours] = useState(24);
  const [recordFrom, setRecordFrom] = useState("");
  const [recordThrough, setRecordThrough] = useState("");
  const [title, setTitle] = useState("Hypertension follow-up");
  const [summary, setSummary] = useState("Blood pressure stable; continue current lifestyle plan.");
  const [selectedVersionHistory, setSelectedVersionHistory] = useState<Version[] | null>(null);
  const [incidentRecordId, setIncidentRecordId] = useState("");
  const [incidentCategory, setIncidentCategory] = useState("OTHER");
  const [incidentDescription, setIncidentDescription] = useState("");
  const [toast, setToast] = useState("");

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3500);
  };

  async function searchPatient(term: string) {
    const value = term.trim();
    setPatient(null);
    setRecords([]);
    if (!value) {
      notify("Enter a patient ID or full name");
      return;
    }
    try {
      const response = await fetch(`/api/patients/${encodeURIComponent(value)}`);
      const data = await response.json();
      if (!response.ok) {
        notify(data.message || "Patient not found");
        return;
      }
      setPatient(data);
    } catch {
      notify("Patient search failed. Please try again.");
    }
  }

  async function loadRequests() {
    const response = await fetch("/api/access-requests");
    if (response.ok) setAccessRequests(await response.json());
  }

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    async function initialize() {
      const response = await fetch("/api/auth/session");
      if (!response.ok) {
        window.location.href = "/";
        return;
      }
      const data = await response.json();
      if (data.user.role !== "DOCTOR") {
        window.location.href = "/";
        return;
      }
      if (!active) return;
      setDoctorName(data.user.displayName);
      setClinics(data.clinics);
      const firstClinic = data.clinics[0]?.id || "";
      setClinicId(firstClinic);
      if (!firstClinic) {
        notify("No active clinic membership is attached to this account.");
        return;
      }
      await searchPatient("SL-10024");
      await loadRequests();
      timer = window.setInterval(() => {
        void loadRequests().catch(() => notify("Unable to refresh access requests"));
      }, 5000);
    }
    void initialize().catch(error => notify(error instanceof Error ? error.message : "Unable to load provider workspace"));
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  async function requestAccess() {
    if (!patient || !clinicId) return;
    const response = await fetch("/api/access-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: patient.id,
        clinicId,
        purpose,
        categories: requestCategories,
        ...(recordFrom ? { recordFrom } : {}),
        ...(recordThrough ? { recordThrough } : {}),
        durationHours
      })
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.message || "Unable to create access request");
      return;
    }
    await loadRequests();
    const message = data.notification === "EMAIL_CONFIRMED"
      ? "Access request created and email delivery confirmed by the configured provider."
      : data.notification === "DEMO_ONLY_NO_EMAIL_SENT"
        ? "Request is visible in the patient's portal. Demo mode did not send an email."
        : data.notification === "NO_VERIFIED_EMAIL"
          ? "Request is visible in the patient's portal, but no verified email is available."
          : data.notification === "EMAIL_DELIVERY_FAILED"
            ? "Request is pending in the portal, but email delivery failed."
            : "Request is pending in the portal.";
    notify(message);
  }

  async function viewConsent() {
    if (!patient) return;
    const response = await fetch("/api/access-requests");
    if (!response.ok) {
      notify("Unable to check access status");
      return;
    }
    const requests: AccessRequest[] = await response.json();
    const active = requests.find(item => item.patientId === patient.id && item.status === "ACTIVE");
    if (!active) {
      notify("No active consent for this patient");
      return;
    }
    const result = await fetch(`/api/shared-records/${active.id}`, { headers: { "x-purpose": active.purpose } });
    if (!result.ok) {
      notify("Record access denied");
      return;
    }
    const data = await result.json();
    setRecords(data.records);
    notify("Approved records retrieved");
  }

  async function createClinicalRecord(type: "consultations" | "prescriptions") {
    if (!patient || !clinicId) return;
    const response = await fetch(`/api/${type}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: patient.id,
        clinicId,
        title: type === "prescriptions" ? `Prescription: ${title}` : title,
        summary
      })
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.message || "Unable to create clinical record");
      return;
    }
    notify("Clinical record created. It remains private until the patient shares it.");
  }

  async function showVersionHistory(record: MedicalRecord) {
    const grant = accessRequests.find(item => item.patientId === patient?.id && item.status === "ACTIVE");
    if (!grant) {
      notify("Active consent required");
      return;
    }
    const response = await fetch(`/api/shared-records/${grant.id}/records/${record.id}/versions`, {
      headers: { "x-purpose": grant.purpose }
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.message || "Unable to load version history");
      return;
    }
    setSelectedVersionHistory(data);
  }

  async function reportIncident() {
    const grant = accessRequests.find(item => item.patientId === patient?.id && item.status === "ACTIVE");
    if (!grant) {
      notify("Active consent required to report an issue for this record");
      return;
    }
    const response = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recordId: incidentRecordId,
        category: incidentCategory,
        description: incidentDescription,
        consentId: grant.id,
        purpose: grant.purpose
      })
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.message || "Unable to submit incident");
      return;
    }
    setIncidentRecordId("");
    setIncidentDescription("");
    notify("Clinical incident submitted for review");
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><HeartPulse size={21} /></span>SehatLink</div>
        <nav className="nav">
          <a>Provider workspace</a>
          {clinics.length > 1
            ? <select aria-label="Clinic" value={clinicId} onChange={event => setClinicId(event.target.value)}>{clinics.map(clinic => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}</select>
            : <a>{clinics[0]?.name}</a>}
        </nav>
        <div className="avatar">{doctorName.split(" ").map(part => part[0]).join("").slice(0, 2)}</div>
      </header>
      <div className="layout">
        <aside className="sidebar">
          <a className="side-link active">▦ &nbsp;Dashboard</a>
          <a className="side-link">⌕ &nbsp;Find patient</a>
          <a className="side-link">◷ &nbsp;Consultations</a>
          <button className="side-link" style={{ border: 0, background: "transparent", cursor: "pointer" }} onClick={logout}><LogOut size={16} />Sign out</button>
        </aside>
        <section className="content">
          <div className="hero">
            <div><p className="eyebrow">Clinical workspace</p><h1>Patient lookup</h1><p className="muted">Search a patient without seeing their medical history</p></div>
            <span className="pill blue">{doctorName}</span>
          </div>
          <div className="card" style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", gap: 10 }}>
              <div style={{ position: "relative", flex: 1 }}>
                <Search size={17} style={{ position: "absolute", left: 12, top: 12, color: "#71838f" }} />
                <input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => event.key === "Enter" && void searchPatient(query)} style={{ width: "100%", border: "1px solid #dce6e8", borderRadius: 9, padding: "11px 11px 11px 38px" }} placeholder="Patient ID or full name" />
              </div>
              <button className="button" onClick={() => void searchPatient(query)}>Search</button>
            </div>
            <p className="small muted" style={{ margin: "10px 0 0" }}>Search by patient ID or exact full name. Search results do not include medical records.</p>
          </div>

          {patient && (
            <div className="grid grid-2">
              <div>
                <div className="card" style={{ marginBottom: 18 }}>
                  <div className="section-title"><h2>{patient.name}</h2><span className="pill green">{patient.id}</span></div>
                  <p className="muted small">Patient identity only. No health history is shown before explicit consent.</p>
                </div>
                <div className="card clinical-timeline-card">
                  <div className="section-title"><h2>Authorised medical timeline</h2><button className="button secondary" onClick={viewConsent}>View approved records</button></div>
                  {records.length === 0
                    ? <p className="muted small">No medical history is visible until the patient explicitly approves access.</p>
                    : records.map(record => (
                      <article className="clinical-record-item" key={record.id}>
                        <div className="clinical-record-content">
                          <h3>{record.title}</h3>
                          <p className="clinical-record-summary">{record.summary}</p>
                          <p className="clinical-record-provenance">{record.clinician} · version {record.version}</p>
                          <button className="side-link" style={{ border: 0, background: "transparent", cursor: "pointer", padding: "4px 0" }} onClick={() => void showVersionHistory(record)}>Version history</button>
                          <button className="side-link" style={{ border: 0, background: "transparent", cursor: "pointer", padding: "4px 8px" }} onClick={() => setIncidentRecordId(record.id)}>Report incorrect information</button>
                        </div>
                        <time className="clinical-record-date">{record.date}</time>
                      </article>
                    ))}
                </div>
                <div className="card" style={{ marginTop: 18 }}>
                  <div className="section-title"><h2>Request access</h2></div>
                  <p className="small muted">The patient selects exact records before sharing. Sensitive categories stay private unless the patient deliberately selects their records.</p>
                  <div className="form-grid" style={{ marginBottom: 12 }}>
                    <label className="field"><span>Purpose of access</span><input value={purpose} onChange={event => setPurpose(event.target.value)} maxLength={1000} /></label>
                    <label className="field"><span>Access duration</span>
                      <select value={durationHours} onChange={event => setDurationHours(Number(event.target.value))}>
                        <option value={24}>24 hours</option><option value={72}>3 days</option><option value={168}>7 days</option>
                      </select>
                    </label>
                  </div>
                  <div className="form-grid" style={{ marginBottom: 12 }}>
                    <label className="field"><span>Records from</span><input type="date" value={recordFrom} onChange={event => setRecordFrom(event.target.value)} /></label>
                    <label className="field"><span>Records through</span><input type="date" value={recordThrough} onChange={event => setRecordThrough(event.target.value)} /></label>
                  </div>
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
                    {categories.map(category => (
                      <label key={category} className="small"><input type="checkbox" checked={requestCategories.includes(category)} onChange={() => setRequestCategories(current => current.includes(category) ? current.filter(item => item !== category) : [...current, category])} /> {category.replaceAll("_", " ")}</label>
                    ))}
                  </div>
                  <button className="button" disabled={!requestCategories.length} onClick={requestAccess}><ShieldCheck size={16} />&nbsp; Send access request</button>
                </div>
              </div>

              <div>
                <div className="card" style={{ marginBottom: 18 }}>
                  <div className="section-title"><h2>My access requests</h2><span className="small muted">Auto-refreshes</span></div>
                  {accessRequests.filter(item => item.patientId === patient.id).length
                    ? accessRequests.filter(item => item.patientId === patient.id).map(item => (
                      <div key={item.id} className="timeline-item" style={{ gridTemplateColumns: "1fr auto" }}>
                        <div><b style={{ fontSize: 13 }}>{item.purpose}</b><div className="small muted">Expires {item.endAt.slice(0, 10)}</div></div>
                        <span className={`pill ${item.status === "ACTIVE" ? "green" : item.status === "REJECTED" || item.status === "REVOKED" || item.status === "EXPIRED" ? "red" : "amber"}`}>{item.status}</span>
                      </div>
                    ))
                    : <p className="small muted">No requests for this patient yet.</p>}
                </div>
                <div className="card">
                  <div className="section-title"><h2>Create clinical record</h2><Stethoscope size={18} color="#15969A" /></div>
                  <p className="small muted">New records are private to the patient by default.</p>
                  <div className="field" style={{ marginBottom: 12 }}><label>Title</label><input value={title} onChange={event => setTitle(event.target.value)} /></div>
                  <div className="field" style={{ marginBottom: 12 }}><label>Clinical summary</label><textarea rows={5} value={summary} onChange={event => setSummary(event.target.value)} /></div>
                  <div style={{ display: "flex", gap: 8 }}><button className="button" onClick={() => void createClinicalRecord("consultations")}>Save consultation</button><button className="button secondary" onClick={() => void createClinicalRecord("prescriptions")}>Add prescription</button></div>
                </div>
              </div>
            </div>
          )}

          {selectedVersionHistory && (
            <div className="toast" style={{ width: 440, maxHeight: "80vh", overflowY: "auto" }}>
              <b>Record version history</b>
              {selectedVersionHistory.map(version => (
                <article key={version.version} style={{ borderBottom: "1px solid #ffffff33", padding: "10px 0" }}>
                  <b>Version {version.version} · {version.status}</b>
                  <div className="small">{version.title} — {version.summary}</div>
                  <div className="small">Original author: {version.originalAuthor}{version.correctingUser ? ` · corrected by ${version.correctingUser}` : ""}</div>
                  {version.correctionReason && <div className="small">Reason: {version.correctionReason}</div>}
                </article>
              ))}
              <button className="button secondary" onClick={() => setSelectedVersionHistory(null)}>Close</button>
            </div>
          )}

          {incidentRecordId && (
            <div className="toast" style={{ width: 440 }}>
              <b>Report incorrect clinical information</b>
              <p className="small">A report records a concern; it does not automatically assign liability.</p>
              <select value={incidentCategory} onChange={event => setIncidentCategory(event.target.value)}>
                <option value="WRONG_MEDICATION">Wrong medication</option><option value="WRONG_DOSAGE">Wrong dosage</option><option value="WRONG_PATIENT">Wrong patient</option><option value="INCORRECT_LAB_RESULT">Incorrect lab result</option><option value="INCORRECT_REPORT">Incorrect report</option><option value="PRESCRIPTION_ERROR">Prescription error</option><option value="DISPENSING_ERROR">Dispensing error</option><option value="LABORATORY_ERROR">Laboratory error</option><option value="OTHER">Other</option>
              </select>
              <textarea rows={4} value={incidentDescription} onChange={event => setIncidentDescription(event.target.value)} placeholder="Describe the issue" />
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button className="button" disabled={!incidentDescription.trim()} onClick={reportIncident}>Submit report</button>
                <button className="button secondary" onClick={() => setIncidentRecordId("")}>Cancel</button>
              </div>
            </div>
          )}
          {toast && !incidentRecordId && !selectedVersionHistory && <div className="toast">{toast}</div>}
        </section>
      </div>
    </main>
  );
}
