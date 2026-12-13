import { useEffect, useMemo, useState } from "react";
import { supabase, isSupabaseConfigured } from "./lib/supabase.js";
import {
  Activity, AlertTriangle, Boxes, ClipboardList, LayoutDashboard, Plus,
  Search, ShoppingCart, Truck, X, LogOut, RefreshCw, Trash2
} from "lucide-react";

const money = (value) => new Intl.NumberFormat("en-MW", {
  style: "currency", currency: "MWK", maximumFractionDigits: 0
}).format(Number(value || 0));

const today = new Date();
const dateLabel = (date) => new Date(date + "T00:00:00").toLocaleDateString("en-GB");
const daysUntil = (date) => Math.ceil((new Date(date + "T00:00:00") - new Date(new Date().toDateString())) / 86400000);

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!isSupabaseConfigured) { setChecking(false); return; }
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message);
      setSession(data?.session ?? null);
      setChecking(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setChecking(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const submitAuth = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "signup") {
        const { error: authError } = await supabase.auth.signUp({
          email, password, options: { data: { full_name: fullName } }
        });
        if (authError) throw authError;
        setMessage("Account created. Check your email if confirmation is required. The store owner must assign your account to a store before access is available.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
      }
    } catch (err) { setError(err.message || "Unable to complete sign-in."); }
    finally { setBusy(false); }
  };

  if (!isSupabaseConfigured) return <div className="auth-page"><div className="auth-card">
    <div className="brand-mark auth-mark">+</div><h1>CHONDE MEDICAL STORE</h1>
    <p>Database connection is not configured.</p>
    <ol><li>Create a local <code>.env.local</code> file using <code>.env.example</code>.</li><li>Set your Supabase Project URL and publishable key.</li><li>Run <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li><li>Restart the development server.</li></ol>
    <p className="auth-help">Never put a Supabase service-role or secret key in this website.</p>
  </div></div>;
  if (checking) return <div className="auth-page"><div className="auth-card">Loading secure sign-in…</div></div>;
  if (!session) return <div className="auth-page"><form className="auth-card" onSubmit={submitAuth}>
    <div className="brand-mark auth-mark">+</div><h1>CHONDE MEDICAL STORE</h1><p>Sign in to your store workspace.</p>
    {mode === "signup" && <label>Full name<input required value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name"/></label>}
    <label>Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label>
    <label>Password<input required type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"}/></label>
    {error && <div className="auth-error">{error}</div>}{message && <div className="auth-message">{message}</div>}
    <button className="primary-button auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
    <button type="button" className="auth-switch" onClick={()=>{setMode(mode==="signin"?"signup":"signin");setError("");setMessage("");}}>{mode==="signin" ? "Need an account? Create one" : "Already registered? Sign in"}</button>
    <small>Access is restricted to registered store staff.</small>
  </form></div>;
  return <StoreApp session={session} onSignOut={() => supabase.auth.signOut()} />;
}

function StoreApp({ session, onSignOut }) {
  const [storeId, setStoreId] = useState(null);
  const [storeName, setStoreName] = useState("CHONDE MEDICAL STORE");
  const [medicines, setMedicines] = useState([]);
  const [sales, setSales] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [showWriteOff, setShowWriteOff] = useState(false);
  const [writeOffForm, setWriteOffForm] = useState({ batchId: "", reason: "damaged", quantity: "1", notes: "" });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState("Overview");
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", category: "", batch: "", packs: "0", loose: "0", unitsPerPack: "10", packLabel: "pack", unitLabel: "tablet", reorder: "0", expiry: "", price: "", supplier: "" });

  const notify = (text) => { setNotice(text); window.setTimeout(() => setNotice(""), 3500); };

  const loadData = async () => {
    setLoading(true); setError("");
    try {
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("store_id, role").eq("id", session.user.id).single();
      if (profileError) throw profileError;
      if (!profile?.store_id) {
        setStoreId(null); setMedicines([]); setSales([]); setSuppliers([]);
        setError("Your account has not been assigned to a store yet. Ask the store owner to complete the setup in Supabase.");
        return;
      }
      setStoreId(profile.store_id);
      const [storeResult, medicineResult, supplierResult, salesResult, adjustmentResult] = await Promise.all([
        supabase.from("stores").select("name").eq("id", profile.store_id).single(),
        supabase.from("medicines").select("id,name,category,unit_label,pack_label,units_per_pack,reorder_level,unit_price,supplier_id,suppliers(name),batches(id,batch_number,quantity,expiry_date,purchase_price)").eq("store_id", profile.store_id).order("name"),
        supabase.from("suppliers").select("id,name,phone,email,address").eq("store_id", profile.store_id).order("name"),
        supabase.from("sales").select("id,total_amount,created_at,sale_items(quantity,unit_price,medicines(name),batches(batch_number))").eq("store_id", profile.store_id).order("created_at", { ascending: false }).limit(200),
        supabase.from("stock_adjustments").select("id,reason,quantity,notes,created_at,batches(batch_number),medicines(name)").eq("store_id", profile.store_id).order("created_at", { ascending: false }).limit(200)
      ]);
      for (const result of [storeResult, medicineResult, supplierResult, salesResult, adjustmentResult]) if (result.error) throw result.error;
      setStoreName(storeResult.data.name);
      const rows = [];
      for (const med of medicineResult.data || []) {
        const batches = med.batches || [];
        if (!batches.length) rows.push({ id: med.id, medicineId: med.id, name: med.name, category: med.category || "", batch: "—", batchId: null, quantity: 0, unitLabel: med.unit_label || "unit", packLabel: med.pack_label || "pack", unitsPerPack: med.units_per_pack || 1, reorder: med.reorder_level, expiry: "9999-12-31", price: Number(med.unit_price), supplier: med.suppliers?.name || "—" });
        else for (const batch of batches) rows.push({
          id: batch.id, medicineId: med.id, name: med.name, category: med.category || "",
          batch: batch.batch_number, batchId: batch.id, quantity: batch.quantity,
          unitLabel: med.unit_label || "unit", packLabel: med.pack_label || "pack", unitsPerPack: med.units_per_pack || 1,
          reorder: med.reorder_level, expiry: batch.expiry_date, price: Number(med.unit_price),
          supplier: med.suppliers?.name || "—"
        });
      }
      setMedicines(rows);
      setSuppliers(supplierResult.data || []);
      setAdjustments(adjustmentResult.data || []);
      setSales((salesResult.data || []).flatMap(sale => (sale.sale_items || []).map(item => ({
        id: item.id, saleId: sale.id, medicine: item.medicines?.name || "Medicine",
        batch: item.batches?.batch_number || "—", quantity: item.quantity,
        amount: Number(item.unit_price) * item.quantity, date: sale.created_at
      }))));
    } catch (err) {
      setError(err.message || "Unable to load store data.");
    } finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, [session.user.id]);

  const lowStock = medicines.filter(m => m.batchId && m.quantity <= m.reorder);
  const expiring = medicines.filter(m => m.batchId && daysUntil(m.expiry) >= 0 && daysUntil(m.expiry) <= 90);
  const expired = medicines.filter(m => m.batchId && daysUntil(m.expiry) < 0);
  const filtered = useMemo(() => medicines.filter(m => [m.name,m.category,m.batch,m.supplier].join(" ").toLowerCase().includes(query.toLowerCase())), [medicines,query]);

  const addMedicine = async (event) => {
    event.preventDefault(); if (!storeId) return;
    setSaving(true); setError("");
    try {
      let supplierId = null;
      const supplierName = form.supplier.trim();
      if (supplierName) {
        const { data: supplier, error: supplierError } = await supabase.from("suppliers")
          .upsert({ store_id: storeId, name: supplierName }, { onConflict: "store_id,name" })
          .select("id").single();
        if (supplierError) throw supplierError;
        supplierId = supplier.id;
      }
      const { data: medicine, error: medicineError } = await supabase.from("medicines").insert({
        store_id: storeId, name: form.name.trim(), category: form.category.trim(),
        reorder_level: Number(form.reorder), unit_price: Number(form.price), supplier_id: supplierId,
        unit_label: form.unitLabel.trim() || "unit", pack_label: form.packLabel.trim() || "pack", units_per_pack: Number(form.unitsPerPack)
      }).select("id").single();
      if (medicineError) throw medicineError;
      const { error: batchError } = await supabase.from("batches").insert({
        store_id: storeId, medicine_id: medicine.id, batch_number: form.batch.trim(),
        quantity: Number(form.packs) * Number(form.unitsPerPack) + Number(form.loose), expiry_date: form.expiry
      });
      if (batchError) {
        await supabase.from("medicines").delete().eq("id", medicine.id).eq("store_id", storeId);
        throw batchError;
      }
      setForm({ name:"",category:"",batch:"",packs:"0",loose:"0",unitsPerPack:"10",packLabel:"pack",unitLabel:"tablet",reorder:"0",expiry:"",price:"",supplier:"" });
      setShowForm(false); notify("Medicine and batch saved to Supabase.");
      await loadData();
    } catch (err) { setError(err.message || "Unable to save medicine."); }
    finally { setSaving(false); }
  };

  const dispense = async (medicine) => {
    if (!medicine.batchId || medicine.quantity < 1 || daysUntil(medicine.expiry) < 0) {
      notify("Cannot dispense: choose an available, unexpired batch."); return;
    }
    setSaving(true); setError("");
    try {
      const { error: dispenseError } = await supabase.rpc("dispense_batch", { p_batch_id: medicine.batchId, p_quantity: 1 });
      if (dispenseError) throw dispenseError;
      notify("Dispensing recorded and batch stock updated.");
      await loadData();
    } catch (err) { setError(err.message || "Unable to record dispensing."); }
    finally { setSaving(false); }
  };

  const recordWriteOff = async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const { error: adjustmentError } = await supabase.rpc("write_off_batch", {
        p_batch_id: writeOffForm.batchId, p_quantity: Number(writeOffForm.quantity),
        p_reason: writeOffForm.reason, p_notes: writeOffForm.notes.trim()
      });
      if (adjustmentError) throw adjustmentError;
      setShowWriteOff(false); setWriteOffForm({ batchId: "", reason: "damaged", quantity: "1", notes: "" });
      notify("Stock write-off recorded and available quantity updated."); await loadData();
    } catch (err) { setError(err.message || "Unable to record stock write-off."); }
    finally { setSaving(false); }
  };

  const nav = [
    { label:"Overview",icon:LayoutDashboard },{ label:"Inventory",icon:Boxes },
    { label:"Expiry & Damage",icon:Trash2 },
    { label:"Dispensing",icon:ShoppingCart },{ label:"Suppliers",icon:Truck },
    { label:"Reports",icon:ClipboardList }
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">+</div><div><strong>{storeName}</strong><span>Management system</span></div></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(({label,icon:Icon})=><button key={label} className={page===label?"nav-item active":"nav-item"} onClick={()=>setPage(label)}><Icon size={18}/>{label}</button>)}</nav>
      <div className="sidebar-foot"><div className="status-dot"/>{loading?"Syncing…":"Supabase connected"} <span>v0.2</span></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="eyebrow">PHARMACY OPERATIONS</span><h1>{page}</h1></div><div className="top-actions"><span className="today">{today.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</span><button className="signout-button" onClick={onSignOut}><LogOut size={15}/> Sign out</button></div></header>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <div className="notice"><Activity size={16}/>{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}
      {loading ? <section className="panel"><p>Loading your store data from Supabase…</p></section> : storeId && <>
        {page==="Overview" && <>
          <section className="welcome"><div><p className="eyebrow light">YOUR DAILY SNAPSHOT</p><h2>Good day. Here's your pharmacy at a glance.</h2><p>Live stock, expiry dates and dispensing activity.</p></div><div className="welcome-icon"><Activity size={36}/></div></section>
          <section className="stats-grid">
            <Stat icon={Boxes} label="Medicine batches" value={medicines.filter(m=>m.batchId).length} note="Recorded stock batches"/>
            <Stat icon={AlertTriangle} label="Low stock" value={lowStock.length} note="At or below reorder level" warning={lowStock.length>0}/>
            <Stat icon={Activity} label="Expiring soon" value={expiring.length} note="Within the next 90 days" warning={expiring.length>0}/>
            <Stat icon={ShoppingCart} label="Dispensed today" value={sales.filter(s=>new Date(s.date).toDateString()===today.toDateString()).length} note="Recorded sale items"/>
          </section>
          <section className="content-grid">
            <div className="panel"><div className="panel-heading"><div><h3>Stock alerts</h3><p>Items that need your attention</p></div><button className="text-button" onClick={()=>setPage("Inventory")}>View inventory →</button></div>
              {lowStock.length===0&&expiring.length===0&&expired.length===0?<Empty text="No stock alerts at the moment."/>:<div className="alert-list">
                {lowStock.map(m=><div className="alert-row" key={"low"+m.id}><span className="alert-icon amber"><AlertTriangle size={17}/></span><div className="alert-copy"><strong>{m.name}</strong><span>Low stock · {m.quantity} units remaining (reorder at {m.reorder})</span></div><span className="pill amber-pill">Restock</span></div>)}
                {expiring.map(m=><div className="alert-row" key={"exp"+m.id}><span className="alert-icon blue"><Activity size={17}/></span><div className="alert-copy"><strong>{m.name}</strong><span>Expires {dateLabel(m.expiry)} · {daysUntil(m.expiry)} days left</span></div><span className="pill blue-pill">Expiry</span></div>)}
                {expired.map(m=><div className="alert-row" key={"old"+m.id}><span className="alert-icon red"><AlertTriangle size={17}/></span><div className="alert-copy"><strong>{m.name}</strong><span>Expired on {dateLabel(m.expiry)}</span></div><span className="pill red-pill">Expired</span></div>)}
              </div>}
            </div>
            <div className="panel"><div className="panel-heading"><div><h3>Recent dispensing</h3><p>Latest recorded items</p></div><button className="text-button" onClick={()=>setPage("Dispensing")}>View all →</button></div>
              {sales.length===0?<Empty text="No dispensing transactions yet."/>:<div className="recent-list">{sales.slice(0,5).map(s=><div className="recent-row" key={s.id}><div className="medicine-avatar">Rx</div><div className="recent-copy"><strong>{s.medicine}</strong><span>{new Date(s.date).toLocaleString()}</span></div><b>{money(s.amount)}</b></div>)}</div>}
            </div>
          </section>
        </>}
        {page==="Inventory" && <section className="panel table-panel"><div className="panel-heading inventory-heading"><div><h3>Medicine inventory</h3><p>Manage medicine quantities, batches and expiry dates.</p></div><button className="primary-button" onClick={()=>setShowForm(true)}><Plus size={17}/> Add medicine</button></div>
          <div className="table-tools"><div className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search medicines, batches or suppliers..."/></div><span>{filtered.length} batches / records</span><button className="small-action" onClick={loadData}><RefreshCw size={14}/> Refresh</button></div>
          <div className="table-wrap"><table><thead><tr><th>MEDICINE</th><th>BATCH</th><th>STOCK (PACKS + SINGLES)</th><th>REORDER AT</th><th>EXPIRY DATE</th><th>UNIT PRICE</th><th>STATUS</th><th/></tr></thead><tbody>
            {filtered.map(m=><tr key={m.id}><td><strong>{m.name}</strong><small>{m.category} · {m.supplier}</small></td><td>{m.batch}</td><td><strong>{Math.floor(m.quantity / m.unitsPerPack)} {m.packLabel}</strong><small>{m.quantity % m.unitsPerPack} {m.unitLabel} · {m.quantity} total {m.unitLabel}s</small></td><td>{m.reorder} {m.unitLabel}s</td><td>{m.batchId?dateLabel(m.expiry):"No batch"}</td><td>{money(m.price)}</td><td>{!m.batchId?<span className="pill blue-pill">No batch</span>:daysUntil(m.expiry)<0?<span className="pill red-pill">Expired</span>:m.quantity<=m.reorder?<span className="pill amber-pill">Low stock</span>:daysUntil(m.expiry)<=90?<span className="pill blue-pill">Expiring</span>:<span className="pill green-pill">In stock</span>}</td><td><button className="small-action" disabled={saving||!m.batchId||m.quantity<1||daysUntil(m.expiry)<0} onClick={()=>dispense(m)}>Dispense 1</button></td></tr>)}
            {filtered.length===0&&<tr><td colSpan="8"><Empty text="No medicines match your search."/></td></tr>}
          </tbody></table></div>
        </section>}
        {page==="Dispensing" && <section className="panel table-panel"><div className="panel-heading"><div><h3>Dispensing records</h3><p>Recorded medicine issues and sales.</p></div><button className="small-action" onClick={loadData}><RefreshCw size={14}/> Refresh</button></div>
          {sales.length===0?<Empty text="No dispensing records yet. Use Inventory to record a dispense."/>:<div className="table-wrap"><table><thead><tr><th>DATE & TIME</th><th>MEDICINE</th><th>BATCH</th><th>QUANTITY</th><th>AMOUNT</th></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td>{new Date(s.date).toLocaleString()}</td><td><strong>{s.medicine}</strong></td><td>{s.batch}</td><td>{s.quantity}</td><td>{money(s.amount)}</td></tr>)}</tbody></table></div>}
        </section>}
        {page==="Suppliers" && <section className="panel"><div className="panel-heading"><div><h3>Suppliers</h3><p>Supplier records saved in your store database.</p></div></div>
          {suppliers.length===0?<Empty text="No suppliers recorded yet. Add a medicine with a supplier name to create one."/>:<div className="supplier-grid">{suppliers.map(s=><div className="supplier-card" key={s.id}><div className="supplier-icon"><Truck size={20}/></div><strong>{s.name}</strong><span>{s.phone||s.email||"Contact details not added"}</span></div>)}</div>}
        </section>}
        {page==="Expiry & Damage" && <section className="panel table-panel">
          <div className="panel-heading"><div><h3>Expiry and damaged stock control</h3><p>Identify expired medicines and record damaged stock write-offs.</p></div><button className="primary-button" onClick={()=>{setWriteOffForm({...writeOffForm,reason:"damaged"});setShowWriteOff(true);}}><Plus size={16}/> Record damaged stock</button></div>
          <div className="stock-control-grid"><div className="stock-control-card"><h4>Expired batches</h4><p>Expired stock must not be dispensed. Verify stock physically before writing it off.</p>
            {expired.length===0?<Empty text="No expired batches found."/>:<div className="table-wrap"><table><thead><tr><th>MEDICINE</th><th>BATCH</th><th>EXPIRED</th><th>STOCK</th><th/></tr></thead><tbody>{expired.map(m=><tr key={m.id}><td><strong>{m.name}</strong></td><td>{m.batch}</td><td>{dateLabel(m.expiry)}</td><td>{m.quantity} {m.unitLabel}</td><td><button className="small-action" disabled={saving||m.quantity<1} onClick={()=>{setWriteOffForm({batchId:m.batchId,reason:"expired",quantity:String(m.quantity),notes:"Expired stock verified for write-off"});setShowWriteOff(true);}}>Write off</button></td></tr>)}</tbody></table></div>}
          </div><div className="stock-control-card"><h4>Recent damaged / expired write-offs</h4><p>History of stock removed from available inventory.</p>
            {adjustments.length===0?<Empty text="No stock write-offs recorded yet."/>:<div className="table-wrap"><table><thead><tr><th>DATE</th><th>MEDICINE</th><th>REASON</th><th>QUANTITY</th><th>NOTES</th></tr></thead><tbody>{adjustments.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleDateString()}</td><td>{a.medicines?.name||"Medicine"}</td><td><span className={a.reason==="expired"?"pill red-pill":"pill amber-pill"}>{a.reason}</span></td><td>{a.quantity}</td><td>{a.notes||"—"}</td></tr>)}</tbody></table></div>}
          </div></div></section>}
        {page==="Reports" && <section className="stats-grid report-stats"><Stat icon={ShoppingCart} label="Recorded sales value" value={money(sales.reduce((sum,s)=>sum+s.amount,0))} note="Loaded sale items"/><Stat icon={AlertTriangle} label="Expired batches" value={expired.length} note="Require quarantine and review" warning={expired.length>0}/><Stat icon={Boxes} label="Total units in stock" value={medicines.reduce((sum,m)=>sum+m.quantity,0)} note="Across all loaded batches"/></section>}
      </>}
      {showForm && <div className="modal-backdrop" onClick={()=>!saving&&setShowForm(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><h3>Add medicine batch</h3><p>Enter the medicine and batch details.</p></div><button className="icon-button" onClick={()=>setShowForm(false)}><X size={20}/></button></div><form onSubmit={addMedicine} className="medicine-form">
        {[["name","Medicine name","text"],["category","Category","text"],["batch","Batch number","text"],["packLabel","Packaging name (e.g. box)","text"],["unitLabel","Single unit name (e.g. tablet)","text"],["unitsPerPack","Singles in one pack","number"],["packs","Number of full packs","number"],["loose","Extra loose singles","number"],["reorder","Reorder level (single units)","number"],["expiry","Expiry date","date"],["price","Price per single unit (MWK)","number"],["supplier","Supplier","text"]].map(([key,label,type])=><label key={key}>{label}<input required type={type} min={type==="number"?(key==="unitsPerPack"?"1":"0"):undefined} step={key==="price"?"0.01":"1"} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
        <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving?"Saving…":"Save medicine"}</button></div>
      </form></div></div>}
      {showWriteOff && <div className="modal-backdrop" onClick={()=>!saving&&setShowWriteOff(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><h3>Record stock write-off</h3><p>Damaged or expired stock is removed from available batch quantity.</p></div><button className="icon-button" onClick={()=>setShowWriteOff(false)}><X size={20}/></button></div><form onSubmit={recordWriteOff} className="medicine-form">
        <label>Batch<select required value={writeOffForm.batchId} onChange={e=>setWriteOffForm({...writeOffForm,batchId:e.target.value})}><option value="">Choose batch</option>{medicines.filter(m=>m.batchId&&m.quantity>0).map(m=><option key={m.batchId} value={m.batchId}>{m.name} · {m.batch} · {m.quantity} {m.unitLabel}</option>)}</select></label>
        <label>Reason<select value={writeOffForm.reason} onChange={e=>setWriteOffForm({...writeOffForm,reason:e.target.value})}><option value="damaged">Damaged</option><option value="expired">Expired</option></select></label>
        <label>Quantity in single units<input required type="number" min="1" step="1" value={writeOffForm.quantity} onChange={e=>setWriteOffForm({...writeOffForm,quantity:e.target.value})}/></label>
        <label>Notes<input value={writeOffForm.notes} onChange={e=>setWriteOffForm({...writeOffForm,notes:e.target.value})} placeholder="Describe the damage or verification"/></label>
        <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setShowWriteOff(false)}>Cancel</button><button type="submit" className="primary-button" disabled={saving||!writeOffForm.batchId}>{saving?"Saving…":"Confirm write-off"}</button></div>
      </form></div></div>}
      <footer className="footer">CHONDE MEDICAL STORE <span>·</span> Supabase-backed workspace. Verify all stock records before operational use.</footer>
    </main>
  </div>;
}

function Stat({icon:Icon,label,value,note,warning}) {
  return <div className="stat-card"><div className={warning?"stat-icon warning":"stat-icon"}><Icon size={19}/></div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-note">{note}</span></div>;
}
function Empty({text}) { return <div className="empty-state">{text}</div>; }
