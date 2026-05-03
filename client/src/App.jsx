import { useState, useRef, useEffect, useCallback } from "react";
import { io } from "socket.io-client";
import { User, Calendar, Clock, ArrowLeftRight, LogOut, ChevronDown, Check, X, Bell, Plus, Shield } from "lucide-react";
import { api, getToken, setToken, clearToken } from "./api";

// ─── Constants ───────────────────────────────────────────────────────────────
const DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const DAY_LABEL = {monday:'Monday',tuesday:'Tuesday',wednesday:'Wednesday',thursday:'Thursday',friday:'Friday',saturday:'Saturday',sunday:'Sunday'};
const DAY_SHORT  = {monday:'Mon',tuesday:'Tue',wednesday:'Wed',thursday:'Thu',friday:'Fri',saturday:'Sat',sunday:'Sun'};
const FF = "'Plus Jakarta Sans', sans-serif";

const buildTimes = () => { const t=[]; for(let h=8;h<=22;h++){t.push(`${String(h).padStart(2,'0')}:00`);if(h<22)t.push(`${String(h).padStart(2,'0')}:30`);} return t; };
const TIMES = buildTimes();
const toMins = t => { const [h,m]=t.split(':').map(Number); return h*60+m; };
const to12 = t => { if(!t)return''; const[h,m]=t.split(':').map(Number); return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`; };
const initials = n => n?n.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase():'?';

let socket = null;

// ─── UI Primitives ────────────────────────────────────────────────────────────
const Btn = ({children,variant='primary',onClick,style:s={},disabled=false,size='md',type='button'}) => {
  const pad = size==='sm'?'7px 16px':size==='lg'?'14px 32px':'11px 22px';
  const base = {fontFamily:FF,fontWeight:600,fontSize:size==='sm'?13:14,cursor:disabled?'not-allowed':'pointer',border:'none',borderRadius:10,padding:pad,transition:'opacity .15s',opacity:disabled?.5:1,...s};
  const v = {primary:{background:'#000',color:'#fff'},outline:{background:'transparent',color:'#000',border:'1.5px solid #000'},danger:{background:'transparent',color:'#c0392b',border:'1.5px solid #c0392b'},ghost:{background:'transparent',color:'#555',border:'none'},white:{background:'#fff',color:'#000',border:'1.5px solid #e0e0e0'}};
  return <button type={type} disabled={disabled} onClick={onClick} style={{...base,...v[variant]}}>{children}</button>;
};

const Inp = ({label,error,...p}) => (
  <div style={{marginBottom:18}}>
    {label&&<div style={{fontSize:11,fontWeight:700,color:'#000',letterSpacing:.8,marginBottom:7,textTransform:'uppercase',fontFamily:FF}}>{label}</div>}
    <input {...p} style={{fontFamily:FF,width:'100%',border:`1.5px solid ${error?'#c0392b':'#e8e8e8'}`,borderRadius:10,padding:'11px 14px',fontSize:14,color:'#000',background:'#fff',outline:'none',boxSizing:'border-box',...p.style}}/>
    {error&&<div style={{fontSize:12,color:'#c0392b',marginTop:5,fontFamily:FF}}>{error}</div>}
  </div>
);

const Card = ({children,style:s={}}) => (
  <div style={{background:'#fff',border:'1.5px solid #f0f0f0',borderRadius:16,padding:24,boxShadow:'0 1px 6px rgba(0,0,0,.03)',...s}}>{children}</div>
);

const Ava = ({name,pic,size=36}) => (
  pic ? <img src={pic} alt={name} style={{width:size,height:size,borderRadius:'50%',objectFit:'cover',border:'1.5px solid #e8e8e8',flexShrink:0}}/>
      : <div style={{width:size,height:size,borderRadius:'50%',background:'#000',color:'#fff',display:'flex',alignItems:'center',justifyContent:'center',fontSize:size*.34,fontWeight:700,fontFamily:FF,flexShrink:0}}>{initials(name)}</div>
);

const Toggle = ({on,onChange}) => (
  <div onClick={()=>onChange(!on)} style={{width:42,height:24,borderRadius:12,background:on?'#000':'#e0e0e0',cursor:'pointer',position:'relative',transition:'background .2s',flexShrink:0}}>
    <div style={{position:'absolute',top:3,left:on?20:3,width:18,height:18,borderRadius:'50%',background:'#fff',transition:'left .2s',boxShadow:'0 1px 3px rgba(0,0,0,.2)'}}/>
  </div>
);

const Badge = ({children,color='#000'}) => (
  <span style={{background:color,color:'#fff',borderRadius:6,padding:'3px 9px',fontSize:11,fontWeight:700,fontFamily:FF,letterSpacing:.3,display:'inline-block'}}>{children}</span>
);

const Divider = ({m='20px 0'}) => <hr style={{border:'none',borderTop:'1px solid #f0f0f0',margin:m}}/>;

const Modal = ({open,onClose,title,children,width=520}) => {
  if(!open)return null;
  return (
    <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.45)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center',padding:20}} onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div style={{background:'#fff',borderRadius:20,padding:32,width:'100%',maxWidth:width,maxHeight:'85vh',overflowY:'auto',boxSizing:'border-box'}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:24}}>
          <div style={{fontSize:18,fontWeight:700,fontFamily:FF}}>{title}</div>
          <button onClick={onClose} style={{background:'none',border:'none',cursor:'pointer',padding:4,display:'flex',color:'#777'}}><X size={18}/></button>
        </div>
        {children}
      </div>
    </div>
  );
};

const Alert = ({msg,type='error'}) => msg?(
  <div style={{background:type==='error'?'#fff5f5':'#f0fff4',border:`1.5px solid ${type==='error'?'#fec5c5':'#9ae6b4'}`,borderRadius:10,padding:'10px 14px',fontSize:13,color:type==='error'?'#c0392b':'#276749',marginBottom:16,fontFamily:FF}}>{msg}</div>
):null;

// ─── Auth Page ─────────────────────────────────────────────────────────────────
function AuthPage({onLogin}) {
  const [mode,setMode] = useState('login');
  const [form,setForm] = useState({email:'',password:'',name:'',dob:'',address:'',phone:'',role:'staff',confirmPassword:''});
  const [err,setErr] = useState('');
  const [loading,setLoading] = useState(false);
  const set = k => e => setForm(f=>({...f,[k]:e.target.value}));

  // Handle Google redirect token in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const error = params.get('error');
    if (token) { setToken(token); window.history.replaceState({},'','/'); onLogin(); }
    if (error) { setErr('Google sign-in failed. Please try again.'); window.history.replaceState({},'','/'); }
  }, [onLogin]);

  const login = async () => {
    setErr(''); setLoading(true);
    try { const r = await api.post('/auth/login',{email:form.email,password:form.password}); setToken(r.token); onLogin(); }
    catch(e) { setErr(e.message); }
    setLoading(false);
  };

  const signup = async () => {
    setErr(''); setLoading(true);
    if(form.password!==form.confirmPassword){setErr('Passwords do not match');setLoading(false);return;}
    try { const r = await api.post('/auth/signup',{name:form.name,email:form.email,password:form.password,dob:form.dob,address:form.address,phone:form.phone,role:form.role}); setToken(r.token); onLogin(); }
    catch(e) { setErr(e.message); }
    setLoading(false);
  };

  const googleLogin = () => window.location.href = 'http://localhost:3001/auth/google';

  return (
    <div style={{minHeight:'100vh',display:'flex',fontFamily:FF}}>
      {/* Left */}
      <div style={{flex:1,background:'#000',display:'flex',flexDirection:'column',justifyContent:'center',alignItems:'center',padding:60,color:'#fff',minHeight:'100vh'}}>
        <div>
          <div style={{fontSize:11,fontWeight:700,letterSpacing:3,color:'#555',marginBottom:16,textTransform:'uppercase'}}>Shift Management</div>
          <div style={{fontSize:52,fontWeight:800,lineHeight:1.1,marginBottom:20}}>Rota</div>
          <div style={{fontSize:16,color:'#777',lineHeight:1.7,maxWidth:300}}>Smart scheduling for teams. Availability-driven, fair, and effortless.</div>
          <div style={{marginTop:48,display:'flex',flexDirection:'column',gap:16}}>
            {[{icon:'⏰',t:'Availability-first scheduling'},{icon:'🔄',t:'Real-time shift updates'},{icon:'🔒',t:'Secure local database'}].map(x=>(
              <div key={x.t} style={{display:'flex',alignItems:'center',gap:12,color:'#999',fontSize:14}}><span>{x.icon}</span>{x.t}</div>
            ))}
          </div>
          <div style={{marginTop:48,borderTop:'1px solid #1a1a1a',paddingTop:24}}>
            <div style={{fontSize:11,color:'#444',fontWeight:600,letterSpacing:1,textTransform:'uppercase',marginBottom:10}}>Data stored on your laptop</div>
            <div style={{fontSize:12,color:'#555',lineHeight:1.8}}>SQLite database · No cloud required · Fully offline</div>
          </div>
        </div>
      </div>

      {/* Right */}
      <div style={{width:480,display:'flex',flexDirection:'column',justifyContent:'center',padding:'60px 56px',overflowY:'auto'}}>
        <div style={{fontSize:26,fontWeight:800,marginBottom:6}}>{mode==='login'?'Welcome back':'Create account'}</div>
        <div style={{fontSize:14,color:'#777',marginBottom:32}}>{mode==='login'?'Sign in to your account':'Join your team on Rota'}</div>

        {/* Google */}
        <button onClick={googleLogin} style={{fontFamily:FF,display:'flex',alignItems:'center',justifyContent:'center',gap:10,border:'1.5px solid #e8e8e8',borderRadius:10,padding:'11px 20px',fontSize:14,fontWeight:600,cursor:'pointer',background:'#fff',color:'#000',width:'100%',marginBottom:20}}>
          <svg width="18" height="18" viewBox="0 0 18 18"><path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/><path d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/><path d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z" fill="#FBBC05"/><path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/></svg>
          Continue with Google
        </button>

        <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:20}}>
          <div style={{flex:1,height:1,background:'#f0f0f0'}}/><div style={{fontSize:12,color:'#bbb',fontWeight:600}}>or</div><div style={{flex:1,height:1,background:'#f0f0f0'}}/>
        </div>

        <Alert msg={err}/>

        {mode==='signup'&&<Inp label="Full Name *" value={form.name} onChange={set('name')} placeholder="Jane Smith"/>}
        <Inp label="Email Address *" type="email" value={form.email} onChange={set('email')} placeholder="you@example.com"/>
        <Inp label="Password *" type="password" value={form.password} onChange={set('password')} placeholder="••••••••"/>
        {mode==='signup'&&<>
          <Inp label="Confirm Password *" type="password" value={form.confirmPassword} onChange={set('confirmPassword')} placeholder="••••••••"/>
          <Inp label="Date of Birth" type="date" value={form.dob} onChange={set('dob')}/>
          <Inp label="Phone Number" value={form.phone} onChange={set('phone')} placeholder="+44 7700 000000"/>
          <Inp label="Address" value={form.address} onChange={set('address')} placeholder="123 Main St, London"/>
          <div style={{marginBottom:18}}>
            <div style={{fontSize:11,fontWeight:700,color:'#000',letterSpacing:.8,marginBottom:7,textTransform:'uppercase',fontFamily:FF}}>Role *</div>
            <select value={form.role} onChange={set('role')} style={{fontFamily:FF,width:'100%',border:'1.5px solid #e8e8e8',borderRadius:10,padding:'11px 14px',fontSize:14,color:'#000',background:'#fff',outline:'none',cursor:'pointer',boxSizing:'border-box'}}>
              <option value="staff">Staff</option>
              <option value="management">Management</option>
            </select>
          </div>
        </>}

        <Btn onClick={mode==='login'?login:signup} size="lg" style={{width:'100%',marginTop:4,marginBottom:20}} disabled={loading}>
          {loading?'Please wait…':mode==='login'?'Sign In':'Create Account'}
        </Btn>
        <div style={{textAlign:'center',fontSize:14,color:'#777'}}>
          {mode==='login'?<>Don't have an account? <span onClick={()=>{setMode('signup');setErr('');}} style={{color:'#000',fontWeight:700,cursor:'pointer'}}>Sign up</span></>
                        :<>Already have an account? <span onClick={()=>{setMode('login');setErr('');}} style={{color:'#000',fontWeight:700,cursor:'pointer'}}>Sign in</span></>}
        </div>
      </div>
    </div>
  );
}

// ─── NavBar ─────────────────────────────────────────────────────────────────
function NavBar({me,screen,setScreen,pendingSwaps,onLogout}) {
  const [dd,setDd] = useState(false);
  const navItems = me?.role==='management'
    ? [{id:'dashboard',label:'Dashboard',icon:<Shield size={15}/>},{id:'allshifts',label:'All Shifts',icon:<Calendar size={15}/>},{id:'swaps',label:'Swaps',icon:<ArrowLeftRight size={15}/>}]
    : [{id:'shifts',label:'My Shifts',icon:<Calendar size={15}/>},{id:'availability',label:'Availability',icon:<Clock size={15}/>},{id:'swaps',label:'Swaps',icon:<ArrowLeftRight size={15}/>}];
  return (
    <div style={{height:60,background:'#fff',borderBottom:'1.5px solid #f0f0f0',display:'flex',alignItems:'center',padding:'0 32px',fontFamily:FF,position:'sticky',top:0,zIndex:100}}>
      <div style={{fontSize:18,fontWeight:800,letterSpacing:-0.5,marginRight:48}}>Rota</div>
      <div style={{display:'flex',gap:4,flex:1}}>
        {navItems.map(n=>(
          <button key={n.id} onClick={()=>setScreen(n.id)} style={{fontFamily:FF,display:'flex',alignItems:'center',gap:6,padding:'7px 14px',borderRadius:9,border:'none',cursor:'pointer',fontSize:13,fontWeight:600,background:screen===n.id?'#000':'transparent',color:screen===n.id?'#fff':'#555',position:'relative'}}>
            {n.icon}{n.label}
            {n.id==='swaps'&&pendingSwaps>0&&<span style={{position:'absolute',top:4,right:6,width:8,height:8,borderRadius:'50%',background:'#e74c3c'}}/>}
          </button>
        ))}
      </div>
      <div style={{position:'relative'}}>
        <div onClick={()=>setDd(d=>!d)} style={{display:'flex',alignItems:'center',gap:10,cursor:'pointer',padding:'6px 10px',borderRadius:10,border:'1.5px solid #f0f0f0'}}>
          <Ava name={me?.name} pic={me?.pic} size={28}/><div style={{fontSize:13,fontWeight:600,maxWidth:120,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{me?.name}</div><ChevronDown size={14} color="#999"/>
        </div>
        {dd&&(
          <div style={{position:'absolute',top:50,right:0,background:'#fff',border:'1.5px solid #f0f0f0',borderRadius:14,padding:8,minWidth:180,boxShadow:'0 4px 20px rgba(0,0,0,.08)',zIndex:200}} onMouseLeave={()=>setDd(false)}>
            <button onClick={()=>{setScreen('profile');setDd(false);}} style={{fontFamily:FF,display:'flex',alignItems:'center',gap:10,width:'100%',padding:'9px 12px',border:'none',borderRadius:8,background:'none',cursor:'pointer',fontSize:13,fontWeight:600,color:'#000'}}><User size={14}/>Profile</button>
            <Divider m="6px 8px"/>
            <button onClick={onLogout} style={{fontFamily:FF,display:'flex',alignItems:'center',gap:10,width:'100%',padding:'9px 12px',border:'none',borderRadius:8,background:'none',cursor:'pointer',fontSize:13,fontWeight:600,color:'#c0392b'}}><LogOut size={14}/>Sign Out</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Profile Page ─────────────────────────────────────────────────────────────
function ProfilePage({me,setMe}) {
  const [form,setForm] = useState({name:me.name||'',dob:me.dob||'',address:me.address||'',phone:me.phone||''});
  const [msg,setMsg] = useState('');
  const [err,setErr] = useState('');
  const fileRef = useRef();
  const set = k => e => setForm(f=>({...f,[k]:e.target.value}));

  const save = async () => {
    setErr('');setMsg('');
    try { const r = await api.patch('/users/me', form); setMe(r.user); setMsg('Changes saved!'); setTimeout(()=>setMsg(''),2500); }
    catch(e) { setErr(e.message); }
  };

  const handlePic = e => {
    const file = e.target.files[0]; if(!file)return;
    const r = new FileReader();
    r.onload = async ev => {
      try { const res = await api.patch('/users/me',{pic:ev.target.result}); setMe(res.user); }
      catch(e) { setErr('Photo upload failed'); }
    };
    r.readAsDataURL(file);
  };

  return (
    <div style={{maxWidth:600,margin:'40px auto',padding:'0 24px',fontFamily:FF}}>
      <div style={{fontSize:24,fontWeight:800,marginBottom:6}}>Profile</div>
      <div style={{fontSize:14,color:'#888',marginBottom:32}}>Manage your personal information</div>
      <Card style={{marginBottom:20}}>
        <div style={{display:'flex',alignItems:'center',gap:20,marginBottom:16}}>
          <div style={{position:'relative'}}>
            <Ava name={me.name} pic={me.pic} size={72}/>
            <div onClick={()=>fileRef.current.click()} style={{position:'absolute',bottom:0,right:0,width:24,height:24,background:'#000',borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',border:'2px solid #fff'}}>
              <Plus size={12} color="#fff"/>
            </div>
          </div>
          <div>
            <div style={{fontSize:18,fontWeight:700}}>{me.name}</div>
            <div style={{fontSize:13,color:'#888',marginBottom:8}}>{me.email}</div>
            <Badge color={me.role==='management'?'#000':'#333'}>{me.role==='management'?'Management':'Staff'}</Badge>
          </div>
          <input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onChange={handlePic}/>
        </div>
        <div style={{fontSize:11,color:'#ccc',fontWeight:600,letterSpacing:.5}}>Click the + to change your profile photo</div>
      </Card>
      <Card>
        <div style={{fontSize:13,fontWeight:700,textTransform:'uppercase',letterSpacing:.5,marginBottom:20}}>Personal Details</div>
        <Alert msg={err}/><Alert msg={msg} type="success"/>
        <Inp label="Full Name" value={form.name} onChange={set('name')}/>
        <Inp label="Date of Birth" type="date" value={form.dob} onChange={set('dob')}/>
        <Inp label="Phone Number" value={form.phone} onChange={set('phone')}/>
        <Inp label="Address" value={form.address} onChange={set('address')}/>
        <div style={{marginBottom:18}}>
          <div style={{fontSize:11,fontWeight:700,color:'#000',letterSpacing:.8,marginBottom:7,textTransform:'uppercase',fontFamily:FF}}>Email</div>
          <div style={{fontFamily:FF,width:'100%',border:'1.5px solid #f0f0f0',borderRadius:10,padding:'11px 14px',fontSize:14,color:'#aaa',background:'#fafafa'}}>{me.email}</div>
        </div>
        <Btn onClick={save} style={{width:'100%'}}>Save Changes</Btn>
      </Card>
    </div>
  );
}

// ─── Availability Page ────────────────────────────────────────────────────────
function AvailabilityPage({me}) {
  const buildDef = () => DAYS.reduce((a,d)=>({...a,[d]:{on:d!=='sunday',from:'09:00',to:'17:00'}}),{dayOff:'sunday'});
  const [avail,setAvail] = useState(null);
  const [err,setErr] = useState('');
  const [msg,setMsg] = useState('');

  useEffect(()=>{ api.get('/availability/me').then(r=>setAvail(r.availability||buildDef())).catch(()=>setAvail(buildDef())); },[]);

  const setDay = (d,k,v) => setAvail(a=>({...a,[d]:{...a[d],[k]:v}}));

  const save = async () => {
    setErr('');setMsg('');
    const active = DAYS.filter(d=>avail[d]?.on);
    if(active.length<1){setErr('You must be available at least 1 day.');return;}
    if(!avail.dayOff){setErr('Please select your compulsory day off.');return;}
    try { await api.post('/availability',{availability:avail}); setMsg('Availability saved!'); setTimeout(()=>setMsg(''),2500); }
    catch(e){setErr(e.message);}
  };

  if(!avail) return <div style={{textAlign:'center',padding:80,fontFamily:FF,color:'#aaa'}}>Loading…</div>;

  return (
    <div style={{maxWidth:700,margin:'40px auto',padding:'0 24px',fontFamily:FF}}>
      <div style={{fontSize:24,fontWeight:800,marginBottom:6}}>My Availability</div>
      <div style={{fontSize:14,color:'#888',marginBottom:8}}>Set your available hours for each day (8:00 AM – 10:00 PM). One compulsory day off required.</div>
      <div style={{background:'#f9f9f9',borderRadius:10,padding:'10px 16px',fontSize:13,color:'#555',marginBottom:24,border:'1.5px solid #f0f0f0'}}>
        ⚠️ Management will use this to generate your shifts. Keep it accurate and up to date.
      </div>
      {DAYS.map(day=>(
        <Card key={day} style={{marginBottom:12,padding:'16px 20px'}}>
          <div style={{display:'flex',alignItems:'center',gap:16,flexWrap:'wrap'}}>
            <div style={{width:100,fontSize:14,fontWeight:700}}>{DAY_LABEL[day]}</div>
            <Toggle on={!!avail[day]?.on} onChange={v=>setDay(day,'on',v)}/>
            <div style={{fontSize:13,color:'#999',width:60}}>{avail[day]?.on?'Available':'Off'}</div>
            {avail[day]?.on&&<>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <select value={avail[day]?.from||'09:00'} onChange={e=>setDay(day,'from',e.target.value)} style={{fontFamily:FF,border:'1.5px solid #e8e8e8',borderRadius:8,padding:'7px 10px',fontSize:13,cursor:'pointer',outline:'none'}}>
                  {TIMES.filter(t=>t<(avail[day]?.to||'22:00')).map(t=><option key={t} value={t}>{to12(t)}</option>)}
                </select>
                <span style={{color:'#bbb',fontSize:12}}>to</span>
                <select value={avail[day]?.to||'17:00'} onChange={e=>setDay(day,'to',e.target.value)} style={{fontFamily:FF,border:'1.5px solid #e8e8e8',borderRadius:8,padding:'7px 10px',fontSize:13,cursor:'pointer',outline:'none'}}>
                  {TIMES.filter(t=>t>(avail[day]?.from||'09:00')).map(t=><option key={t} value={t}>{to12(t)}</option>)}
                </select>
              </div>
              <div style={{fontSize:12,color:'#aaa'}}>({((toMins(avail[day]?.to||'17:00')-toMins(avail[day]?.from||'09:00'))/60).toFixed(1)} hrs)</div>
            </>}
          </div>
        </Card>
      ))}
      <Card style={{marginTop:20,marginBottom:24}}>
        <div style={{fontSize:13,fontWeight:700,textTransform:'uppercase',letterSpacing:.5,marginBottom:16}}>Compulsory Day Off</div>
        <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
          {DAYS.map(d=>(
            <button key={d} onClick={()=>setAvail(a=>({...a,[d]:{...a[d],on:false},dayOff:d}))} style={{fontFamily:FF,padding:'8px 16px',borderRadius:9,border:'1.5px solid',borderColor:avail.dayOff===d?'#000':'#e8e8e8',background:avail.dayOff===d?'#000':'#fff',color:avail.dayOff===d?'#fff':'#555',fontSize:13,fontWeight:600,cursor:'pointer'}}>
              {DAY_SHORT[d]}
            </button>
          ))}
        </div>
        {avail.dayOff&&<div style={{marginTop:12,fontSize:13,color:'#888'}}>You won't be available on <strong>{DAY_LABEL[avail.dayOff]}</strong></div>}
      </Card>
      <Alert msg={err}/><Alert msg={msg} type="success"/>
      <Btn onClick={save} size="lg" style={{width:'100%'}}>Save Availability</Btn>
    </div>
  );
}

// ─── Management Dashboard ─────────────────────────────────────────────────────
function ManagementPage({onShiftsGenerated}) {
  const [tab,setTab] = useState('staff');
  const [users,setUsers] = useState([]);
  const [alloc,setAlloc] = useState({});
  const [loading,setLoading] = useState(false);
  const [err,setErr] = useState('');

  const loadUsers = useCallback(()=>{
    api.get('/users').then(us=>{
      setUsers(us);
      setAlloc(a=>{ const n={...a}; us.filter(u=>u.role==='staff').forEach(u=>{ if(!n[u.id]) n[u.id]='40'; }); return n; });
    }).catch(()=>{});
  },[]);

  useEffect(()=>loadUsers(),[loadUsers]);

  const staff = users.filter(u=>u.role==='staff');

  const generate = async () => {
    setErr('');setLoading(true);
    try {
      const allocations = {};
      staff.forEach(u=>{ if(alloc[u.id]&&+alloc[u.id]>0) allocations[u.id]=+alloc[u.id]; });
      await api.post('/shifts/generate',{allocations});
      onShiftsGenerated();
      setTab('summary');
    } catch(e){setErr(e.message);}
    setLoading(false);
  };

  const tabs = [{id:'staff',label:'Staff & Availability'},{id:'allocate',label:'Allocate & Generate'},{id:'summary',label:'Summary'}];

  return (
    <div style={{maxWidth:900,margin:'40px auto',padding:'0 24px',fontFamily:FF}}>
      <div style={{fontSize:24,fontWeight:800,marginBottom:6}}>Management Dashboard</div>
      <div style={{fontSize:14,color:'#888',marginBottom:28}}>Oversee staff availability and generate shift schedules</div>
      <div style={{display:'flex',gap:4,marginBottom:28,background:'#f5f5f5',borderRadius:12,padding:4,width:'fit-content'}}>
        {tabs.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{fontFamily:FF,padding:'8px 20px',borderRadius:9,border:'none',cursor:'pointer',fontSize:13,fontWeight:600,background:tab===t.id?'#000':'transparent',color:tab===t.id?'#fff':'#666'}}>
            {t.label}
          </button>
        ))}
      </div>

      {tab==='staff'&&(
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(260px,1fr))',gap:16}}>
          {staff.map(u=>(
            <Card key={u.id}>
              <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:16}}>
                <Ava name={u.name} pic={u.pic} size={40}/>
                <div><div style={{fontSize:14,fontWeight:700}}>{u.name}</div><div style={{fontSize:12,color:'#999'}}>{u.email}</div></div>
              </div>
              {u.availability?<>
                <div style={{fontSize:11,fontWeight:700,color:'#aaa',letterSpacing:.5,textTransform:'uppercase',marginBottom:10}}>Weekly Availability</div>
                {DAYS.map(d=>(
                  <div key={d} style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'5px 0',borderBottom:'1px solid #f5f5f5',fontSize:13}}>
                    <span style={{fontWeight:600,color:u.availability[d]?.on?'#000':'#ccc',width:90}}>{DAY_SHORT[d]}</span>
                    {u.availability[d]?.on?<span style={{color:'#555',fontSize:12}}>{to12(u.availability[d].from)} – {to12(u.availability[d].to)}</span>:<span style={{color:'#ddd',fontSize:12}}>—</span>}
                  </div>
                ))}
                <div style={{marginTop:10,fontSize:12,color:'#888'}}>Day off: <strong>{DAY_LABEL[u.availability.dayOff]}</strong></div>
              </>:<div style={{fontSize:13,color:'#ddd',padding:'12px 0',textAlign:'center'}}>No availability set</div>}
            </Card>
          ))}
        </div>
      )}

      {tab==='allocate'&&(
        <div>
          <Card style={{marginBottom:20}}>
            <div style={{fontSize:13,fontWeight:700,textTransform:'uppercase',letterSpacing:.5,marginBottom:20}}>Allocate Weekly Hours</div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:0}}>
              <div style={{fontSize:11,fontWeight:700,color:'#aaa',letterSpacing:.5,textTransform:'uppercase',paddingBottom:10}}>Staff Member</div>
              <div style={{fontSize:11,fontWeight:700,color:'#aaa',letterSpacing:.5,textTransform:'uppercase',paddingBottom:10}}>Hours / Week</div>
              {staff.map(u=><>
                <div key={u.id+'n'} style={{display:'flex',alignItems:'center',gap:10,padding:'12px 0',borderTop:'1px solid #f5f5f5'}}>
                  <Ava name={u.name} pic={u.pic} size={32}/>
                  <div><div style={{fontSize:14,fontWeight:600}}>{u.name}</div><div style={{fontSize:11,color:'#aaa'}}>{u.availability?'Availability set ✓':'No availability'}</div></div>
                </div>
                <div key={u.id+'h'} style={{display:'flex',alignItems:'center',gap:8,padding:'12px 0',borderTop:'1px solid #f5f5f5'}}>
                  <input type="number" min="0" max="48" value={alloc[u.id]||''} onChange={e=>setAlloc(a=>({...a,[u.id]:e.target.value}))} disabled={!u.availability} style={{fontFamily:FF,border:'1.5px solid #e8e8e8',borderRadius:8,padding:'8px 12px',fontSize:14,width:80,outline:'none',color:'#000',background:u.availability?'#fff':'#fafafa'}}/>
                  <span style={{fontSize:13,color:'#888'}}>hrs</span>
                </div>
              </>)}
            </div>
          </Card>
          <Alert msg={err}/>
          <Btn onClick={generate} size="lg" style={{width:'100%'}} disabled={loading}>{loading?'Generating…':'Generate Shifts for All Staff'}</Btn>
        </div>
      )}

      {tab==='summary'&&(
        <div>
          {staff.map(u=>(
            <div key={u.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'14px 0',borderBottom:'1px solid #f5f5f5'}}>
              <div style={{display:'flex',alignItems:'center',gap:12}}><Ava name={u.name} pic={u.pic} size={32}/><div style={{fontSize:14,fontWeight:600}}>{u.name}</div></div>
              <div style={{fontSize:13,color:'#888'}}>{alloc[u.id]||0} hrs allocated</div>
            </div>
          ))}
          <div style={{marginTop:20,fontSize:13,color:'#888'}}>Shifts have been generated. Staff can view their schedules in "My Shifts".</div>
        </div>
      )}
    </div>
  );
}

// ─── All Shifts (Management) ──────────────────────────────────────────────────
function AllShiftsPage({refreshTrigger}) {
  const [shifts,setShifts] = useState([]);
  const [users,setUsers] = useState([]);
  const [filter,setFilter] = useState('all');

  useEffect(()=>{ api.get('/shifts').then(setShifts).catch(()=>{}); },[refreshTrigger]);
  useEffect(()=>{ api.get('/users').then(setUsers).catch(()=>{}); },[]);

  const staff = users.filter(u=>u.role==='staff');
  const displayed = filter==='all'?shifts:shifts.filter(s=>s.user_id===filter);

  return (
    <div style={{maxWidth:900,margin:'40px auto',padding:'0 24px',fontFamily:FF}}>
      <div style={{fontSize:24,fontWeight:800,marginBottom:6}}>All Shifts</div>
      <div style={{fontSize:14,color:'#888',marginBottom:28}}>View all generated shifts across the team</div>
      <div style={{display:'flex',gap:8,marginBottom:24,flexWrap:'wrap'}}>
        <button onClick={()=>setFilter('all')} style={{fontFamily:FF,padding:'7px 16px',borderRadius:9,border:'1.5px solid',borderColor:filter==='all'?'#000':'#e8e8e8',background:filter==='all'?'#000':'#fff',color:filter==='all'?'#fff':'#555',fontSize:13,fontWeight:600,cursor:'pointer'}}>All Staff</button>
        {staff.map(u=>(
          <button key={u.id} onClick={()=>setFilter(u.id)} style={{fontFamily:FF,padding:'7px 16px',borderRadius:9,border:'1.5px solid',borderColor:filter===u.id?'#000':'#e8e8e8',background:filter===u.id?'#000':'#fff',color:filter===u.id?'#fff':'#555',fontSize:13,fontWeight:600,cursor:'pointer'}}>{u.name.split(' ')[0]}</button>
        ))}
      </div>
      {shifts.length===0?(
        <div style={{textAlign:'center',padding:'60px 0',color:'#ccc'}}><Calendar size={40} style={{marginBottom:12,opacity:.3}}/><div style={{fontSize:16,fontWeight:600,color:'#bbb'}}>No shifts yet — generate them in the Dashboard</div></div>
      ):DAYS.map(day=>{
        const ds=displayed.filter(s=>s.day===day);
        if(!ds.length)return null;
        return (
          <div key={day} style={{marginBottom:20}}>
            <div style={{fontSize:12,fontWeight:700,color:'#aaa',letterSpacing:.8,textTransform:'uppercase',marginBottom:10,display:'flex',alignItems:'center',gap:10}}>{DAY_LABEL[day]}<div style={{flex:1,height:1,background:'#f0f0f0'}}/></div>
            <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
              {ds.map(s=>(
                <Card key={s.id} style={{minWidth:200,padding:'14px 18px'}}>
                  <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}><Ava name={s.user_name} size={28}/><div style={{fontSize:13,fontWeight:700}}>{s.user_name}</div></div>
                  <div style={{fontSize:13,color:'#555'}}>{to12(s.start_time)} – {to12(s.end_time)}</div>
                  <div style={{fontSize:11,color:'#bbb',marginTop:3}}>{s.hours} hrs</div>
                </Card>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── My Shifts (Staff) ────────────────────────────────────────────────────────
function ShiftsPage({me,refreshTrigger}) {
  const [shifts,setShifts] = useState([]);
  const [allShifts,setAllShifts] = useState([]);
  const [swapModal,setSwapModal] = useState(null);
  const [selectedSwap,setSelectedSwap] = useState(null);
  const [err,setErr] = useState('');
  const [loading,setLoading] = useState(false);

  const load = useCallback(()=>{
    api.get('/shifts').then(r=>{
      setShifts(r.filter(s=>s.user_id===me.id));
      setAllShifts(r.filter(s=>s.user_id!==me.id));
    }).catch(()=>{});
  },[me.id,refreshTrigger]);

  useEffect(()=>load(),[load]);

  const requestSwap = async () => {
    if(!selectedSwap||!swapModal)return;
    setErr('');setLoading(true);
    try { await api.post('/swaps',{fromShiftId:swapModal.id,toShiftId:selectedSwap}); setSwapModal(null);setSelectedSwap(null); }
    catch(e){setErr(e.message);}
    setLoading(false);
  };

  const total = shifts.reduce((a,s)=>a+s.hours,0);

  return (
    <div style={{maxWidth:700,margin:'40px auto',padding:'0 24px',fontFamily:FF}}>
      <div style={{fontSize:24,fontWeight:800,marginBottom:6}}>My Shifts</div>
      <div style={{fontSize:14,color:'#888',marginBottom:28}}>Your assigned weekly schedule</div>
      {shifts.length===0?(
        <div style={{textAlign:'center',padding:'80px 0'}}><Calendar size={40} style={{marginBottom:12,opacity:.2}}/><div style={{fontSize:16,fontWeight:600,color:'#bbb'}}>No shifts assigned yet</div><div style={{fontSize:13,color:'#ccc',marginTop:6}}>Management will assign your shifts soon</div></div>
      ):<>
        <div style={{display:'flex',gap:12,marginBottom:24}}>
          <div style={{flex:1,background:'#000',color:'#fff',borderRadius:14,padding:'16px 20px'}}><div style={{fontSize:11,fontWeight:700,letterSpacing:.8,textTransform:'uppercase',opacity:.6,marginBottom:6}}>Total Hours</div><div style={{fontSize:28,fontWeight:800}}>{total.toFixed(1)}</div></div>
          <div style={{flex:1,background:'#f9f9f9',borderRadius:14,padding:'16px 20px',border:'1.5px solid #f0f0f0'}}><div style={{fontSize:11,fontWeight:700,letterSpacing:.8,textTransform:'uppercase',color:'#aaa',marginBottom:6}}>Working Days</div><div style={{fontSize:28,fontWeight:800}}>{shifts.length}</div></div>
        </div>
        {DAYS.map(day=>{
          const shift=shifts.find(s=>s.day===day);
          if(!shift)return null;
          return (
            <Card key={day} style={{marginBottom:12,padding:'16px 20px'}}>
              <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                <div>
                  <div style={{fontSize:12,fontWeight:700,color:'#aaa',letterSpacing:.5,textTransform:'uppercase',marginBottom:6}}>{DAY_LABEL[day]}</div>
                  <div style={{fontSize:16,fontWeight:700}}>{to12(shift.start_time)} – {to12(shift.end_time)}</div>
                  <div style={{fontSize:13,color:'#888',marginTop:3}}>{shift.hours} hours</div>
                </div>
                <Btn variant="outline" size="sm" onClick={()=>{setSwapModal(shift);setSelectedSwap(null);setErr('');}} style={{display:'flex',alignItems:'center',gap:6}}><ArrowLeftRight size={13}/>Request Swap</Btn>
              </div>
            </Card>
          );
        })}
      </>}

      <Modal open={!!swapModal} onClose={()=>setSwapModal(null)} title="Request Shift Swap">
        {swapModal&&<>
          <div style={{background:'#f9f9f9',borderRadius:12,padding:'12px 16px',marginBottom:20,fontSize:13}}>
            <div style={{fontWeight:700,marginBottom:2}}>Your shift to swap:</div>
            <div style={{color:'#555'}}>{DAY_LABEL[swapModal.day]} · {to12(swapModal.start_time)} – {to12(swapModal.end_time)} ({swapModal.hours} hrs)</div>
          </div>
          <div style={{fontSize:12,fontWeight:700,color:'#aaa',letterSpacing:.5,textTransform:'uppercase',marginBottom:12}}>Choose a shift to swap with</div>
          {allShifts.length===0?<div style={{color:'#bbb',textAlign:'center',padding:'24px 0',fontSize:13}}>No other shifts available</div>
          :allShifts.map(s=>(
            <div key={s.id} onClick={()=>setSelectedSwap(s.id)} style={{display:'flex',alignItems:'center',gap:14,padding:'12px 16px',borderRadius:12,border:`1.5px solid ${selectedSwap===s.id?'#000':'#f0f0f0'}`,marginBottom:8,cursor:'pointer',background:selectedSwap===s.id?'#f9f9f9':'#fff'}}>
              <Ava name={s.user_name} size={32}/>
              <div style={{flex:1}}><div style={{fontSize:13,fontWeight:700}}>{s.user_name}</div><div style={{fontSize:12,color:'#888'}}>{DAY_LABEL[s.day]} · {to12(s.start_time)} – {to12(s.end_time)}</div></div>
              {selectedSwap===s.id&&<Check size={16} color="#000"/>}
            </div>
          ))}
          <Alert msg={err}/>
          <Btn onClick={requestSwap} disabled={!selectedSwap||loading} style={{width:'100%',marginTop:16}}>{loading?'Sending…':'Send Swap Request'}</Btn>
        </>}
      </Modal>
    </div>
  );
}

// ─── Swaps Page ───────────────────────────────────────────────────────────────
function SwapsPage({me,refreshTrigger}) {
  const [swaps,setSwaps] = useState([]);

  const load = useCallback(()=>{ api.get('/swaps').then(setSwaps).catch(()=>{}); },[refreshTrigger]);
  useEffect(()=>load(),[load]);

  const respond = async (id,status) => {
    try { await api.patch(`/swaps/${id}`,{status}); load(); }
    catch(e){ alert(e.message); }
  };

  const StatusBadge = ({status}) => {
    const c={pending:'#f39c12',accepted:'#27ae60',rejected:'#c0392b'};
    return <span style={{background:c[status]||'#999',color:'#fff',borderRadius:6,padding:'3px 9px',fontSize:11,fontWeight:700,fontFamily:FF}}>{status.charAt(0).toUpperCase()+status.slice(1)}</span>;
  };

  const SwapCard = ({swap}) => {
    const isIncoming = swap.toUserId===me.id;
    const canRespond = isIncoming&&swap.status==='pending';
    return (
      <Card style={{marginBottom:12,padding:'16px 20px'}}>
        <div style={{display:'flex',alignItems:'flex-start',gap:12,flexWrap:'wrap'}}>
          <div style={{flex:1}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
              <Ava name={swap.fromShift?.userName||'Unknown'} size={28}/>
              <div>
                <div style={{fontSize:13,fontWeight:700}}>From User</div>
                {swap.fromShift?<div style={{fontSize:12,color:'#888'}}>{DAY_LABEL[swap.fromShift.day]} · {to12(swap.fromShift.start)} – {to12(swap.fromShift.end)}</div>:<div style={{fontSize:12,color:'#ccc'}}>Shift removed</div>}
              </div>
            </div>
            <div style={{display:'flex',alignItems:'center',gap:8,paddingLeft:4}}><ArrowLeftRight size={13} color="#aaa"/><span style={{fontSize:12,color:'#aaa'}}>swap with</span></div>
            <div style={{display:'flex',alignItems:'center',gap:8,marginTop:8}}>
              <Ava name="?" size={28}/>
              <div>
                <div style={{fontSize:13,fontWeight:700}}>To User</div>
                {swap.toShift?<div style={{fontSize:12,color:'#888'}}>{DAY_LABEL[swap.toShift.day]} · {to12(swap.toShift.start)} – {to12(swap.toShift.end)}</div>:<div style={{fontSize:12,color:'#ccc'}}>Shift removed</div>}
              </div>
            </div>
          </div>
          <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:8}}>
            <StatusBadge status={swap.status}/>
            {canRespond&&<div style={{display:'flex',gap:6,marginTop:4}}>
              <Btn variant="outline" size="sm" onClick={()=>respond(swap.id,'accepted')} style={{display:'flex',alignItems:'center',gap:4}}><Check size={12}/>Accept</Btn>
              <Btn variant="danger" size="sm" onClick={()=>respond(swap.id,'rejected')} style={{display:'flex',alignItems:'center',gap:4}}><X size={12}/>Decline</Btn>
            </div>}
          </div>
        </div>
      </Card>
    );
  };

  const incoming = swaps.filter(s=>s.toUserId===me.id);
  const outgoing = swaps.filter(s=>s.fromUserId===me.id);
  const isManager = me.role==='management';

  return (
    <div style={{maxWidth:700,margin:'40px auto',padding:'0 24px',fontFamily:FF}}>
      <div style={{fontSize:24,fontWeight:800,marginBottom:6}}>Shift Swaps</div>
      <div style={{fontSize:14,color:'#888',marginBottom:28}}>{isManager?'All swap requests across the team':'Manage your swap requests'}</div>

      {isManager?<>
        {swaps.length===0?<div style={{textAlign:'center',padding:'60px 0',color:'#ccc'}}><ArrowLeftRight size={40} style={{marginBottom:12,opacity:.2}}/><div style={{fontSize:16,fontWeight:600,color:'#bbb'}}>No swap requests yet</div></div>
        :swaps.map(s=><SwapCard key={s.id} swap={s}/>)}
      </>:<>
        {incoming.filter(s=>s.status==='pending').length>0&&(
          <div style={{background:'#fffbf0',border:'1.5px solid #fde68a',borderRadius:12,padding:'12px 16px',marginBottom:20,fontSize:13,display:'flex',alignItems:'center',gap:8}}>
            <Bell size={14} color="#f39c12"/><strong>{incoming.filter(s=>s.status==='pending').length} incoming swap request(s)</strong>
          </div>
        )}
        <div style={{fontSize:13,fontWeight:700,textTransform:'uppercase',letterSpacing:.5,color:'#aaa',marginBottom:12}}>Incoming Requests</div>
        {incoming.length===0?<div style={{color:'#ccc',fontSize:13,marginBottom:24,padding:'12px 0'}}>No incoming requests</div>:incoming.map(s=><SwapCard key={s.id} swap={s}/>)}
        <Divider m="24px 0"/>
        <div style={{fontSize:13,fontWeight:700,textTransform:'uppercase',letterSpacing:.5,color:'#aaa',marginBottom:12}}>My Sent Requests</div>
        {outgoing.length===0?<div style={{color:'#ccc',fontSize:13,padding:'12px 0'}}>No outgoing requests</div>:outgoing.map(s=><SwapCard key={s.id} swap={s}/>)}
      </>}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [me,setMe] = useState(null);
  const [screen,setScreen] = useState('shifts');
  const [loading,setLoading] = useState(true);
  const [refreshTrigger,setRefresh] = useState(0);
  const [pendingSwaps,setPendingSwaps] = useState(0);

  const refresh = () => setRefresh(r=>r+1);

  // Restore session on load
  useEffect(()=>{
    const token = getToken();
    if(!token){setLoading(false);return;}
    api.get('/auth/me').then(r=>{
      setMe(r.user);
      setScreen(r.user.role==='management'?'dashboard':'shifts');
      initSocket(token);
    }).catch(()=>{ clearToken(); }).finally(()=>setLoading(false));
  },[]);

  // Count pending swaps
  useEffect(()=>{
    if(!me)return;
    api.get('/swaps').then(swaps=>{
      setPendingSwaps(swaps.filter(s=>s.toUserId===me.id&&s.status==='pending').length);
    }).catch(()=>{});
  },[me,refreshTrigger]);

  const initSocket = (token) => {
    if(socket) socket.disconnect();
    socket = io('http://localhost:3001',{auth:{token}});
    socket.on('shifts:generated', ()=>refresh());
    socket.on('swap:incoming',    ()=>{refresh();});
    socket.on('swap:resolved',    ()=>refresh());
    socket.on('swaps:updated',    ()=>refresh());
    socket.on('availability:updated',()=>refresh());
  };

  const handleLogin = async () => {
    const r = await api.get('/auth/me');
    setMe(r.user);
    setScreen(r.user.role==='management'?'dashboard':'shifts');
    initSocket(getToken());
  };

  const handleLogout = () => {
    clearToken();
    if(socket){socket.disconnect();socket=null;}
    setMe(null);
  };

  useEffect(()=>{
    const link = document.createElement('link');
    link.rel='stylesheet';
    link.href='https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap';
    document.head.appendChild(link);
    return()=>document.head.removeChild(link);
  },[]);

  if(loading) return <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:FF,color:'#aaa',fontSize:14}}>Loading Rota…</div>;
  if(!me) return <AuthPage onLogin={handleLogin}/>;

  return (
    <div style={{minHeight:'100vh',background:'#fff',fontFamily:FF,color:'#000'}}>
      <style>{`*{box-sizing:border-box;} input:focus,select:focus{border-color:#000!important;outline:none;} body{margin:0;padding:0;}`}</style>
      <NavBar me={me} screen={screen} setScreen={setScreen} pendingSwaps={pendingSwaps} onLogout={handleLogout}/>
      <div style={{minHeight:'calc(100vh - 60px)'}}>
        {screen==='profile'    && <ProfilePage me={me} setMe={setMe}/>}
        {screen==='availability'&&me.role==='staff' && <AvailabilityPage me={me}/>}
        {screen==='dashboard'  &&me.role==='management' && <ManagementPage onShiftsGenerated={()=>{refresh();setScreen('allshifts');}}/>}
        {screen==='allshifts'  &&me.role==='management' && <AllShiftsPage refreshTrigger={refreshTrigger}/>}
        {screen==='shifts'     &&me.role==='staff'  && <ShiftsPage me={me} refreshTrigger={refreshTrigger}/>}
        {screen==='swaps'      && <SwapsPage me={me} refreshTrigger={refreshTrigger}/>}
      </div>
    </div>
  );
}
