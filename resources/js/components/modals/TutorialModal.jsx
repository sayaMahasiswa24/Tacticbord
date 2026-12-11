import React from 'react';
const TutorialModal = ({ isTutorialOpen, setIsTutorialOpen }) => {
  if (!isTutorialOpen) return null;
  const items = [
    { icon: 'ti-hand-finger', title: 'Drag & Drop Pemain', desc: 'Tahan dan geser pemain untuk mengatur posisi atau menyusun bentuk formasi custom. Seret ke tempat sampah untuk melepas peran.' },
    { icon: 'ti-settings', title: 'Atur Peran & Duty', desc: 'Ketuk pemain untuk memilih peran, tugas (Defend/Support/Attack), dan instruksi individu seperti Masuk Tengah atau Melebar.' },
    { icon: 'ti-pencil', title: 'Coretan Taktis', desc: 'Gunakan alat spidol di bagian bawah untuk menggambar pola serangan, sudut operan, atau area pressing.' },
    { icon: 'ti-player-play', title: 'Simulasi Fase', desc: 'Buka panel sebelah kiri untuk mensimulasikan In Possession, Transisi, dan Out of Possession lengkap dengan pengatur lebar & garis tim.' },
    { icon: 'ti-layers-intersect', title: 'Skenario & Simpan Formasi', desc: 'Rekam beberapa layer posisi di panel kanan atau simpan formasi hasil geseran Anda dari bilah atas.' },
  ];

  return (
    <div className="overlay open" onClick={(e) => { if (e.target === e.currentTarget) setIsTutorialOpen(false); }}>
      <div className="modal wide">
        <div className="mh">
          <div className="modal-icon-tile"><i className="ti ti-compass"></i></div>
          <div><div className="mtitle">Panduan TacticBoard</div><div className="msub">Ringkasan cepat kontrol papan taktik</div></div>
          <button className="mclose" onClick={() => setIsTutorialOpen(false)} aria-label="Tutup">&#x2715;</button>
        </div>
        <div className="mb">
          <div className="rg">
            <div className="rl">Fitur utama</div>
            {items.map(it => (
              <div key={it.title} className="ro" style={{ cursor: 'default' }}>
                <div className="ro-n"><i className={`ti ${it.icon}`}></i><span>{it.title}</span></div>
                <div className="ro-d">{it.desc}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="mf"><button className="ok" onClick={() => setIsTutorialOpen(false)}>Mulai Menggunakan TacticBoard</button></div>
      </div>
    </div>
  );
};
export default TutorialModal;
