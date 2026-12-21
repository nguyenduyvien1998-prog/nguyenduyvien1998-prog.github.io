// Theo dõi dự án – bản dùng trên iPhone.
// Dữ liệu ở database Firebase (Firestore) của dự án Google Cloud của bạn. Máy tính giữ bản chính và là nơi duy nhất ghi các dòng dữ liệu
// (bộ muc); trang này đọc phần mới theo mốc capNhat, và gửi từng thay đổi vào bộ sua kèm giá trị cũ đang thấy. Máy tính áp bằng đúng
// quy tắc của nó (đã học, dời lịch, tự xếp ngày…) rồi ghi kết quả vào dòng "nhan". Quy tắc chỉ nằm ở máy tính.
// Mọi chữ từ dữ liệu đều đưa vào trang bằng textContent / value (hàm h), không ghép HTML.
'use strict';
(() => {
  const THU = !!window.CAU_HINH.maThu;                 // chạy thử với máy chủ giả trên máy tính
  const MAY = window.CAU_HINH.may || (THU ? location.origin + '/gia' : ''), FB = window.CAU_HINH.firebase || { apiKey: 'thu', projectId: 'thu' };
  const TEN = 'projects/' + FB.projectId + '/databases/(default)/documents', DB = (MAY || 'https://firestore.googleapis.com') + '/v1/' + TEN;
  const AUTH = (MAY || 'https://identitytoolkit.googleapis.com') + '/v1', TOKEN = (MAY || 'https://securetoken.googleapis.com') + '/v1';
  const $ = id => document.getElementById(id);

  // ---------------------------------------------------------------- lưu trong máy
  const kho = {
    doc(k, macDinh) { try { const s = localStorage.getItem('tdda.' + k); return s === null ? macDinh : JSON.parse(s); } catch { return macDinh; } },
    ghi(k, v) { try { localStorage.setItem('tdda.' + k, JSON.stringify(v)); return true; } catch { bao('iPhone không lưu được dữ liệu (hết chỗ hoặc đang ở chế độ riêng tư).'); return false; } },
  };
  for (const k of ['ban', 'ma', 'thuMa']) localStorage.removeItem('tdda.' + k);      // của bản đọc qua Google Drive trước đây
  let hang = kho.doc('hang', null), cho = kho.doc('cho', []), loi = kho.doc('loi', []), fb = kho.doc('fb', null), email = kho.doc('email', ''), lichSu = kho.doc('lichSu', []), lamLaiDs = [];
  let ban = hang ? dung(hang, kho.doc('moc', '')) : null;
  let D = null;                                       // dữ liệu đang xem = bản chính + các thay đổi chưa được máy tính nhận
  let dangTai = false, loiTai = '';
  const TRANG0 = { tab: 'tongQuan', duAn: 0, muc: 'loTrinh' }; let trang = { ...TRANG0 };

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
      else if (k === 'mau') e.style.setProperty('--m', v);
      else if (k === 'phan') e.style.setProperty('--p', v + '%');
      else if (k === 'rong') e.style.width = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of con.flat(3)) if (c !== null && c !== undefined && c !== false && c !== '') e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
  }
  let henBao;
  function bao(chu, nut, khi) {
    const e = $('bao'); e.replaceChildren(h('span', {}, chu), nut ? h('button', { onclick: () => { e.classList.remove('hien'); khi(); } }, nut) : ''); e.classList.toggle('coNut', !!nut); e.classList.add('hien');
    clearTimeout(henBao); henBao = setTimeout(() => e.classList.remove('hien'), nut ? 5000 : 3200);
  }
  const baoLuu = chu => bao(chu, 'Hoàn tác', hoanTac);

  // ---------------------------------------------------------------- chồng thay đổi chưa nhận lên bản chính
  const bangCua = (d, b) => b === 'lich' ? D.lich : d && { bai: d.bai, vanDe: d.vanDe, buoi: d.buoi, loTrinh: d.loTrinh, nhanVien: d.nhanVien }[b];
  const timMuc = (d, b, muc) => b === 'duAn' ? d : bangCua(d, b)?.find(y => b === 'nhanVien' ? y.Ten === muc : !(b === 'lich' && y.dong) && (y.id === muc || (!!y.ma && y.ma === muc)));
  const cungBuoi = (m, o) => m.dong && m.da === o.duAn && m.dong.join() === o.dong.join();
  // mục lịch: hai bộ tên ô (ngay/gio/nd/ghi để hiện, Ngay/Gio/NoiDung/GhiChu để sửa)
  const raO = m => { m.Ngay = m.ngay; m.Gio = m.gio; m.NoiDung = m.nd; m.GhiChu = m.ghi; m.DuAnId = m.da ? String(m.da) : ''; };
  const tuO = m => { m.ngay = m.Ngay; m.gio = m.Gio; m.nd = m.NoiDung; m.ghi = m.GhiChu; m.da = +m.DuAnId || 0; };
  const MAU_MOI = { bai: { TenTrung: '', TenViet: '', PhuTrach: '', Han: '', HoanThanh: '', GhiChu: '', BuoiId: '' }, vanDe: { Loai: 'Vấn đề', NoiDung: '', PhuTrach: '', Han: '', NgayXong: '', GhiChu: '' }, nhanVien: { Ten: '', BoPhan: '', BoPhanViet: '' }, buoi: { ChuDe: '', ThamDu: '', ThaoLuan: '', KienNghi: '', theoLt: false }, lich: { Ngay: '', Gio: '', NoiDung: '', GhiChu: '', DuAnId: '', loai: 0, ten: 'Việc riêng' } };
  function chuan() {      // bản của ứng dụng máy tính cũ chưa có vài ô mới
    for (const d of D.duAn) {
      d.Thu ??= d.thu || ''; d.DiaDiem ??= d.diaDiem || ''; d.MucTieuOnline ??= d.goLive || '';
      for (const b of d.bai) { b.BuoiId ??= b.buoi ? String(b.buoi) : ''; b.nguoi ??= b.PhuTrach ? [b.PhuTrach] : []; b.pt ??= b.nguoi; }
      for (const x of d.loTrinh) { x.ThuTu ??= x.stt; x.Nhom ??= x.nhom; x.NoiDung ??= x.nd; x.BoPhan ??= x.bp; x.DuKien ??= x.duKien; }
      for (const n of d.nhanVien) { n.Ten ??= n.ten; n.BoPhan ??= n.bp; n.BoPhanViet ??= ''; }
    }
    for (const m of D.lich) { m.ghi ??= ''; m.gio ??= ''; if (!m.dong) raO(m); }
  }
  function ap(op) {
    const d = D.duAn.find(x => x.id === op.duAn); if (!d && op.bang !== 'lich') return;
    if (op.loai === 'daHoc') {
      const i = d.loTrinh.findIndex(x => x.id === op.muc); if (i < 0) return;
      for (let k = i; k < d.loTrinh.length && (k === i || d.loTrinh[k].gop); k++) { d.loTrinh[k].ThucTe = op.ngay; d.loTrinh[k]._cho = true; }
      if (d.keTiep && d.keTiep.dong.includes(op.muc)) d.keTiep._daHoc = op.ngay;
      return;
    }
    if (op.loai.startsWith('lich')) {
      const i = D.lich.findIndex(m => cungBuoi(m, op)); if (i < 0) return; const m = D.lich[i];
      if (op.loai === 'lichAn') { D.lich.splice(i, 1); return; }
      const goc = m.goc || m.ngay; m._cho = true;
      if (op.loai === 'lichVe') Object.assign(m, { ngay: goc, goc: '', doi: false, gio: '', ghi: '', coRieng: false });
      else Object.assign(m, { ngay: op.ngay, goc: op.ngay === goc && !m.goc ? '' : goc, doi: op.ngay !== goc, gio: op.gio, ghi: op.ghi, coRieng: true });
      return;
    }
    const ds = bangCua(d, op.bang); let x;
    if (op.loai === 'them') {
      if (ds.some(y => y.ma === op.id) || (op.bang === 'nhanVien' && ds.some(y => y.Ten === op.truong.Ten.moi)) || (op.bang === 'buoi' && ds.some(y => y.ngay === op.truong.Ngay.moi))) return;      // máy tính đã nhận
      x = { id: op.id, ...MAU_MOI[op.bang], _moi: true }; ds.push(x);
    } else x = timMuc(d, op.bang, op.muc);
    if (!x) return;
    if (op.loai === 'xoa') { ds.splice(ds.indexOf(x), 1); if (op.bang === 'buoi') for (const b of d.bai) if (b.BuoiId === String(x.id)) b.BuoiId = ''; return; }
    for (const [k, v] of Object.entries(op.truong)) x[k] = v.moi;
    xongMuc(d, op.bang, x);
  }
  function xongMuc(d, b, x) {
    x._cho = true;
    if (b === 'bai') { tinhBai(x); if (x._moi || !x.nguoi) { x.nguoi = x.PhuTrach ? [x.PhuTrach] : []; x.pt = x.nguoi; } }
    else if (b === 'lich') tuO(x); else if (b === 'vanDe') x.ngay = x.Ngay || x.ngay || nay();
    else if (b === 'buoi' && x._moi) { x.ngay = x.Ngay; d.buoi.sort((p, q) => q.ngay.localeCompare(p.ngay)); }
  }
  // hiện ngay kết quả hoàn tác trong lúc chờ máy tính
  function apNguoc(g) {
    const d = D.duAn.find(x => x.id === g.duAn); if (!d && g.bang !== 'lich') return;
    if (g.loai.startsWith('lich')) { D.lich = D.lich.filter(m => !cungBuoi(m, g)); D.lich.push({ ...g._xem, _cho: true }); return; }
    if (g.loai === 'daHoc') { const i = d.loTrinh.findIndex(x => x.id === g.muc); for (let k = i; i >= 0 && k < d.loTrinh.length && (k === i || d.loTrinh[k].gop); k++) { d.loTrinh[k].ThucTe = ''; d.loTrinh[k]._cho = true; } if (d.keTiep) delete d.keTiep._daHoc; return; }
    const ds = bangCua(d, g.bang);
    if (g.loai === 'them') { const i = ds.findIndex(y => y.id === g.id || y.ma === g.id || (g.bang === 'nhanVien' && y.Ten === g.truong.Ten.moi) || (g.bang === 'buoi' && y.ngay === g.truong.Ngay.moi)); if (i >= 0) ds.splice(i, 1); return; }
    if (g.loai === 'xoa') { if (!timMuc(d, g.bang, g.muc)) { ds.splice(Math.min(g._viTri ?? ds.length, ds.length), 0, { ...g._xem, _cho: true }); if (g.bang === 'buoi') for (const b of d.bai) if ((g._bai || []).includes(b.id) && !b.BuoiId) b.BuoiId = String(g.muc); } return; }
    const x = timMuc(d, g.bang, g.bang === 'nhanVien' && g.truong.Ten ? g.truong.Ten.moi : g.muc); if (!x) return;
    for (const [k, v] of Object.entries(g.truong)) x[k] = v.cu; xongMuc(d, g.bang, x);
  }
  function chong() {
    if (!ban) { D = null; return; }
    D = structuredClone({ duAn: ban.duAn, lich: ban.lich, le: ban.le }); chuan();
    for (const op of cho) { if (op.loai === 'hoanTac') apNguoc(op._goc); else ap(op); }
    D.lich.sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.gio || '99').localeCompare(b.gio || '99'));
  }

  // ---------------------------------------------------------------- ghi thay đổi (xếp hàng trong máy, tự gửi khi có mạng) + hoàn tác
  const TENBANG = { bai: 'Bài tập', vanDe: 'Vấn đề', buoi: 'Buổi học', duAn: 'Thông tin', loTrinh: 'Lộ trình', nhanVien: 'Nhân viên', lich: 'Lịch' };
  const TENO = { TenTrung: '項目', TenViet: 'Tên tiếng Việt', PhuTrach: 'Phụ trách', Han: 'Hạn', HoanThanh: '實際完成', GhiChu: 'Ghi chú', BuoiId: 'Buổi giao', NoiDung: 'Nội dung', Loai: 'Loại', NgayXong: 'Ngày xong', ChuDe: 'Chủ đề', ThamDu: 'Người tham dự', ThaoLuan: 'Thảo luận', KienNghi: 'Kiến nghị', CanChuY: 'Cần chú ý', Ngay: 'Ngày', Gio: 'Giờ', DuAnId: 'Dự án', Ten: 'Tên', BoPhan: 'Bộ phận', BoPhanViet: 'Bộ phận tiếng Việt', DuKien: 'Ngày dự kiến', ThucTe: 'Ngày thực tế', NgayChuan: 'Số ngày', TinhPhi: 'Tính phí', MienPhi: 'Miễn phí', CoVan: 'Cố vấn', HinhThuc: '線上/到廠', KhachCap: '客戶提供', Nhom: 'Giai đoạn', ThuTu: 'STT', MucTieuOnline: 'Go-live', TenDayDu: 'Tên đầy đủ', DiaDiem: 'Địa điểm', Thu: 'Thứ đi', GiaiDoan: 'Giai đoạn', NganhNghe: 'Ngành', HeThong: 'Hệ thống', MucTieu: 'Mục tiêu Go Live', SoCongTy: 'Số công ty', KhauTuVan: 'Số ngày tư vấn', KhauDaoTao: 'Số ngày đào tạo' };
  const tenMuc = (b, x) => b === 'bai' ? x.TenTrung || x.TenViet : b === 'nhanVien' ? x.Ten : b === 'buoi' ? viet(x.ngay || x.Ngay) : b === 'duAn' ? '' : dong1(x.NoiDung || x.nd);
  const cat = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
  function themNhieu(ds, chu, giuLamLai) {
    const truoc = cho.length; if (ban && !(ban.cap >= 2) && ds.some(o => o.loai.startsWith('lich') || o.loai === 'xoa' || ['loTrinh', 'nhanVien', 'lich'].includes(o.bang) || (o.bang === 'buoi' && o.loai === 'them'))) { bao('Cần cài bản mới của ứng dụng trên máy tính.'); return false; }
    for (const o of ds) { o.id = crypto.randomUUID(); o.luc = new Date().toISOString(); o._chu = chu; cho.push(o); }
    if (!kho.ghi('cho', cho)) { cho.length = truoc; return false; }
    lichSu.push({ chu, luc: ds[0].luc, ds: structuredClone(ds) }); if (lichSu.length > 30) lichSu.shift(); kho.ghi('lichSu', lichSu); if (!giuLamLai) lamLaiDs = [];
    chong(); ve(); gui(); return true;
  }
  const them = (op, chu) => themNhieu([op], chu);
  const tenDuAn = d => d ? tenDa(d) + ' · ' : '';
  // moi: {tên ô: giá trị mới}. Chỉ gửi ô thật sự đổi.
  function sua(d, bang, x, moi) {
    const truong = {};
    for (const [k, v] of Object.entries(moi)) { const a = String(x[k] ?? '').trim(), b = (v || '').replaceAll('\r\n', '\n').trim(); if (a !== b) truong[k] = { cu: a, moi: b }; }
    const k = Object.keys(truong); if (!k.length) return false;
    return them({ loai: 'sua', bang, duAn: d ? d.id : 0, muc: bang === 'duAn' ? d.id : bang === 'nhanVien' ? x.Ten : x.id, truong }, cat(tenDuAn(d) + TENBANG[bang] + (tenMuc(bang, x) ? ' ' + cat(tenMuc(bang, x), 24) : '') + ': ' + k.map(i => TENO[i] || i).join(', '), 110));
  }
  function themMuc(d, bang, g) {
    const truong = {}; for (const [k, v] of Object.entries(g)) truong[k] = { cu: '', moi: (v || '').replaceAll('\r\n', '\n').trim() };
    return them({ loai: 'them', bang, duAn: d ? d.id : 0, truong, ...(bang === 'bai' ? { buoi: +g.BuoiId || 0 } : null) }, cat(tenDuAn(d) + 'Thêm ' + TENBANG[bang].toLowerCase() + ' ' + (tenMuc(bang, { ...g, ngay: g.Ngay }) || ''), 110));
  }
  const O_XOA = { bai: ['TenTrung', 'TenViet', 'PhuTrach', 'Han', 'HoanThanh', 'GhiChu'], vanDe: ['Loai', 'NoiDung', 'PhuTrach', 'Han', 'NgayXong', 'GhiChu'], nhanVien: ['Ten', 'BoPhan', 'BoPhanViet'], buoi: ['ChuDe', 'ThamDu', 'ThaoLuan', 'KienNghi'], lich: ['Ngay', 'Gio', 'NoiDung', 'GhiChu'] };
  function xoa(d, bang, x) {
    const truong = {}; for (const k of O_XOA[bang]) truong[k] = x[k] || '';      // máy tính chỉ xóa khi mục còn đúng như đang thấy
    return them({ loai: 'xoa', bang, duAn: d ? d.id : 0, muc: bang === 'nhanVien' ? x.Ten : x.id, truong, _xem: { ...x }, _viTri: bangCua(d, bang).indexOf(x), _bai: bang === 'buoi' ? d.bai.filter(b => b.BuoiId === String(x.id)).map(b => b.id) : null }, cat(tenDuAn(d) + 'Xóa ' + TENBANG[bang].toLowerCase() + ' ' + tenMuc(bang, x), 110));
  }
  // mục vừa thêm: lúc đầu gọi bằng mã thay đổi, máy tính nhận rồi thì gọi bằng số thật (các thao tác chờ / hoàn tác / làm lại phải trỏ theo)
  function doiMa(bang, cu, moi) {
    if (chonBuoi === cu) chonBuoi = moi;
    for (const o of [...cho, ...cho.map(x => x._goc).filter(Boolean), ...lichSu.flatMap(m => m.ds), ...lamLaiDs.flatMap(m => m.ds)]) {
      if (o.id === cu) o._so = moi; if (o.bang === bang && o.muc === cu) o.muc = moi;
      if (bang === 'buoi' && o.truong?.BuoiId) for (const k of ['cu', 'moi']) if (o.truong.BuoiId[k] === String(cu)) o.truong.BuoiId[k] = String(moi);
    }
  }
  // hoàn tác thao tác gần nhất: chưa gửi thì bỏ khỏi hàng chờ; đã gửi thì nhờ máy tính trả lại như cũ
  function hoanTac() {
    const m = lichSu[lichSu.length - 1]; if (!m) return;
    if (!(ban && ban.cap >= 2) && m.ds.some(o => !cho.some(x => x.id === o.id && !x.tep))) { bao('Cần cài bản mới của ứng dụng trên máy tính.'); return; }      // máy tính bản cũ chưa biết hoàn tác
    lichSu.pop();
    for (const o of [...m.ds].reverse()) {
      const c = cho.find(x => x.id === o.id);
      if (c && !c.tep && !dangGui) cho = cho.filter(x => x !== c);
      else cho.push({ loai: 'hoanTac', ma: o.id, bang: o.bang || '', duAn: o.duAn, id: crypto.randomUUID(), luc: new Date().toISOString(), _goc: o, _chu: m.chu });
    }
    lamLaiDs.push(m); kho.ghi('cho', cho); kho.ghi('lichSu', lichSu); chong(); ve(); gui(); bao('Đã hoàn tác: ' + m.chu, 'Làm lại', lamLai);
  }
  function lamLai() {
    const m = lamLaiDs.pop(); if (!m) return;
    const moi = m.ds.map(({ id, luc, tep, gui, _so, ...o }) => o); if (!themNhieu(moi, m.chu, true)) return;
    m.ds.forEach((o, i) => { if (o.loai === 'them') for (const c of [o.id, o._so]) if (c) doiMa(o.bang, c, moi[i].id); });
    bao('Đã làm lại: ' + m.chu);
  }
  // ---------------------------------------------------------------- Đăng nhập: Google một lần -> Firebase (mã làm mới dùng lâu dài, không phải đăng nhập lại mỗi giờ)
  let maFb = null, choDoi = '';      // mã Firebase dùng được một giờ (chỉ giữ trong bộ nhớ); mã Google vừa nhận, chưa đổi sang Firebase
  const conHan = () => THU || !!(fb && fb.rt);
  function dangNhap() {
    if (!window.CAU_HINH.clientId) { bao('Trang chưa được cài mã đăng nhập Google (config.js).'); return; }
    const st = crypto.randomUUID(), nonce = crypto.randomUUID(); kho.ghi('state', st); kho.ghi('nonce', nonce);
    const q = new URLSearchParams({ client_id: window.CAU_HINH.clientId, redirect_uri: new URL('.', location.href).href, response_type: 'id_token', scope: 'openid email', state: st, nonce });
    if (email) q.set('login_hint', email); else q.set('prompt', 'select_account');
    try { sessionStorage.setItem('tdda.cho', JSON.stringify({ trang, y: scrollY })); } catch { }      // về lại đúng chỗ đang xem
    location.href = (window.CAU_HINH.trangDangNhap || 'https://accounts.google.com/o/oauth2/v2/auth') + '?' + q;
  }
  // quay về từ trang Google: mã nằm sau dấu #, lấy xong xóa ngay khỏi địa chỉ
  function nhanMa() {
    if (location.hash.length < 2) return;
    const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('id_token') && !q.has('error')) return;
    history.replaceState(null, '', location.pathname);
    const st = kho.doc('state', null), nonce = kho.doc('nonce', null); localStorage.removeItem('tdda.state'); localStorage.removeItem('tdda.nonce');
    if (!st || q.get('state') !== st) { loiTai = 'Lần đăng nhập này không hợp lệ, hãy thử lại.'; return; }
    if (q.has('error')) { loiTai = q.get('error') === 'access_denied' ? 'Bạn chưa bấm Cho phép trên trang Google.' : 'Google báo lỗi: ' + q.get('error'); return; }
    let n = null; try { n = JSON.parse(atob(q.get('id_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).nonce; } catch { }
    if (!nonce || n !== nonce) { loiTai = 'Lần đăng nhập này không hợp lệ, hãy thử lại.'; return; }
    choDoi = q.get('id_token');
  }
  async function goiJson(url, tuy) {
    const r = await fetch(url, { ...tuy, cache: 'no-store' }), s = await r.text(); let j = null; try { j = JSON.parse(s); } catch { }
    if (!r.ok) { const e = new Error(((j && j.error && (j.error.message || j.error.status)) || 'Lỗi ' + r.status).slice(0, 200)); e.ma = r.status; e.tt = j && j.error && j.error.status; throw e; }
    return j;
  }
  async function doiSangFb(idt) {
    const j = await goiJson(AUTH + '/accounts:signInWithIdp?key=' + FB.apiKey, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postBody: 'id_token=' + idt + '&providerId=google.com', requestUri: location.origin + location.pathname, returnSecureToken: true }) });
    const e = j.email || '';
    if (email && e !== email) {      // đổi sang tài khoản khác: không trộn dữ liệu của hai tài khoản
      if (cho.length && !confirm('Đang đăng nhập ' + e + ', khác tài khoản trước (' + email + ').\n' + cho.length + ' thay đổi chưa được máy tính nhận sẽ bị bỏ. Tiếp tục?')) return;
      ban = null; hang = null; cho = []; loi = []; lichSu = []; lamLaiDs = []; for (const k of ['hang', 'moc', 'mocLuc', 'lichSu', 'cho', 'loi']) localStorage.removeItem('tdda.' + k);
    }
    email = e; kho.ghi('email', email); fb = { rt: j.refreshToken, uid: j.localId }; kho.ghi('fb', fb); maFb = { v: j.idToken, het: Date.now() + (+j.expiresIn || 3600) * 1000 };
  }
  async function layMa() {
    if (THU) return 'gia';
    if (maFb && maFb.het > Date.now() + 60e3) return maFb.v;
    let j;
    try { j = await goiJson(TOKEN + '/token?key=' + FB.apiKey, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(fb.rt) }); }
    catch (e) { if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND|INVALID_GRANT/i.test(e.message)) { fb = null; localStorage.removeItem('tdda.fb'); throw new Error('het-han'); } throw e; }      // đã thu hồi: đăng nhập lại
    maFb = { v: j.id_token, het: Date.now() + (+j.expires_in || 3600) * 1000 };
    if (j.refresh_token && j.refresh_token !== fb.rt) { fb.rt = j.refresh_token; kho.ghi('fb', fb); }
    return maFb.v;
  }
  async function goi(duong, than, lan) {
    try { return await goiJson(DB + duong, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await layMa() }, body: JSON.stringify(than) }); }
    catch (e) {
      if (e.ma === 401 && !lan) { maFb = null; return goi(duong, than, 1); }      // mã vừa hết hạn: xin mã mới rồi thử lại một lần
      if (e.ma === 403) throw new Error('Tài khoản ' + (email || 'này') + ' chưa được phép xem dữ liệu. Hãy đăng nhập đúng tài khoản đã nối database trên máy tính.');
      throw e;
    }
  }

  let dangGui = null;
  function gui() { return dangGui || (dangGui = chayGui().finally(() => { dangGui = null; })); }
  let lanGui = 0, ngam = false, choVe = false;      // choVe: có dữ liệu mới trong lúc đang mở hộp nhập, đóng hộp rồi mới vẽ
  const dauVet = () => (ban ? ban.luc : '') + '|' + cho.map(o => o.id + (o.tep ? 1 : 0)).join() + '|' + loi.length + '|' + loiTai;
  async function chayGui() {
    if ((!conHan() && !choDoi) || !navigator.onLine) { veTrangThai(); return; }
    lanGui = Date.now(); const truoc = dauVet(); dangTai = true; if (!ban || !ngam) veTrangThai();
    try {
      loiTai = '';
      if (choDoi) { const m = choDoi; choDoi = ''; await doiSangFb(m); if (!conHan()) return; }
      for (;;) {      // gửi các thay đổi chưa gửi, theo đúng thứ tự
        const lo = cho.filter(o => !o.tep); if (!lo.length) break;
        const ten = 'sua-' + lo[0].luc.replace(/[^0-9]/g, '') + '-' + lo[0].id;
        try { await goi(':commit', { writes: [{ update: { name: TEN + '/sua/' + ten, fields: { goi: { stringValue: JSON.stringify({ v: 1, thayDoi: lo }, (k, v) => k.startsWith('_') ? undefined : v) }, luc: { stringValue: new Date().toISOString() } } }, currentDocument: { exists: false }, updateTransforms: [{ fieldPath: 'capNhat', setToServerValue: 'REQUEST_TIME' }] }] }); }
        catch (e) { if (e.tt !== 'ALREADY_EXISTS') throw e; }      // lần trước đã gửi được, chỉ là chưa nghe trả lời (mạng chập chờn)
        for (const o of lo) { o.tep = ten; o.gui = new Date().toISOString(); }
        kho.ghi('cho', cho);
      }
      await tai();
    } catch (e) { loiTai = e.message === 'het-han' ? '' : /Load failed|Failed to fetch|NetworkError/.test(e.message) ? 'Không kết nối được database.' : e.message; }
    finally { dangTai = false; if (dauVet() !== truoc && (($('hop').open && ban) || dangCuon())) choVe = true; else if (dauVet() !== truoc) { chong(); ve(); } else veTrangThai(); }      // không có gì mới thì không vẽ lại, khỏi giật khi đang cuộn
  }
  // đọc các dòng đổi sau mốc lần trước (lần đầu, hoặc lâu không mở trang: đọc lại toàn bộ)
  async function tai() {
    const moc = kho.doc('moc', ''), toanBo = !hang || !moc || Date.now() - kho.doc('mocLuc', 0) > 7 * 864e5;
    const q = { from: [{ collectionId: 'muc' }], orderBy: [{ field: { fieldPath: 'capNhat' }, direction: 'ASCENDING' }] };
    if (!toanBo) q.where = { fieldFilter: { field: { fieldPath: 'capNhat' }, op: 'GREATER_THAN', value: { timestampValue: moc } } };
    const docs = (await goi(':runQuery', { structuredQuery: q })).filter(x => x.document).map(x => x.document);
    kho.ghi('mocLuc', Date.now());
    if (!toanBo && !docs.length && ban) return;      // chưa có gì mới
    const h2 = toanBo ? {} : { ...hang };
    for (const d of docs) { const f = d.fields || {}, k = d.name.slice(d.name.lastIndexOf('/') + 1); if (f.xoa && f.xoa.booleanValue) delete h2[k]; else h2[k] = { b: f.bang.stringValue, d: +(f.duAn && f.duAn.integerValue) || 0, v: +(f.viTri && f.viTri.integerValue) || 0, j: f.j.stringValue }; }
    const luc = docs.length ? docs[docs.length - 1].fields.capNhat.timestampValue : moc, moi = dung(h2, luc);
    if (!moi) { loiTai = 'Tài khoản ' + (email || 'này') + ' chưa có dữ liệu. Trên máy tính, bấm "iPhone" ở góc dưới ứng dụng rồi nối database đúng tài khoản này.'; return; }
    if (moi.v !== 1) { loiTai = 'Máy tính đang dùng bản mới hơn trang này. Đóng trang rồi mở lại.'; return; }
    const nhan = new Map((moi.daNhan || []).map(x => [x.id, x])), giu = [];
    for (const o of cho) {
      const k = nhan.get(o.id);
      if (k && k.kq === 'ok') {
        if (o.loai === 'hoanTac') loi = loi.filter(x => x.id !== o.ma);      // thao tác không áp được mà đã hoàn tác thì không còn gì để xem lại
        else if (o.loai === 'them') { const x = (o.bang === 'lich' ? moi.lich : moi.duAn.find(d => d.id === o.duAn)?.[o.bang] || []).find(y => y.ma === o.id || (o.bang === 'buoi' && y.ngay === o.truong.Ngay.moi)); if (x && x.id) doiMa(o.bang, o.id, x.id); }
        continue;
      }
      if (k) { loi.unshift({ ...o, lyDo: k.lyDo, kq: k.kq }); lichSu = lichSu.filter(m => !m.ds.some(x => x.id === o.id)); kho.ghi('lichSu', lichSu); continue; }
      giu.push(o);
    }
    if (loi.length > 50) loi.length = 50;
    cho = giu; ban = moi; hang = h2; kho.ghi('hang', hang); kho.ghi('moc', luc); kho.ghi('lichSu', lichSu); kho.ghi('cho', cho); kho.ghi('loi', loi);
  }
  // ghép các dòng thành bản dữ liệu đầy đủ (cùng dạng bản chụp máy tính gửi trước đây)
  function dung(h, luc) {
    if (!h || !h.lich) return null;
    const l = JSON.parse(h.lich.j), xs = Object.values(h), con = {}, xep = a => (a || []).sort((p, q) => p.v - q.v).map(x => JSON.parse(x.j));
    for (const x of xs) if (x.b !== 'duAn' && x.b !== 'lich' && x.b !== 'nhan') ((con[x.b] ||= {})[x.d] ||= []).push(x);
    const duAn = xep(xs.filter(x => x.b === 'duAn'));
    for (const d of duAn) for (const b of ['nhanVien', 'bai', 'buoi', 'loTrinh', 'vanDe']) d[b] = xep(con[b] && con[b][d.id]);
    return { v: l.v, cap: l.cap, duAn, lich: l.lich, le: l.le, lichTu: l.lichTu, lichDen: l.lichDen, daNhan: h.nhan ? JSON.parse(h.nhan.j) : [], luc };
  }

  // ---------------------------------------------------------------- thanh trên + trạng thái
  // nhãn góc phải chỉ hiện khi có việc cần biết; đồng bộ trôi chảy thì không hiện gì
  const guiLau = () => cho.some(o => Date.now() - Date.parse(o.luc) > 25e3);
  function veTrangThai() {
    const e = $('trangThai'), n = cho.length; let chu = '', lop = 'canh';
    if (loi.length) { chu = loi.length + ' lỗi'; lop = 'loi'; }
    else if (!navigator.onLine) chu = 'Mất mạng';
    else if (!conHan() && (ban || email)) chu = 'Đăng nhập';
    else if (loiTai && ban) { chu = 'Lỗi mạng'; lop = 'loi'; }
    else if (n && guiLau()) chu = n + ' chờ máy tính';
    e.hidden = !chu; e.textContent = chu; e.className = 'tt ' + lop;
  }
  function gioLuc(s) { if (!s) return ''; const d = new Date(s), g = p2(d.getHours()) + ':' + p2(d.getMinutes()); return iso(d) === nay() ? g : ngan(iso(d)) + ' ' + g; }
  // ---------------------------------------------------------------- các trang (tên mục, cột, màu như ứng dụng trên máy tính)
  const DEN = ['xanh', 'vang', 'do'], MAU = ['ổn', 'cần chú ý', 'có vấn đề'];
  const baiMo = d => d.bai.filter(b => !b.xong), vdMo = d => d.vanDe.filter(v => !v.NgayXong), vdQua = v => !v.NgayXong && !!v.Han && v.Han < nay();
  const daTheo = id => D.duAn.find(x => x.id === id);
  const trong = c => h('p', { class: 'trong' }, c);
  const dai = (mau, ten, phu, ...nut) => h('div', { class: 'dai ' + mau }, h('strong', {}, ten), phu ? h('span', {}, phu) : null, nut);
  const thanh = (...c) => h('div', { class: 'thanhCC' }, c);
  const chonO = (nhan, ds, v, khi) => { const e = h('select', { 'aria-label': nhan, onchange: ev => khi(ev.target.value) }, ds.map(([a, t]) => h('option', { value: a }, t))); e.value = v; return e; };

  // Bảng luôn nằm gọn trong bề ngang màn hình. cot: {t: tiêu đề, w: rộng (bỏ trống = phần còn lại; nếu cột nào cũng có thì là tỉ lệ), v: nội dung, giua, lop, gop: ô gộp theo nhóm}
  // Màn hình rộng có đủ cột như máy tính; iPhone cầm dọc thì dồn các cột phụ vào dưới tên, chạm dòng để xem / sửa đủ ô.
  const manRong = matchMedia('(min-width: 900px)'), manVua = matchMedia('(min-width: 600px)'), co = (hep, vua) => manVua.matches ? vua : hep;
  for (const m of [manRong, manVua]) m.addEventListener('change', () => { if ($('hop').open) choVe = true; else ve(); });
  function bang(cot, ds, { lop = () => '', bam, chan, gopTren } = {}) {
    const nhom = ds.map((x, i) => { if (!gopTren || (i > 0 && gopTren(x))) return 1; let n = 1; while (i + n < ds.length && gopTren(ds[i + n])) n++; return n; });
    const tong = cot.every(c => c.w) ? cot.reduce((s, c) => s + c.w, 0) : 0;
    const tr = ds.map((x, i) => h('tr', { class: lop(x), onclick: bam ? e => { if (!e.target.closest('.tick')) bam(x); } : null }, cot.map(c => {
      let n = 1;
      if (c.gop && gopTren) {      // gộp như Excel: cả nhóm cùng giá trị (hoặc để trống) thì một ô
        let dau = i; while (dau > 0 && gopTren(ds[dau])) dau--;
        const g = c.gop(ds[dau]), cung = ds.slice(dau, dau + nhom[dau]).every(y => !c.gop(y) || c.gop(y) === g);
        if (cung) { if (i !== dau) return null; n = nhom[dau]; }
      }
      const nd = c.v(x, i);
      return h('td', { class: [c.giua && 'giua', c.lop && c.lop(x)].filter(Boolean).join(' '), rowspan: n > 1 ? n : null }, c.chinh && bam ? h('button', { class: 'oBam' }, nd) : nd);
    })));
    return h('table', { class: bam ? 'bamDuoc' : '' }, h('colgroup', {}, cot.map(c => h('col', { rong: c.w ? (tong ? 100 * c.w / tong + '%' : c.w + 'px') : null }))),
      h('thead', {}, h('tr', {}, cot.map(c => h('th', { scope: 'col' }, c.t.split('\n').map(s => h('span', {}, s)))))), h('tbody', {}, tr), chan ? h('tfoot', {}, chan) : null);
  }
  const ngayGon = s => !s ? '' : manVua.matches ? viet(s) : s.slice(0, 4) === nay().slice(0, 4) ? ngan(s) : s.slice(0, 4) + '\n' + ngan(s);
  const phuDuoi = s => s ? h('div', { class: 'phu' }, s) : null;
  const oTick = (co, nhan, khi) => h('button', { class: 'tick' + (co ? ' co' : ''), 'aria-label': nhan, onclick: khi }, co ? '✓' : '');

  // ---- Tổng quan
  const tienDo = d => d.tong ? h('div', { class: 'tienDo' }, h('b', {}, Math.floor(100 * d.xong / d.tong) + '%'), ' ' + d.xong + '/' + d.tong, h('div', { class: 'tien' }, h('i', { phan: Math.floor(100 * d.xong / d.tong) }))) : '—';
  const loaiDa = d => h('span', { class: 'loaiDa' }, h('b', { class: d.loai === 'WMS' ? 'wms' : 'erp' }, d.loai), d.Thu ? ' · ' + d.Thu.replace('Thứ ', 'T').replace('Chủ nhật', 'CN') : '');
  const denDa = d => h('span', { class: 'den ' + DEN[d.den], role: 'img', 'aria-label': MAU[d.den] });
  const keTiepDa = d => { const k = d.keTiep; return k ? [h('b', {}, k.ngay ? thuNgay(k.ngay) : '(chưa có ngày)'), k.ngay ? h('span', { class: 'phu' }, ' · ' + conBao(k.ngay)) : '', h('div', {}, k.muc.map(m => dong1(m.nd)).join('、'))] : ''; };
  const mauHoSo = (x, i) => { const [a, b] = x.so.split('/').map(Number); return isNaN(a) || isNaN(b) ? 'phu' : a >= b ? 'chuLuc' : ['chuDo', 'chuCam', 'phu'][i]; };
  const hoSoDa = d => d.hoSo ? h('div', { class: 'hoSo' }, d.hoSo.map((x, i) => [h('span', {}, x.ten), h('b', { class: mauHoSo(x, i) }, x.so), h('span', {}, x.thieu.length ? ngan(x.thieu[0]) + (x.thieu.length > 1 ? ' +' + (x.thieu.length - 1) : '') : '')])) : '—';
  const suaChuY = d => moHop('Cần chú ý – ' + tenDa(d), [{ k: 'CanChuY', ten: 'Ghi chú tay của bạn', dai: 5, v: d.CanChuY }], g => sua(d, 'duAn', d, g));

  const oHoSo = (d, nd) => h('button', { class: 'tick chu', 'aria-label': 'Hồ sơ từng buổi', onclick: () => di({ tab: 'duAn', duAn: d.id, muc: 'taiLieu' }) }, nd);

  function trangTongQuan() {
    const bai = D.duAn.flatMap(baiMo), vd = D.duAn.flatMap(vdMo), tuan = D.lich.filter(m => m.loai !== 2 && m.ngay >= nay() && m.ngay <= cong(nay(), 6)), homNay = tuan.filter(m => m.ngay === nay());
    const toi = D.lich.filter(m => m.loai !== 2 && m.ngay >= nay() && m.ngay <= cong(nay(), 14)), ganNhat = D.lich.find(m => m.loai !== 2 && m.da && m.ngay >= nay());
    const qua = bai.filter(quaHan).length, vq = vd.filter(vdQua).length, wms = D.duAn.filter(d => d.loai === 'WMS').length, hong = D.duAn.filter(d => d.den === 2).length;
    const tenM = m => daTheo(m.da)?.ten || m.nd;
    const the = (so, nhan, phu, mau, bam) => h('button', { class: 'so ' + mau, onclick: bam }, h('b', {}, so), h('span', {}, nhan), h('small', {}, phu));
    const no = D.duAn.flatMap(d => [...new Set(baiMo(d).flatMap(b => b.pt))].map(n => { const cua = baiMo(d).filter(b => b.pt.includes(n)), q = cua.filter(quaHan).map(tenBai); return { d, n, mo: cua.length, q: q.length, ten: q.slice(0, 3).join('、') + (q.length > 3 ? '  +' + (q.length - 3) + ' bài' : '') }; })).sort((a, b) => b.q - a.q || b.mo - a.mo);
    const moNo = x => { locBai = { tt: 'mo', buoi: '', nguoi: '' }; if (D.duAn.find(d => d === x.d).bai.some(b => b.nguoi.includes(x.n))) locBai.nguoi = x.n; di({ tab: 'bai', duAn: x.d.id }); };
    return [
      h('div', { class: 'hangSo' },
        the(D.duAn.length, 'Dự án đang theo dõi', (D.duAn.length - wms) + ' ERP · ' + wms + ' WMS' + (hong ? ' · ' + hong + ' có vấn đề' : ''), hong ? 'do' : 'luc', () => di({ tab: 'duAn' })),
        the(tuan.length, 'Buổi trong 7 ngày tới', homNay.length ? 'Hôm nay: ' + homNay.map(tenM).join(', ') : ganNhat ? 'Gần nhất: ' + thuNgay(ganNhat.ngay) + ' ' + tenM(ganNhat) : 'Chưa có buổi nào', 'xanh', () => di({ tab: 'lich' })),
        the(qua, 'Bài tập quá hạn', bai.length + ' bài chưa hoàn thành', qua ? 'do' : 'luc', () => { locBai = { tt: qua ? 'qua' : 'mo', buoi: '', nguoi: '' }; di({ tab: 'bai', duAn: (D.duAn.find(d => baiMo(d).some(quaHan)) || D.duAn[0])?.id }); }),
        the(vd.length, 'Vấn đề đang mở', vq ? vq + ' vấn đề quá hạn' : 'không có vấn đề quá hạn', vq ? 'do' : vd.length ? 'cam' : 'luc', () => { const d = D.duAn.find(x => vdMo(x).length); if (d) di({ tab: 'duAn', duAn: d.id, muc: 'vanDe' }); else bao('Không có vấn đề nào đang mở'); })),
      h('div', { class: 'haiCot' },
        h('section', {}, dai('luc', 'Dự án đang theo dõi', ''), bang(manRong.matches ? [
          { t: '', w: 26, giua: true, v: denDa }, { t: 'Dự án', w: 118, chinh: true, v: d => [h('strong', {}, tenDa(d)), h('br'), loaiDa(d)] }, { t: 'Tiến độ', w: 116, giua: true, v: tienDo },
          { t: 'Buổi\ngần đây', w: 78, giua: true, lop: () => 'phu', v: d => thuNgay(d.buoiCuoi) }, { t: 'Buổi kế tiếp', w: 180, v: keTiepDa },
          { t: 'Vấn đề', w: 66, giua: true, v: d => h('button', { class: 'tick chu ' + (vdMo(d).some(vdQua) ? 'chuDo' : ''), onclick: () => di({ tab: 'duAn', duAn: d.id, muc: 'vanDe' }) }, vdMo(d).length ? vdMo(d).length + ' mở' : '＋ thêm') },
          { t: 'Hồ sơ buổi học', w: 176, v: d => oHoSo(d, hoSoDa(d)) },
          { t: 'Cần chú ý\n(tự ghi)', w: 130, v: d => h('button', { class: 'tick chu oGhi', 'aria-label': 'Sửa Cần chú ý', onclick: () => suaChuY(d) }, d.CanChuY || '＋ ghi', d._cho ? choN(d) : null) }]
          : [{ t: 'Dự án', w: co(118, 190), chinh: true, v: d => [h('span', { class: 'hang' }, h('strong', {}, tenDa(d)), denDa(d)), loaiDa(d), d.tong ? tienDo(d) : null] },
            { t: 'Buổi kế tiếp', v: d => [keTiepDa(d), vdMo(d).length ? h('div', { class: vdMo(d).some(vdQua) ? 'chuDo' : 'chuCam' }, vdMo(d).length + ' vấn đề đang mở') : null, d.CanChuY ? h('div', { class: 'chuCam' }, d.CanChuY) : null] },
            { t: 'Hồ sơ', w: co(92, 130), v: d => oHoSo(d, d.hoSo ? d.hoSo.map((x, i) => h('span', { class: 'hang hoSoGon' }, x.ten, h('b', { class: mauHoSo(x, i) }, x.so))) : '—') }],
          D.duAn, { bam: d => di({ tab: 'duAn', duAn: d.id, muc: 'loTrinh' }) })),
        h('div', {},
          h('section', {}, dai('xanh', 'Lịch sắp tới', '14 ngày'), dsTheoNgay(toi, m => m.da && m.dong ? di({ tab: 'duAn', duAn: m.da, muc: 'loTrinh' }) : toiNgay(m.ngay)), toi.length ? null : trong('Không có buổi nào trong 14 ngày tới.')),
          h('section', {}, dai('cam', 'Nhân viên còn nợ bài', ''),
            no.length ? bang([{ t: 'Nhân viên', w: 130, chinh: true, v: x => [x.n, h('div', { class: 'phu' }, tenDa(x.d))] }, { t: 'Chưa\nxong', w: 54, giua: true, v: x => x.mo }, { t: 'Quá\nhạn', w: 50, giua: true, lop: () => 'chuDo', v: x => x.q || '' }, { t: 'Bài đang quá hạn', w: 190, lop: () => 'chuDo', v: x => x.ten }], no, { bam: moNo }) : trong('Không ai còn nợ bài.')))),
      email ? h('p', { class: 'taiKhoan' }, email, ' · ', h('button', { onclick: dangXuat }, 'Đăng xuất')) : null];
  }

  // ---- Bài tập của dự án đang chọn
  const LOC = { mo: ['Chưa xong', b => !b.xong], qua: ['Quá hạn', quaHan], xong: ['Đã xong', b => b.xong], tat: ['Tất cả', () => true] };
  let locBai = { tt: 'mo', buoi: '', nguoi: '' }, locVd = 'mo';
  const ngayBuoi = (d, b) => d.buoi.find(x => String(x.id) === String(b.BuoiId))?.ngay || '';
  const tickBai = (d, b) => oTick(b.xong, b.xong ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành', () => { if (sua(d, 'bai', b, { HoanThanh: b.xong ? '' : viet(nay()) })) baoLuu(b.xong ? 'Đã bỏ đánh dấu' : 'Đã đánh dấu hoàn thành'); });
  const choN = x => x._cho && guiLau() ? h('span', { class: 'the cho' }, 'chờ máy tính') : null;
  function bangBai(d, ds) {
    if (!ds.length) return trong('Không có bài nào.');
    const do1 = b => b.xong ? '' : 'chuDo', lop = b => b.xong ? 'xam' : b.lai ? 'vang' : '', tick = { t: '', w: 40, giua: true, v: b => tickBai(d, b) };
    const ten = b => [b.TenTrung || (b.TenViet ? '' : '(chưa có tên)'), phuDuoi(b.TenViet), b._cho ? choN(b) : null], nguoiPt = b => h('span', { class: 'nho' }, b.PhuTrach), ghiChu = b => b.GhiChu ? h('span', { class: 'nho ' + do1(b) }, b.GhiChu) : null;
    return bang(manRong.matches ? [tick, { t: 'STT', w: 38, giua: true, v: (b, i) => i + 1 }, { t: 'Buổi giao', w: 88, giua: true, v: b => viet(ngayBuoi(d, b)) },
      { t: '項目\nTên tiếng Trung', w: 140, chinh: true, v: b => [b.TenTrung || (b.TenViet ? '' : '(chưa có tên)'), b._cho ? [' ', choN(b)] : null] }, { t: 'Hạng mục\nTên tiếng Việt', w: 150, v: b => b.TenViet }, { t: '責任單位\nNgười phụ trách', w: 120, v: b => b.PhuTrach },
      { t: '預計完成日\nDự kiến', w: 88, giua: true, lop: b => do1(b) + (quaHan(b) ? ' dam' : ''), v: b => viet(b.Han) }, { t: '實際完成\nThực tế', w: 88, giua: true, lop: do1, v: b => b.HoanThanh }, { t: '備注\nGhi chú', w: 160, lop: do1, v: b => b.GhiChu }, { t: 'File', w: 44, giua: true, v: b => b.tep ? '📎 ' + b.tep : '' }]
      : manVua.matches ? [tick, { t: '項目\nHạng mục', w: 190, chinh: true, v: ten }, { t: '責任單位\nPhụ trách', w: 110, v: nguoiPt }, { t: '預計完成日\nDự kiến', w: 94, giua: true, lop: b => 'nho ' + do1(b) + (quaHan(b) ? ' dam' : ''), v: b => viet(b.Han) },
        { t: '實際完成\nThực tế', w: 94, giua: true, lop: b => 'nho ' + do1(b), v: b => b.HoanThanh }, { t: '備注\nGhi chú', w: 140, v: ghiChu }]
      : [{ ...tick, w: 36 }, { t: '項目\nHạng mục', chinh: true, v: ten }, { t: '責任單位\nPhụ trách', w: 66, v: nguoiPt },
        { t: '預計\nDự kiến', w: 52, giua: true, lop: b => do1(b) + (quaHan(b) ? ' dam' : ''), v: b => [ngayGon(b.Han), b.xong ? h('div', { class: 'chuLuc nho' }, '✓ ' + (ngayGon(docNgay(b.HoanThanh)) || b.HoanThanh)) : b.HoanThanh ? h('div', { class: 'nho' }, b.HoanThanh) : null] }, { t: '備注\nGhi chú', w: 82, v: ghiChu }],
      ds, { lop, bam: b => moBai(d, b) });
  }
  const chonTT = (dem, v, khi) => chonO('Trạng thái', Object.entries(LOC).map(([k, x]) => [k, x[0] + ' (' + dem(x[1]) + ')']), v, khi);
  const trangBai = d => [daiDa(d), mucBai(d)];
  function mucBai(d) {
    const nguoiCo = [...new Set(d.bai.flatMap(b => b.nguoi))].sort(); if (locBai.nguoi && !nguoiCo.includes(locBai.nguoi)) locBai.nguoi = ''; if (locBai.buoi && !d.buoi.some(b => String(b.id) === locBai.buoi)) locBai.buoi = '';
    const cung = d.bai.filter(b => (!locBai.buoi || String(b.BuoiId) === locBai.buoi) && (!locBai.nguoi || b.nguoi.includes(locBai.nguoi))), ds = cung.filter(LOC[locBai.tt][1]), doi = k => v => { locBai[k] = v; ve(); };
    return [thanh(chonO('Buổi giao', [['', 'Tất cả buổi'], ...d.buoi.map(b => [String(b.id), viet(b.ngay) + (b.ChuDe ? ' – ' + dong1(b.ChuDe) : '')])], locBai.buoi, doi('buoi')), chonO('Người', [['', 'Tất cả người'], ...nguoiCo.map(n => [n, n])], locBai.nguoi, doi('nguoi')),
      chonTT(f => cung.filter(f).length, locBai.tt, doi('tt')), h('button', { class: 'nutCC chinh', onclick: () => moBai(d, null) }, '+ Thêm'), h('button', { class: 'nutCC', onclick: () => xuatAnh(d, ds) }, 'Xuất ảnh')), bangBai(d, ds)];
  }

  // ---- ảnh bảng 需要完成項目 để gửi nhóm: cùng mẫu, cùng cách chia cột với "Xuất ảnh gửi khách" trên máy tính (src/AnhXuat.cs)
  const ANH = {
    cot: [['項目', 'Hạng mục', 150, 300], ['責任單位', 'Người phụ trách', 84, 210], ['預計完成日', 'Dự kiến hoàn thành', 80, 110], ['實際完成', 'Hoàn thành thực tế', 72, 110], ['備注', 'Ghi chú', 72, 240]],      // tên, tên, rộng ít nhất, nhiều nhất
    // phông: [kiểu, cỡ (pt), chiều cao dòng, tên]; tên đầu là phông của máy tính, tên sau là phông tương ứng có sẵn trên iPhone
    tieuDe: ['bold', 13, 1.33, '"Microsoft JhengHei", "PingFang TC"'], dauTrung: ['bold', 8.5, 1.33, '"Microsoft JhengHei", "PingFang TC"'], dauViet: ['', 8.5, 1.22, 'Calibri, "Helvetica Neue"'],
    trung: ['', 12, 1.17, 'PMingLiU, "Songti TC", "PingFang TC"'], viet: ['', 10.5, 1.15, '"Times New Roman"'], nho: ['', 7.5, 1.32, '"Microsoft YaHei", "PingFang TC"'], ngay: ['', 8.5, 1.22, 'Calibri, "Helvetica Neue"'],
  };
  function veAnh(ds) {
    const le = 6, caoTieuDe = 34, do_ = '#e60000', den = '#000', g0 = document.createElement('canvas').getContext('2d');
    const phong = (g, f) => { g.font = f[0] + ' ' + f[1] * 4 / 3 + 'px ' + f[3] + ', sans-serif'; }, rongChu = (s, f) => { phong(g0, f); return s ? g0.measureText(s).width + f[1] * 4 / 9 : 0; };
    const dai = (s, f, tach) => Math.max(0, ...s.split(tach).map(x => rongChu(x, f)));
    const phuTrach = s => { s = (s || '').trim().replace(/\s+/g, ' '); return s.replace(/\s*[,，]\s*/g, /部門|部门/.test(s) ? '，\n' : ', '); };
    const ghiChu = s => (s || '').trim().replace(/[ \t]+/g, ' ').replace(/\s*(需要重調)\s*[：:]\s*/g, '\n$1：').replace(/^[\n ]+|[\n ]+$/g, '');
    // ngắt dòng: chữ Trung ngắt sau từng chữ (dấu câu theo chữ đứng trước), chữ Việt ngắt ở khoảng trắng
    const TU = /[（「『《]*[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef][，。、；：）」』》？！]*|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]+|\s+/g;
    const ngat = (s, f, rong) => s.split('\n').flatMap(doan => { const ra = []; let dong = ''; for (const tu of doan.match(TU) || []) { if (dong && rongChu((dong + tu).trimEnd(), f) > rong) { ra.push(dong.trimEnd()); dong = tu.trimStart(); } else dong += tu; } ra.push(dong.trimEnd()); return ra; });
    const o = ds.map(b => [[[(b.TenTrung || '').trim(), ANH.trung, den], [(b.TenViet || '').trim(), ANH.viet, den]].filter(x => x[0]), [[phuTrach(b.PhuTrach), ANH.nho, den]], [[viet(b.Han), ANH.ngay, do_]],
      [b.xong ? [viet(docNgay(b.HoanThanh)), ANH.ngay, den] : [(b.HoanThanh || '').trim(), ANH.nho, do_]], [[ghiChu(b.GhiChu), ANH.nho, do_]]]);
    const rong = ANH.cot.map(([zh, vi, it, nhieu], c) => {      // cột vừa nội dung dài nhất, trong giới hạn; không hẹp hơn từ dài nhất
      const can = Math.max(rongChu(zh, ANH.dauTrung), dai(vi, ANH.dauViet, ' '), ...o.map(r => Math.max(0, ...r[c].map(([s, f]) => dai(s, f, '\n'))))), tu = Math.max(0, ...o.map(r => Math.max(0, ...r[c].map(([s, f]) => dai(s, f, /[ \n]/)))));
      return Math.ceil(Math.max(it, Math.max(tu, Math.min(nhieu, can)) + 16));
    });
    const xep = (cac, r) => cac.filter(x => x[0]).map(([s, f, mau]) => { const dong = ngat(s, f, r); return { dong, f, mau, buoc: f[1] * 4 / 3 * f[2] }; }), cao1 = ds2 => ds2.reduce((s, x) => s + x.dong.length * x.buoc, 0);
    const dau = ANH.cot.map(([zh, vi], c) => xep([[zh, ANH.dauTrung, den], [vi, ANH.dauViet, den]], rong[c] - 6)), caoDau = Math.ceil(Math.max(...dau.map(cao1)) + 10);
    const hang = o.map(r => r.map((x, c) => xep(x, rong[c] - 12))), cao = hang.map(r => Math.ceil(Math.max(22, Math.max(...r.map(cao1)) + 12)));
    const W = rong.reduce((a, b) => a + b, 0), H = caoTieuDe + caoDau + cao.reduce((a, b) => a + b, 0), tyLe = Math.min(3, Math.sqrt(16e6 / ((W + le * 2) * (H + le * 2))));      // gấp 3 cho nét; iPhone chỉ vẽ được ảnh tối đa 16 triệu điểm
    const cv = document.createElement('canvas'); cv.width = Math.ceil((W + le * 2) * tyLe); cv.height = Math.ceil((H + le * 2) * tyLe);
    const g = cv.getContext('2d'); g.scale(tyLe, tyLe); g.fillStyle = '#fff'; g.fillRect(0, 0, W + le * 2, H + le * 2); g.textAlign = 'center'; g.textBaseline = 'middle';
    const viet1 = (cac, x, y, r, h1) => { let yy = y + (h1 - cao1(cac)) / 2; for (const k of cac) { phong(g, k.f); g.fillStyle = k.mau; for (const s of k.dong) { g.fillText(s, x + r / 2, yy + k.buoc / 2); yy += k.buoc; } } };
    viet1(xep([['需要完成項目', ANH.tieuDe, den]], W), le, le, W, caoTieuDe);
    const yDau = le + caoTieuDe, ys = [yDau + caoDau]; let y = yDau, x = le;
    rong.forEach((r, c) => { viet1(dau[c], x, y, r, caoDau); x += r; }); y += caoDau;
    hang.forEach((r, i) => { if (ds[i].lai) { g.fillStyle = '#ff0'; g.fillRect(le, y, W, cao[i]); } x = le; r.forEach((cac, c) => { viet1(cac, x, y, rong[c], cao[i]); x += rong[c]; }); y += cao[i]; if (i < hang.length - 1) ys.push(y); });
    const ke = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1 + .5, y1 + .5); g.lineTo(x2 + .5, y2 + .5); g.stroke(); };
    g.lineWidth = 1; g.strokeStyle = '#464646'; g.setLineDash([1, 1]); for (const k of ys) ke(le, k, le + W, k); x = le; for (const r of rong.slice(0, 4)) { x += r; ke(x, yDau, x, le + H); }
    g.strokeStyle = '#000'; g.setLineDash([]); ke(le, yDau, le + W, yDau); g.strokeRect(le + .5, le + .5, W, H);
    return cv;
  }
  async function xuatAnh(d, ds) {
    ds = ds.filter(b => ((b.TenTrung || '') + (b.TenViet || '')).trim()); if (!ds.length) { bao('Không có dòng nào đang hiện để xuất.'); return; }
    const blob = await new Promise(r => veAnh(ds).toBlob(r, 'image/png')); if (!blob) { bao('Không tạo được ảnh.'); return; }
    const tep = new File([blob], d.ten + '-需要完成項目.png', { type: 'image/png' }), url = URL.createObjectURL(blob), dl = $('hop');
    // ảnh đã có sẵn trước khi chạm nút Gửi: iPhone chỉ cho mở bảng chia sẻ ngay trong lúc chạm
    const chiaSe = async () => { try { await navigator.share({ files: [tep] }); dl.close(); } catch (e) { if (e.name !== 'AbortError') bao('Chưa gửi được ảnh: ' + e.message); } };
    dl.oncancel = null; dl.addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
    dl.replaceChildren(h('div', { class: 'hang dauHop' }, h('button', { class: 'phang', onclick: () => dl.close() }, 'Đóng'), h('strong', {}, tenDa(d)), h('span', { class: 'phang' })),
      h('div', { class: 'thanHop', tabindex: -1, autofocus: true }, h('img', { class: 'anhGui', src: url, alt: 'Ảnh bảng bài tập ' + ds.length + ' dòng' }), navigator.canShare?.({ files: [tep] }) ? h('button', { class: 'nut', onclick: chiaSe }, 'Gửi ảnh') : h('a', { class: 'nut', href: url, download: tep.name }, 'Tải ảnh về')));
    dl.showModal();
  }

  // ---- Lịch: thấy 6 tuần (thứ Hai đầu tuần) như trên máy tính, chiếm cả trang, kéo lên xuống để qua tuần / qua tháng; chạm một ngày để xem / thêm / sửa / dời (danh sách sắp tới nằm ở Tổng quan)
  const dauTuan = s => cong(s, -((tuIso(s).getDay() + 6) % 7));
  const THUDAI = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
  // lich: tuan = tuần ở hàng đầu đang thấy, thang = tháng ghi ở tiêu đề, giu = giữ tháng vừa chọn bằng nút cho tới khi bạn tự kéo, chon = ngày đang chọn
  const homNayLich = () => ({ tuan: cong(dauTuan(nay()), -7), thang: nay().slice(0, 7), chon: nay(), giu: true });      // tuần này ở hàng thứ 2, như máy tính
  let lich = homNayLich(), hienDaHoc = kho.doc('lichDaHoc', true), lucCuon = 0, henCuon;
  const tuanDau = () => dauTuan(ban.lichTu || cong(nay(), -60)), soTuan = (a, b) => Math.round((tuIso(b) - tuIso(a)) / 6048e5), tongTuan = () => soTuan(tuanDau(), dauTuan(ban.lichDen || cong(nay(), 180))) + 1;
  const dangCuon = () => trang.tab === 'lich' && Date.now() - lucCuon < 500;
  function cuonToi(muot) {      // đưa tuần lich.tuan lên hàng đầu
    const e = document.querySelector('.luoiLich'); if (!e) return; const i = Math.min(Math.max(soTuan(tuanDau(), lich.tuan), 0), tongTuan() - 1);
    e.scrollTo({ top: e.children[i * 7].offsetTop, behavior: muot ? 'smooth' : 'instant' });
  }
  function ghiThang(thang) {
    lich.thang = thang; const e = document.querySelector('.thanhLich h2'); if (!e) return; e.textContent = tenThang();
    for (const o of document.querySelectorAll('.oNgay')) o.classList.toggle('ngoai', !o.dataset.ngay.startsWith(thang));
  }
  const tenThang = () => 'Tháng ' + +lich.thang.slice(5) + ' / ' + lich.thang.slice(0, 4);
  // dự án không đi thứ 7, Chủ nhật: hai cột này hẹp lại; sáu tuần đang thấy có lịch rơi vào cột nào thì cột đó rộng như thường
  const cotCuoiTuan = () => { const co = thu => D.lich.some(x => x.ngay >= lich.tuan && x.ngay <= cong(lich.tuan, 41) && tuIso(x.ngay).getDay() === thu && (hienDaHoc || x.loai !== 2)); return (co(6) ? ' coT7' : '') + (co(0) ? ' coCN' : ''); };
  function khiCuon(ev) {
    const e = ev.target, o = e.children, hang = y => { let i = 0; while ((i + 1) * 7 < o.length && o[(i + 1) * 7].offsetTop <= y + 2) i++; return i; };
    lucCuon = Date.now(); lich.tuan = cong(tuanDau(), 7 * hang(e.scrollTop));
    if (!lich.giu) { const giua = cong(tuanDau(), 7 * hang(e.scrollTop + e.clientHeight / 2) + 3).slice(0, 7); if (giua !== lich.thang) ghiThang(giua); }      // tháng theo ngày ở giữa, như máy tính
    clearTimeout(henCuon); henCuon = setTimeout(() => {
      if (trang.tab !== 'lich' || !D) return; if (choVe && !$('hop').open) { choVe = false; chong(); ve(); return; }
      const g = document.querySelector('.luoiLich'), cot = cotCuoiTuan(); if (g && g.className !== 'luoiLich' + cot) { g.className = 'luoiLich' + cot; document.querySelector('.thuTuan').className = 'thuTuan' + cot; cuonToi(); }
    }, 180);
  }
  function doiThang(n) {
    const [y, m] = lich.thang.split('-').map(Number), d = iso(new Date(y, m - 1 + n, 1)); if (d < (ban.lichTu || '') || d > (ban.lichDen || '9999')) return;
    lich.giu = true; lich.tuan = dauTuan(d); ghiThang(d.slice(0, 7)); cuonToi(true);
  }
  function toiNgay(n) {
    if (trang.tab !== 'lich') di({ tab: 'lich' });
    if (n >= lich.tuan && n <= cong(lich.tuan, 34)) lich.chon = n; else lich = { chon: n, thang: n.slice(0, 7), tuan: cong(dauTuan(n), -7), giu: true };      // ngày đang thấy thì giữ nguyên chỗ
    ve();
  }
  const daCua = m => daTheo(m.da), mauCua = m => (daCua(m) || {}).mau || '#8e8e93';
  const LOP = ['rieng', 'duKien', 'daHoc', 'keTiep'];

  function theLich(m, bam) {
    const d = daCua(m);
    return h(bam ? 'button' : 'div', { class: 'theLich ' + LOP[m.loai], mau: mauCua(m), onclick: bam || null },
      h('div', { class: 'hang' }, h('strong', {}, (m.loai === 2 ? '✓ ' : '') + (d ? tenDa(d) : m.nd || 'Việc riêng')), h('span', {}, [m.gio, m.loai === 3 ? 'kế tiếp' : m.loai === 2 ? 'đã học' : '', m.doi ? 'dời' : '', m._cho && guiLau() ? 'chờ máy tính' : ''].filter(Boolean).join(' · '))),
      d ? h('div', { class: 'nd' }, m.nd) : null, m.ghi ? h('div', { class: 'phu' }, m.ghi) : null);
  }
  // danh sách theo từng ngày (Lịch sắp tới ở Tổng quan)
  const dsTheoNgay = (ds, bam) => [...new Set(ds.map(x => x.ngay))].map(n => [h('h3', {}, THUDAI[tuIso(n).getDay()] + ', ' + ngan(n), h('small', {}, ' · ' + conBao(n)), (D.le || {})[n] ? h('span', { class: 'the do' }, 'nghỉ lễ: ' + D.le[n]) : null), ds.filter(x => x.ngay === n).map(x => theLich(x, () => bam(x)))]);
  function oNgay(ngay) {
    const cua = D.lich.filter(m => m.ngay === ngay && (hienDaHoc || m.loai !== 2)).sort((a, b) => !a.da - !b.da), le = (D.le || {})[ngay], trung = new Set(cua.filter(m => m.da && m.loai !== 2).map(m => m.da)).size > 1;
    const toiDa = cua.length > 3 ? 2 : 3, hai = cua.length === 1;      // một buổi: đủ mã, tên, nội dung; nhiều buổi: mỗi buổi một dòng, khách hàng trước; quá ba: "+n"
    const so = +ngay.slice(8), chu = THUDAI[tuIso(ngay).getDay()] + ' ' + viet(ngay) + (le ? ', nghỉ lễ ' + le : '') + (cua.length ? ', ' + cua.map(m => (daCua(m) ? tenDa(daCua(m)) : m.nd) + ' ' + (m.ten || '').toLowerCase()).join(', ') : '') + (trung ? ', trùng lịch' : '');
    return h('button', { class: ['oNgay', ngay.slice(0, 7) !== lich.thang && 'ngoai', le && 'le', ngay === lich.chon && 'chon', ngay === nay() && 'nay', trung && 'trung'].filter(Boolean).join(' '), 'data-ngay': ngay, 'aria-label': chu, 'aria-pressed': String(ngay === lich.chon), onclick: () => { lich.chon = ngay; ve(); moNgay(ngay); } },
      h('span', { class: 'soNgay' }, h('i', {}, so === 1 ? '1/' + +ngay.slice(5, 7) : so)), le ? h('span', { class: 'tenLe' }, le) : null,
      cua.slice(0, toiDa).map(m => { const d = daCua(m); return h('span', { class: 'nhan ' + LOP[m.loai] + (hai ? ' mot' : '') + (le && m.loai !== 2 ? ' vaoLe' : '') + (m.loai === 3 && ngay < nay() ? ' qua' : ''), mau: mauCua(m) }, h('b', {}, (m.loai === 2 ? '✓' : '') + (d ? d.ma || d.ten : m.gio.split('-')[0] || 'Việc')), (d ? d.ma : m.nd) ? h('span', { class: hai ? 'ten1' : 'rongVua' }, d ? d.ten : m.nd) : null, d ? h('span', { class: 'rongVua ndLich' }, (m.gio ? m.gio + ' ' : '') + m.nd) : null); }),
      cua.length > toiDa ? h('span', { class: 'conNua' }, '+' + (cua.length - toiDa)) : null);
  }
  function trangLich() {
    const cot = cotCuoiTuan(), dau = tuanDau();
    return [
      h('div', { class: 'thanhLich' }, h('button', { 'aria-label': 'Tháng trước', onclick: () => doiThang(-1) }, '‹'), h('h2', { 'aria-live': 'polite' }, tenThang()), h('button', { 'aria-label': 'Tháng sau', onclick: () => doiThang(1) }, '›'), h('button', { class: 'homNay', onclick: () => { const t = homNayLich(); lich = { ...t, tuan: lich.tuan }; ve(); lich.tuan = t.tuan; cuonToi(true); } }, 'Hôm nay'),
        h('i', { class: 'xuong' }), h('label', { class: 'hienDaHoc' }, h('input', { type: 'checkbox', checked: hienDaHoc, onchange: e => { hienDaHoc = e.target.checked; kho.ghi('lichDaHoc', hienDaHoc); ve(); } }), 'Hiện buổi đã học'), h('button', { class: 'nutCC chinh', onclick: () => moLich(null) }, '+ Thêm lịch')),
      h('div', { class: 'thuTuan' + cot, 'aria-hidden': 'true' }, ['2', '3', '4', '5', '6'].map(t => h('span', {}, h('span', { class: 'thuDai' }, 'Thứ '), h('span', { class: 'thuNgan' }, 'T'), t)), h('span', {}, 'T7'), h('span', {}, 'CN')),
      h('div', { class: 'luoiLich' + cot, onscroll: khiCuon, onpointerdown: () => { lich.giu = false; } }, Array.from({ length: tongTuan() * 7 }, (_, i) => oNgay(cong(dau, i))))];
  }
  // bảng của một ngày: các buổi trong ngày và việc làm được với từng buổi
  function moNgay(ngay) {
    const dl = $('hop'), cua = D.lich.filter(x => x.ngay === ngay && (hienDaHoc || x.loai !== 2)), le = (D.le || {})[ngay], lam = f => () => { dl.close(); f(); };
    dl.oncancel = null;
    dl.replaceChildren(h('div', { class: 'hang dauHop' }, h('button', { class: 'phang', onclick: () => dl.close() }, 'Đóng'), h('strong', {}, THUDAI[tuIso(ngay).getDay()] + ', ' + viet(ngay)), h('button', { class: 'phang dam', onclick: lam(() => moLich(null)) }, '+ Thêm')),
      h('div', { class: 'thanHop bangNgay', tabindex: -1, autofocus: true }, le ? h('p', { class: 'chuDo' }, 'Lễ: ' + le) : null,
        cua.length ? cua.map(x => [theLich(x), h('div', { class: 'nutThe' },
          x.loai !== 2 ? [h('button', { class: 'nutCC', onclick: lam(() => moLich(x)) }, 'Sửa…'), h('button', { class: 'nutCC', onclick: lam(() => doiNgay(x)) }, 'Dời ngày…')] : null,
          daCua(x) ? h('button', { class: 'nutCC', onclick: lam(() => di({ tab: 'duAn', duAn: x.da, muc: 'loTrinh' })) }, 'Mở lộ trình') : null,
          x.loai !== 2 ? h('button', { class: 'nutCC chuDo', onclick: lam(() => xoaLich(x)) }, 'Xóa') : null)]) : h('p', { class: 'phu' }, 'Ngày này chưa có lịch.')));
    dl.showModal();
  }
  const choPhepLe = (ngay, cu) => ngay === cu || !(D.le || {})[ngay] || confirm(viet(ngay) + ' là ngày nghỉ lễ: ' + D.le[ngay] + '.\nVẫn xếp lịch vào ngày này?');
  const datBuoi = (m, ngay, gio, ghi) => them({ loai: 'lichDat', duAn: m.da, dong: m.dong, ngayCu: m.ngay, ngay, gio: gio.trim(), ghi: ghi.trim(), _xem: { ...m } }, 'Lịch ' + tenDa(daCua(m)) + ': ' + (ngay !== m.ngay ? 'dời ' + ngan(m.ngay) + ' → ' + ngan(ngay) : 'sửa giờ / ghi chú ' + ngan(ngay)));
  function moLich(m) {
    const tuDong = m && m.dong;
    const o = [{ k: 'Ngay', ten: 'Ngày', ngay: true, can: true, v: m ? m.ngay : lich.chon }, { k: 'Gio', ten: 'Giờ (vd 08:30)', v: m?.gio }];
    if (!tuDong) o.push({ k: 'DuAnId', ten: 'Dự án', chon: [{ v: '', t: '(Việc riêng, không gắn dự án)' }, ...D.duAn.map(d => ({ v: String(d.id), t: tenDa(d) }))], v: m?.DuAnId }, { k: 'NoiDung', ten: 'Nội dung', dai: 3, v: m?.nd });
    o.push({ k: 'GhiChu', ten: 'Ghi chú', v: m?.ghi });
    const luu = g => {
      if (!g.Ngay) { bao('Chọn ngày trước.'); return 'giu'; } if (!tuDong && !g.NoiDung.trim()) { bao('Ghi nội dung công việc.'); return 'giu'; } if (!choPhepLe(g.Ngay, m?.ngay)) return 'giu';
      if (tuDong) return g.Ngay === m.ngay && g.Gio.trim() === m.gio && g.GhiChu.trim() === m.ghi ? false : datBuoi(m, g.Ngay, g.Gio, g.GhiChu);
      return m ? sua(null, 'lich', m, g) : themMuc(null, 'lich', g);
    };
    moHop(m ? (tuDong ? 'Buổi từ lộ trình – ' + tenDa(daCua(m)) : 'Sửa lịch') : 'Thêm lịch', o, g => { const kq = luu(g); if (kq && kq !== 'giu') toiNgay(g.Ngay); return kq; }, tuDong ? (lay, dong) => [h('p', { class: 'phu' }, 'Ngày theo lộ trình: ' + viet(m.goc || m.ngay) + (m.goc ? ' (đang dời trên lịch)' : '')),
      m.coRieng ? h('button', { type: 'button', class: 'nut phu2', onclick: () => { dong(true); if (them({ loai: 'lichVe', duAn: m.da, dong: m.dong, ngayCu: m.ngay, _xem: { ...m } }, 'Lịch ' + tenDa(daCua(m)) + ': về lại theo lộ trình')) { toiNgay(m.goc || m.ngay); baoLuu('Đã trả về ngày theo lộ trình'); } } }, 'Về lại theo lộ trình') : null] : null);
  }
  function doiNgay(m) {
    moHop('Dời ngày', [{ k: 'Ngay', ten: 'Từ ' + viet(m.ngay) + ' sang ngày', ngay: true, can: true, v: m.ngay }], g => { if (!g.Ngay) { bao('Chọn ngày trước.'); return 'giu'; } if (!choPhepLe(g.Ngay, m.ngay)) return 'giu'; if (g.Ngay === m.ngay) return false; const kq = m.dong ? datBuoi(m, g.Ngay, m.gio, m.ghi) : sua(null, 'lich', m, g); if (kq) toiNgay(g.Ngay); return kq; });
  }
  function xoaLich(m) {
    const ten = daCua(m) ? tenDa(daCua(m)) : m.nd; if (!confirm('Xóa khỏi lịch?\n' + ten + ' · ' + viet(m.ngay) + (m.dong ? '\n\nLộ trình giữ nguyên.' : ''))) return;
    if (m.dong ? them({ loai: 'lichAn', duAn: m.da, dong: m.dong, ngayCu: m.ngay, _xem: { ...m } }, 'Xóa khỏi lịch: ' + ten + ' ' + ngan(m.ngay)) : xoa(null, 'lich', m, true)) baoLuu('Đã xóa khỏi lịch');
  }

  // ---- Một dự án: dải dự án như danh sách bên trái, các mục như hàng thẻ trên máy tính
  const MUC = { buoi: ['Buổi học', ''], loTrinh: ['Lộ trình', ' 輔導行程'], vanDe: ['Vấn đề', ' & rủi ro'], tin: ['Thông tin', ' & nhân viên'], taiLieu: ['Tài liệu', ''] };
  const daiDa = d => h('div', { class: 'daiDa', role: 'tablist', 'aria-label': 'Dự án' }, D.duAn.map(x => h('button', { role: 'tab', 'aria-selected': String(x === d), class: x.loai === 'WMS' ? 'wms' : 'erp', onclick: () => di({ duAn: x.id }) }, h('span', {}, (x.ma || x.loai) + ' · ' + baiMo(x).length + ' bài'), denDa(x), h('strong', {}, x.ten))));
  function trangDuAn(d) {
    const than = { buoi: mucBuoi, loTrinh: mucLoTrinh, vanDe: mucVanDe, tin: mucTin, taiLieu: mucTaiLieu }[trang.muc](d), k = d.keTiep;
    return [daiDa(d),
      h('p', { class: 'phu dauDa' }, [d.loai, d.Thu ? 'Đi ' + d.Thu : '', k && k.ngay ? 'Buổi kế tiếp ' + ngan(k.ngay) : '', d.DiaDiem].filter(Boolean).join(' · ')),
      h('div', { class: 'doan', role: 'tablist', 'aria-label': 'Mục' }, Object.entries(MUC).map(([m, t]) => h('button', { role: 'tab', 'aria-selected': String(trang.muc === m), onclick: () => di({ muc: m }, true) }, t[0], t[1] ? h('span', { class: 'rongMoi' }, t[1]) : null))), than];
  }

  let chonBuoi = 0;
  function mucBuoi(d) {
    const b = d.buoi.find(x => x.id === chonBuoi) || d.buoi[0], dem = (x, f) => d.bai.filter(y => String(y.BuoiId) === String(x.id) && f(y)).length;
    const moDau = x => { moHop(viet(x.ngay), [{ k: 'ChuDe', ten: '主題 Chủ đề', dai: 3, v: x.ChuDe }, { k: 'ThamDu', ten: '與會人員 Người tham dự', dai: 2, v: x.ThamDu }], g => sua(d, 'buoi', x, g)); };
    const khung = (mau, zh, ten, k) => h('section', {}, dai(mau, zh + ' · ' + ten, ''), h('button', { class: 'khungChu nd', onclick: () => { moHop(zh + ' ' + ten, [{ k, ten: viet(b.ngay) + ' ' + dong1(b.ChuDe), dai: 14, v: b[k] }], g => sua(d, 'buoi', b, g)); } }, b[k] || h('span', { class: 'phu' }, '(trống)')));
    return [thanh(h('button', { class: 'nutCC', onclick: () => moHop('Thêm buổi ngoài lộ trình', [{ k: 'Ngay', ten: '日期 Ngày học', ngay: true, can: true, v: nay() }, { k: 'ChuDe', ten: '主題 Chủ đề', dai: 2 }, { k: 'ThamDu', ten: '與會人員 Người tham dự' }], g => { if (!g.Ngay) { bao('Chọn ngày trước.'); return 'giu'; } if (d.buoi.some(x => x.ngay === g.Ngay)) { bao('Ngày ' + viet(g.Ngay) + ' đã có buổi học.'); return 'giu'; } return themMuc(d, 'buoi', g); }) }, '+ Thêm buổi ngoài lộ trình'),
        b ? h('button', { class: 'nutCC', onclick: () => { if (b.theoLt !== false) { alert('Buổi ' + viet(b.ngay) + ' lấy từ ngày thực tế ở mục Lộ trình.\nMuốn bỏ buổi này, xóa ngày thực tế của dòng đó ở Lộ trình.'); return; } const n = dem(b, () => true); if (confirm('Xóa buổi ' + viet(b.ngay) + '?' + (n ? '\n' + n + ' bài tập của buổi này vẫn được giữ lại (không còn gắn với buổi nào).' : '')) && xoa(d, 'buoi', b, true)) baoLuu('Đã xóa buổi ' + ngan(b.ngay)); } }, 'Xóa buổi') : null),
      d.buoi.length ? bang(!manRong.matches ? [{ t: '日期\nNgày', w: co(50, 110), giua: true, chinh: true, v: x => ngayGon(x.ngay) }, { t: '主題\nChủ đề', v: x => [x.ChuDe, phuDuoi(x.ThamDu), x._cho ? choN(x) : null] }, { t: 'Bài tập\nchưa xong', w: co(66, 100), giua: true, v: x => dem(x, () => true) ? dem(x, y => !y.xong) + '/' + dem(x, () => true) : '' }]
        : [{ t: '日期\nNgày học', w: 92, giua: true, chinh: true, v: x => viet(x.ngay) }, { t: '主題\nChủ đề', w: 230, v: x => [x.ChuDe, x._cho ? [' ', choN(x)] : null] }, { t: '與會人員\nNgười tham dự', w: 190, v: x => x.ThamDu }, { t: 'Bài tập\nđã giao', w: 64, giua: true, v: x => dem(x, () => true) }, { t: 'Bài tập\nchưa xong', w: 74, giua: true, v: x => dem(x, y => !y.xong) }, { t: 'Nguồn', w: 76, giua: true, v: x => x.theoLt === false ? 'Thêm tay' : 'Lộ trình' }],
        d.buoi, { lop: x => x === b ? 'chon' : '', bam: x => { if (x === b) moDau(x); else { chonBuoi = x.id; ve(); } } }) : trong('Chưa có buổi nào.'),
      b ? h('div', { class: 'haiCot deu' }, khung('luc', '討論內容', 'Nội dung thảo luận', 'ThaoLuan'), khung('cam', '建議', 'Kiến nghị', 'KienNghi')) : null];
  }

  const soDoc = s => +(s || 0), soGon = n => String(Math.round(n * 100) / 100);
  function mucLoTrinh(d) {
    const ke = d.keTiep, wms = d.loai === 'WMS', ds = d.loTrinh, g = x => !!x.gop, o = (k, t, w, them) => ({ t, w, v: x => /Kien|ThucTe/.test(k) ? viet(x[k]) : x[k], ...them }), gop = k => ({ giua: true, gop: x => x[k] });
    const cho = x => x._cho ? [' ', choN(x)] : null, tre = x => ke && ke.dong.includes(x.id) && x.DuKien && x.DuKien < nay() ? 'chuDo' : '';
    const nd = { v: x => [x.NoiDung.replaceAll('***', ''), cho(x)], chinh: true };
    const tong = (k, loai) => soGon(ds.filter(x => !loai || x.Loai === loai).reduce((s, x) => s + soDoc(x[k]), 0)), hoc = 'Đã học ' + ds.filter(x => x.ThucTe).length + '/' + ds.length + ' dòng';
    const t = (...c) => h('td', { class: 'giua' }, c), hai = k => [tong(k, '顧問'), h('br'), tong(k, '訓練')];
    let cot, chan;
    if (!manRong.matches) {
      const gon = k => ({ ...gop(k), v: x => ngayGon(x[k]) }), bp = x => dong1(x.BoPhan) && x.BoPhan.replaceAll('\n', ' ');
      cot = [o('ThuTu', '項次', co(30, 46), { giua: true }), { t: wms ? '輔導項目' : '輔導內容', chinh: true, v: (x, i) => [x.Nhom && (!i || ds[i - 1].Nhom !== x.Nhom) ? phuDuoi(x.Nhom.replaceAll('\n', ' ')) : null, x.NoiDung.replaceAll('***', ''), phuDuoi(bp(x)), cho(x)] },
        o('DuKien', '預計\n日期', co(50, 112), { ...gon('DuKien'), lop: x => 'oNgayTo ' + tre(x) }), o('ThucTe', '實際\n日期', co(50, 112), { ...gon('ThucTe'), lop: () => 'oNgayTo' }), o('NgayChuan', wms ? '預計\n天數' : '標準\n天數', co(32, 66), wms ? gop('NgayChuan') : { giua: true }), o('TinhPhi', wms ? '實際\n天數' : '計費', co(32, 66), gop('TinhPhi'))];
      chan = h('tr', {}, t(), h('td', {}, '合計 Tổng cộng', wms ? null : h('div', { class: 'phu' }, '顧問 / 訓練')), t(), t(), t(wms ? tong('NgayChuan') : hai('NgayChuan')), t(wms ? tong('TinhPhi') : hai('TinhPhi')));
    } else if (wms) {
      cot = [o('Nhom', '輔導\n階段', 80, { giua: true }), o('ThuTu', '項次', 40, { giua: true }), o('NoiDung', '輔導項目', 190, nd), o('DuKien', '預計輔導\n日期', 90, { ...gop('DuKien'), lop: tre }), o('NgayChuan', '預計\n天數', 48, gop('NgayChuan')), o('ThucTe', '實際輔導\n日期', 90, gop('ThucTe')), o('TinhPhi', '實際輔導\n天數', 66, gop('TinhPhi')), o('CoVan', '輔導\n顧問', 64, gop('CoVan')), o('BoPhan', '參加\n人員', 100, gop('BoPhan')), o('HinhThuc', '線上/\n到廠', 52, gop('HinhThuc')), o('GhiChu', '備註', 130), o('KhachCap', '客戶\n提供', 80)];
      chan = h('tr', {}, t(), t(), t('合計 Tổng cộng'), t(), t(tong('NgayChuan')), t(), t(tong('TinhPhi')), t(), t(), t(), t(), t());
    } else {
      cot = [o('ThuTu', '項次\nSTT', 44, { giua: true }), o('Nhom', '專案程序\nGiai đoạn', 110), o('NoiDung', '輔導內容\nNội dung', 200, nd), o('Loai', '類別\nLoại', 54, { giua: true }), o('NgayChuan', '標準天數\nSố ngày', 66, { giua: true }), o('DuKien', '預計完成日\nDự kiến', 90, { ...gop('DuKien'), lop: tre }), o('ThucTe', '實際日期\nThực tế', 90, gop('ThucTe')), o('TinhPhi', '計費\nTính phí', 62, gop('TinhPhi')), o('MienPhi', '免費\nMiễn phí', 66, gop('MienPhi')), o('BoPhan', '輔導主旨/說明\nBộ phận, ghi chú', 170)];
      chan = h('tr', {}, t(), t(), t('合計 Tổng cộng'), t('顧問', h('br'), '訓練'), t(hai('NgayChuan')), t(), t(), t(hai('TinhPhi')), t(hai('MienPhi')), t());
    }
    const mau = x => x.NoiDung.startsWith('***') ? 'baoCao' : x.ThucTe ? 'vang' : '';
    return [thanh(ke && ke.dong.length ? (ke._daHoc ? h('span', { class: 'the cho' }, 'đã ghi học ' + ngan(ke._daHoc)) : h('button', { class: 'nutCC chinh', onclick: () => moDaHoc(d) }, '✔ Đã học')) : null,
      h('button', { class: 'nutCC', onclick: () => moHop('Go-live dự kiến', [{ k: 'MucTieuOnline', ten: '目標上線日 Ngày dự kiến đưa hệ thống vào sử dụng', v: d.MucTieuOnline }], x => sua(d, 'duAn', d, x)) }, 'Go-live: ' + (d.MucTieuOnline || '—'))),
      ds.length ? bang(cot, ds, { gopTren: g, lop: mau, bam: x => moDongLt(d, x), chan }) : trong('Chưa có lộ trình.'),
      ds.length ? h('p', { class: 'tomTat' }, hoc + (ke && ke.muc.length ? ' · Kế tiếp: ' + ke.muc.map(m => dong1(m.nd)).join('、') : '')) : null];
  }
  function moDongLt(d, x) {
    if (x.Loai === undefined) { bao('Cần cài bản mới của ứng dụng trên máy tính.'); return; }
    const wms = d.loai === 'WMS', so = (k, ten) => ({ k, ten, so: true, v: x[k] }), cu = x.ThucTe;
    const o = [{ k: 'NoiDung', ten: wms ? '輔導項目 Nội dung' : '輔導內容 Nội dung', dai: 3, v: x.NoiDung }, { k: 'DuKien', ten: wms ? '預計輔導日期 Ngày dự kiến' : '預計完成日 Dự kiến', ngay: true, v: x.DuKien }];
    if (!x.gop) o.push({ k: 'ThucTe', ten: wms ? '實際輔導日期 Ngày thực tế' : '實際日期 Thực tế', ngay: true, homNay: true, v: x.ThucTe });
    o.push(so('NgayChuan', wms ? '預計天數 Số ngày dự kiến' : '標準天數 Số ngày'));
    if (!x.gop) { o.push(so('TinhPhi', wms ? '實際輔導天數 Số ngày thực tế' : '計費 Tính phí')); if (!wms) o.push(so('MienPhi', '免費 Miễn phí')); }
    o.push({ k: 'BoPhan', ten: wms ? '參加人員 Người tham gia' : '輔導主旨/說明 Bộ phận, ghi chú', dai: 2, v: x.BoPhan });
    if (wms) o.push({ k: 'CoVan', ten: '輔導顧問 Cố vấn', v: x.CoVan }, { k: 'HinhThuc', ten: '線上/到廠', v: x.HinhThuc, goiY: ['到廠', '線上'] }, { k: 'GhiChu', ten: '備註 Ghi chú', dai: 2, v: x.GhiChu }, { k: 'KhachCap', ten: '客戶提供 Khách cung cấp', v: x.KhachCap });
    else o.push({ k: 'Loai', ten: '類別 Loại', chon: ['訓練', '顧問'], v: x.Loai });
    o.push({ k: 'Nhom', ten: wms ? '輔導階段 Giai đoạn' : '專案程序 Giai đoạn', v: x.Nhom }, { k: 'ThuTu', ten: '項次 STT', v: x.ThuTu });
    moHop('Lộ trình', o, g => {
      for (const k of ['NgayChuan', 'TinhPhi', 'MienPhi']) if (g[k] !== undefined) { const s = g[k].trim().replace(',', '.'); if (s && !/^\d{1,3}(\.\d{1,2})?$/.test(s)) { bao('Số ngày không đúng: ' + g[k]); return 'giu'; } g[k] = +s ? String(+s) : ''; }
      if (g.ThucTe && g.ThucTe > nay()) { bao('Ngày thực tế phải là hôm nay hoặc trước đó.'); return 'giu'; } if (g.DuKien && !choPhepLe(g.DuKien, x.DuKien)) return 'giu';
      if (g.ThucTe === '' && cu && !confirm('Xóa ngày thực tế ' + viet(cu) + '?\nBuổi học lấy từ ngày này cũng không còn ở mục Buổi học.')) return 'giu';
      return sua(d, 'loTrinh', x, g);
    }, x.gop ? () => h('p', { class: 'phu' }, 'Dòng này học chung buổi với dòng trên: ngày thực tế và số ngày tính phí sửa ở dòng đầu của buổi.') : null);
  }

  const LOCVD = { mo: ['Đang mở', v => !v.NgayXong], qua: ['Quá hạn', vdQua], xong: ['Đã xử lý', v => !!v.NgayXong], tat: ['Tất cả việc', () => true] };
  function mucVanDe(d) {
    const ds = d.vanDe.filter(LOCVD[locVd][1]).sort((a, b) => (a.NgayXong ? 1 : 0) - (b.NgayXong ? 1 : 0) || (a.Han || '9999').localeCompare(b.Han || '9999')), han = v => vdQua(v) ? 'chuDo dam' : '';
    const tick = v => oTick(!!v.NgayXong, v.NgayXong ? 'Mở lại' : 'Đánh dấu đã xử lý', () => { if (sua(d, 'vanDe', v, { NgayXong: v.NgayXong ? '' : nay() })) baoLuu(v.NgayXong ? 'Đã mở lại' : 'Đã đánh dấu đã xử lý'); }), mau = v => v.NgayXong ? 'xam' : v.Loai.toLowerCase().startsWith('rủi') ? 'vang' : '';
    return [thanh(chonO('Trạng thái', Object.entries(LOCVD).map(([k, x]) => [k, x[0] + ' (' + d.vanDe.filter(x[1]).length + ')']), locVd, v => { locVd = v; ve(); }), h('button', { class: 'nutCC chinh', onclick: () => moVanDe(d, null) }, '+ Thêm')),
      !ds.length ? trong('Không có việc nào.') : bang(manRong.matches ? [{ t: '', w: 40, giua: true, v: tick }, { t: 'Ngày ghi', w: 88, giua: true, v: v => viet(v.ngay) }, { t: 'Loại', w: 70, giua: true, v: v => v.Loai }, { t: 'Nội dung', w: 190, chinh: true, v: v => [v.NoiDung || '(chưa ghi nội dung)', v._cho ? [' ', choN(v)] : null] }, { t: 'Người phụ trách', w: 110, v: v => v.PhuTrach }, { t: 'Hạn xử lý', w: 88, giua: true, lop: han, v: v => viet(v.Han) }, { t: 'Ngày xong', w: 88, giua: true, v: v => viet(v.NgayXong) }, { t: 'Hướng xử lý / kết quả', w: 200, v: v => v.GhiChu }]
        : [{ t: '', w: 40, giua: true, v: tick }, { t: 'Nội dung', chinh: true, v: v => [phuDuoi([v.Loai, ngan(v.ngay), v.PhuTrach].filter(Boolean).join(' · ')), v.NoiDung || '(chưa ghi nội dung)', phuDuoi(v.GhiChu), choN(v)] }, { t: 'Hạn\nxử lý', w: co(58, 120), giua: true, lop: han, v: v => [ngayGon(v.Han), v.NgayXong ? h('div', { class: 'chuLuc' }, '✓ ' + ngayGon(v.NgayXong)) : null] }], ds, { lop: mau, bam: v => moVanDe(d, v) })];
  }

  const CACTHU = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  const TIN = [['Khách hàng & dự án', '', [['TenDayDu', 'Tên đầy đủ (trên 備忘錄)'], ['DiaDiem', 'Địa điểm'], ['Thu', 'Thứ đi trong tuần', { chon: CACTHU.map(t => ({ v: t, t: t || '(không cố định)' })) }], ['GiaiDoan', 'Giai đoạn hiện tại'], ['GhiChu', 'Ghi chú'], ['CanChuY', 'Cần chú ý (tự ghi)', { dai: 3 }]]],
    ['Phần đầu trang 專案執行追蹤表', '', [['NganhNghe', '行業 · Ngành'], ['HeThong', '購買系統 · Hệ thống đã mua'], ['MucTieuOnline', '目標上線日 · Ngày Go Live'], ['MucTieu', '上線目標 · Mục tiêu Go Live'], ['SoCongTy', '上線家數 · Số công ty'], ['KhauTuVan', '顧問輔導 · Số ngày tư vấn', { so: true }], ['KhauDaoTao', '教育訓練 · Số ngày đào tạo', { so: true }]]]];
  function mucTin(d) {
    const moNv = n => {
      moHop(n ? 'Nhân viên' : 'Thêm người', [{ k: 'Ten', ten: 'Tên nhân viên', v: n?.Ten }, { k: 'BoPhan', ten: '部門 · Bộ phận tiếng Trung (vd 采購部門)', v: n?.BoPhan, goiY: [...new Set(d.nhanVien.map(x => x.BoPhan).filter(Boolean))] }, { k: 'BoPhanViet', ten: 'Bộ phận tiếng Việt', v: n?.BoPhanViet }],
        g => { const t = g.Ten.trim(); if (!t) { bao('Nhập tên trước.'); return 'giu'; } if (t !== n?.Ten && d.nhanVien.some(x => x.Ten === t)) { bao('Đã có nhân viên tên ' + t); return 'giu'; } return n ? sua(d, 'nhanVien', n, g) : themMuc(d, 'nhanVien', g); },
        n ? (lay, dong) => h('button', { type: 'button', class: 'nut phu2 chuDo', onclick: () => { if (confirm('Xóa ' + n.Ten + ' khỏi danh sách nhân viên?')) { dong(true); if (xoa(d, 'nhanVien', n, true)) baoLuu('Đã xóa ' + n.Ten); } } }, 'Xóa người') : null);
    };
    const suaNhom = (ten, o) => { if (d.TenDayDu === undefined) { bao('Cần cài bản mới của ứng dụng trên máy tính.'); return; } moHop(ten, o.map(([k, t, them]) => ({ k, ten: t, v: d[k], ...them })), g => { for (const k of ['KhauTuVan', 'KhauDaoTao']) if (g[k] !== undefined) { const s = g[k].trim().replace(',', '.'); if (s && !/^\d{1,3}(\.\d{1,2})?$/.test(s)) { bao('Số ngày không đúng: ' + g[k]); return 'giu'; } g[k] = +s ? String(+s) : ''; } return sua(d, 'duAn', d, g); }); };
    const codinh = [['Mã khách', d.ma], ['Tên ngắn', d.ten], ['Loại dự án', d.loai]];
    return [TIN.map(([ten, phu, o], i) => h('section', {}, dai('xanh', ten, phu), h('button', { class: 'khungO', onclick: () => suaNhom(ten, o) }, (i ? [] : codinh).map(([t, v]) => [t, v, true]).concat(o.map(([k, t]) => [t, d[k]])).map(([t, v, kh]) => h('span', { class: 'cap' }, h('span', {}, t), h('span', { class: kh ? 'khoaO' : 'oNhap' }, v || ' ')))))),
      d._cho ? h('p', {}, choN(d)) : null,
      h('section', {}, dai('xanh', 'Nhân viên của khách tham gia dự án', ''), thanh(h('button', { class: 'nutCC chinh', onclick: () => moNv(null) }, '+ Thêm người')),
        d.nhanVien.length ? bang([{ t: 'Tên nhân viên', w: 120, chinh: true, v: n => [n.Ten, n._cho ? [' ', choN(n)] : null] }, { t: '部門 · Bộ phận\ntiếng Trung', w: 130, v: n => n.BoPhan }, { t: 'Bộ phận\ntiếng Việt', w: 130, v: n => n.BoPhanViet }], d.nhanVien, { bam: moNv }) : trong('Chưa có nhân viên nào.'))];
  }
  function mucTaiLieu(d) {
    return [dai('xanh', 'Hồ sơ từng buổi', ''), d.hoSo ? bang([{ t: 'Hồ sơ', w: 76, v: x => h('b', {}, x.ten) }, { t: 'Kỳ tính', w: 84, v: x => x.ky }, { t: 'Đã có', w: 52, giua: true, v: x => h('b', { class: mauHoSo(x, d.hoSo.indexOf(x)) }, x.so) }, { t: 'Các buổi còn thiếu', w: 150, v: x => x.thieu.map(ngan).join(', ') || 'đủ' }], d.hoSo) : trong('Chưa có hồ sơ để theo dõi.')];
  }

  // ---------------------------------------------------------------- hộp nhập
  // o: [{k, ten, v, dai (số dòng) | ngay | so | chon:[...] | goiY:[...]}]; luu(giá trị) trả về 'giu' = chưa hợp lệ, false = không có gì đổi
  function moHop(tieuDe, o, luu, them) {
    const nhap = {}, f = h('form', { method: 'dialog' }), dl = $('hop');
    f.append(h('div', { class: 'hang dauHop' }, h('button', { type: 'button', class: 'phang', onclick: () => dong() }, 'Hủy'), h('strong', {}, tieuDe), h('button', { class: 'phang dam' }, 'Lưu')));
    const than = h('div', { class: 'thanHop' }); f.append(than);
    const tu = cong(nay(), 7), tu2 = cong(nay(), 14);
    o.forEach((x, i) => {
      const id = 'o' + i; let e;
      if (x.dai) e = h('textarea', { id, rows: x.dai, value: x.v || '' });
      else if (x.chon) e = h('select', { id }, x.chon.map(c => h('option', { value: c.v ?? c }, c.t ?? c)));
      else e = h('input', { id, type: x.ngay ? 'date' : 'text', inputmode: x.so ? 'decimal' : null, value: x.v || '', autocomplete: 'off', autocapitalize: 'sentences' });
      if (x.chon) e.value = x.v ?? '';
      nhap[x.k] = e; than.append(h('label', { for: id }, x.ten), e);
      if (x.ngay) than.append(h('div', { class: 'loc' }, [x.can ? null : ['Xóa', ''], ['Hôm nay', nay()], x.homNay ? null : ['+7 ngày', tu], x.homNay ? null : ['+14 ngày', tu2]].filter(Boolean).map(([t, v]) => h('button', { type: 'button', onclick: () => { e.value = v; } }, t))));
      if (x.goiY && x.goiY.length) than.append(h('div', { class: 'loc' }, x.goiY.slice(0, 20).map(g => h('button', { type: 'button', onclick: () => { e.value = g; } }, g))));
    });
    const lay = () => Object.fromEntries(Object.entries(nhap).map(([k, e]) => [k, e.value]));
    if (them) than.append(h('div', { class: 'nutHop' }, them(lay, dong)));
    const dau = JSON.stringify(lay()), doi = () => JSON.stringify(lay()) !== dau;
    function dong(boQua) { if (boQua !== true && doi() && !confirm('Bỏ những gì vừa nhập?')) return; dl.close(); }
    f.addEventListener('submit', ev => { ev.preventDefault(); const kq = luu(lay()); if (kq === 'giu') return; dl.close(); if (kq) baoLuu('Đã lưu'); });
    dl.oncancel = ev => { ev.preventDefault(); dong(); };
    dl.replaceChildren(f); dl.showModal();
  }
  const nguoi = d => [...new Set([...d.nhanVien.map(n => n.BoPhan ? n.BoPhan + '（' + n.Ten + '）' : n.Ten), ...d.bai.map(b => b.PhuTrach)].filter(Boolean))];

  function moBai(d, b) {
    const buoi = { k: 'BuoiId', ten: 'Buổi giao', chon: [...d.buoi.map(x => ({ v: String(x.id), t: viet(x.ngay) + '  ' + dong1(x.ChuDe).slice(0, 30) })), { v: '', t: '(không gắn buổi)' }], v: b ? b.BuoiId : d.buoi[0] ? String(d.buoi[0].id) : '' };
    const o = [{ k: 'TenTrung', ten: '項目 Tên tiếng Trung', v: b?.TenTrung }, { k: 'TenViet', ten: 'Hạng mục Tên tiếng Việt', v: b?.TenViet }, { k: 'PhuTrach', ten: '責任單位 Người phụ trách', v: b?.PhuTrach, goiY: nguoi(d) }, { k: 'Han', ten: '預計完成日 Dự kiến', ngay: true, v: b ? b.Han : cong(nay(), 7) }];
    if (!b) { o.unshift(buoi); moHop('Thêm bài tập', o, g => { if (!g.TenTrung.trim() && !g.TenViet.trim()) { bao('Nhập tên bài trước.'); return 'giu'; } return themMuc(d, 'bai', g); }); return; }
    o.push({ k: 'HoanThanh', ten: '實際完成 Thực tế (ngày, hoặc 未完成)', v: b.HoanThanh, goiY: [viet(nay()), '未完成'] }, { k: 'GhiChu', ten: '備注 Ghi chú', dai: 3, v: b.GhiChu }); if (ban.cap >= 2) o.push(buoi);
    moHop('Bài tập', o, g => sua(d, 'bai', b, g), (lay, dong) => [b.xong ? null : h('button', { type: 'button', class: 'nut phu2', onclick: () => { const g = lay(); sua(d, 'bai', b, g); dong(true); const d2 = daTheo(d.id); moGiaoLai(d2, d2.bai.find(x => x.id === b.id)); } }, 'Giao lại 需要重調…'),
      h('button', { type: 'button', class: 'nut phu2 chuDo', onclick: () => { if (!confirm('Xóa hạng mục này?\n' + tenBai(b) + '\n\n(Việc đã xong thì nên đánh dấu hoàn thành thay vì xóa, để còn thống kê.)')) return; dong(true); if (xoa(d, 'bai', b, true)) baoLuu('Đã xóa hạng mục'); } }, 'Xóa dòng')]);
  }
  function moGiaoLai(d, b) {
    moHop('Giao lại', [{ k: 'han', ten: 'Hạn mới', ngay: true, can: true, v: cong(nay(), 6) }, { k: 'ai', ten: 'Ai chưa xong', v: nguoiGiaoLai(b), goiY: nguoi(d) }, { k: 'chua', ten: 'Cột 實際完成', chon: [{ v: '1', t: 'Ghi 未完成' }, { v: '0', t: 'Giữ nguyên' }], v: '1' }],
      g => { if (!g.han) { bao('Chọn hạn mới trước.'); return 'giu'; } const t = { GhiChu: ghiGiaoLai(b.GhiChu, g.ai, g.han) }; if (g.chua === '1') t.HoanThanh = '未完成'; return sua(d, 'bai', b, t); });
  }
  function moVanDe(d, v) {
    const loai = ['Vấn đề', 'Rủi ro', '客製', 'Quyết định']; if (v && !loai.includes(v.Loai)) loai.push(v.Loai);
    const o = [{ k: 'Loai', ten: 'Loại', chon: loai, v: v ? v.Loai : 'Vấn đề' }, { k: 'NoiDung', ten: 'Nội dung', dai: 4, v: v?.NoiDung }, { k: 'PhuTrach', ten: 'Người phụ trách', v: v?.PhuTrach, goiY: nguoi(d) }, { k: 'Han', ten: 'Hạn xử lý', ngay: true, v: v?.Han }, { k: 'GhiChu', ten: 'Hướng xử lý / kết quả', dai: 4, v: v?.GhiChu }];
    if (v) o.push({ k: 'NgayXong', ten: 'Ngày xong', ngay: true, homNay: true, v: v.NgayXong });
    moHop(v ? 'Vấn đề & rủi ro' : 'Thêm vấn đề', o, g => { if (!g.NoiDung.trim()) { bao('Nhập nội dung trước.'); return 'giu'; } return v ? sua(d, 'vanDe', v, g) : themMuc(d, 'vanDe', g); },
      v ? (lay, dong) => h('button', { type: 'button', class: 'nut phu2 chuDo', onclick: () => { if (!confirm('Xóa dòng này?\n' + v.NoiDung)) return; dong(true); if (xoa(d, 'vanDe', v, true)) baoLuu('Đã xóa'); } }, 'Xóa dòng') : null);
  }
  function moDaHoc(d) {
    const k = d.keTiep;
    moHop('Đã học', [{ k: 'ngay', ten: 'Ngày học thực tế: ' + k.muc.map(m => dong1(m.nd)).join('、'), ngay: true, can: true, homNay: true, v: k.ngay && k.ngay <= nay() ? k.ngay : nay() }],
      g => { if (!g.ngay || g.ngay > nay()) { bao('Ngày học phải là hôm nay hoặc trước đó.'); return 'giu'; } return themNhieu(k.dong.map(id => ({ loai: 'daHoc', duAn: d.id, muc: id, ngay: g.ngay })), tenDa(d) + ': đã học ' + viet(g.ngay)); });
  }

  // ---- mở từ nhãn góc phải khi có việc cần xử lý: máy tính từ chối thay đổi, chưa gửi được, cần đăng nhập
  function trangThayDoi() {
    return [
      loiTai ? h('p', { class: 'chuDo' }, loiTai) : null, conHan() ? null : h('button', { class: 'nut', onclick: () => dangNhap() }, 'Đăng nhập Google'),
      loi.length ? h('section', {}, h('h3', {}, 'Máy tính không áp được'), loi.map((o, i) => h('div', { class: 'dong mot hong' }, moTa(o), h('p', { class: 'chuDo' }, o.kq === 'xungdot' ? 'Vì ' + o.lyDo : o.lyDo),
        h('div', { class: 'cac' }, h('button', { class: 'nut phu2 nho', onclick: () => { if (o.loai !== 'hoanTac' && !confirm('Bỏ thay đổi này? Nội dung bạn đã nhập sẽ mất.')) return; loi.splice(i, 1); kho.ghi('loi', loi); ve(); } }, 'Bỏ'),
          o.kq === 'xungdot' && o.loai === 'sua' ? h('button', { class: 'nut nho', onclick: () => guiLai(i) }, 'Ghi đè bằng bản này') : null)))) : null,
      cho.length ? h('section', {}, h('h3', {}, 'Chờ máy tính nhận'), cho.map(o => h('div', { class: 'dong mot' }, moTa(o), h('div', { class: 'phu' }, o.tep ? 'đã gửi ' + gioLuc(o.gui) : 'chưa gửi được')))) : null,
      !loi.length && !cho.length && !loiTai && conHan() ? trong('Mọi thay đổi đã được máy tính nhận.') : null];
  }
  function moTa(o) {
    if (o.loai === 'hoanTac') return h('strong', {}, 'Hoàn tác: ' + (o._chu || ''));
    return [h('strong', {}, o._chu || 'Thay đổi'), o.loai === 'sua' || o.loai === 'them' ? Object.entries(o.truong).filter(([, v]) => o.loai !== 'them' || v.moi).map(([k, v]) => h('div', { class: 'nd chep' }, h('span', { class: 'phu' }, (TENO[k] || k) + ': '), k === 'BuoiId' || k === 'DuAnId' ? (v.moi ? (k === 'DuAnId' ? (D && daTheo(+v.moi) ? tenDa(daTheo(+v.moi)) : v.moi) : viet(daTheo(o.duAn)?.buoi.find(b => String(b.id) === v.moi)?.ngay) || v.moi) : '(không)') : v.moi || '(xóa trống)')) : null];
  }
  function guiLai(i) {
    const o = loi[i], d = D?.duAn.find(x => x.id === o.duAn), x = D && timMuc(d, o.bang, o.muc);
    if (!x) { bao('Mục này không còn trên máy tính.'); return; }
    const moi = {}; for (const [k, v] of Object.entries(o.truong)) moi[k] = v.moi;
    if (!confirm('Ghi đè giá trị hiện tại trên máy tính bằng nội dung này?')) return;
    loi.splice(i, 1); kho.ghi('loi', loi); if (!sua(d, o.bang, x, moi)) ve();
  }
  function dangXuat() {
    if (!confirm((cho.length ? cho.length + ' thay đổi máy tính chưa nhận' + (cho.some(o => !o.tep) ? ' (có cái chưa gửi đi, sẽ mất)' : '') + '.\n' : '') + 'Đăng xuất và xóa dữ liệu trên iPhone này?')) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('tdda.')) localStorage.removeItem(k);
    ban = null; hang = null; cho = []; loi = []; lichSu = []; lamLaiDs = []; fb = null; maFb = null; email = ''; loiTai = ''; D = null; trang = { ...TRANG0 }; ve();
  }

  // ---------------------------------------------------------------- chuyển trang + vẽ
  function di(moi, giuCuon) {
    if (moi.tab === 'lich' && trang.tab !== 'lich') lich = homNayLich();
    const vao = moi.tab && moi.tab !== trang.tab; if (moi.duAn && moi.duAn !== trang.duAn) { chonBuoi = 0; if (!moi.tab || moi.tab === trang.tab) locBai = { ...locBai, buoi: '', nguoi: '' }; }
    if (vao) history.pushState({ trang: { ...trang, ...moi } }, '');
    trang = { ...trang, ...moi }; if (!vao) history.replaceState({ trang }, '');
    ve(); if (!giuCuon) scrollTo(0, 0);
  }
  window.addEventListener('popstate', e => { if (e.state && e.state.trang) { trang = e.state.trang; ve(); scrollTo(0, 0); } });
  const TAB = { tongQuan: 'Tổng quan', lich: 'Lịch', duAn: 'Dự án', bai: 'Bài tập', thayDoi: 'Cần xem lại' };
  function ve() {
    if (!MUC[trang.muc]) trang.muc = TRANG0.muc; let d = null; if (['duAn', 'bai'].includes(trang.tab) && D) { d = daTheo(trang.duAn) || D.duAn[0] || null; trang.duAn = d ? d.id : 0; }
    $('ten').textContent = d && trang.tab === 'duAn' ? tenDa(d) : TAB[trang.tab]; $('lui').hidden = trang.tab !== 'thayDoi'; document.title = d ? tenDa(d) : 'Theo dõi dự án';
    let nd;
    if (trang.tab === 'thayDoi') nd = trangThayDoi();
    else if (!D) nd = h('div', { class: 'chao' }, h('img', { src: 'icon-180.png', alt: '', width: 84, height: 84 }), h('h2', {}, 'Theo dõi dự án ERP · WMS'), h('p', {}, 'Đăng nhập tài khoản Google đã nối với ứng dụng trên máy tính để xem dữ liệu của bạn.'), loiTai ? h('p', { class: 'chuDo' }, loiTai) : null, h('button', { class: 'nut', disabled: dangTai, onclick: () => conHan() ? gui() : dangNhap() }, dangTai ? 'Đang tải…' : conHan() ? 'Thử lại' : 'Đăng nhập Google'));
    else nd = ['duAn', 'bai'].includes(trang.tab) ? (d ? (trang.tab === 'bai' ? trangBai : trangDuAn)(d) : trong('Chưa có dự án nào.')) : { tongQuan: trangTongQuan, lich: trangLich }[trang.tab]();
    $('than').replaceChildren(...[nd].flat(5).filter(x => x instanceof Node));
    document.querySelector('.luoiLich')?.addEventListener('wheel', () => { lich.giu = false; }, { passive: true }); cuonToi();
    for (const b of document.querySelectorAll('nav button')) { if (b.dataset.tab === trang.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    const ht = $('hoanTac'), m = lichSu[lichSu.length - 1]; ht.hidden = !D; ht.disabled = !m; ht.setAttribute('aria-label', m ? 'Hoàn tác: ' + m.chu : 'Hoàn tác');
    veTrangThai();
  }

  for (const b of document.querySelectorAll('nav button')) b.addEventListener('click', () => di({ tab: b.dataset.tab }));
  $('lui').addEventListener('click', () => { if (history.state) history.back(); else di({ tab: 'tongQuan' }); });
  $('hoanTac').addEventListener('click', hoanTac);
  $('trangThai').addEventListener('click', () => { if (!conHan() && navigator.onLine) dangNhap(); else if (trang.tab !== 'thayDoi') di({ tab: 'thayDoi' }); });
  window.addEventListener('resize', () => cuonToi());
  window.addEventListener('online', gui); window.addEventListener('offline', veTrangThai);
  // quay lại trang thì cập nhật ngay
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (!$('hop').open) { chong(); ve(); } gui(); } });
  // tự đồng bộ: đang chờ máy tính nhận thì hỏi lại mỗi 2 giây (tối đa 2 phút, sau đó như thường); bình thường mỗi 4 giây; lỗi mạng thì 20 giây
  setInterval(() => {
    if (document.hidden) return;
    if (!conHan()) return;
    const voi = cho.some(o => o.tep && Date.now() - Date.parse(o.gui) < 120e3) && !loiTai;
    if (Date.now() - lanGui >= (loiTai ? 20e3 : voi ? 2e3 : 4e3)) { ngam = true; gui().finally(() => { ngam = false; }); }
    if (cho.length) veTrangThai();
  }, 1000);

  nhanMa(); try { const c = JSON.parse(sessionStorage.getItem('tdda.cho') || 'null'); sessionStorage.removeItem('tdda.cho'); if (c) { trang = { ...TRANG0, ...c.trang }; requestAnimationFrame(() => scrollTo(0, c.y)); } } catch { }
  history.scrollRestoration = 'manual'; history.replaceState({ trang }, ''); chong(); ve(); gui();
  $('hop').addEventListener('close', () => { if (choVe) { choVe = false; chong(); ve(); } });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  if (THU) window.__thu = { docNgay, ngayTrongChu, ghiGiaoLai, nguoiGiaoLai, tinhBai, get ban() { return ban; }, get D() { return D; }, get cho() { return cho; }, get loi() { return loi; }, get lichSu() { return lichSu; }, get trang() { return trang; }, sua, them, themMuc, xoa, hoanTac, lamLai, gui, di, datBuoi };
})();