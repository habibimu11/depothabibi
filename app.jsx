import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Bell, Check, ChevronDown,
  Clock3, Droplets, FileClock, Filter, Home, LogOut, Menu, Package, Plus, ImagePlus, ShoppingCart, Store, Sun, Moon, Lock,
  RefreshCw, Search, Settings, ShoppingBag, Truck, Users, Wallet, X, CircleAlert
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip,
  XAxis, YAxis
} from 'recharts';
import {
  createOrder, getCustomers, getOrders, getProducts, logout, saveCustomer,
  saveProduct, subscribeOrders, updateOrder, getSession, getProfile, subscribeAuth,
  isSupabaseConfigured
} from './data.js';

const money = n => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n||0));
const dateLabel = d => new Date(d).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'});
const timeLabel = d => new Date(d).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
const statuses = ['Baru','Dikonfirmasi','Diproses','Siap Diantar','Selesai','Dibatalkan'];
const statusClass = s => 'status status-'+s.toLowerCase().replaceAll(' ','-');
const todayStart = () => {const d=new Date();d.setHours(0,0,0,0);return d;};
const configName = import.meta.env.VITE_DEPOT_NAME || 'Galon Air Minum Haradin';

function App(){
  const [page,setPage]=useState('store');
  const [orders,setOrders]=useState([]);
  const [products,setProducts]=useState([]);
  const [customers,setCustomers]=useState([]);
  const [loading,setLoading]=useState(true);
  const [session,setSession]=useState(null);
  const [profile,setProfile]=useState(null);
  const [adminPassOpen,setAdminPassOpen]=useState(false);
  const [adminUnlocked,setAdminUnlocked]=useState(false);
  const [theme,setTheme]=useState(()=>localStorage.getItem('depotku-theme')||'light');
  const [menuOpen,setMenuOpen]=useState(false);
  const [toast,setToast]=useState('');
  const [search,setSearch]=useState('');
  const [dateFilter,setDateFilter]=useState('today');
  const [orderModal,setOrderModal]=useState(false);
  const [productModal,setProductModal]=useState(false);
  const [selectedOrder,setSelectedOrder]=useState(null);
  const [refreshKey,setRefreshKey]=useState(0);
  const [qris,setQris]=useState(()=>{try{return JSON.parse(localStorage.getItem('depotku-qris')||'{\"enabled\":false,\"image\":\"\",\"merchant\":\"Galon Air Minum Haradin\"}')}catch{return {enabled:false,image:'',merchant:'Galon Air Minum Haradin'}}});
  const [checkoutProduct,setCheckoutProduct]=useState(null);
  const isStaff=adminUnlocked||!!session?.user;

  async function refresh(){
    try{
      const p=await getProducts();
      setProducts(p);
      if(isStaff&&(!isSupabaseConfigured||session?.user)){
        const [o,c]=await Promise.all([getOrders(),getCustomers()]);
        setOrders(o);setCustomers(c);
      }else{
        setOrders([]);setCustomers([]);
      }
    }catch(e){notify(e.message||'Gagal memuat data');}
    finally{setLoading(false);}
  }
  function notify(message){setToast(message);setTimeout(()=>setToast(''),3200);}
  useEffect(()=>{refresh();},[refreshKey,isStaff]);
  useEffect(()=>{
    const off=subscribeOrders(()=>setRefreshKey(k=>k+1));
    return off;
  },[]);
  useEffect(()=>{
    let active=true;
    getSession().then(async s=>{
      if(!active)return;setSession(s);
      if(s?.user){try{setProfile(await getProfile(s.user.id));}catch{}}
    });
    const off=subscribeAuth(async s=>{
      setSession(s);
      if(s?.user){try{setProfile(await getProfile(s.user.id));}catch{setProfile(null);}}
      else setProfile(null);
    });
    return ()=>{active=false;off();};
  },[]);
  useEffect(()=>{localStorage.setItem('depotku-theme',theme);},[theme]);
  const nav=isStaff?[
    {id:'dashboard',label:'Dashboard',icon:Home},
    {id:'store',label:'Toko Online',icon:Store},
    {id:'orders',label:'Pesanan Masuk',icon:ShoppingBag},
    {id:'products',label:'Produk & Stok',icon:Package},
    {id:'customers',label:'Pelanggan',icon:Users},
    {id:'history',label:'Riwayat Transaksi',icon:FileClock},
    {id:'payments',label:'Pengaturan Pembayaran',icon:Wallet}
  ]:[{id:'store',label:'Katalog Produk',icon:Store}];
  const activeOrders=orders.filter(o=>!['Selesai','Dibatalkan'].includes(o.status));
  const todayOrders=orders.filter(o=>new Date(o.created_at)>=todayStart());
  const completedToday=todayOrders.filter(o=>o.status==='Selesai');
  const revenueToday=completedToday.reduce((s,o)=>s+Number(o.total),0);
  const totalRevenue=orders.filter(o=>o.status==='Selesai').reduce((s,o)=>s+Number(o.total),0);
  const chartData=useMemo(()=>{
    return Array.from({length:7},(_,idx)=>{
      const d=new Date();d.setDate(d.getDate()-(6-idx));d.setHours(0,0,0,0);
      const next=new Date(d);next.setDate(next.getDate()+1);
      const dayOrders=orders.filter(o=>new Date(o.created_at)>=d&&new Date(o.created_at)<next&&o.status==='Selesai');
      return {day:d.toLocaleDateString('id-ID',{weekday:'short'}),omzet:dayOrders.reduce((s,o)=>s+Number(o.total),0),pesanan:dayOrders.length};
    });
  },[orders]);
  const visibleOrders=orders.filter(o=>{
    const q=search.toLowerCase();
    return `${o.order_code} ${o.customer_name} ${o.customer_phone}`.toLowerCase().includes(q);
  });
  function handleSaveQris(next){setQris(next);localStorage.setItem('depotku-qris',JSON.stringify(next));notify('Pengaturan QRIS berhasil disimpan di browser ini.');}
  function handleAdminUnlock(password){
    if(password==='Admin123'){setAdminUnlocked(true);setAdminPassOpen(false);setPage('dashboard');notify('Akses admin berhasil dibuka.');return true;}
    notify('Password admin salah.');return false;
  }
  async function handleStatus(order,status){
    try{await updateOrder(order.id,{status});setRefreshKey(k=>k+1);notify(`Pesanan ${order.order_code} diperbarui.`);}
    catch(e){notify(e.message||'Gagal memperbarui pesanan');}
  }
  async function handleCreateOrder(data){
    try{
      const created=await createOrder(data);
      await saveCustomer({name:data.customer_name,phone:data.customer_phone,address:data.customer_address});
      setOrderModal(false);setRefreshKey(k=>k+1);notify(`Pesanan ${created.order_code} berhasil dibuat.`);
    }catch(e){notify(e.message||'Pesanan gagal dibuat');throw e;}
  }
  async function handleSaveProduct(data){
    try{await saveProduct(data);setProductModal(false);setRefreshKey(k=>k+1);notify('Produk berhasil disimpan.');}
    catch(e){notify(e.message||'Gagal menyimpan produk');}
  }

  return <div className="app-shell" data-theme={theme}>
    <aside className={`sidebar ${menuOpen?'sidebar-open':''}`}>
      <div className="brand"><div className="brand-mark"><Droplets size={23}/></div><div><b>DEPOTKU</b><small>Galon Air Minum Haradin</small></div><button className="icon-btn mobile-close" onClick={()=>setMenuOpen(false)}><X/></button></div>
      <div className="side-caption">MENU UTAMA</div>
      <nav>{nav.map(n=><button key={n.id} className={`nav-link ${page===n.id?'active':''}`} onClick={()=>{setPage(n.id);setMenuOpen(false);}}><n.icon size={18}/><span>{n.label}</span>{n.id==='orders'&&activeOrders.length>0&&<em>{activeOrders.length}</em>}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-icon"><Droplets size={18}/></div><b>Air bersih, layanan terbaik.</b><p>Kelola pesanan depot lebih mudah dan cepat.</p></div>
        <div className="profile-mini"><div className="avatar">H</div><div><b>{profile?.full_name||'Habibi'}</b><small>{isStaff?(profile?.role||'Staff'):'Mode pengunjung'}</small></div>{isStaff&&<button className="icon-btn" onClick={async()=>{await logout();notify('Anda telah keluar.');}} title="Keluar"><LogOut size={17}/></button>}</div>
      </div>
    </aside>
    {menuOpen&&<div className="scrim" onClick={()=>setMenuOpen(false)}/>}
    <main className="main-area">
      <header className="topbar">
        <div className="topbar-left"><button className="icon-btn mobile-menu" onClick={()=>setMenuOpen(true)}><Menu/></button><div><div className="eyebrow">DEPOTKU MANAGEMENT SYSTEM</div><h1>{nav.find(n=>n.id===page)?.label||'Dashboard'}</h1></div></div>
        <div className="top-actions"><button className="icon-btn theme-toggle" onClick={()=>setTheme(t=>t==='light'?'dark':'light')} title={theme==='light'?'Aktifkan mode malam':'Aktifkan mode siang'}>{theme==='light'?<Moon size={18}/>:<Sun size={18}/>}</button><div className="live-pill"><span/> {isSupabaseConfigured?'Live database':'Mode demo'}</div>{isStaff?<button className="user-chip" onClick={async()=>{setAdminUnlocked(false);if(session?.user)await logout();setPage('store');notify('Akses admin ditutup.');}}><span className="avatar small">A</span><span>Keluar Admin</span><ChevronDown size={15}/></button>:<button className="btn btn-outline" onClick={()=>setAdminPassOpen(true)}><Lock size={15}/> Akses Admin</button>}</div>
      </header>
      {!isSupabaseConfigured&&<div className="demo-banner"><CircleAlert size={17}/> <span><b>Mode demo aktif.</b> Data hanya tersimpan di browser ini. Hubungkan Supabase agar pelanggan dan admin berbagi database serta pesanan tampil real-time.</span></div>}
      {isStaff&&isSupabaseConfigured&&!session?.user&&<div className="demo-banner"><CircleAlert size={17}/> <span><b>Akses tampilan admin terbuka.</b> Untuk menyimpan perubahan ke Supabase, admin juga perlu masuk dengan akun staf Supabase yang memiliki izin.</span></div>}
      <div className="page-content">
        {page==='store'&&<StorefrontPage products={products.filter(p=>p.active!==false)} isAdmin={isStaff} onAddProduct={()=>setProductModal(true)} onEditProduct={p=>setProductModal(p)} onBuy={p=>{setCheckoutProduct(p);setOrderModal(true);}}/>}
        {page==='dashboard'&&<Dashboard orders={orders} products={products} todayOrders={todayOrders} revenueToday={revenueToday} totalRevenue={totalRevenue} activeOrders={activeOrders} chartData={chartData} onNew={()=>setOrderModal(true)} onOrders={()=>setPage('orders')} onSelect={setSelectedOrder} loading={loading}/>}
        {page==='orders'&&<OrdersPage orders={visibleOrders} search={search} setSearch={setSearch} onNew={()=>setOrderModal(true)} onStatus={handleStatus} onSelect={setSelectedOrder}/>}
        {page==='products'&&<ProductsPage products={products} onNew={()=>setProductModal(true)} onEdit={p=>{setSelectedOrder(null);setProductModal(p);}}/>}
        {page==='customers'&&<CustomersPage customers={customers} orders={orders}/>}
        {page==='history'&&<HistoryPage orders={orders} dateFilter={dateFilter} setDateFilter={setDateFilter} onSelect={setSelectedOrder}/>}
        {page==='payments'&&isStaff&&<QrisSettings qris={qris} onSave={handleSaveQris}/>} 
      </div>
      <footer className="footer">© {new Date().getFullYear()} {configName}. Built for better service.</footer>
    </main>
    {orderModal&&<OrderModal products={products.filter(p=>p.active!==false)} onClose={()=>{setOrderModal(false);setCheckoutProduct(null);}} onSubmit={handleCreateOrder} staff={isStaff} qris={qris} initialProduct={checkoutProduct}/>}
    {productModal&&<ProductModal product={productModal===true?null:productModal} onClose={()=>setProductModal(false)} onSubmit={handleSaveProduct}/>}
    {selectedOrder&&<OrderDetail order={selectedOrder} onClose={()=>setSelectedOrder(null)} onStatus={handleStatus}/>}
    {adminPassOpen&&<AdminPasswordModal onClose={()=>setAdminPassOpen(false)} onSubmit={handleAdminUnlock}/>}
    {toast&&<div className="toast"><Check size={17}/>{toast}</div>}
    {isStaff&&<button className="floating-order" onClick={()=>setOrderModal(true)}><Plus size={18}/> Buat Pesanan</button>}
  </div>;
}

function Dashboard({orders,products,todayOrders,revenueToday,totalRevenue,activeOrders,chartData,onNew,onOrders,onSelect,loading}){
  const pending=orders.filter(o=>o.status==='Baru').length;
  const stats=[
    {label:'Omzet Hari Ini',value:money(revenueToday),sub:`${todayOrders.filter(o=>o.status==='Selesai').length} transaksi selesai`,icon:Wallet,tone:'blue'},
    {label:'Pesanan Hari Ini',value:todayOrders.length,sub:`${activeOrders.length} pesanan perlu ditangani`,icon:ShoppingBag,tone:'purple'},
    {label:'Pesanan Baru',value:pending,sub:'Menunggu konfirmasi',icon:Bell,tone:'orange'},
    {label:'Total Penjualan',value:money(totalRevenue),sub:'Akumulasi transaksi selesai',icon:BarChart3,tone:'green'}
  ];
  return <div className="stack-lg">
    <div className="welcome-row"><div><div className="eyebrow blue-text">RINGKASAN OPERASIONAL</div><h2>Selamat datang di Depot Habibi 👋</h2><p>Pantau aktivitas depot dan kelola pesanan dari satu tempat.</p></div><button className="btn btn-primary" onClick={onNew}><Plus size={17}/> Input Pesanan</button></div>
    <div className="stats-grid">{stats.map((s,i)=><div className="stat-card" key={s.label}><div className={`stat-icon ${s.tone}`}><s.icon size={20}/></div><div className="stat-label">{s.label}</div><div className="stat-value">{s.value}</div><div className="stat-sub">{s.sub}</div></div>)}</div>
    <div className="dashboard-grid">
      <section className="panel chart-panel"><div className="panel-head"><div><h3>Tren Penjualan</h3><p>Omzet transaksi selesai · 7 hari terakhir</p></div><span className="period-chip">7 Hari</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{top:12,right:8,left:0,bottom:0}}><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1685e8" stopOpacity={0.24}/><stop offset="100%" stopColor="#1685e8" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf1f6"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fontSize:12,fill:'#8b96a8'}}/><YAxis axisLine={false} tickLine={false} tick={{fontSize:11,fill:'#8b96a8'}} tickFormatter={v=>v>=1000000?`${(v/1000000).toFixed(1)}jt`:v>=1000?`${v/1000}k`:v}/><Tooltip formatter={v=>money(v)} contentStyle={{border:'1px solid #edf1f6',borderRadius:12,fontSize:12}}/><Area type="monotone" dataKey="omzet" stroke="#1685e8" strokeWidth={3} fill="url(#salesFill)"/></AreaChart></ResponsiveContainer></div></section>
      <section className="panel"><div className="panel-head"><div><h3>Aktivitas Pesanan</h3><p>Jumlah pesanan selesai per hari</p></div></div><div className="chart-wrap small-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{top:8,right:0,left:-18,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf1f6"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fontSize:11,fill:'#8b96a8'}}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'#8b96a8'}}/><Tooltip/><Bar dataKey="pesanan" fill="#22b7a5" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div><div className="mini-insight"><Activity size={16}/><span>{orders.length} total pesanan tercatat dalam sistem.</span></div></section>
    </div>
    <div className="bottom-grid">
      <section className="panel"><div className="panel-head"><div><h3>Pesanan Terbaru</h3><p>Pantau pesanan yang baru masuk</p></div><button className="text-btn" onClick={onOrders}>Lihat semua <ArrowUpRight size={15}/></button></div><div className="table-wrap"><table><thead><tr><th>KODE</th><th>PELANGGAN</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{orders.slice(0,5).map(o=><tr key={o.id} onClick={()=>onSelect(o)} className="click-row"><td><b>{o.order_code}</b><small>{timeLabel(o.created_at)}</small></td><td>{o.customer_name}<small>{o.customer_phone}</small></td><td className="amount">{money(o.total)}</td><td><span className={statusClass(o.status)}>{o.status}</span></td></tr>)}{!orders.length&&<tr><td colSpan="4" className="empty-cell">Belum ada pesanan.</td></tr>}</tbody></table></div></section>
      <section className="panel stock-panel"><div className="panel-head"><div><h3>Ringkasan Produk</h3><p>Kondisi stok produk aktif</p></div><Package size={19} className="muted-icon"/></div>{products.slice(0,5).map(p=><div className="stock-row" key={p.id}><div className="product-avatar"><Droplets size={17}/></div><div className="stock-info"><b>{p.name}</b><small>{money(p.price)} / {p.unit}</small></div><div className={`stock-count ${Number(p.stock)<10?'low':''}`}>{p.stock} <small>stok</small></div></div>)}{!products.length&&<div className="empty-cell">Belum ada produk.</div>}</section>
    </div>
  </div>;
}

function OrdersPage({orders,search,setSearch,onNew,onStatus,onSelect}){
  return <div className="stack-lg"><div className="page-intro"><div><h2>Pesanan Masuk</h2><p>Semua pesanan pelanggan dan pesanan yang diinput kasir.</p></div><button className="btn btn-primary" onClick={onNew}><Plus size={17}/> Pesanan Baru</button></div>
    <div className="panel"><div className="toolbar"><div className="searchbox"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari kode, nama, atau nomor pelanggan..."/></div><div className="result-count">{orders.length} pesanan</div></div>
      <div className="orders-list">{orders.map(o=><div className="order-card" key={o.id}><div className="order-main"><div className="order-code"><b>{o.order_code}</b><span className={statusClass(o.status)}>{o.status}</span></div><h4>{o.customer_name}</h4><p>{o.customer_phone} · {o.fulfillment==='delivery'?'Diantar':'Ambil sendiri'}</p><div className="order-items-preview">{(o.items||[]).map(i=>`${i.product_name} × ${i.quantity}`).join(', ')}</div></div><div className="order-side"><b>{money(o.total)}</b><small>{dateLabel(o.created_at)} · {timeLabel(o.created_at)}</small><select value={o.status} onChange={e=>onStatus(o,e.target.value)} aria-label="Ubah status pesanan">{statuses.map(s=><option key={s}>{s}</option>)}</select><button className="text-btn" onClick={()=>onSelect(o)}>Detail pesanan <ArrowUpRight size={14}/></button></div></div>)}{!orders.length&&<div className="empty-state"><ShoppingBag size={32}/><b>Belum ada pesanan</b><p>Pesanan baru akan tampil di halaman ini.</p></div>}</div>
    </div>
  </div>;
}

function ProductsPage({products,onNew,onEdit}){
  return <div className="stack-lg"><div className="page-intro"><div><h2>Produk & Stok</h2><p>Atur daftar produk, harga jual, dan ketersediaan.</p></div><button className="btn btn-primary" onClick={onNew}><Plus size={17}/> Tambah Produk</button></div>
    <div className="products-grid">{products.map(p=><div className="product-card" key={p.id}><div className="product-art">{p.image_url?<img src={p.image_url} alt={p.name}/>:<div className="product-placeholder"><Droplets size={34}/><span>DEPOTKU</span></div>}<span className={p.active?'active-dot':'inactive-dot'}/></div><div className="product-card-body"><div className="product-name">{p.name}</div><p>{p.category||'Air Minum'} · {p.description||'Produk Galon Air Minum Haradin'}</p><div className="product-meta"><b>{money(p.price)} <small>/ {p.unit}</small></b><span className={Number(p.stock)<10?'stock-low':'stock-ok'}>{p.stock} stok</span></div><button className="btn btn-outline btn-block" onClick={()=>onEdit(p)}>Edit Produk</button></div></div>)}{!products.length&&<div className="empty-state"><Package size={32}/><b>Belum ada produk</b><p>Tambahkan produk pertama depot Anda.</p></div>}</div>
  </div>;
}

function CustomersPage({customers,orders}){
  return <div className="stack-lg"><div className="page-intro"><div><h2>Data Pelanggan</h2><p>Kontak pelanggan yang pernah melakukan pemesanan.</p></div><div className="metric-chip"><Users size={17}/>{customers.length} pelanggan</div></div><div className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>NAMA PELANGGAN</th><th>WHATSAPP / TELEPON</th><th>ALAMAT</th><th>JUMLAH PESANAN</th><th>TOTAL BELANJA</th></tr></thead><tbody>{customers.map(c=>{const os=orders.filter(o=>o.customer_phone===c.phone);return <tr key={c.phone}><td><b>{c.name}</b></td><td>{c.phone}</td><td>{c.address||'-'}</td><td>{os.length}</td><td className="amount">{money(os.filter(o=>o.status==='Selesai').reduce((s,o)=>s+Number(o.total),0))}</td></tr>})}{!customers.length&&<tr><td colSpan="5" className="empty-cell">Data pelanggan belum tersedia.</td></tr>}</tbody></table></div></div></div>;
}

function HistoryPage({orders,dateFilter,setDateFilter,onSelect}){
  const filtered=orders.filter(o=>{
    const d=new Date(o.created_at),now=new Date();
    if(dateFilter==='today')return d.toDateString()===now.toDateString();
    if(dateFilter==='week'){const start=new Date();start.setDate(start.getDate()-6);start.setHours(0,0,0,0);return d>=start;}
    if(dateFilter==='month')return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear();
    return true;
  });
  const sum=filtered.filter(o=>o.status==='Selesai').reduce((s,o)=>s+Number(o.total),0);
  return <div className="stack-lg"><div className="page-intro"><div><h2>Riwayat Transaksi</h2><p>Telusuri transaksi dan performa penjualan depot.</p></div><select className="filter-select" value={dateFilter} onChange={e=>setDateFilter(e.target.value)}><option value="today">Hari ini</option><option value="week">7 hari terakhir</option><option value="month">Bulan ini</option><option value="all">Semua waktu</option></select></div>
    <div className="history-summary"><div><span>Transaksi ditampilkan</span><b>{filtered.length}</b></div><div><span>Transaksi selesai</span><b>{filtered.filter(o=>o.status==='Selesai').length}</b></div><div><span>Omzet terealisasi</span><b>{money(sum)}</b></div></div>
    <div className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>TANGGAL</th><th>KODE PESANAN</th><th>PELANGGAN</th><th>METODE</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{filtered.map(o=><tr key={o.id} className="click-row" onClick={()=>onSelect(o)}><td>{dateLabel(o.created_at)}<small>{timeLabel(o.created_at)}</small></td><td><b>{o.order_code}</b></td><td>{o.customer_name}<small>{o.customer_phone}</small></td><td>{o.fulfillment==='delivery'?'Diantar':'Ambil sendiri'}</td><td className="amount">{money(o.total)}</td><td><span className={statusClass(o.status)}>{o.status}</span></td></tr>)}{!filtered.length&&<tr><td colSpan="6" className="empty-cell">Tidak ada transaksi pada periode ini.</td></tr>}</tbody></table></div></div>
  </div>;
}

function OrderModal({products,onClose,onSubmit,staff,qris,initialProduct}){
  const [name,setName]=useState(''),[phone,setPhone]=useState(''),[address,setAddress]=useState(''),[fulfillment,setFulfillment]=useState('delivery'),[notes,setNotes]=useState(''),[payment,setPayment]=useState(staff?'Tunai':'COD'),[items,setItems]=useState(()=>initialProduct?{[initialProduct.id]:1}:{}),[busy,setBusy]=useState(false);
  const chosen=products.filter(p=>Number(items[p.id]||0)>0);
  const total=chosen.reduce((s,p)=>s+Number(p.price)*Number(items[p.id]),0);
  async function submit(e){e.preventDefault();if(!chosen.length)return alert('Pilih minimal satu produk.');setBusy(true);try{await onSubmit({customer_name:name,customer_phone:phone,customer_address:address,fulfillment,notes,payment_method:payment,payment_status:payment==='QRIS'?'Menunggu Pembayaran':payment==='COD'?'Bayar Saat Diterima':'Lunas',source:staff?'admin':'online',items:chosen.map(p=>({product_id:p.id,product_name:p.name,quantity:Number(items[p.id]),unit:p.unit,price:Number(p.price)}))});}catch{}finally{setBusy(false);}}
  return <Modal title={staff?'Input Pesanan Baru':'Buat Pesanan DepotKu'} onClose={onClose}><form onSubmit={submit} className="form-stack"><div className="form-grid"><Field label="Nama pelanggan" required><input value={name} onChange={e=>setName(e.target.value)} required placeholder="Nama lengkap"/></Field><Field label="Nomor WhatsApp" required><input value={phone} onChange={e=>setPhone(e.target.value)} required placeholder="08xxxxxxxxxx"/></Field></div><Field label="Alamat pengantaran"><textarea value={address} onChange={e=>setAddress(e.target.value)} placeholder="Alamat lengkap (jika diantar)" rows="2"/></Field><Field label="Metode penerimaan"><div className="choice-row"><button type="button" className={fulfillment==='delivery'?'choice active':'choice'} onClick={()=>setFulfillment('delivery')}><Truck size={16}/> Diantar</button><button type="button" className={fulfillment==='pickup'?'choice active':'choice'} onClick={()=>setFulfillment('pickup')}><ShoppingBag size={16}/> Ambil sendiri</button></div></Field><div className="form-divider"/><div className="field-label">Pilih produk <span>Atur jumlah pesanan</span></div><div className="order-product-list">{products.map(p=><div className="order-product" key={p.id}><div className="product-avatar"><Droplets size={18}/></div><div className="stock-info"><b>{p.name}</b><small>{money(p.price)} / {p.unit}</small></div><div className="qty-control"><button type="button" onClick={()=>setItems(v=>({...v,[p.id]:Math.max(0,Number(v[p.id]||0)-1)}))}>−</button><span>{items[p.id]||0}</span><button type="button" onClick={()=>setItems(v=>({...v,[p.id]:Number(v[p.id]||0)+1}))}>+</button></div></div>)}</div><Field label="Catatan pesanan"><textarea value={notes} onChange={e=>setNotes(e.target.value)} rows="2" placeholder="Contoh: rumah pagar hitam, antar setelah jam 3"/></Field><Field label="Metode pembayaran"><select value={payment} onChange={e=>setPayment(e.target.value)}>{staff&&<option value="Tunai">Tunai</option>}{staff&&<option value="Transfer">Transfer</option>}{staff&&<option value="Belum dibayar">Belum dibayar</option>}{!staff&&<option value="QRIS" disabled={!qris?.enabled||!qris?.image}>QRIS (scan barcode)</option>}{!staff&&<option value="COD">COD – Bayar di tempat</option>}{staff&&<option value="QRIS">QRIS</option>}</select></Field>{payment==='QRIS'&&qris?.image&&<div className="qris-checkout"><b>Scan QRIS untuk pembayaran</b><img src={qris.image} alt="Barcode QRIS"/><small>{qris.merchant||'Merchant QRIS'} · Pastikan nominal sesuai total pesanan.</small></div>}<div className="total-box"><span>Total pesanan</span><b>{money(total)}</b></div><button className="btn btn-primary btn-block" disabled={busy||!chosen.length}>{busy?'Menyimpan...':staff?'Simpan Pesanan':'Kirim Pesanan'}</button></form></Modal>;
}


function StorefrontPage({products,isAdmin,onAddProduct,onEditProduct,onBuy}){
  const [query,setQuery]=useState(''),[category,setCategory]=useState('Semua');
  const categories=['Semua','Air Minum','Makanan','Minuman','Aksesoris Galon','Lainnya'];
  const normalized=p=>p.category||(p.unit==='galon'||p.unit==='botol'?'Air Minum':'Lainnya');
  const filtered=products.filter(p=>(category==='Semua'||normalized(p)===category)&&`${p.name} ${p.description||''}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="storefront">
    <section className="store-hero"><div className="store-hero-copy"><span className="store-kicker">GALON AIR MINUM HARADIN</span><h2>Semua kebutuhan,<br/><em>dalam satu tempat.</em></h2><p>Temukan air minum, makanan, dan produk pilihan lainnya. Lihat katalog kami untuk mengetahui produk dan harga yang tersedia.</p><a href="#store-catalog" className="store-hero-cta">Lihat Produk <ArrowUpRight size={17}/></a><div className="store-trust"><span><Check size={15}/> Produk pilihan</span><span><Store size={15}/> Katalog depot</span></div></div><div className="store-hero-art"><div className="hero-water-orb"><ShoppingBag size={82}/></div><div className="hero-float-card"><Package size={20}/><div><b>Produk pilihan</b><small>Air minum, makanan, dan lainnya</small></div></div></div></section>
    <div className="store-section-head" id="store-catalog"><div><span className="eyebrow">KATALOG PRODUK</span><h2>Produk yang tersedia</h2><p>Pembeli dapat melihat katalog dan harga produk.</p></div>{isAdmin&&<button className="btn btn-primary" onClick={onAddProduct}><Plus size={16}/> Tambah Produk</button>}</div>
    <div className="store-toolbar"><div className="searchbox store-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari produk..."/></div><div className="category-pills">{categories.map(c=><button key={c} className={category===c?'selected':''} onClick={()=>setCategory(c)}>{c}</button>)}</div></div>
    <div className="store-product-grid">{filtered.map(p=><article className="store-product-card" key={p.id}><div className="store-product-image">{p.image_url?<img src={p.image_url} alt={p.name}/>:<div className="product-placeholder">{normalized(p)==='Makanan'?<ShoppingBag size={42}/>:<Droplets size={42}/>}<span>DEPOTKU</span></div>}<span className="product-tag">{normalized(p)}</span></div><div className="store-product-info"><small>{p.unit||'Produk'}</small><h3>{p.name}</h3><p>{p.description||'Produk pilihan Galon Air Minum Haradin.'}</p><div className="store-product-bottom"><b>{money(p.price)}</b><button className="btn btn-primary btn-buy" onClick={()=>onBuy(p)}><ShoppingCart size={15}/> Beli</button>{isAdmin&&<button onClick={()=>onEditProduct(p)}><Settings size={15}/> Edit</button>}</div></div></article>)}
    {!filtered.length&&<div className="store-empty"><Package size={35}/><b>Produk belum tersedia</b><p>Silakan pilih kategori lain atau coba kata kunci berbeda.</p></div>}</div>
    {!isAdmin&&<div className="store-view-note"><Lock size={16}/> Mode pembeli: katalog hanya untuk dilihat. Password admin diperlukan untuk mengelola produk dan penjualan.</div>}
  </div>;
}


function QrisSettings({qris,onSave}){
  const [image,setImage]=useState(qris.image||'');const [merchant,setMerchant]=useState(qris.merchant||'Galon Air Minum Haradin');const [enabled,setEnabled]=useState(!!qris.enabled);
  function choose(file){if(!file)return;if(!file.type.startsWith('image/'))return alert('Pilih file gambar QRIS.');if(file.size>4*1024*1024)return alert('Ukuran gambar maksimal 4 MB.');const r=new FileReader();r.onload=()=>setImage(r.result);r.readAsDataURL(file);}
  return <div className="stack-lg"><div className="page-intro"><div><h2>Pengaturan Pembayaran</h2><p>Unggah barcode QRIS yang akan ditampilkan kepada pelanggan saat checkout.</p></div></div><div className="panel qris-admin-panel"><div className="qris-admin-copy"><h3>Metode pembayaran QRIS</h3><p>Aktifkan QRIS setelah mengunggah barcode merchant yang benar.</p><label className="qris-toggle"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Aktifkan pembayaran QRIS</label></div><div className="qris-form"><Field label="Nama merchant"><input value={merchant} onChange={e=>setMerchant(e.target.value)} placeholder="Nama toko/merchant"/></Field><Field label="Foto barcode QRIS"><label className="image-upload-box qris-upload">{image?<img src={image} alt="Pratinjau QRIS"/>:<div className="image-upload-empty"><ImagePlus size={28}/><b>Unggah barcode QRIS</b><small>JPG, PNG, WEBP · Maks. 4 MB</small></div>}<input type="file" accept="image/*" onChange={e=>choose(e.target.files?.[0])}/><span className="image-change">Pilih Foto QRIS</span></label></Field><button className="btn btn-primary btn-block" onClick={()=>onSave({enabled,image,merchant})}>Simpan Pengaturan QRIS</button><small className="qris-note">Versi ini menyimpan gambar QRIS di browser perangkat admin. Untuk dipakai lintas perangkat, aktifkan Supabase Storage dan autentikasi admin.</small></div></div></div>;
}

function ProductModal({product,onClose,onSubmit}){
  const [name,setName]=useState(product?.name||''),[description,setDescription]=useState(product?.description||''),[category,setCategory]=useState(product?.category||'Air Minum'),[unit,setUnit]=useState(product?.unit||'galon'),[price,setPrice]=useState(product?.price||''),[stock,setStock]=useState(product?.stock??0),[imageUrl,setImageUrl]=useState(product?.image_url||''),[imageFile,setImageFile]=useState(null),[active,setActive]=useState(product?.active??true),[busy,setBusy]=useState(false);
  function chooseImage(file){if(!file)return;if(!file.type.startsWith('image/')){alert('Pilih file gambar JPG, PNG, atau WEBP.');return;}if(file.size>5*1024*1024){alert('Ukuran foto maksimal 5 MB.');return;}const reader=new FileReader();reader.onload=()=>setImageUrl(reader.result);reader.readAsDataURL(file);setImageFile(file);}
  async function submit(e){e.preventDefault();setBusy(true);try{await onSubmit({id:product?.id,name,description,category,unit,price:Number(price),stock:Number(stock),active,image_url:product?.image_url||null,image_file:imageFile?{file:imageFile,dataUrl:imageUrl}:null});}finally{setBusy(false);}}
  return <Modal title={product?'Edit Produk':'Tambah Produk Baru'} onClose={onClose}><form onSubmit={submit} className="form-stack">
    <Field label="Foto produk"><label className="image-upload-box">{imageUrl?<img src={imageUrl} alt="Pratinjau produk"/>:<div className="image-upload-empty"><ImagePlus size={28}/><b>Unggah foto produk</b><small>JPG, PNG, WEBP · Maks. 5 MB</small></div>}<input type="file" accept="image/*" onChange={e=>chooseImage(e.target.files?.[0])}/><span className="image-change">Pilih Foto</span></label></Field>
    <Field label="Nama produk" required><input value={name} onChange={e=>setName(e.target.value)} required placeholder="Contoh: Air Isi Ulang"/></Field>
    <Field label="Deskripsi produk"><textarea value={description} onChange={e=>setDescription(e.target.value)} rows="2" placeholder="Deskripsi produk..."/></Field>
    <div className="form-grid"><Field label="Kategori produk"><select value={category} onChange={e=>setCategory(e.target.value)}><option>Air Minum</option><option>Makanan</option><option>Minuman</option><option>Aksesoris Galon</option><option>Lainnya</option></select></Field><Field label="Satuan"><select value={unit} onChange={e=>setUnit(e.target.value)}><option>galon</option><option>botol</option><option>pcs</option><option>paket</option><option>dus</option><option>bungkus</option><option>porsi</option><option>kg</option><option>liter</option><option>cup</option></select></Field><Field label="Harga jual (Rp)" required><input type="number" min="0" value={price} onChange={e=>setPrice(e.target.value)} required placeholder="35000"/></Field></div>
    <div className="form-grid"><Field label="Stok tersedia"><input type="number" min="0" value={stock} onChange={e=>setStock(e.target.value)}/></Field><Field label="Status produk"><select value={active?'active':'inactive'} onChange={e=>setActive(e.target.value==='active')}><option value="active">Tampilkan di toko</option><option value="inactive">Sembunyikan</option></select></Field></div>
    <button className="btn btn-primary btn-block" disabled={busy}>{busy?'Menyimpan...':'Simpan Produk'}</button>
  </form></Modal>;
}

function OrderDetail({order,onClose,onStatus}){
  const [status,setStatus]=useState(order.status);
  return <Modal title="Detail Pesanan" onClose={onClose}><div className="detail-code"><div><span>KODE PESANAN</span><b>{order.order_code}</b></div><span className={statusClass(order.status)}>{order.status}</span></div><div className="detail-customer"><b>{order.customer_name}</b><span>{order.customer_phone}</span><span>{order.customer_address||'Alamat tidak dicantumkan'}</span><small>{dateLabel(order.created_at)} · {timeLabel(order.created_at)}</small></div><div className="detail-items">{(order.items||[]).map((i,idx)=><div key={idx}><span>{i.product_name} × {i.quantity} {i.unit}</span><b>{money(i.line_total)}</b></div>)}</div><div className="total-box"><span>Total</span><b>{money(order.total)}</b></div><div className="detail-meta"><span>Metode: {order.fulfillment==='delivery'?'Diantar':'Ambil sendiri'}</span><span>Pembayaran: {order.payment_method||'Belum dibayar'}</span><span>Catatan: {order.notes||'-'}</span></div><Field label="Perbarui status"><select value={status} onChange={e=>setStatus(e.target.value)}>{statuses.map(s=><option key={s}>{s}</option>)}</select></Field><button className="btn btn-primary btn-block" onClick={()=>{onStatus(order,status);onClose();}}>Simpan Status</button></Modal>;
}
function AdminPasswordModal({onClose,onSubmit}){
  const [password,setPassword]=useState(''),[show,setShow]=useState(false),[error,setError]=useState(false);
  function submit(e){e.preventDefault();const ok=onSubmit(password);setError(!ok);if(ok)setPassword('');}
  return <Modal title="Akses Khusus Admin" onClose={onClose}><form onSubmit={submit} className="form-stack"><div className="admin-lock-intro"><div className="admin-lock-icon"><Lock size={23}/></div><b>Masuk ke panel pengelolaan</b><p>Masukkan password admin untuk menambah produk, mengubah harga, dan mengelola penjualan.</p></div><Field label="Password Admin"><div className="password-field"><input type={show?'text':'password'} value={password} onChange={e=>{setPassword(e.target.value);setError(false);}} autoFocus required placeholder="Masukkan password admin"/><button type="button" onClick={()=>setShow(v=>!v)}>{show?'Sembunyikan':'Lihat'}</button></div></Field>{error&&<div className="password-error">Password tidak sesuai. Silakan coba kembali.</div>}<button className="btn btn-primary btn-block"><Lock size={15}/> Buka Panel Admin</button></form></Modal>;
}

function Field({label,required,children}){return <label className="field"><span className="field-label">{label}{required&&<i>*</i>}</span>{children}</label>}
function Modal({title,onClose,children}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal"><div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose}><X size={19}/></button></div>{children}</div></div>}
export default App;
