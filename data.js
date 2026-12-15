import { supabase, isSupabaseConfigured } from './supabase.js';

const demoKey = 'depotku-haradin-demo-v1';
const seed = {
  products: [
    { id:'p1', name:'Air Isi Ulang', description:'Air minum isi ulang per galon', category:'Air Minum', unit:'galon', price:7000, stock:100, active:true },
    { id:'p4', name:'Galon Baru', description:'Galon baru siap pakai', category:'Aksesoris Galon', unit:'pcs', price:35000, stock:20, active:true },
    { id:'p2', name:'Air Mineral Botol 600 ml', description:'Botol 600 ml', category:'Air Minum', unit:'botol', price:3000, stock:48, active:true },
    { id:'p3', name:'Tutup Galon', description:'Tutup galon sekali pakai', category:'Aksesoris Galon', unit:'pcs', price:500, stock:200, active:true },
    { id:'p5', name:'Keripik Singkong', description:'Camilan renyah untuk teman santai', category:'Makanan', unit:'bungkus', price:10000, stock:25, active:true },
    { id:'p6', name:'Roti Cokelat', description:'Roti isi cokelat', category:'Makanan', unit:'pcs', price:8000, stock:18, active:true }
  ],
  orders: [
    { id:'o1', order_code:'DK-DEMO-001', customer_name:'Budi Santoso', customer_phone:'081234567890', customer_address:'Jl. Melati', fulfillment:'delivery', notes:'Antar sore', status:'Selesai', payment_method:'Tunai', payment_status:'Lunas', source:'admin', subtotal:14000, total:14000, created_at:new Date(Date.now()-86400000).toISOString(), items:[{product_name:'Air Isi Ulang',quantity:2,unit:'galon',price:7000,line_total:14000}] },
    { id:'o2', order_code:'DK-DEMO-002', customer_name:'Siti Aminah', customer_phone:'081298765432', customer_address:'Komplek Mawar', fulfillment:'pickup', notes:'', status:'Baru', payment_method:'Belum dibayar', payment_status:'Belum Dibayar', source:'online', subtotal:7000, total:7000, created_at:new Date().toISOString(), items:[{product_name:'Air Isi Ulang',quantity:1,unit:'galon',price:7000,line_total:7000}] }
  ]
};
function loadDemo() {
  try {
    const raw=localStorage.getItem(demoKey);
    if(!raw) return structuredClone(seed);
    const saved=JSON.parse(raw);
    saved.products=(saved.products||[]).map(p=>({...p,category:p.category||(p.unit==='galon'||p.unit==='botol'?'Air Minum':'Aksesoris Galon')}));
    for(const starter of seed.products.filter(p=>p.category==='Makanan')){
      if(!saved.products.some(p=>p.id===starter.id)) saved.products.push(starter);
    }
    return saved;
  } catch { return structuredClone(seed); }
}
let demo = loadDemo();
function saveDemo(){ localStorage.setItem(demoKey, JSON.stringify(demo)); }
const sortOrders = a => [...a].sort((x,y)=>new Date(y.created_at)-new Date(x.created_at));
const makeCode = () => `DK-${new Date().toISOString().slice(2,10).replaceAll('-','')}-${Math.random().toString(36).slice(2,6).toUpperCase()}`;

export async function getProducts(){
  if(!isSupabaseConfigured) return demo.products;
  const {data,error}=await supabase.from('products').select('*').order('created_at');
  if(error) throw error; return data||[];
}
export async function saveProduct(product){
  let imageUrl=product.image_url||null;
  if(!isSupabaseConfigured){
    if(product.image_file?.dataUrl) imageUrl=product.image_file.dataUrl;
    const saved={...product,image_url:imageUrl}; delete saved.image_file;
    if(product.id) demo.products=demo.products.map(p=>p.id===product.id?{...p,...saved}:p);
    else demo.products.push({...saved,id:crypto.randomUUID()});
    saveDemo(); return;
  }
  if(product.image_file?.file){
    const file=product.image_file.file;
    const safeName=`${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'-')}`;
    const {error:uploadError}=await supabase.storage.from('product-images').upload(safeName,file,{upsert:true,contentType:file.type});
    if(uploadError) throw uploadError;
    imageUrl=supabase.storage.from('product-images').getPublicUrl(safeName).data.publicUrl;
  }
  const payload={name:product.name,description:product.description,category:product.category||'Lainnya',unit:product.unit,price:Number(product.price),stock:Number(product.stock),active:product.active??true,image_url:imageUrl};
  const q=product.id?supabase.from('products').update(payload).eq('id',product.id):supabase.from('products').insert(payload);
  const {error}=await q; if(error) throw error;
}
export async function getOrders(){
  if(!isSupabaseConfigured) return sortOrders(demo.orders);
  const {data,error}=await supabase.from('orders').select('*, order_items(*)').order('created_at',{ascending:false});
  if(error) throw error;
  return (data||[]).map(o=>({...o,items:o.order_items||[]}));
}
export async function createOrder(order){
  const code=makeCode();
  const items=order.items.map(i=>({...i,line_total:Number(i.price)*Number(i.quantity)}));
  const subtotal=items.reduce((s,i)=>s+i.line_total,0);
  const payload={order_code:code,customer_name:order.customer_name,customer_phone:order.customer_phone,customer_address:order.customer_address||'',fulfillment:order.fulfillment||'delivery',notes:order.notes||'',status:'Baru',payment_method:order.payment_method||'Belum dibayar',payment_status:order.payment_status||'Belum Dibayar',source:order.source||'online',subtotal,total:subtotal};
  if(!isSupabaseConfigured){
    const o={...payload,id:crypto.randomUUID(),created_at:new Date().toISOString(),items:items.map(i=>({...i,id:crypto.randomUUID()}))};
    demo.orders.unshift(o); saveDemo(); return o;
  }
  if (payload.source === 'online') {
    const {data,error}=await supabase.rpc('create_public_order',{
      p_order: {
        customer_name: payload.customer_name,
        customer_phone: payload.customer_phone,
        customer_address: payload.customer_address,
        fulfillment: payload.fulfillment,
        notes: payload.notes,
        payment_method: payload.payment_method,
        payment_status: payload.payment_status
      },
      p_items: items.map(i=>({product_id:i.product_id,quantity:Number(i.quantity)}))
    });
    if(error) throw error;
    return {...data,created_at:new Date().toISOString(),items};
  }
  const {data,error}=await supabase.from('orders').insert(payload).select().single();
  if(error) throw error;
  const rows=items.map(i=>({order_id:data.id,product_id:i.product_id||null,product_name:i.product_name,quantity:Number(i.quantity),unit:i.unit,price:Number(i.price),line_total:Number(i.line_total)}));
  const {error:itemError}=await supabase.from('order_items').insert(rows);
  if(itemError) throw itemError;
  return {...data,items:rows};
}
export async function updateOrder(id, patch){
  if(!isSupabaseConfigured){demo.orders=demo.orders.map(o=>o.id===id?{...o,...patch}:o);saveDemo();return;}
  const {error}=await supabase.from('orders').update(patch).eq('id',id); if(error) throw error;
}
export async function getCustomers(){
  if(!isSupabaseConfigured){
    const map=new Map(); demo.orders.forEach(o=>map.set(o.customer_phone,{name:o.customer_name,phone:o.customer_phone,address:o.customer_address}));
    return [...map.values()];
  }
  const {data,error}=await supabase.from('customers').select('*').order('created_at',{ascending:false});
  if(error) throw error; return data||[];
}
export async function saveCustomer(c){
  if(!isSupabaseConfigured) return;
  const {error}=await supabase.from('customers').upsert({name:c.name,phone:c.phone,address:c.address||''},{onConflict:'phone'});
  if(error) throw error;
}
export function subscribeOrders(callback){
  if(!isSupabaseConfigured) return ()=>{};
  const channel=supabase.channel('depot-orders-live').on('postgres_changes',{event:'*',schema:'public',table:'orders'},callback).subscribe();
  return ()=>supabase.removeChannel(channel);
}
export async function login(email,password){
  if(!isSupabaseConfigured) throw new Error('Mode demo tidak menyediakan login. Konfigurasikan Supabase untuk login admin.');
  const {data,error}=await supabase.auth.signInWithPassword({email,password}); if(error) throw error; return data;
}
export async function logout(){ if(supabase) await supabase.auth.signOut(); }
export async function getSession(){ if(!supabase) return null; const {data}=await supabase.auth.getSession(); return data.session; }
export async function getProfile(userId){
  if(!supabase) return null;
  const {data,error}=await supabase.from('profiles').select('*').eq('id',userId).single();
  if(error) throw error; return data;
}
export function subscribeAuth(callback){
  if(!supabase) return ()=>{};
  const {data}=supabase.auth.onAuthStateChange((_event,session)=>callback(session));
  return ()=>data.subscription.unsubscribe();
}
export { isSupabaseConfigured };
