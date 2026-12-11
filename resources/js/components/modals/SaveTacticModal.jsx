import React from 'react';
const SaveTacticModal = ({ isSaveOpen, setIsSaveOpen, saveName, setSaveName, saveNote, setSaveNote, saveTacticToStorage }) => {
  if (!isSaveOpen) return null;
  return (
    <div className="overlay open" onClick={(e) => { if (e.target === e.currentTarget) setIsSaveOpen(false); }}>
      <div className="modal">
        <div className="mh">
          <div className="modal-icon-tile"><i className="ti ti-device-floppy"></i></div>
          <div><div className="mtitle">Simpan Taktik</div><div className="msub">Tersimpan di perangkat &amp; database</div></div>
          <button className="mclose" onClick={() => setIsSaveOpen(false)} aria-label="Tutup">&#x2715;</button>
        </div>
        <div className="mb">
          <div className="save-input-row"><label htmlFor="save-tactic-name">Nama taktik</label><input id="save-tactic-name" name="title" type="text" value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="cth: High Press 4-3-3" maxLength={60} /></div>
          <div className="save-input-row"><label htmlFor="save-tactic-note">Catatan (opsional)</label><input id="save-tactic-note" name="note" type="text" value={saveNote} onChange={(e) => setSaveNote(e.target.value)} placeholder="cth: Untuk lawan bertahan rendah" /></div>
        </div>
        <div className="mf"><button onClick={() => setIsSaveOpen(false)}>Batal</button><button className="ok" onClick={saveTacticToStorage}><i className="ti ti-device-floppy"></i> Simpan</button></div>
      </div>
    </div>
  );
};
export default SaveTacticModal;
