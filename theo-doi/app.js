// Theo dõi dự án – bản dùng trên iPhone.
// Máy tính giữ bản chính (theo-doi.json trong ngăn riêng của ứng dụng trên Google Drive). Trang này chỉ đọc bản đó và gửi từng
// thay đổi thành file sua-*.json kèm giá trị cũ đang thấy; máy tính áp vào rồi ghi lại bản chính có mã các thay đổi đã nhận.
// Mọi chữ từ dữ liệu đều đưa vào trang bằng textContent / value (hàm h), không ghép HTML.
'use strict';
(() => {
  const THU = !!window.CAU_HINH.maThu;                 // chạy thử với máy chủ Drive giả trên máy tính
  const GOC = THU ? location.origin + '/gia' : 'https://www.googleapis.com';
  const QUYEN = 'https://www.googleapis.com/auth/drive.appdata';
  const $ = id => document.getElementById(id);

  // ---------------------------------------------------------------- lưu trong máy
  const kho = {
    doc(k, macDinh) { try { const s = localStorage.getItem('tdda.' + k); return s === null ? macDinh : JSON.parse(s); } catch { return macDinh; } },
    ghi(k, v) { try { localStorage.setItem('tdda.' + k, JSON.stringify(v)); return true; } catch { bao('iPhone không lưu được dữ liệu (hết chỗ hoặc đang ở chế độ riêng tư).'); return false; } },
  };
  let ban = kho.doc('ban', null), cho = kho.doc('cho', []), loi = kho.doc('loi', []), ma = kho.doc('ma', null), email = kho.doc('email', '');
  let D = null;                                       // dữ liệu đang xem = bản chính + các thay đổi chưa được máy tính nhận
  let dangTai = false, loiTai = '';
  let trang = { tab: 'khach', duAn: 0, muc: 'bai', loc: 'mo' };

  // ---------------------------------------------------------------- ngày, chữ (giống cách máy tính hiểu)
  const p2 = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const nay = () => iso(new Date());
  const tuIso = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
  const cong = (s, n) => { const d = tuIso(s); d.setDate(d.getDate() + n); return iso(d); };
  const viet = s => s ? s.replaceAll('-', '/') : '';
  const ngan = s => s ? s.slice(5).replace('-', '/') : '';
  const THU7 = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const thuNgay = s => s ? THU7[tuIso(s).getDay()] + ' ' + ngan(s) : '';
  const cach = s => Math.round((tuIso(s) - tuIso(nay())) / 864e5);
  const conBao = s => { const n = cach(s); return n === 0 ? 'hôm nay' : n === 1 ? 'ngày mai' : n > 0 ? 'còn ' + n + ' ngày' : 'trễ ' + -n + ' ngày'; };
  function hop(y, m, d) { const t = new Date(y, m - 1, d); return t.getFullYear() === +y && t.getMonth() === m - 1 && t.getDate() === +d ? iso(t) : ''; }
  function docNgay(s) {
    s = (s || '').trim(); let m;
    if ((m = s.match(/^(\d{4})[/\-. ](\d{1,2})[/\-. ](\d{1,2})$/)) || (m = s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/)) || (m = s.match(/^(\d{4})(\d{2})(\d{2})$/) )) return hop(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{4})$/))) return hop(+m[3], +m[2], +m[1]);
    if ((m = s.match(/^(\d{1,2})[/-](\d{1,2})$/))) { const y = new Date().getFullYear(); return hop(y, +m[2], +m[1]) || hop(y, +m[1], +m[2]); }
    return '';
  }
  function ngayTrongChu(s) { const m = (s || '').match(/(\d{4}[/-]\d{1,2}[/-]\d{1,2})|(\d{1,2}[/-]\d{1,2}[/-]\d{4})/); return m ? docNgay(m[0]) : ''; }
  function tinhBai(b) { const lai = ngayTrongChu(b.GhiChu); b.xong = !!docNgay(b.HoanThanh); b.lai = !!lai; b.han2 = lai || b.Han; }
  const quaHan = b => !b.xong && !!b.han2 && b.han2 < nay();
  // 備注 khi giao lại, và tên người ghi ở lần giao lại trước (như trên máy tính)
  function ghiGiaoLai(ghiChu, ai, ngay) {
    const cat = s => s.replace(/^[ ,，;；\n\r]+|[ ,，;；\n\r]+$/g, '');
    const cu = cat((ghiChu || '').replace(/[^\n]*?需要重[調调][：:]?\s*[\d/-]*/g, ''));
    return ((ai.trim() ? ai.trim() + ' ' : '') + '需要重調：' + viet(ngay) + (cu ? ' ' + cu : '')).trim();
  }
  function nguoiGiaoLai(b) {
    const g = b.GhiChu || ''; let i = g.indexOf('需要重調'); if (i < 0) i = g.indexOf('需要重调'); if (i <= 0) return b.PhuTrach;
    return g.slice(0, i).split('\n').pop().trim().replace(/[:：,，\-–]+$/, '').trim() || b.PhuTrach;
  }
  const dong1 = s => (s || '').split('\n')[0].replaceAll('***', '').trim();
  const tenBai = b => b.TenTrung || b.TenViet || '(chưa có tên)';
  const tenDa = d => (d.ma ? d.ma + ' ' : '') + d.ten;

  // ---------------------------------------------------------------- dựng giao diện
  function h(the, tt, ...con) {
    const e = document.createElement(the);
    for (const [k, v] of Object.entries(tt || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'phan') e.style.setProperty('--p', v + '%');
      else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of con.flat(3)) if (c !== null && c !== undefined && c !== false && c !== '') e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
  }
  let henBao;
  function bao(chu) { const e = $('bao'); e.textContent = chu; e.classList.add('hien'); clearTimeout(henBao); henBao = setTimeout(() => e.classList.remove('hien'), 3200); }

  // ---------------------------------------------------------------- chồng thay đổi chưa nhận lên bản chính
  const bangCua = (d, b) => b === 'bai' ? d.bai : b === 'vanDe' ? d.vanDe : b === 'buoi' ? d.buoi : null;
  function chong() {
    if (!ban) { D = null; return; }
    D = structuredClone({ duAn: ban.duAn, lich: ban.lich });
    for (const op of cho) {
      const d = D.duAn.find(x => x.id === op.duAn); if (!d) continue;
      if (op.loai === 'daHoc') {
        const i = d.loTrinh.findIndex(x => x.id === op.muc); if (i < 0) continue;
        d.loTrinh[i].ThucTe = op.ngay; d.loTrinh[i]._cho = true;
        for (let k = i + 1; k < d.loTrinh.length && d.loTrinh[k].gop; k++) { d.loTrinh[k].ThucTe = op.ngay; d.loTrinh[k]._cho = true; }
        if (d.keTiep && d.keTiep.dong.includes(op.muc)) d.keTiep._daHoc = op.ngay;
        continue;
      }
      let x;
      if (op.loai === 'them') {
        if (bangCua(d, op.bang).some(y => y.ma === op.id)) continue;      // máy tính đã nhận
        x = op.bang === 'bai' ? { id: op.id, buoi: op.buoi || 0, TenTrung: '', TenViet: '', PhuTrach: '', Han: '', HoanThanh: '', GhiChu: '' } : { id: op.id, ngay: op.luc.slice(0, 10), Loai: 'Vấn đề', NoiDung: '', PhuTrach: '', Han: '', NgayXong: '', GhiChu: '' };
        x._moi = true; bangCua(d, op.bang).push(x);
      } else x = op.bang === 'duAn' ? d : bangCua(d, op.bang)?.find(y => y.id === op.muc);
      if (!x) continue;
      for (const [k, v] of Object.entries(op.truong)) x[k] = v.moi;
      x._cho = true; if (op.bang === 'bai') tinhBai(x);
    }
  }

  // ---------------------------------------------------------------- ghi một thay đổi (xếp hàng trong máy, gửi khi có mạng)
  function them(op) {
    op.id = crypto.randomUUID(); op.luc = new Date().toISOString();
    cho.push(op); if (!kho.ghi('cho', cho)) { cho.pop(); return false; }
    chong(); ve(); gui(); return true;
  }
  // moi: {tên ô: giá trị mới}. Chỉ gửi ô thật sự đổi.
  function sua(d, bang, x, moi) {
    const truong = {};
    for (const [k, v] of Object.entries(moi)) { const a = (x[k] || '').trim(), b = (v || '').replaceAll('\r\n', '\n').trim(); if (a !== b) truong[k] = { cu: a, moi: b }; }
    if (Object.keys(truong).length === 0) return false;
    return them({ loai: 'sua', bang, duAn: d.id, muc: bang === 'duAn' ? d.id : x.id, truong });
  }

  // ---------------------------------------------------------------- Google: đăng nhập + gọi Drive
  const conHan = () => THU || (ma && ma.het > Date.now() + 60e3);
  function dangNhap() {
    if (!window.CAU_HINH.clientId) { bao('Trang chưa được cài mã đăng nhập Google (config.js).'); return; }
    const st = crypto.randomUUID(); kho.ghi('state', st);
    const q = new URLSearchParams({ client_id: window.CAU_HINH.clientId, redirect_uri: new URL('.', location.href).href, response_type: 'token', scope: QUYEN, state: st, include_granted_scopes: 'false' });
    if (email) q.set('login_hint', email); else q.set('prompt', 'select_account');
    location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
  }
  // quay về từ trang Google: mã nằm sau dấu #, lấy xong xóa ngay khỏi địa chỉ
  function nhanMa() {
    if (location.hash.length < 2) return;
    const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('access_token') && !q.has('error')) return;
    history.replaceState(null, '', location.pathname);
    const st = kho.doc('state', null); localStorage.removeItem('tdda.state');
    if (!st || q.get('state') !== st) { loiTai = 'Lần đăng nhập này không hợp lệ, hãy thử lại.'; return; }
    if (q.has('error')) { loiTai = q.get('error') === 'access_denied' ? 'Bạn chưa bấm Cho phép trên trang Google.' : 'Google báo lỗi: ' + q.get('error'); return; }
    if (!(q.get('scope') || '').includes('drive.appdata')) { loiTai = 'Bạn chưa tick ô cho phép đọc dữ liệu riêng của ứng dụng trong Google Drive. Đăng nhập lại và tick ô đó.'; return; }
    ma = { v: q.get('access_token'), het: Date.now() + (+q.get('expires_in') || 3600) * 1000 }; kho.ghi('ma', ma);
  }
  async function goi(duong, tuy = {}) {
    const r = await fetch(GOC + duong, { ...tuy, cache: 'no-store', headers: { ...(tuy.headers || {}), Authorization: 'Bearer ' + (THU ? 'gia' : ma.v) } });
    if (r.status === 401) { ma = null; localStorage.removeItem('tdda.ma'); throw new Error('het-han'); }
    if (!r.ok) {
      const t = await r.text(); let chu = ''; try { chu = JSON.parse(t).error.message; } catch { }
      throw new Error(/not been used in project|disabled/i.test(chu) ? 'Chưa bật Google Drive API trong dự án Google Cloud.' : (chu || 'Google trả lỗi ' + r.status).slice(0, 200));
    }
    return r;
  }

  let dangGui = null;
  function gui() { return dangGui || (dangGui = chayGui().finally(() => { dangGui = null; })); }
  async function chayGui() {
    if (!conHan() || !navigator.onLine) { veTrangThai(); return; }
    dangTai = true; loiTai = ''; veTrangThai();
    try {
      if (!THU) {
        const e = (await (await goi('/drive/v3/about?fields=user(emailAddress)')).json()).user.emailAddress;
        if (email && e !== email) {      // đổi sang tài khoản khác: không trộn dữ liệu của hai tài khoản
          if (cho.length && !confirm('Đang đăng nhập ' + e + ', khác tài khoản trước (' + email + ').\n' + cho.length + ' thay đổi chưa được máy tính nhận sẽ bị bỏ. Tiếp tục?')) { ma = null; localStorage.removeItem('tdda.ma'); return; }
          ban = null; cho = []; loi = []; kho.ghi('ban', ban); kho.ghi('cho', cho); kho.ghi('loi', loi);
        }
        if (e !== email) { email = e; kho.ghi('email', email); }
      }
      for (;;) {      // gửi các thay đổi chưa gửi, theo đúng thứ tự
        const lo = cho.filter(o => !o.tep); if (!lo.length) break;
        const ten = 'sua-' + lo[0].luc.replace(/[^0-9]/g, '') + '-' + lo[0].id + '.json', ranh = 'tdda' + crypto.randomUUID();
        const than = '--' + ranh + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: ten, parents: ['appDataFolder'] }) + '\r\n--' + ranh + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ v: 1, thayDoi: lo }) + '\r\n--' + ranh + '--';
        await goi('/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + ranh }, body: than });
        for (const o of lo) { o.tep = ten; o.gui = new Date().toISOString(); }
        kho.ghi('cho', cho);
      }
      await tai();
    } catch (e) { loiTai = e.message === 'het-han' ? '' : e.message === 'Load failed' || e.message === 'Failed to fetch' ? 'Không kết nối được Google.' : e.message; }
    finally { dangTai = false; chong(); ve(); }
  }
  async function tai() {
    const ds = []; let tiep = '';
    do {
      const r = await (await goi('/drive/v3/files?spaces=appDataFolder&pageSize=1000&orderBy=name&fields=nextPageToken,files(id,name,modifiedTime)' + (tiep ? '&pageToken=' + encodeURIComponent(tiep) : ''))).json();
      ds.push(...(r.files || [])); tiep = r.nextPageToken || '';
    } while (tiep);
    const f = ds.filter(x => x.name === 'theo-doi.json').sort((a, b) => (b.modifiedTime || '').localeCompare(a.modifiedTime || ''))[0];
    if (!f) { loiTai = 'Tài khoản ' + (email || 'này') + ' chưa có dữ liệu. Trên máy tính, bấm "iPhone" ở góc dưới ứng dụng rồi nối đúng tài khoản này.'; return; }
    const moi = await (await goi('/drive/v3/files/' + f.id + '?alt=media')).json();
    if (moi.v !== 1) { loiTai = 'Máy tính đang dùng bản mới hơn trang này. Đóng trang rồi mở lại.'; return; }
    const nhan = new Map((moi.daNhan || []).map(x => [x.id, x])), conTep = new Set(ds.map(x => x.name)), giu = [];
    for (const o of cho) {
      const k = nhan.get(o.id);
      if (k && k.kq === 'ok') continue;
      if (k) { loi.unshift({ ...o, lyDo: k.lyDo, kq: k.kq }); continue; }
      if (o.tep && !conTep.has(o.tep) && moi.luc > o.gui) continue;      // đã nhận từ lâu, mã không còn trong danh sách
      giu.push(o);
    }
    if (loi.length > 50) loi.length = 50;
    cho = giu; ban = moi; kho.ghi('ban', ban); kho.ghi('cho', cho); kho.ghi('loi', loi);
  }

  // ---------------------------------------------------------------- thanh trên + trạng thái
  function veTrangThai() {
    const e = $('trangThai'); let chu, lop = '';
    const n = cho.length;
    if (dangTai) chu = 'Đang cập nhật…';
    else if (!navigator.onLine) { chu = 'Không có mạng' + (n ? ' · ' + n + ' chờ gửi' : ''); lop = 'canh'; }
    else if (!conHan()) { chu = n ? n + ' chờ gửi · chạm để đăng nhập' : ban ? 'Chạm để cập nhật' : 'Đăng nhập'; lop = 'canh'; }
    else if (loiTai) { chu = 'Chưa cập nhật được'; lop = 'loi'; }
    else if (n) { chu = n + ' chờ máy tính nhận'; lop = 'canh'; }
    else chu = ban ? 'Máy tính: ' + gioLuc(ban.luc) : 'Chưa có dữ liệu';
    e.textContent = chu; e.className = 'tt ' + lop;
  }
  function gioLuc(s) { if (!s) return ''; const d = new Date(s), g = p2(d.getHours()) + ':' + p2(d.getMinutes()); return iso(d) === nay() ? g : ngan(iso(d)) + ' ' + g; }
  const choN = x => x._cho ? h('span', { class: 'the cho' }, 'chờ máy tính') : null;

  // ---------------------------------------------------------------- các trang
  const DEN = ['xanh', 'vang', 'do'], MAU = ['ổn', 'cần chú ý', 'có vấn đề'];
  const baiMo = d => d.bai.filter(b => !b.xong), vdMo = d => d.vanDe.filter(v => !v.NgayXong);

  function trangKhach() {
    const tatCa = D.duAn.flatMap(baiMo), tuan = D.lich.filter(m => m.loai !== 2 && m.ngay >= nay() && m.ngay <= cong(nay(), 6));
    const soVd = D.duAn.reduce((s, d) => s + vdMo(d).length, 0), qua = tatCa.filter(quaHan).length;
    return [
      h('div', { class: 'so' },
        h('button', { onclick: () => di({ tab: 'lich' }) }, h('b', {}, tuan.length), 'buổi 7 ngày tới'),
        h('button', { class: qua ? 'do' : '', onclick: () => di({ tab: 'bai', loc: qua ? 'qua' : 'mo' }) }, h('b', {}, qua), 'bài quá hạn'),
        h('button', { onclick: () => di({ tab: 'bai', loc: 'mo' }) }, h('b', {}, tatCa.length), 'bài chưa xong'),
        h('div', {}, h('b', {}, soVd), 'vấn đề mở')),
      D.duAn.map(d => {
        const mo = baiMo(d).length, q = baiMo(d).filter(quaHan).length, k = d.keTiep;
        return h('button', { class: 'the-da ' + (d.loai === 'WMS' ? 'wms' : 'erp'), onclick: () => di({ duAn: d.id, muc: 'bai', loc: 'mo' }) },
          h('div', { class: 'hang' }, h('strong', {}, tenDa(d)), h('span', { class: 'den ' + DEN[d.den], role: 'img', 'aria-label': MAU[d.den] })),
          h('div', { class: 'phu' }, d.loai + (d.thu ? ' · đi ' + d.thu : '') + (d.tong ? ' · ' + d.xong + '/' + d.tong + ' buổi' : '')),
          d.tong ? h('div', { class: 'tien' }, h('i', { phan: Math.round(100 * d.xong / d.tong) })) : null,
          k ? h('div', { class: 'ke' }, h('b', {}, k.ngay ? thuNgay(k.ngay) : 'Chưa có ngày'), k.ngay ? ' ' + conBao(k.ngay) : '', h('div', { class: 'nd' }, k.muc.map(m => dong1(m.nd)).join('、'))) : null,
          h('div', { class: 'cac' },
            mo ? h('span', { class: 'the' }, mo + ' bài mở') : h('span', { class: 'the xanh' }, 'hết bài mở'),
            q ? h('span', { class: 'the do' }, q + ' quá hạn') : null,
            vdMo(d).length ? h('span', { class: 'the cam' }, vdMo(d).length + ' vấn đề') : null,
            (d.hoSo || []).slice(0, 2).filter(x => x.thieu.length).map(x => h('span', { class: 'the cam' }, x.ten + ' ' + x.so))),
          d.CanChuY ? h('div', { class: 'chuY' }, d.CanChuY) : null);
      })];
  }

  function dongBai(d, b, kemDa) {
    const q = quaHan(b);
    return h('div', { class: 'dong' + (b.xong ? ' xong' : b.lai ? ' lai' : '') },
      h('button', { class: 'tick' + (b.xong ? ' co' : ''), 'aria-label': b.xong ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành', disabled: !!b._moi, onclick: () => {
        if (b.xong && !confirm('Bỏ đánh dấu hoàn thành?\n' + tenBai(b))) return;
        sua(d, 'bai', b, { HoanThanh: b.xong ? '' : viet(nay()) }); bao(b.xong ? 'Đã bỏ đánh dấu' : 'Đã đánh dấu hoàn thành');
      } }, b.xong ? '✓' : ''),
      h('button', { class: 'than', onclick: () => moBai(d, b) },
        kemDa ? h('div', { class: 'phu' }, tenDa(d)) : null,
        h('div', { class: 'ten' }, tenBai(b)), b.TenTrung && b.TenViet ? h('div', { class: 'phu' }, b.TenViet) : null,
        h('div', { class: 'phu' }, b.PhuTrach || '(chưa giao ai)', b.xong ? ' · xong ' + b.HoanThanh : b.han2 ? [' · ', h('span', { class: q ? 'chuDo' : '' }, (b.lai ? 'hạn mới ' : 'hạn ') + ngan(b.han2) + (q ? ' · ' + conBao(b.han2) : ''))] : ''),
        b.lai && !b.xong || b._cho ? h('div', { class: 'cac' }, b.lai && !b.xong ? h('span', { class: 'the vang' }, 'đã giao lại') : null, choN(b)) : null));
  }
  const xepBai = (a, b) => (a.han2 || '9999').localeCompare(b.han2 || '9999');
  const LOC = { mo: ['Chưa xong', b => !b.xong], qua: ['Quá hạn', quaHan], xong: ['Đã xong', b => b.xong] };
  const thanhLoc = dem => h('div', { class: 'loc', role: 'tablist' }, Object.entries(LOC).map(([k, v]) => h('button', { role: 'tab', 'aria-selected': String(trang.loc === k), onclick: () => di({ loc: k }, true) }, v[0] + ' ' + dem(v[1]))));

  function trangBai() {
    const tat = D.duAn.flatMap(d => d.bai.map(b => ({ d, b }))), loc = LOC[trang.loc][1];
    const ds = tat.filter(x => loc(x.b)).sort((x, y) => trang.loc === 'xong' ? docNgay(y.b.HoanThanh).localeCompare(docNgay(x.b.HoanThanh)) : xepBai(x.b, y.b));
    return [thanhLoc(f => tat.filter(x => f(x.b)).length), ds.length ? ds.slice(0, 200).map(x => dongBai(x.d, x.b, true)) : trong('Không có bài nào.'), ds.length > 200 ? trong('Chỉ hiện 200 bài đầu. Mở từng khách hàng để xem đủ.') : null];
  }
  const trong = c => h('p', { class: 'trong' }, c);

  function trangLich() {
    const ds = D.lich.filter(m => m.ngay >= cong(nay(), -14)), nhom = new Map();
    for (const m of ds) { if (!nhom.has(m.ngay)) nhom.set(m.ngay, []); nhom.get(m.ngay).push(m); }
    const kq = []; let daMoc = false;
    for (const [ngay, cac] of nhom) {
      const sau = ngay >= nay(); const e = h('section', { class: 'ngay' + (sau ? '' : ' qua') }, h('h3', {}, thuNgay(ngay), h('small', {}, ' ' + (sau ? conBao(ngay) : 'đã qua')), cac[0].le ? h('span', { class: 'the do' }, cac[0].le) : null),
        cac.map(m => { const d = D.duAn.find(x => x.id === m.da); return h(d ? 'button' : 'div', { class: 'the-da ' + (d ? d.loai === 'WMS' ? 'wms' : 'erp' : 'rieng'), onclick: d ? () => di({ duAn: d.id, muc: 'loTrinh' }) : null },
          h('div', { class: 'hang' }, h('strong', {}, d ? tenDa(d) : 'Việc riêng'), h('span', { class: 'phu' }, [m.gio, m.loai ? m.ten : ''].filter(Boolean).join(' · '))), h('div', { class: 'nd' }, m.nd), m.ghi ? h('div', { class: 'phu' }, m.ghi) : null); }));
      if (sau && !daMoc) { daMoc = true; e.id = 'moc'; } kq.push(e);
    }
    return kq.length ? kq : trong('Không có buổi nào.');
  }

  // ---- một khách hàng
  const MUC = { bai: 'Bài tập', buoi: 'Buổi học', loTrinh: 'Lộ trình', vanDe: 'Vấn đề', tin: 'Thông tin' };
  function trangDuAn(d) {
    const k = d.keTiep;
    const dau = k && k.muc.length ? h('div', { class: 'khung' },
      h('div', { class: 'phu' }, 'Buổi kế tiếp'), h('div', { class: 'ten' }, k.ngay ? thuNgay(k.ngay) + ' · ' + conBao(k.ngay) : 'chưa có ngày'),
      k.muc.map(m => h('div', { class: 'nd' }, dong1(m.nd), m.bp ? h('span', { class: 'phu' }, ' – ' + m.bp.replaceAll('\n', ' ')) : null)),
      k._daHoc ? h('div', { class: 'cac' }, h('span', { class: 'the cho' }, 'đã ghi học ' + ngan(k._daHoc) + ' – chờ máy tính')) : h('button', { class: 'nut' + (k.ngay && k.ngay > nay() ? ' phu2' : ''), onclick: () => moDaHoc(d) }, '✓ Đã học buổi này')) : null;
    const than = { bai: mucBai, buoi: mucBuoi, loTrinh: mucLoTrinh, vanDe: mucVanDe, tin: mucTin }[trang.muc](d);
    return [dau, h('div', { class: 'doan', role: 'tablist' }, Object.entries(MUC).map(([m, t]) => h('button', { role: 'tab', 'aria-selected': String(trang.muc === m), onclick: () => di({ muc: m }, true) }, t))), than];
  }
  function mucBai(d) {
    const loc = LOC[trang.loc][1], ds = d.bai.filter(loc); if (trang.loc !== 'xong') ds.sort(xepBai); else ds.reverse();
    return [h('div', { class: 'hang' }, thanhLoc(f => d.bai.filter(f).length), h('button', { class: 'nut nho cong', 'aria-label': 'Thêm bài tập', onclick: () => moBai(d, null) }, '+')), ds.length ? ds.map(b => dongBai(d, b)) : trong('Không có bài nào.')];
  }
  function mucBuoi(d) {
    return d.buoi.length ? d.buoi.map(b => h('button', { class: 'dong mot', onclick: () => moBuoi(d, b) }, h('div', { class: 'hang' }, h('strong', {}, thuNgay(b.ngay) + '/' + b.ngay.slice(0, 4)), choN(b)), h('div', { class: 'nd' }, b.ChuDe || '(chưa có chủ đề)'),
      h('div', { class: 'phu' }, d.bai.filter(x => x.buoi === b.id).length + ' bài giao · ' + (b.ThaoLuan ? 'có nội dung thảo luận' : 'chưa ghi thảo luận')))) : trong('Chưa có buổi nào.');
  }
  function mucLoTrinh(d) {
    const ke = new Set(d.keTiep ? d.keTiep.dong : []);
    return d.loTrinh.length ? d.loTrinh.map(x => h('div', { class: 'dong mot' + (x.nd.startsWith('***') ? ' baoCao' : x.ThucTe ? ' daHoc' : ke.has(x.id) ? ' toi' : '') },
      h('div', { class: 'phu' }, [x.stt, dong1(x.nhom)].filter(Boolean).join(' · ') + (x.gop ? ' · học chung buổi trên' : '')), h('div', { class: 'nd' }, x.nd.replaceAll('***', '')),
      h('div', { class: 'phu' }, x.ThucTe ? '✓ ' + viet(x.ThucTe) : x.duKien ? 'dự kiến ' + viet(x.duKien) : '', x.bp ? ' · ' + x.bp.replaceAll('\n', ' ') : '', ' ', choN(x)))) : trong('Chưa có lộ trình.');
  }
  function mucVanDe(d) {
    const ds = [...d.vanDe].sort((a, b) => (a.NgayXong ? 1 : 0) - (b.NgayXong ? 1 : 0) || (a.Han || '9999').localeCompare(b.Han || '9999'));
    return [h('div', { class: 'hang phai' }, h('button', { class: 'nut nho', onclick: () => moVanDe(d, null) }, '+ Thêm')), ds.length ? ds.map(v => { const q = !v.NgayXong && v.Han && v.Han < nay(); return h('div', { class: 'dong' + (v.NgayXong ? ' xong' : '') },
      h('button', { class: 'tick' + (v.NgayXong ? ' co' : ''), 'aria-label': v.NgayXong ? 'Mở lại' : 'Đánh dấu đã xử lý', disabled: !!v._moi, onclick: () => { if (v.NgayXong && !confirm('Mở lại vấn đề này?')) return; sua(d, 'vanDe', v, { NgayXong: v.NgayXong ? '' : nay() }); } }, v.NgayXong ? '✓' : ''),
      h('button', { class: 'than', onclick: () => moVanDe(d, v) }, h('div', { class: 'phu' }, v.Loai, choN(v)), h('div', { class: 'ten' }, v.NoiDung || '(chưa ghi nội dung)'), h('div', { class: 'phu' }, v.PhuTrach || '', v.Han ? [v.PhuTrach ? ' · ' : '', h('span', { class: q ? 'chuDo' : '' }, 'hạn ' + ngan(v.Han) + (q ? ' · ' + conBao(v.Han) : ''))] : ''), v.GhiChu ? h('div', { class: 'nd' }, v.GhiChu) : null)); }) : trong('Không có vấn đề nào.')];
  }
  function mucTin(d) {
    const dong = (a, b) => b ? h('div', { class: 'cap' }, h('span', {}, a), h('span', {}, b)) : null;
    return [h('div', { class: 'khung' }, dong('Loại', d.loai), dong('Giai đoạn', d.giaiDoan), dong('Địa điểm', d.diaDiem), dong('Ngày đi', d.thu), dong('Go-live dự kiến', d.goLive), dong('Buổi gần nhất', viet(d.buoiCuoi)), dong('Tiến độ', d.tong ? d.xong + '/' + d.tong : ''), d.lyDo.length ? dong('Cần để ý', d.lyDo.join('; ')) : null),
      d.hoSo ? h('div', { class: 'khung' }, h('div', { class: 'ten' }, 'Hồ sơ buổi học'), d.hoSo.map(x => h('div', { class: 'cap' }, h('span', {}, x.ten, h('small', {}, ' (' + x.ky + ')')), h('span', {}, x.so, x.thieu.length ? h('div', { class: 'phu' }, 'thiếu ' + x.thieu.map(ngan).join(', ')) : null)))) : null,
      h('button', { class: 'dong mot', onclick: () => moHop('Cần chú ý', [{ k: 'CanChuY', ten: 'Ghi chú của bạn', dai: 4, v: d.CanChuY }], g => sua(d, 'duAn', d, g)) }, h('div', { class: 'phu' }, 'Cần chú ý (chạm để sửa) ', choN(d)), h('div', { class: 'nd' }, d.CanChuY || '(trống)')),
      d.nhanVien.length ? h('div', { class: 'khung' }, h('div', { class: 'ten' }, 'Nhân viên'), d.nhanVien.map(n => h('div', { class: 'cap' }, h('span', {}, n.ten), h('span', {}, n.bp)))) : null];
  }

  // ---------------------------------------------------------------- hộp nhập
  // o: [{k, ten, v, dai (số dòng) | ngay | chon:[...] | goiY:[...]}]; luu(giá trị) trả về false = không có gì đổi
  function moHop(tieuDe, o, luu, them) {
    const nhap = {}, f = h('form', { method: 'dialog' }), dl = $('hop');
    f.append(h('div', { class: 'hang dauHop' }, h('button', { type: 'button', class: 'phang', onclick: () => dong() }, 'Hủy'), h('strong', {}, tieuDe), h('button', { class: 'phang dam' }, luu ? 'Lưu' : 'Xong')));
    const than = h('div', { class: 'thanHop' }); f.append(than);
    o.forEach((x, i) => {
      const id = 'o' + i; let e;
      if (x.dai) e = h('textarea', { id, rows: x.dai, value: x.v || '' });
      else if (x.chon) e = h('select', { id }, x.chon.map(c => h('option', { value: c.v ?? c }, c.t ?? c)));
      else e = h('input', { id, type: x.ngay ? 'date' : 'text', value: x.v || '', autocomplete: 'off', autocapitalize: 'sentences' });
      if (x.chon) e.value = x.v ?? '';
      nhap[x.k] = e; than.append(h('label', { for: id }, x.ten), e);
      if (x.ngay) than.append(h('div', { class: 'loc' }, [['Xóa', ''], ['+7 ngày', cong(nay(), 7)], ['+14 ngày', cong(nay(), 14)]].map(([t, v]) => h('button', { type: 'button', onclick: () => { e.value = v; } }, t))));
      if (x.goiY && x.goiY.length) than.append(h('div', { class: 'loc' }, x.goiY.slice(0, 12).map(g => h('button', { type: 'button', onclick: () => { e.value = g; } }, g))));
    });
    if (them) than.append(h('div', { class: 'nutHop' }, them(() => Object.fromEntries(Object.entries(nhap).map(([k, e]) => [k, e.value])), dong)));
    const dau = JSON.stringify(Object.values(nhap).map(e => e.value));
    const doi = () => JSON.stringify(Object.values(nhap).map(e => e.value)) !== dau;
    function dong(boQua) { if (boQua !== true && doi() && !confirm('Bỏ những gì vừa nhập?')) return; dl.close(); }
    f.addEventListener('submit', ev => { ev.preventDefault(); if (luu) { const kq = luu(Object.fromEntries(Object.entries(nhap).map(([k, e]) => [k, e.value]))); if (kq === 'giu') return; if (kq) bao('Đã ghi, sẽ gửi cho máy tính'); } dl.close(); });
    dl.oncancel = ev => { ev.preventDefault(); dong(); };
    dl.replaceChildren(f); dl.showModal();
  }
  const nguoi = d => [...new Set([...d.nhanVien.map(n => n.bp ? n.bp + '（' + n.ten + '）' : n.ten), ...d.bai.map(b => b.PhuTrach)].filter(Boolean))];
  const canDoi = x => x && x._moi ? (bao('Mục này đang chờ máy tính nhận, chưa sửa được.'), true) : false;

  function moBai(d, b) {
    if (canDoi(b)) return;
    const o = [{ k: 'TenTrung', ten: '項目 Tên tiếng Trung', v: b?.TenTrung }, { k: 'TenViet', ten: 'Tên tiếng Việt', v: b?.TenViet }, { k: 'PhuTrach', ten: '責任單位 Người phụ trách', v: b?.PhuTrach, goiY: nguoi(d) }, { k: 'Han', ten: '預計完成日 Hạn', ngay: true, v: b ? b.Han : cong(nay(), 7) }];
    if (!b) {
      o.push({ k: '_buoi', ten: 'Giao ở buổi', chon: [...d.buoi.slice(0, 15).map(x => ({ v: String(x.id), t: viet(x.ngay) + '  ' + dong1(x.ChuDe).slice(0, 30) })), { v: '0', t: '(không gắn buổi)' }], v: d.buoi.length ? String(d.buoi[0].id) : '0' });
      moHop('Thêm bài tập', o, g => { if (!g.TenTrung.trim() && !g.TenViet.trim()) { bao('Nhập tên bài trước.'); return 'giu'; } const t = {}; for (const k of ['TenTrung', 'TenViet', 'PhuTrach', 'Han']) t[k] = { cu: '', moi: g[k].trim() }; return them({ loai: 'them', bang: 'bai', duAn: d.id, buoi: +g._buoi, truong: t }); });
      return;
    }
    o.push({ k: 'HoanThanh', ten: '實際完成 Thực tế (ngày, hoặc 未完成)', v: b.HoanThanh, goiY: [viet(nay()), '未完成'] }, { k: 'GhiChu', ten: '備注 Ghi chú', dai: 3, v: b.GhiChu });
    moHop('Bài tập', o, g => sua(d, 'bai', b, g), (lay, dong) => b.xong ? null : h('button', { type: 'button', class: 'nut phu2', onclick: () => { const g = lay(); sua(d, 'bai', b, g); dong(true); const moi = D.duAn.find(x => x.id === d.id).bai.find(x => x.id === b.id); moGiaoLai(d, moi); } }, 'Giao lại 需要重調…'));
  }
  function moGiaoLai(d, b) {
    moHop('Giao lại', [{ k: 'han', ten: 'Hạn mới', ngay: true, v: cong(nay(), 6) }, { k: 'ai', ten: 'Ai chưa xong', v: nguoiGiaoLai(b), goiY: nguoi(d) }, { k: 'chua', ten: 'Cột 實際完成', chon: [{ v: '1', t: 'Ghi 未完成' }, { v: '0', t: 'Giữ nguyên' }], v: '1' }],
      g => { if (!g.han) { bao('Chọn hạn mới trước.'); return 'giu'; } const t = { GhiChu: ghiGiaoLai(b.GhiChu, g.ai, g.han) }; if (g.chua === '1') t.HoanThanh = '未完成'; return sua(d, 'bai', b, t); });
  }
  function moBuoi(d, b) {
    moHop(viet(b.ngay), [{ k: 'ChuDe', ten: '主題 Chủ đề', dai: 2, v: b.ChuDe }, { k: 'ThamDu', ten: '與會人員 Người tham dự', v: b.ThamDu }, { k: 'ThaoLuan', ten: '討論內容 Nội dung thảo luận', dai: 9, v: b.ThaoLuan }, { k: 'KienNghi', ten: '建議 Kiến nghị', dai: 6, v: b.KienNghi }], g => sua(d, 'buoi', b, g));
  }
  function moVanDe(d, v) {
    if (canDoi(v)) return;
    const loai = ['Vấn đề', 'Rủi ro', '客製', 'Quyết định']; if (v && !loai.includes(v.Loai)) loai.push(v.Loai);
    const o = [{ k: 'Loai', ten: 'Loại', chon: loai, v: v ? v.Loai : 'Vấn đề' }, { k: 'NoiDung', ten: 'Nội dung', dai: 4, v: v?.NoiDung }, { k: 'PhuTrach', ten: 'Người phụ trách', v: v?.PhuTrach, goiY: nguoi(d) }, { k: 'Han', ten: 'Hạn xử lý', ngay: true, v: v?.Han }, { k: 'GhiChu', ten: 'Hướng xử lý / kết quả', dai: 4, v: v?.GhiChu }];
    moHop(v ? 'Vấn đề' : 'Thêm vấn đề', o, g => { if (!g.NoiDung.trim()) { bao('Nhập nội dung trước.'); return 'giu'; } if (v) return sua(d, 'vanDe', v, g); const t = {}; for (const k of Object.keys(g)) t[k] = { cu: '', moi: g[k].trim() }; return them({ loai: 'them', bang: 'vanDe', duAn: d.id, truong: t }); });
  }
  function moDaHoc(d) {
    moHop('Đã học', [{ k: 'ngay', ten: 'Ngày học thực tế: ' + d.keTiep.muc.map(m => dong1(m.nd)).join('、'), ngay: true, v: d.keTiep.ngay && d.keTiep.ngay <= nay() ? d.keTiep.ngay : nay() }],
      g => { if (!g.ngay || g.ngay > nay()) { bao('Ngày học phải là hôm nay hoặc trước đó.'); return 'giu'; } return d.keTiep.dong.map(id => them({ loai: 'daHoc', duAn: d.id, muc: id, ngay: g.ngay })).every(Boolean); });
  }

  // ---- đồng bộ
  const TENBANG = { bai: 'Bài tập', vanDe: 'Vấn đề', buoi: 'Buổi học', duAn: 'Cần chú ý' }, TENO = { TenTrung: '項目', TenViet: 'Tên Việt', PhuTrach: 'Phụ trách', Han: 'Hạn', HoanThanh: '實際完成', GhiChu: 'Ghi chú', NoiDung: 'Nội dung', Loai: 'Loại', NgayXong: 'Ngày xong', ChuDe: 'Chủ đề', ThamDu: 'Tham dự', ThaoLuan: 'Thảo luận', KienNghi: 'Kiến nghị', CanChuY: 'Cần chú ý' };
  function moTa(o) {
    const d = (D || ban || { duAn: [] }).duAn.find(x => x.id === o.duAn), ten = d ? tenDa(d) : 'dự án đã xóa';
    if (o.loai === 'daHoc') return [h('strong', {}, ten), h('div', {}, 'Đã học ngày ' + viet(o.ngay))];
    return [h('strong', {}, ten + ' · ' + (o.loai === 'them' ? 'Thêm ' : '') + TENBANG[o.bang]), Object.entries(o.truong).filter(([, v]) => o.loai !== 'them' || v.moi).map(([k, v]) => h('div', { class: 'nd chep' }, h('span', { class: 'phu' }, (TENO[k] || k) + ': '), v.moi || '(xóa trống)'))];
  }
  function trangDongBo() {
    return [
      h('div', { class: 'khung' }, h('div', { class: 'ten' }, email || (THU ? 'Chạy thử' : 'Chưa đăng nhập')), ban ? h('div', { class: 'phu' }, 'Bản từ máy tính lúc ' + gioLuc(ban.luc)) : null, loiTai ? h('p', { class: 'chuDo' }, loiTai) : null,
        h('button', { class: 'nut', onclick: () => conHan() ? gui() : dangNhap() }, conHan() ? 'Cập nhật ngay' : email ? 'Đăng nhập lại để cập nhật' : 'Đăng nhập Google')),
      loi.length ? h('section', {}, h('h3', {}, 'Máy tính không áp được'), loi.map((o, i) => h('div', { class: 'dong mot hong' }, moTa(o), h('p', { class: 'chuDo' }, o.kq === 'xungdot' ? 'Vì ' + o.lyDo : o.lyDo),
        h('div', { class: 'cac' }, h('button', { class: 'nut phu2 nho', onclick: () => { if (!confirm('Bỏ thay đổi này? Nội dung bạn đã nhập sẽ mất.')) return; loi.splice(i, 1); kho.ghi('loi', loi); ve(); } }, 'Bỏ'),
          o.kq === 'xungdot' && o.loai === 'sua' ? h('button', { class: 'nut nho', onclick: () => guiLai(i) }, 'Ghi đè bằng bản này') : null)))) : null,
      h('section', {}, h('h3', {}, 'Chờ máy tính nhận (' + cho.length + ')'), cho.length ? cho.map(o => h('div', { class: 'dong mot' }, moTa(o), h('div', { class: 'phu' }, (o.tep ? 'đã gửi ' + gioLuc(o.gui) : 'chưa gửi') + ' '), o.tep ? null : h('button', { class: 'nut phu2 nho', onclick: () => { if (!confirm('Bỏ thay đổi này?')) return; cho = cho.filter(x => x !== o); kho.ghi('cho', cho); chong(); ve(); } }, 'Bỏ'))) : trong('Không có thay đổi nào đang chờ.')),
      h('p', { class: 'phu' }, 'Máy tính nhận thay đổi khi ứng dụng Theo dõi dự án đang mở và có mạng.'),
      email ? h('button', { class: 'nut phu2', onclick: dangXuat }, 'Đăng xuất và xóa dữ liệu trên iPhone này') : null];
  }
  function guiLai(i) {
    const o = loi[i], d = D?.duAn.find(x => x.id === o.duAn), x = d && (o.bang === 'duAn' ? d : bangCua(d, o.bang).find(y => y.id === o.muc));
    if (!x) { bao('Mục này không còn trên máy tính.'); return; }
    const moi = {}; for (const [k, v] of Object.entries(o.truong)) moi[k] = v.moi;
    if (!confirm('Ghi đè giá trị hiện tại trên máy tính bằng nội dung này?')) return;
    loi.splice(i, 1); kho.ghi('loi', loi); if (!sua(d, o.bang, x, moi)) ve();
  }
  function dangXuat() {
    if (!confirm((cho.length ? cho.length + ' thay đổi máy tính chưa nhận' + (cho.some(o => !o.tep) ? ' (có cái chưa gửi đi, sẽ mất)' : '') + '.\n' : '') + 'Đăng xuất và xóa dữ liệu trên iPhone này?')) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('tdda.')) localStorage.removeItem(k);
    ban = null; cho = []; loi = []; ma = null; email = ''; loiTai = ''; D = null; trang = { tab: 'khach', duAn: 0, muc: 'bai', loc: 'mo' }; ve();
  }

  // ---------------------------------------------------------------- chuyển trang + vẽ
  function di(moi, giuCuon) {
    const doiTab = moi.tab && moi.tab !== trang.tab;
    if (moi.tab) moi.duAn = 0; if (moi.tab === 'bai' && !moi.loc) moi.loc = 'mo';
    const vao = moi.duAn && !trang.duAn; trang = { ...trang, ...moi };
    if (vao) history.pushState({ da: 1 }, ''); ve(); if (!giuCuon) scrollTo(0, 0);
    if (doiTab && trang.tab === 'lich') $('moc')?.scrollIntoView();
  }
  window.addEventListener('popstate', () => { if (trang.duAn) { trang.duAn = 0; ve(); scrollTo(0, 0); } });
  const TAB = { khach: 'Theo dõi dự án', bai: 'Bài tập', lich: 'Lịch', dongBo: 'Đồng bộ' };
  function ve() {
    const d = trang.duAn && D ? D.duAn.find(x => x.id === trang.duAn) : null; if (trang.duAn && !d) trang.duAn = 0;
    $('ten').textContent = d ? tenDa(d) : TAB[trang.tab]; $('lui').hidden = !d; document.title = d ? tenDa(d) : 'Theo dõi dự án';
    let nd;
    if (trang.tab === 'dongBo' && !d) nd = trangDongBo();
    else if (!D) nd = h('div', { class: 'chao' }, h('img', { src: 'icon-180.png', alt: '', width: 84, height: 84 }), h('h2', {}, 'Theo dõi dự án ERP · WMS'), h('p', {}, 'Đăng nhập tài khoản Google đã nối với ứng dụng trên máy tính để xem dữ liệu của bạn.'), loiTai ? h('p', { class: 'chuDo' }, loiTai) : null, h('button', { class: 'nut', disabled: dangTai, onclick: () => conHan() ? gui() : dangNhap() }, dangTai ? 'Đang tải…' : conHan() ? 'Thử lại' : 'Đăng nhập Google'));
    else nd = d ? trangDuAn(d) : { khach: trangKhach, bai: trangBai, lich: trangLich }[trang.tab]();
    $('than').replaceChildren(...[nd].flat(4).filter(x => x instanceof Node));
    for (const b of document.querySelectorAll('nav button')) { if (b.dataset.tab === trang.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    const n = loi.length; $('dau').hidden = !n; $('dau').textContent = n; veTrangThai();
  }

  for (const b of document.querySelectorAll('nav button')) b.addEventListener('click', () => di({ tab: b.dataset.tab }));
  $('lui').addEventListener('click', () => history.back());
  $('trangThai').addEventListener('click', () => { if (!navigator.onLine) bao('iPhone đang không có mạng. Thay đổi được giữ lại và gửi sau.'); else if (!conHan()) dangNhap(); else if (loiTai || cho.length) di({ tab: 'dongBo' }); else gui(); });
  window.addEventListener('online', gui); window.addEventListener('offline', veTrangThai);
  // không vẽ lại khi đang mở hộp nhập (hộp giữ nguyên, phần dưới vẽ lại không ảnh hưởng); quay lại trang thì cập nhật
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { chong(); ve(); gui(); } });
  setInterval(() => { if (!document.hidden && conHan() && !$('hop').open) gui(); }, THU ? 2000 : 60e3);

  nhanMa(); chong(); ve(); gui();
  if ('serviceWorker' in navigator && !THU) navigator.serviceWorker.register('sw.js').catch(() => { });
  if (THU) window.__thu = { docNgay, ngayTrongChu, ghiGiaoLai, nguoiGiaoLai, tinhBai, get ban() { return ban; }, get D() { return D; }, get cho() { return cho; }, get loi() { return loi; }, sua, them, gui, di };
})();
