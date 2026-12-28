import { archived, archiveRecord, backupKeys } from './backupArchive';
import { downloadBackup } from './workspaceStorage';
import { useState } from 'react';
import { documentKeys, scopedKey } from './workspaceStorage';
import { hasCachedWorkspace, readWorkspace, parseBackup, validWorkspace } from './workspace';

type Issue = { at: string; operation: string; name: string; code: string; location: string };
let lastIssue: Issue | undefined;
let lastError: unknown;
export function recordDiagnostic(error: unknown, operation: string, location: string) {
  if (lastIssue && lastError === error && lastIssue.location.startsWith('workspace.ts') && location.startsWith('sync.ts')) return;
  lastError = error;
  const e = error as { name?: unknown; code?: unknown } | null;
  lastIssue = { at: new Date().toISOString(), operation, location,
    name: typeof e?.name === 'string' && /^[A-Za-z]{1,60}$/.test(e.name) ? e.name : 'Unknown',
    code: typeof e?.code === 'string' && /^(PGRST[0-9]{3}|[0-9A-Z]{5})$/.test(e.code) ? e.code : '—' };
}
const bytes = (s: string) => new TextEncoder().encode(s).byteLength;
const fmt = (n: number) => n.toLocaleString('vi-VN') + ' byte';
export default function StorageDiagnostics({ id }: { id: string }) {
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [backup, setBackup] = useState('');
  async function inspect() {
    setBusy(true);
    const lines = ['Thời điểm: ' + new Date().toISOString(),
      'Build: ' + (import.meta.env.VITE_BUILD_ID || 'Không xác định'),
      'Mạng theo trình duyệt: ' + (navigator.onLine ? 'online' : 'offline'),
      'Lỗi gần nhất trong phiên: ' + (lastIssue ? JSON.stringify(lastIssue) : 'Chưa ghi nhận')];
    try {
      const rows: {key:string; size:number}[] = [];
      const groups: Record<string, number> = {planner:0,incoming:0,backup:0,'raw-backup':0};
      for (let i=0;i<localStorage.length;i++) {
        const key=localStorage.key(i);
        if (key===null) continue;
        const size=bytes(key)+bytes(localStorage.getItem(key) ?? '');
        // Do not expose auth tokens, other account identifiers or arbitrary key names.
        const own=key.startsWith('lbd-account:'+id+':');
        const suffix=own ? key.slice(('lbd-account:'+id+':').length) : key;
        const group=own ? (suffix.startsWith('raw-backup:')?'raw-backup':suffix.startsWith('backup:')?'backup':suffix==='incoming'?'incoming':suffix.includes('planner')?'planner':'') : '';
        if(group) groups[group]+=size;
        rows.push({key: own ? (group || (documentKeys.some(k=>scopedKey(k,id)===key)?suffix:'account-other'))+' #'+i : 'Khóa khác #'+i,size});
      }
      lines.push('LocalStorage (UTF-8 ước tính, gồm tên khóa): '+fmt(rows.reduce((a,b)=>a+b.size,0)));
      for(const [k,v] of Object.entries(groups)) lines.push(k+': '+fmt(v));
      for(const row of rows.sort((a,b)=>b.size-a.size)) lines.push(row.key+': '+fmt(row.size));
      lines.push('Cache tài khoản đầy đủ: '+(hasCachedWorkspace(id)?'Có':'Không'));
      const incoming=localStorage.getItem('lbd-account:'+id+':incoming');
      if(incoming?.startsWith('idb:')) lines.push('Đang chờ phục hồi bản tạm từ IndexedDB.');
      else if(incoming) {try {lines.push('Incoming hợp lệ: '+validWorkspace(JSON.parse(incoming)));} catch {lines.push('Incoming không đọc được JSON');}}
      try {
        if(!hasCachedWorkspace(id)) throw Error('Incomplete');
        const original=readWorkspace(id);
        const restored=parseBackup(JSON.stringify({version:1,data:original}));
        lines.push('Kiểm tra sao lưu/đọc lại trong RAM: '+(JSON.stringify(original)===JSON.stringify(restored)?'Khớp':'Không khớp'));
      } catch {lines.push('Chưa xác minh được sao lưu workspace đầy đủ; không thử ghi phục hồi.');}
    } catch {lines.push('Không đọc được toàn bộ LocalStorage.');}
    try {
      const estimate=await navigator.storage.estimate();
      lines.push('Storage estimate toàn origin (không phải quota LocalStorage): '+JSON.stringify({usage:estimate.usage,quota:estimate.quota}));
    } catch {lines.push('Storage estimate không khả dụng.');}
    try {
      const dbs=await indexedDB.databases();
      lines.push('IndexedDB: '+dbs.map(d=>d.name).join(', ')+'; không có phép đo byte riêng đáng tin cậy.');
    } catch {lines.push('IndexedDB: không đo được.');}
    try {
      lines.push('Cache Storage: '+(await caches.keys()).length+' cache; không đo được byte riêng.');
    } catch {lines.push('Cache Storage: không đo được.');}
    setReport(lines.join('\n')); setBusy(false);
  }
  return <section aria-label="Chẩn đoán bộ nhớ">
    <h3>Chẩn đoán bộ nhớ (P0)</h3>
    <p>Chỉ đọc, không sửa dữ liệu. Không hiển thị nội dung khóa hoặc token.</p>
    <button type="button" className="button outline" disabled={busy} onClick={()=>void inspect()}>{busy?'Đang kiểm tra…':'Kiểm tra bộ nhớ'}</button>
    {report && backupKeys(id).filter(key=>localStorage.getItem(key)===archived).map((key,i)=>
      <button type="button" key={key} className="button outline" onClick={async()=>{
        try {
          const raw=await archiveRecord(id,key);
          if(!raw) throw Error();
          const data=JSON.parse(raw);
          if(!validWorkspace(data)) throw Error();
          downloadBackup({version:1,data},'lbd-backup-'+(i+1)+'.json');
        } catch {setBackup('Không đọc được bản sao lưu trong IndexedDB.');}
      }}>Tải bản sao lưu IndexedDB #{i+1}</button>)}
    {report && <textarea aria-label="Báo cáo chẩn đoán" readOnly value={report} rows={12} style={{width:'100%',boxSizing:'border-box'}} />}
    <label>Kiểm tra tệp sao lưu JSON (không nhập)
      <input type="file" accept=".json,application/json" onChange={async e=>{
        const file=e.target.files?.[0]; if(!file)return;
        try {if(file.size>10*1024*1024) throw Error('Too large'); parseBackup(await file.text()); setBackup('Tệp đọc được và hợp lệ theo bộ kiểm tra hiện tại. Chưa thử phục hồi vào thiết bị.');}
        catch {setBackup('Tệp không hợp lệ hoặc quá lớn. Chưa thay đổi dữ liệu.');}
      }}/>
    </label>
    {backup && <p role="status">{backup}</p>}
  </section>;
}
