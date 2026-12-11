import React, { useState } from 'react';
import { Link } from '@inertiajs/react';
import { STYLE_PRESETS } from '../../data/tacticData';

const EMPTY_OBJECT = {};

const Header = ({
    curFId, changeFormation, activeStyleId, setIsStyleModalOpen, clearStyle,
    isSettingsOpen, setIsSettingsOpen, setIsAIChatOpen, aiAssistantEnabled = false,
    onInstallClick, isInstalled = false, isOnline = true, stylePresets = STYLE_PRESETS,
    customFormations = EMPTY_OBJECT, detectedShape = '', onSaveCustomFormation, onDeleteCustomFormation,
}) => {
    const activePreset = activeStyleId ? stylePresets[activeStyleId] : null;
    const customList = Object.values(customFormations || {});
    const isCurrentCustom = Boolean(customFormations?.[curFId]);
    const [isNamingCustom, setIsNamingCustom] = useState(false);
    const [customName, setCustomName] = useState('');

    const handleCustomSubmit = (e) => {
        e.preventDefault();
        if (!customName.trim() || !onSaveCustomFormation) return;
        onSaveCustomFormation(customName.trim());
        setIsNamingCustom(false);
        setCustomName('');
    };

    return (
        <header className="header">
            <Link href="/" className="logo" title="Kembali ke Beranda" style={{ textDecoration: 'none', color: 'inherit' }}>
                <img src="/logo.png" alt="TacticBoard" className="logo-img" />
                <div className="logo-text">TacticBoard</div>
            </Link>
            <div className="header-mid">
                <select
                    id="formation-select"
                    name="formation"
                    aria-label="Pilih formasi"
                    value={curFId}
                    onChange={(e) => changeFormation(e.target.value)}
                    className="fsel"
                >
                    <optgroup label="Formasi Standar">
                        <option value="433">4-3-3</option><option value="442">4-4-2</option>
                        <option value="4231">4-2-3-1</option><option value="4132">4-1-3-2 Diamond</option>
                        <option value="352">3-5-2</option><option value="343">3-4-3</option>
                        <option value="541">5-4-1</option>
                    </optgroup>
                    <optgroup label="Hybrid Modern">
                        <option value="3241">3-2-4-1 Box</option>
                        <option value="4222">4-2-2-2 Press</option>
                        <option value="3421">3-4-2-1 Alonso</option>
                        <option value="4141">4-1-4-1 Compact</option>
                        <option value="235">2-3-5 Positional</option>
                    </optgroup>
                    {customList.length > 0 && (
                        <optgroup label="Formasi Custom">
                            {customList.map(cf => (
                                <option key={cf.id} value={cf.id}>{cf.name}</option>
                            ))}
                        </optgroup>
                    )}
                </select>
                {onSaveCustomFormation && (
                    <div className="custom-shape-wrap">
                        <button
                            type="button"
                            className="hbtn custom-shape-btn"
                            onClick={() => {
                                setCustomName(detectedShape ? `Custom ${detectedShape}` : 'Custom Shape');
                                setIsNamingCustom(prev => !prev);
                            }}
                            title="Simpan bentuk posisi saat ini sebagai formasi custom"
                            aria-label="Simpan formasi custom"
                        >
                            <i className="ti ti-plus"></i>
                            <span className="btn-txt">{detectedShape || 'Custom'}</span>
                        </button>
                        {isCurrentCustom && onDeleteCustomFormation && (
                            <button
                                type="button"
                                className="hbtn style-clear-btn"
                                onClick={() => onDeleteCustomFormation(curFId)}
                                title="Hapus formasi custom ini"
                                aria-label="Hapus formasi custom"
                            >
                                <i className="ti ti-trash"></i>
                            </button>
                        )}
                        {isNamingCustom && (
                            <form className="custom-shape-popover" onSubmit={handleCustomSubmit}>
                                <input
                                    id="custom-formation-name"
                                    type="text"
                                    value={customName}
                                    onChange={(e) => setCustomName(e.target.value)}
                                    placeholder="Nama formasi..."
                                    aria-label="Nama formasi custom"
                                    maxLength={40}
                                    required
                                />
                                <button type="submit" className="custom-shape-save">Simpan</button>
                            </form>
                        )}
                    </div>
                )}
                <button className="hbtn style-trigger-btn" onClick={() => setIsStyleModalOpen(true)}>
                    <i className="ti ti-chess-queen"></i>
                    {activePreset ? (
                        <span>{activePreset.emoji} {activePreset.name}</span>
                    ) : (
                        <span>Gaya Bermain</span>
                    )}
                </button>
                {activeStyleId && (
                    <button className="hbtn style-clear-btn" onClick={clearStyle} aria-label="Lepas gaya bermain" title="Lepas gaya bermain">
                        <i className="ti ti-x"></i>
                    </button>
                )}
            </div>
            <div className="header-right">
                {/* Offline indicator if disconnected */}
                {!isOnline && (
                    <div
                        className="offline-badge"
                        title="Mode Offline: Taktik disimpan secara lokal"
                    >
                        <i className="ti ti-wifi-off"></i>
                        <span>Offline</span>
                    </div>
                )}

                {/* PWA Install / Download Button (hanya tampil jika belum terinstall) */}
                {onInstallClick && !isInstalled && (
                    <button
                        className="hbtn install-pwa-btn"
                        onClick={onInstallClick}
                        aria-label="Unduh App"
                        title="Unduh / Pasang TacticBoard agar bisa dibuka offline"
                    >
                        <i className="ti ti-download"></i>
                        <span className="install-pwa-label">Unduh App</span>
                    </button>
                )}

                {aiAssistantEnabled ? (
                    <>
                        <button className="hbtn settings-btn" onClick={() => setIsSettingsOpen(!isSettingsOpen)} aria-label="Menu pengaturan">
                            <i className="ti ti-dots-vertical"></i>
                        </button>
                        <div className={`settings-menu ${isSettingsOpen ? 'open' : ''}`}>
                            <div className="sm-item" onClick={() => { setIsAIChatOpen(true); setIsSettingsOpen(false); }}>
                                <i className="ti ti-message-chatbot"></i>Asisten Taktik AI
                            </div>
                            {onInstallClick && (
                                <div className="sm-item" onClick={() => { onInstallClick(); setIsSettingsOpen(false); }}>
                                    <i className="ti ti-download"></i>{isInstalled ? "Info Aplikasi PWA" : "Pasang Aplikasi Offline"}
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        <button
                            className="hbtn settings-btn"
                            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                            aria-label="Menu pengaturan"
                            title="Menu"
                        >
                            <i className="ti ti-dots-vertical"></i>
                        </button>
                        <div className={`settings-menu ${isSettingsOpen ? 'open' : ''}`}>
                            {onInstallClick && (
                                <div className="sm-item" onClick={() => { onInstallClick(); setIsSettingsOpen(false); }}>
                                    <i className="ti ti-download"></i>{isInstalled ? "Info Aplikasi PWA" : "Pasang Aplikasi Offline"}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </header>
    );
};

export default Header;
