import React from 'react';

export default function PWAInstallModal({
    isOpen,
    onClose,
    isInstalled,
    isIOS,
    isInstallable,
    onInstall
}) {
    if (!isOpen) return null;

    return (
        <div className="overlay open" onClick={onClose} style={{ zIndex: 9999 }}>
            <div
                className="modal pwa-modal-box"
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: '460px', width: '92%', borderRadius: '16px', padding: '24px', border: '1px solid var(--border2)' }}
            >
                <button
                    onClick={onClose}
                    className="mclose"
                    style={{ position: 'absolute', top: '16px', right: '16px' }}
                    title="Tutup"
                    aria-label="Tutup"
                >
                    &#x2715;
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <img
                        src="/logo.png"
                        alt="TacticBoard"
                        style={{ width: '44px', height: '44px', borderRadius: '10px', objectFit: 'contain' }}
                    />
                    <div>
                        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--txt)' }}>
                            Pasang TacticBoard
                        </h3>
                        <span style={{ fontSize: '0.8rem', color: 'var(--txt3)', fontWeight: 500 }}>
                            Aplikasi Offline (Progressive Web App)
                        </span>
                    </div>
                </div>

                {isInstalled ? (
                    <div style={{ textAlign: 'center', padding: '16px 0' }}>
                        <div style={{ fontSize: '2.2rem', marginBottom: '8px', color: '#4ade80' }}>
                            <i className="ti ti-circle-check"></i>
                        </div>
                        <h4 style={{ margin: '0 0 8px 0', color: '#4ade80', fontSize: '1.05rem' }}>
                            Aplikasi Sudah Terpasang!
                        </h4>
                        <p style={{ margin: 0, color: 'var(--txt2)', fontSize: '0.88rem', lineHeight: 1.5 }}>
                            TacticBoard sudah terpasang di perangkat Anda. Anda dapat membukanya kapan saja dari Desktop atau Layar Utama secara offline.
                        </p>
                    </div>
                ) : (
                    <div>
                        <p style={{ margin: '0 0 16px 0', color: 'var(--txt2)', fontSize: '0.88rem', lineHeight: 1.5 }}>
                            Pasang TacticBoard ke perangkat Anda untuk akses instan layar penuh dan merancang taktik secara <strong>100% offline</strong>.
                        </p>

                        {isInstallable && (
                            <button
                                onClick={async () => {
                                    await onInstall();
                                }}
                                style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '8px',
                                    background: '#f4f4f5',
                                    color: '#09090b',
                                    border: 'none',
                                    padding: '12px 20px',
                                    borderRadius: '10px',
                                    fontWeight: 600,
                                    fontSize: '0.92rem',
                                    cursor: 'pointer',
                                    marginBottom: '16px',
                                }}
                            >
                                <i className="ti ti-download" style={{ fontSize: '1.1rem' }}></i>
                                Pasang Sekarang ke Perangkat
                            </button>
                        )}

                        <div style={{
                            background: 'var(--bg2)',
                            border: '1px solid var(--border)',
                            borderRadius: '12px',
                            padding: '14px 16px',
                            fontSize: '0.84rem'
                        }}>
                            <div style={{ fontWeight: 600, color: 'var(--txt)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <i className={`ti ${isIOS ? 'ti-device-mobile' : 'ti-device-laptop'}`}></i>
                                <span>{isIOS ? 'Panduan Pasang di iPhone / iPad (Safari):' : 'Panduan Pasang di Browser / Desktop:'}</span>
                            </div>

                            {isIOS ? (
                                <ol style={{ margin: 0, paddingLeft: '20px', color: 'var(--txt3)', lineHeight: 1.6 }}>
                                    <li>Tekan tombol <strong>Share / Bagikan</strong> (<i className="ti ti-share"></i>) di bilah bawah Safari.</li>
                                    <li>Gulir ke bawah, lalu pilih <strong>&quot;Tambah ke Layar Utama&quot; (Add to Home Screen)</strong>.</li>
                                    <li>Tekan <strong>Tambah</strong> di pojok kanan atas untuk menyimpan pintasan aplikasi.</li>
                                </ol>
                            ) : (
                                <ol style={{ margin: 0, paddingLeft: '20px', color: 'var(--txt3)', lineHeight: 1.6 }}>
                                    <li>Klik tombol <strong>Pasang Sekarang</strong> di atas, atau:</li>
                                    <li>Lihat ikon <strong>Install / Pasang</strong> (<i className="ti ti-download"></i>) di sudut kanan bilah alamat URL browser (Chrome/Edge).</li>
                                    <li>Atau klik menu browser (titik tiga) &rarr; pilih <strong>&quot;Pasang TacticBoard...&quot;</strong>.</li>
                                </ol>
                            )}
                        </div>
                    </div>
                )}

                <div style={{ marginTop: '18px', textAlign: 'center' }}>
                    <button
                        onClick={onClose}
                        style={{
                            background: 'var(--bg3)',
                            border: '1px solid var(--border)',
                            color: 'var(--txt2)',
                            padding: '8px 20px',
                            borderRadius: '8px',
                            fontSize: '0.84rem',
                            cursor: 'pointer'
                        }}
                    >
                        Tutup
                    </button>
                </div>
            </div>
        </div>
    );
}
