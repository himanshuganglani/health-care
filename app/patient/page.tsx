"use client";

import { useEffect, useState } from "react";
import { Activity, FileText, HeartPulse, History, KeyRound, LogOut, Pill, ShieldCheck, Stethoscope } from "lucide-react";

type MedicalRecord = {
  id: string;
  type: string;
  title: string;
  summary: string;
  date: string;
  clinician: string;
  category: string;
  version: number;
};

type AccessRequest = {
  id: string;
  requesterName: string;
  clinicName: string;
  purpose: string;
  status: string;
  recordIds: string[];
  categories: string[];
  recordFrom?: string | null;
  recordThrough?: string | null;
  startAt: string;
  endAt: string;
};

type AuditEvent = { id: string; action: string; details: string; at: string };
type Correction = { id: string; reason: string; correctedBy: string; correctedAt: string; previousVersion: number; newVersion: number };

const sensitiveCategories = ["MENTAL_HEALTH", "HIV_RELATED", "SEXUAL_REPRODUCTIVE_HEALTH", "OTHER_SENSITIVE"];

function displayDate(value: string) {
  return value.includes("T") ? value.slice(0, 16).replace("T", " ") : value;
}

export default function PatientPortal() {
  const [patientId, setPatientId] = useState("");
  const [patientName, setPatientName] = useState("Patient");
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [history, setHistory] = useState<AuditEvent[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [selected, setSelected] = useState<AccessRequest | null>(null);
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [incidentRecordId, setIncidentRecordId] = useState("");
  const [incidentCategory, setIncidentCategory] = useState("OTHER");
  const [incidentDescription, setIncidentDescription] = useState("");
  const [toast, setToast] = useState("");

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3500);
  };

  async function load(id: string) {
    const [recordsResponse, requestsResponse, historyResponse, correctionsResponse] = await Promise.all([
      fetch(`/api/patients/${encodeURIComponent(id)}/records`),
      fetch(`/api/patients/${encodeURIComponent(id)}/access-requests`),
      fetch(`/api/patients/${encodeURIComponent(id)}/access-history`),
      fetch(`/api/patients/${encodeURIComponent(id)}/corrections`)
    ]);
    if ([recordsResponse, requestsResponse, historyResponse, correctionsResponse].some(response => !response.ok)) {
      throw new Error("Unable to load your health wallet. Please sign in again.");
    }
    const [recordData, requestData, historyData, correctionData] = await Promise.all([
      recordsResponse.json(),
      requestsResponse.json(),
      historyResponse.json(),
      correctionsResponse.json()
    ]);
    setRecords(recordData);
    setRequests(requestData);
    setHistory(historyData);
    setCorrections(correctionData);
  }

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    async function initialize() {
      try {
        const response = await fetch("/api/auth/session");
        if (!response.ok) {
          window.location.href = "/";
          return;
        }
        const data = await response.json();
        if (!data.user.patientId) {
          window.location.href = "/";
          return;
        }
        if (!active) return;
        setPatientId(data.user.patientId);
        setPatientName(data.user.displayName);
        await load(data.user.patientId);
        timer = window.setInterval(() => {
          void load(data.user.patientId).catch(error => notify(error instanceof Error ? error.message : "Refresh failed"));
        }, 5000);
      } catch (error) {
        if (active) notify(error instanceof Error ? error.message : "Unable to load your health wallet");
      }
    }
    void initialize();
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  function reviewRequest(request: AccessRequest) {
    setSelected(request);
    setSelectedRecordIds([]);
  }

  async function approve() {
    if (!selected) return;
    if (!selectedRecordIds.length) {
      notify("Select at least one record to approve");
      return;
    }
    const response = await fetch(`/api/access-requests/${selected.id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordIds: selectedRecordIds })
    });
    if (!response.ok) {
      notify((await response.json()).message || "Approval failed");
      return;
    }
    await load(patientId);
    setSelected(null);
    notify("Consent approved for the records you selected");
  }

  async function reject() {
    if (!selected) return;
    const response = await fetch(`/api/access-requests/${selected.id}/reject`, { method: "POST" });
    if (!response.ok) {
      notify((await response.json()).message || "Unable to reject request");
      return;
    }
    await load(patientId);
    setSelected(null);
    notify("Access request rejected");
  }

  async function revoke(requestId: string) {
    const response = await fetch(`/api/consents/${requestId}/revoke`, { method: "POST" });
    if (!response.ok) {
      notify((await response.json()).message || "Unable to revoke consent");
      return;
    }
    await load(patientId);
    notify("Consent revoked");
  }

  async function reportIncident() {
    const response = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordId: incidentRecordId, category: incidentCategory, description: incidentDescription })
    });
    if (!response.ok) {
      notify((await response.json()).message || "Unable to submit the report");
      return;
    }
    setIncidentRecordId("");
    setIncidentDescription("");
    notify("Your report was submitted");
  }

  const newestFirst = [...records].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const selectableRecords = selected
    ? newestFirst.filter(record => {
        const inCategory = selected.categories.includes(record.category);
        const afterStart = !selected.recordFrom || record.date >= selected.recordFrom.slice(0, 10);
        const beforeEnd = !selected.recordThrough || record.date <= selected.recordThrough.slice(0, 10);
        return inCategory && afterStart && beforeEnd;
      })
    : [];
  const icon = (type: string) => type === "prescription" ? <Pill size={18} /> : type === "lab_report" ? <Activity size={18} /> : <Stethoscope size={18} />;

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><HeartPulse size={21} /></span>SehatLink</div>
        <nav className="nav"><a href="/patient">Patient wallet</a><a href="/patient">Care providers</a></nav>
        <div className="avatar">{patientName.split(" ").map(part => part[0]).join("").slice(0, 2)}</div>
      </header>
      <div className="layout">
        <aside className="sidebar">
          <a className="side-link active" href="/patient">⌂ &nbsp;Overview</a>
          <a className="side-link" href="/patient">◫ &nbsp;Medical timeline</a>
          <a className="side-link" href="/patient">▣ &nbsp;Prescriptions</a>
          <a className="side-link" href="/patient">◉ &nbsp;Lab reports</a>
          <a className="side-link" href="/patient">♢ &nbsp;Consent requests</a>
          <a className="side-link" href="/patient">↺ &nbsp;Access history</a>
          <button className="side-link" style={{ marginTop: 40, border: 0, background: "transparent", cursor: "pointer" }} onClick={logout}><LogOut size={16} />Sign out</button>
        </aside>
        <section className="content">
          <div className="hero">
            <div><p className="eyebrow">Patient health wallet</p><h1>Hello, {patientName}</h1><p className="muted">Your health records, all in one place</p></div>
            <span className="pill green">ID: {patientId}</span>
          </div>
          <div className="grid grid-3" style={{ marginBottom: 18 }}>
            <div className="card metric"><div className="metric-icon"><FileText /></div><div><div className="metric-value">{records.length}</div><div className="metric-label">Health records</div></div></div>
            <div className="card metric"><div className="metric-icon"><ShieldCheck /></div><div><div className="metric-value">{requests.filter(request => request.status === "ACTIVE").length}</div><div className="metric-label">Active consents</div></div></div>
            <div className="card metric"><div className="metric-icon"><KeyRound /></div><div><div className="metric-value">{requests.filter(request => request.status === "PENDING").length}</div><div className="metric-label">Pending requests</div></div></div>
          </div>

          <div className="grid grid-2">
            <div className="card">
              <div className="section-title"><h2>My medical timeline</h2><span className="small muted">Newest first</span></div>
              <div className="timeline">
                {newestFirst.map(record => (
                  <div className="timeline-item" key={record.id}>
                    <div className="record-icon">{icon(record.type)}</div>
                    <div>
                      <b style={{ fontSize: 14 }}>{record.title}</b>
                      <p className="small muted" style={{ margin: "4px 0" }}>{record.summary}</p>
                      <span className="small">{record.clinician} · version {record.version}</span>
                      <div><button className="side-link" style={{ border: 0, background: "transparent", cursor: "pointer", padding: "6px 0" }} onClick={() => setIncidentRecordId(record.id)}>Report an error</button></div>
                    </div>
                    <span className="small muted">{record.date}</span>
                  </div>
                ))}
                {newestFirst.length === 0 && <p className="small muted">No records are available in your timeline.</p>}
              </div>
            </div>

            <div>
              <div className="card" style={{ marginBottom: 18 }}>
                <div className="section-title"><h2>Consent requests</h2><span className="pill amber">{requests.length} total</span></div>
                {requests.length === 0 ? <p className="muted small">No access requests.</p> : requests.map(request => (
                  <div key={request.id} style={{ borderBottom: "1px solid #edf1f2", padding: "12px 0" }}>
                    <b>{request.requesterName}</b>
                    <div className="small muted">{request.clinicName} · {request.purpose}</div>
                    <div className="small muted">Requested categories: {request.categories.join(", ")}</div>
                    {(request.recordFrom || request.recordThrough) && <div className="small muted">Record dates: {request.recordFrom?.slice(0, 10) || "Any"} to {request.recordThrough?.slice(0, 10) || "Any"}</div>}
                    <div className="small muted">Access until {displayDate(request.endAt)}</div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                      <span className={`pill ${request.status === "ACTIVE" ? "green" : request.status === "REVOKED" || request.status === "REJECTED" || request.status === "EXPIRED" ? "red" : "amber"}`}>{request.status}</span>
                      {request.status === "PENDING" && <button className="button" onClick={() => reviewRequest(request)}>Review request</button>}
                      {request.status === "ACTIVE" && <button className="button danger" onClick={() => revoke(request.id)}>Revoke</button>}
                    </div>
                  </div>
                ))}
              </div>

              <div className="card" style={{ marginBottom: 18 }}>
                <div className="section-title"><h2>Correction history</h2><History size={17} color="#71838f" /></div>
                {corrections.length === 0 ? <p className="small muted">No record corrections.</p> : corrections.map(correction => (
                  <div className="timeline-item" key={correction.id} style={{ gridTemplateColumns: "1fr auto" }}>
                    <div><b style={{ fontSize: 13 }}>Version {correction.previousVersion} → {correction.newVersion}</b><div className="small muted">{correction.reason} · {correction.correctedBy}</div></div>
                    <span className="small muted">{displayDate(correction.correctedAt)}</span>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="section-title"><h2>Access history</h2><History size={17} color="#71838f" /></div>
                {history.slice(0, 5).map(event => (
                  <div className="timeline-item" key={event.id} style={{ gridTemplateColumns: "1fr auto" }}>
                    <div><b style={{ fontSize: 13 }}>{event.action.replaceAll("_", " ")}</b><div className="small muted">{event.details}</div></div>
                    <span className="small muted">{displayDate(event.at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {selected && (
            <div className="toast" style={{ width: 440, maxHeight: "80vh", overflowY: "auto" }}>
              <b>Review access request</b>
              <p className="small" style={{ opacity: 0.85 }}>
                {selected.requesterName} at {selected.clinicName}<br />
                Purpose: {selected.purpose}<br />
                Requested categories: {selected.categories.join(", ")}<br />
                Access until: {displayDate(selected.endAt)}
              </p>
              {selectableRecords.some(record => selected.categories.includes(record.category) && sensitiveCategories.includes(record.category)) && (
                <p className="small"><b>Sensitive records:</b> choose each record deliberately. Only records you select will be shared.</p>
              )}
              <div className="small">
                <b>Select records to share ({selectedRecordIds.length} selected):</b>
                {selectableRecords.map(record => (
                  <label key={record.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "8px 0", borderBottom: "1px solid #ffffff33" }}>
                    <input
                      type="checkbox"
                      checked={selectedRecordIds.includes(record.id)}
                      onChange={() => setSelectedRecordIds(current => current.includes(record.id) ? current.filter(id => id !== record.id) : [...current, record.id])}
                    />
                    <span>{record.title} <span style={{ opacity: 0.8 }}>({record.category})</span></span>
                  </label>
                ))}
                {selectableRecords.length === 0 && <p className="muted">No records match the requested categories and date range.</p>}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button className="button secondary" onClick={() => setSelectedRecordIds(selectableRecords.map(record => record.id))}>Select all eligible</button>
                <button className="button" disabled={!selectedRecordIds.length} onClick={approve}>Approve selected</button>
                <button className="button secondary" onClick={reject}>Reject</button>
              </div>
            </div>
          )}

          {incidentRecordId && (
            <div className="toast" style={{ width: 440 }}>
              <b>Report an error</b>
              <p className="small">This report is reviewed by the responsible provider. Filing it does not assign liability.</p>
              <label className="field"><span>Incident type</span>
                <select value={incidentCategory} onChange={event => setIncidentCategory(event.target.value)}>
                  <option value="WRONG_MEDICATION">Wrong medication</option>
                  <option value="WRONG_DOSAGE">Wrong dosage</option>
                  <option value="WRONG_PATIENT">Wrong patient</option>
                  <option value="INCORRECT_LAB_RESULT">Incorrect lab result</option>
                  <option value="INCORRECT_REPORT">Incorrect report</option>
                  <option value="PRESCRIPTION_ERROR">Prescription error</option>
                  <option value="DISPENSING_ERROR">Dispensing error</option>
                  <option value="LABORATORY_ERROR">Laboratory error</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
              <textarea rows={4} value={incidentDescription} onChange={event => setIncidentDescription(event.target.value)} placeholder="Describe the issue" />
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button className="button" disabled={!incidentDescription.trim()} onClick={reportIncident}>Submit report</button>
                <button className="button secondary" onClick={() => setIncidentRecordId("")}>Cancel</button>
              </div>
            </div>
          )}

          {toast && !selected && !incidentRecordId && <div className="toast">{toast}</div>}
        </section>
      </div>
    </main>
  );
}
