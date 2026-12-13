import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Boxes, ClipboardList, LayoutDashboard, Plus, Search, ShoppingCart, Truck, X } from "lucide-react";

const initialMedicines = [
  { id: 1, name: "Paracetamol 500mg", category: "Analgesic", batch: "PCM2408", quantity: 240, reorder: 50, expiry: "2027-08-30", price: 150, supplier: "MedSupply Ltd" },
  { id: 2, name: "Amoxicillin 500mg", category: "Antibiotic", batch: "AMX2511", quantity: 32, reorder: 40, expiry: "2027-11-15", price: 850, supplier: "HealthPlus" },
  { id: 3, name: "ORS Sachets", category: "Rehydration", batch: "ORS2602", quantity: 18, reorder: 30, expiry: "2027-02-28", price: 300, supplier: "MedSupply Ltd" },
  { id: 4, name: "Cetirizine 10mg", category: "Antihistamine", batch: "CTZ2507", quantity: 96, reorder: 25, expiry: "2026-12-28", price: 220, supplier: "CareChem" },
  { id: 5, name: "Metformin 500mg", category: "Antidiabetic", batch: "MET2505", quantity: 120, reorder: 40, expiry: "2028-05-31", price: 400, supplier: "HealthPlus" },
];

const money = (value) => new Intl.NumberFormat("en-MW", { style: "currency", currency: "MWK", maximumFractionDigits: 0 }).format(value);
const today = new Date();
const daysUntil = (date) => Math.ceil((new Date(date + "T00:00:00") - new Date(today.toDateString())) / 86400000);

export default function App() {
  const [medicines, setMedicines] = useState(() => {
    try { return JSON.parse(localStorage.getItem("pharmacy-medicines")) || initialMedicines; }
    catch { return initialMedicines; }
  });
  const [sales, setSales] = useState(() => {
    try { return JSON.parse(localStorage.getItem("pharmacy-sales")) || []; }
    catch { return []; }
  });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState("Overview");
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ name: "", category: "", batch: "", quantity: "", reorder: "", expiry: "", price: "", supplier: "" });

  const saveMedicines = (next) => {
    setMedicines(next);
    localStorage.setItem("pharmacy-medicines", JSON.stringify(next));
  };
  const saveSales = (next) => {
    setSales(next);
    localStorage.setItem("pharmacy-sales", JSON.stringify(next));
  };
  const lowStock = medicines.filter((m) => m.quantity <= m.reorder);
  const expiring = medicines.filter((m) => daysUntil(m.expiry) >= 0 && daysUntil(m.expiry) <= 90);
  const expired = medicines.filter((m) => daysUntil(m.expiry) < 0);
  const filtered = useMemo(() => medicines.filter((m) => [m.name, m.category, m.batch, m.supplier].join(" ").toLowerCase().includes(query.toLowerCase())), [medicines, query]);

  const addMedicine = (event) => {
    event.preventDefault();
    const next = [...medicines, { ...form, id: Date.now(), quantity: Number(form.quantity), reorder: Number(form.reorder), price: Number(form.price) }];
    saveMedicines(next);
    setForm({ name: "", category: "", batch: "", quantity: "", reorder: "", expiry: "", price: "", supplier: "" });
    setShowForm(false);
    setNotice("Medicine added to inventory.");
    setTimeout(() => setNotice(""), 3000);
  };

  const dispense = (medicine) => {
    if (medicine.quantity < 1 || daysUntil(medicine.expiry) < 0) {
      setNotice("Cannot dispense: stock is unavailable or the batch has expired.");
      setTimeout(() => setNotice(""), 3500);
      return;
    }
    saveMedicines(medicines.map((m) => m.id === medicine.id ? { ...m, quantity: m.quantity - 1 } : m));
    saveSales([{ id: Date.now(), medicine: medicine.name, quantity: 1, amount: medicine.price, date: new Date().toISOString() }, ...sales]);
    setNotice("One unit recorded as dispensed.");
    setTimeout(() => setNotice(""), 3000);
  };

  const nav = [
    { label: "Overview", icon: LayoutDashboard },
    { label: "Inventory", icon: Boxes },
    { label: "Dispensing", icon: ShoppingCart },
    { label: "Suppliers", icon: Truck },
    { label: "Reports", icon: ClipboardList },
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">+</div><div><strong>CHONDE MEDICAL STORE</strong><span>Management system</span></div></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(({ label, icon: Icon }) => <button key={label} className={page === label ? "nav-item active" : "nav-item"} onClick={() => setPage(label)}><Icon size={18}/>{label}</button>)}</nav>
      <div className="sidebar-foot"><div className="status-dot"/> Demo workspace <span>v0.1</span></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div><span className="eyebrow">PHARMACY OPERATIONS</span><h1>{page}</h1></div><div className="top-actions"><span className="today">{today.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span><div className="avatar">PC</div></div></header>
      {notice && <div className="notice"><Activity size={16}/>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}

      {page === "Overview" && <>
        <section className="welcome"><div><p className="eyebrow light">YOUR DAILY SNAPSHOT</p><h2>Good day. Here's your pharmacy at a glance.</h2><p>Keep track of stock, expiry dates and dispensing activity.</p></div><div className="welcome-icon"><Activity size={36}/></div></section>
        <section className="stats-grid">
          <Stat icon={Boxes} label="Medicine items" value={medicines.length} note="Products in inventory"/>
          <Stat icon={AlertTriangle} label="Low stock" value={lowStock.length} note="At or below reorder level" warning={lowStock.length > 0}/>
          <Stat icon={Activity} label="Expiring soon" value={expiring.length} note="Within the next 90 days" warning={expiring.length > 0}/>
          <Stat icon={ShoppingCart} label="Dispensed today" value={sales.filter(s => new Date(s.date).toDateString() === today.toDateString()).length} note="Recorded transactions"/>
        </section>
        <section className="content-grid">
          <div className="panel"><div className="panel-heading"><div><h3>Stock alerts</h3><p>Items that need your attention</p></div><button className="text-button" onClick={() => setPage("Inventory")}>View inventory →</button></div>
            {lowStock.length === 0 && expiring.length === 0 && expired.length === 0 ? <Empty text="No stock alerts at the moment."/> : <div className="alert-list">
              {lowStock.map(m => <div className="alert-row" key={"low"+m.id}><span className="alert-icon amber"><AlertTriangle size={17}/></span><div className="alert-copy"><strong>{m.name}</strong><span>Low stock · {m.quantity} units remaining (reorder at {m.reorder})</span></div><span className="pill amber-pill">Restock</span></div>)}
              {expiring.map(m => <div className="alert-row" key={"exp"+m.id}><span className="alert-icon blue"><Activity size={17}/></span><div className="alert-copy"><strong>{m.name}</strong><span>Expires {new Date(m.expiry+"T00:00:00").toLocaleDateString("en-GB")} · {daysUntil(m.expiry)} days left</span></div><span className="pill blue-pill">Expiry</span></div>)}
              {expired.map(m => <div className="alert-row" key={"old"+m.id}><span className="alert-icon red"><AlertTriangle size={17}/></span><div className="alert-copy"><strong>{m.name}</strong><span>Expired on {new Date(m.expiry+"T00:00:00").toLocaleDateString("en-GB")}</span></div><span className="pill red-pill">Expired</span></div>)}
            </div>}
          </div>
          <div className="panel"><div className="panel-heading"><div><h3>Recent dispensing</h3><p>Latest recorded items</p></div><button className="text-button" onClick={() => setPage("Dispensing")}>View all →</button></div>
            {sales.length === 0 ? <Empty text="No dispensing transactions yet."/> : <div className="recent-list">{sales.slice(0,5).map(s => <div className="recent-row" key={s.id}><div className="medicine-avatar">Rx</div><div className="recent-copy"><strong>{s.medicine}</strong><span>{new Date(s.date).toLocaleString()}</span></div><b>{money(s.amount)}</b></div>)}</div>}
          </div>
        </section>
      </>}

      {page === "Inventory" && <section className="panel table-panel"><div className="panel-heading inventory-heading"><div><h3>Medicine inventory</h3><p>Manage medicine quantities, batches and expiry dates.</p></div><button className="primary-button" onClick={() => setShowForm(true)}><Plus size={17}/> Add medicine</button></div>
        <div className="table-tools"><div className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search medicines, batches or suppliers..."/></div><span>{filtered.length} items</span></div>
        <div className="table-wrap"><table><thead><tr><th>MEDICINE</th><th>BATCH</th><th>QUANTITY</th><th>REORDER AT</th><th>EXPIRY DATE</th><th>UNIT PRICE</th><th>STATUS</th><th/></tr></thead><tbody>
          {filtered.map(m => <tr key={m.id}><td><strong>{m.name}</strong><small>{m.category} · {m.supplier}</small></td><td>{m.batch}</td><td><strong>{m.quantity}</strong></td><td>{m.reorder}</td><td>{new Date(m.expiry+"T00:00:00").toLocaleDateString("en-GB")}</td><td>{money(m.price)}</td><td>{daysUntil(m.expiry)<0 ? <span className="pill red-pill">Expired</span> : m.quantity<=m.reorder ? <span className="pill amber-pill">Low stock</span> : daysUntil(m.expiry)<=90 ? <span className="pill blue-pill">Expiring</span> : <span className="pill green-pill">In stock</span>}</td><td><button className="small-action" onClick={() => dispense(m)} disabled={m.quantity<1 || daysUntil(m.expiry)<0}>Dispense 1</button></td></tr>)}
          {filtered.length===0 && <tr><td colSpan="8"><Empty text="No medicines match your search."/></td></tr>}
        </tbody></table></div>
      </section>}

      {page === "Dispensing" && <section className="panel table-panel"><div className="panel-heading"><div><h3>Dispensing records</h3><p>Recorded medicine issues and sales.</p></div></div>
        {sales.length===0 ? <Empty text="No dispensing records yet. Use the Inventory page to record a dispense."/> : <div className="table-wrap"><table><thead><tr><th>DATE & TIME</th><th>MEDICINE</th><th>QUANTITY</th><th>AMOUNT</th></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td>{new Date(s.date).toLocaleString()}</td><td><strong>{s.medicine}</strong></td><td>{s.quantity}</td><td>{money(s.amount)}</td></tr>)}</tbody></table></div>}
      </section>}

      {page === "Suppliers" && <section className="panel"><div className="panel-heading"><div><h3>Suppliers</h3><p>Suppliers currently recorded against inventory items.</p></div></div><div className="supplier-grid">{[...new Set(medicines.map(m=>m.supplier).filter(Boolean))].map(s=><div className="supplier-card" key={s}><div className="supplier-icon"><Truck size={20}/></div><strong>{s}</strong><span>{medicines.filter(m=>m.supplier===s).length} medicine items</span></div>)}</div><p className="helper-text">Supplier contact details and purchase-order management are planned for a later version.</p></section>}

      {page === "Reports" && <section className="stats-grid report-stats"><Stat icon={ShoppingCart} label="Recorded sales value" value={money(sales.reduce((sum,s)=>sum+s.amount,0))} note="All recorded dispensing transactions"/><Stat icon={AlertTriangle} label="Expired batches" value={expired.length} note="Require quarantine and review" warning={expired.length>0}/><Stat icon={Boxes} label="Total units in stock" value={medicines.reduce((sum,m)=>sum+m.quantity,0)} note="Across all medicine items"/></section>}

      {showForm && <div className="modal-backdrop" onClick={() => setShowForm(false)}><div className="modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><h3>Add medicine</h3><p>Enter the medicine and batch details.</p></div><button className="icon-button" onClick={() => setShowForm(false)}><X size={20}/></button></div><form onSubmit={addMedicine} className="medicine-form">
        {[
          ["name","Medicine name","text"],["category","Category","text"],["batch","Batch number","text"],["quantity","Quantity in stock","number"],["reorder","Reorder level","number"],["expiry","Expiry date","date"],["price","Unit price (MWK)","number"],["supplier","Supplier","text"]
        ].map(([key,label,type])=><label key={key}>{label}<input required type={type} min={type==="number" ? "0" : undefined} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
        <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="primary-button">Save medicine</button></div>
      </form></div></div>}
      <footer className="footer">CHONDE MEDICAL STORE <span>·</span> Demo version — sample data is stored in this browser.</footer>
    </main>
  </div>;
}

function Stat({ icon: Icon, label, value, note, warning }) {
  return <div className="stat-card"><div className={warning ? "stat-icon warning" : "stat-icon"}><Icon size={19}/></div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-note">{note}</span></div>;
}
function Empty({ text }) { return <div className="empty-state">{text}</div>; }
