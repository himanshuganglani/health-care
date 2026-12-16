"use client";

import { useState } from "react";
import { HeartPulse, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";

export default function Home() {
  const [username, setUsername] = useState("sunita");
  const [password, setPassword] = useState("sunita123");
  const [error, setError] = useState("");
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      if (!response.ok) throw new Error("Invalid credentials");
      const data = await response.json();
      localStorage.setItem("sehatlink-user", JSON.stringify(data.user));
      window.location.href = data.user.role === "PATIENT" ? "/patient" : data.user.role === "DOCTOR" ? "/doctor" : data.user.role === "LAB" ? "/lab" : "/clinic";
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to login"); }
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
          <form onSubmit={login}>
            <div className="field" style={{ marginBottom: 14 }}><label>Username</label><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="sunita"/></div>
            <div className="field" style={{ marginBottom: 18 }}><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••"/></div>
            {error && <p style={{ color:"#a84d4d",fontSize:13 }}>{error}</p>}
            <button className="button" style={{ width:"100%",display:"flex",justifyContent:"center",gap:8 }}><LockKeyhole size={16}/>Sign in securely</button>
          </form>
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
