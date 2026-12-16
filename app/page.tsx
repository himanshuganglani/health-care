"use client";

import { useState } from "react";
import { HeartPulse, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";

type ApiResponse = Record<string, unknown>;

async function apiResponse(response: Response): Promise<ApiResponse> {
  const text = await response.text();
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data === "object" && data !== null && !Array.isArray(data)) {
      return data as ApiResponse;
    }
  } catch {
    return {
      message: response.ok
        ? "The sign-in service returned an invalid response."
        : `The sign-in service is unavailable (HTTP ${response.status}). Please try again.`
    };
  }
  return { message: "The sign-in service returned an invalid response." };
}

export default function Home() {
  const [mode, setMode] = useState<"password" | "email">("password");
  const [username, setUsername] = useState("sunita");
  const [password, setPassword] = useState("sunita123");
  const [email, setEmail] = useState("sunita@example.test");
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState("");

  function redirect(user: unknown) {
    if (typeof user !== "object" || user === null || !("role" in user) || typeof user.role !== "string") {
      throw new Error("The sign-in service returned an invalid account.");
    }
    window.location.href = user.role === "PATIENT" ? "/patient" : user.role === "DOCTOR" ? "/doctor" : user.role === "LAB" ? "/lab" : "/clinic";
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      const data = await apiResponse(response);
      if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "Invalid credentials");
      redirect(data.user);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to login"); }
  }

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setDemoOtp("");
    try {
      const response = await fetch("/api/auth/passwordless/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const data = await apiResponse(response);
      if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "Unable to send a sign-in code");
      if (data.deliveryStatus === "NOT_SENT") throw new Error("No verified account was found for this email.");
      setOtpSent(true);
      setDemoOtp(typeof data.demoOtp === "string" ? data.demoOtp : "");
      if (data.deliveryStatus === "CONFIRMED") setError("A sign-in code was accepted by the configured email provider.");
      else if (data.deliveryStatus === "DEMO_ONLY") setError("Demo only: no email was sent. Use the test code shown below.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to send a sign-in code"); }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/auth/passwordless/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp })
      });
      const data = await apiResponse(response);
      if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "Unable to verify sign-in code");
      redirect(data.user);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to verify sign-in code"); }
  }

  const accounts = [
    ["sunita", "sunita123", "Patient"], ["doctor-a", "doctor123", "Doctor A"], ["doctor-b", "doctor123", "Doctor B"], ["clinic", "clinic123", "Clinic"], ["lab", "lab123", "Lab"]
  ];
  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-card">
          <div className="brand" style={{ marginBottom: 44 }}><span className="brand-mark"><HeartPulse size={22}/></span> SehatLink</div>
          <p className="eyebrow">Secure health wallet</p><h1>Welcome back</h1><p className="muted" style={{ marginBottom: 28 }}>Sign in to manage or access health records.</p>
          {mode === "password" ? <form onSubmit={login}>
            <div className="field" style={{ marginBottom: 14 }}><label>Username</label><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="sunita"/></div>
            <div className="field" style={{ marginBottom: 18 }}><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••"/></div>
            {error && <p style={{ color:"#a84d4d",fontSize:13 }}>{error}</p>}
            <button className="button" style={{ width:"100%",display:"flex",justifyContent:"center",gap:8 }}><LockKeyhole size={16}/>Sign in securely</button>
            <button type="button" className="side-link" style={{ marginTop: 12, border: 0, background: "transparent", cursor: "pointer" }} onClick={() => { setError(""); setMode("email"); }}>Sign in with email code</button>
          </form> : <form onSubmit={otpSent ? verifyOtp : sendOtp}>
            <div className="field" style={{ marginBottom: 14 }}><label>Email address</label><input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={otpSent}/></div>
            {otpSent && <div className="field" style={{ marginBottom: 14 }}><label>Six-digit sign-in code</label><input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} required pattern="[0-9]{6}"/></div>}
            {error && <p style={{ color:"#a84d4d",fontSize:13 }}>{error}</p>}
            {demoOtp && <p className="small" role="status">Demo email inbox code (test only): <b>{demoOtp}</b></p>}
            <button className="button" style={{ width:"100%",display:"flex",justifyContent:"center",gap:8 }}><LockKeyhole size={16}/>{otpSent ? "Verify and sign in" : "Send sign-in code"}</button>
            <button type="button" className="side-link" style={{ marginTop: 12, border: 0, background: "transparent", cursor: "pointer" }} onClick={() => { setError(""); setMode("password"); setOtpSent(false); setOtp(""); setDemoOtp(""); }}>Use password instead</button>
          </form>}
          <div style={{ marginTop:24,borderTop:"1px solid #edf1f2",paddingTop:18 }}>
            <p className="small muted">Demo accounts</p>
            {accounts.map(a => <button key={a[0]} type="button" onClick={()=>{setUsername(a[0]);setPassword(a[1]);}} className="side-link" style={{ width:"100%",border:0,background:"white",cursor:"pointer",justifyContent:"space-between" }}><span><b>{a[2]}</b> — {a[0]}</span><span className="small muted">{a[1]}</span></button>)}
          </div>
        </div>
      </section>
      <section className="login-art">
        <div className="medical-orb"/>
        <div className="login-art-content">
          <div className="pill blue"><ShieldCheck size={14}/>&nbsp; Patient-controlled consent</div>
          <h2>Your health history.<br/>Wherever care happens.</h2>
          <p style={{ color:"#55717f",fontSize:17,maxWidth:470 }}>Share only what is needed, with the providers you choose—and revoke access whenever you want.</p>
          <div style={{ display:"flex",gap:18,marginTop:28 }}><div className="card" style={{ width:180 }}><UserRound size={20} color="#15969A"/><b style={{ display:"block",marginTop:8 }}>Portable records</b><span className="small muted">One patient wallet</span></div><div className="card" style={{ width:180 }}><ShieldCheck size={20} color="#15969A"/><b style={{ display:"block",marginTop:8 }}>Explicit consent</b><span className="small muted">Patient reviews and chooses</span></div></div>
        </div>
      </section>
    </main>
  );
}
