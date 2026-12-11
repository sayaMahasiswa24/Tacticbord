import React from 'react';
const AIChatModal = ({ isAIChatOpen, setIsAIChatOpen, chatHistory, chatInput, setChatInput, chatBusy, sendChatMessage }) => {
  if (!isAIChatOpen) return null;
  return (
    <div className="overlay open" onClick={(e) => { if (e.target === e.currentTarget) setIsAIChatOpen(false); }}>
      <div className="modal chat-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mh">
          <div className="modal-icon-tile"><i className="ti ti-message-chatbot"></i></div>
          <div><div className="mtitle">Asisten Taktik AI</div><div className="msub">Bertanya soal saran &amp; solusi taktis</div></div>
          <button className="mclose" onClick={() => setIsAIChatOpen(false)} aria-label="Tutup">&#x2715;</button>
        </div>
        <div className="chat-log">
          {chatHistory.length === 0 && <div className="chat-empty">Tanyakan apa saja soal taktik sepak bola. Asisten ini dikonfigurasi khusus untuk membahas taktik dan formasi.</div>}
          {chatHistory.map((m, i) => (
            <div key={i} className={`chat-msg ${m.role === 'user' ? 'user' : 'ai'}`}>
              {m.role === 'user' ? m.content : <span style={{ whiteSpace: 'pre-wrap' }}>{m.content}</span>}
            </div>
          ))}
          {chatBusy && <div className="chat-loading"><div className="chat-spinner"></div><span>Menganalisis...</span></div>}
        </div>
        <div className="chat-input-row">
          <textarea id="ai-chat-input" name="ai_chat_input" aria-label="Tulis pertanyaan taktikmu" rows={1} value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Tulis pertanyaan taktikmu..." onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); } }} />
          <button className="chat-send-btn" disabled={chatBusy} onClick={() => sendChatMessage()} aria-label="Kirim"><i className="ti ti-send"></i></button>
        </div>
      </div>
    </div>
  );
};
export default AIChatModal;
