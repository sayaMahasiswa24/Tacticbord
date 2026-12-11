import React from 'react';
import { Head, Link } from '@inertiajs/react';
import mockupShowcase from '@/assets/mockup-showcase.png';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import PWAInstallModal from '@/components/modals/PWAInstallModal';

const HERO_PASS_PLAYERS = [
    { id: 1, label: 'GK', x: 260, y: 52, active: false },
    { id: 2, label: 'RB', x: 404, y: 124, active: false },
    { id: 5, label: 'CB', x: 312, y: 112, active: false },
    { id: 4, label: 'CB', x: 208, y: 112, active: false },
    { id: 3, label: 'LB', x: 116, y: 124, active: false },
    { id: 6, label: 'DM', x: 260, y: 194, active: false },
    { id: 8, label: 'CM', x: 176, y: 248, active: false },
    { id: 10, label: 'CM', x: 344, y: 244, active: true },
    { id: 11, label: 'LW', x: 102, y: 316, active: false },
    { id: 9, label: 'CF', x: 264, y: 332, active: true },
    { id: 7, label: 'RW', x: 416, y: 316, active: false },
];

const FEATURES = [
    {
        icon: 'ti-drag-drop',
        title: 'Visual tactics board',
        desc: 'Move 11 players freely, map passing lanes, and sketch pressing triggers directly on a pitch canvas',
    },
    {
        icon: 'ti-layout-rows',
        title: 'Phases & formations',
        desc: 'Switch between 4-3-3, 4-2-3-1, 3-5-2, and custom shapes across possession and defensive transitions',
    },
    {
        icon: 'ti-layers-intersect',
        title: 'Scenario library',
        desc: 'Record multi-phase build-up sequences, animate off-ball runs, and keep set-piece routines organized',
    },
    {
        icon: 'ti-share',
        title: 'Coach-ready sharing',
        desc: 'Export tactical plans as JSON, import CSV squad rosters, and share scenarios straight from your device',
    },
];

const STEPS = [
    {
        num: '01',
        title: 'Set your shape',
        desc: 'Pick a starting formation and assign each player a clear tactical role on the pitch',
    },
    {
        num: '02',
        title: 'Draw the movement',
        desc: 'Trace passing angles, overlapping runs, and defensive compactness cues in minutes',
    },
    {
        num: '03',
        title: 'Save and share',
        desc: 'Store match plans locally so your board stays ready on the touchline even without signal',
    },
];

function CheckIcon() {
    return (
        <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="landing-check-icon"
        >
            <path
                d="M3.5 8.5L6.5 11.5L12.5 5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

function FootballPitchVisual() {
    return (
        <div className="landing-pitch-card">
            <svg
                viewBox="0 0 520 400"
                className="landing-pitch-svg"
                role="img"
                aria-label="4-3-3 tactical pitch diagram with match ball and through-ball pass"
            >
                <defs>
                    <clipPath id="match-ball-clip">
                        <circle cx="322" cy="286" r="19" />
                    </clipPath>
                    <marker
                        id="pass-arrowhead"
                        markerWidth="8"
                        markerHeight="8"
                        refX="6"
                        refY="4"
                        orient="auto"
                    >
                        <path d="M1 1.5L6.5 4L1 6.5" fill="none" stroke="#e5a93c" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </marker>
                </defs>

                {/* Mowed floodlit turf stripes */}
                <rect x="0" y="0" width="520" height="400" fill="#12271a" />
                <rect x="24" y="20" width="472" height="60" fill="#152e1f" />
                <rect x="24" y="140" width="472" height="60" fill="#152e1f" />
                <rect x="24" y="260" width="472" height="60" fill="#152e1f" />

                {/* Chalk pitch markings */}
                <g stroke="rgba(238, 243, 239, 0.24)" strokeWidth="1.4" fill="none">
                    <rect x="24" y="20" width="472" height="360" rx="2" />
                    {/* Halfway / top defending penalty box */}
                    <rect x="144" y="20" width="232" height="74" />
                    <rect x="206" y="20" width="108" height="28" />
                    <circle cx="260" cy="70" r="2" fill="rgba(238, 243, 239, 0.35)" />
                    <path d="M 218 94 A 48 48 0 0 0 302 94" />
                    {/* Midfield & center circle */}
                    <line x1="24" y1="224" x2="496" y2="224" />
                    <circle cx="260" cy="224" r="46" />
                    <circle cx="260" cy="224" r="2.2" fill="rgba(238, 243, 239, 0.35)" />
                    {/* Corner arcs */}
                    <path d="M 24 34 A 14 14 0 0 0 38 20" />
                    <path d="M 482 20 A 14 14 0 0 0 496 34" />
                    <path d="M 24 366 A 14 14 0 0 1 38 380" />
                    <path d="M 482 380 A 14 14 0 0 1 496 366" />
                </g>

                {/* Support run & tactical through-ball vector */}
                <path
                    d="M 102 316 Q 126 278 164 252"
                    fill="none"
                    stroke="rgba(238, 243, 239, 0.32)"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                />
                <path
                    d="M 332 252 Q 298 286 276 322"
                    fill="none"
                    stroke="#e5a93c"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    markerEnd="url(#pass-arrowhead)"
                />

                {/* 4-3-3 player tokens */}
                {HERO_PASS_PLAYERS.map((p) => (
                    <g key={p.id}>
                        <circle
                            cx={p.x}
                            cy={p.y}
                            r="15"
                            fill={p.active ? '#2f8554' : '#161c18'}
                            stroke={p.active ? '#70c492' : 'rgba(238, 243, 239, 0.28)'}
                            strokeWidth="1.5"
                        />
                        <text
                            x={p.x}
                            y={p.y + 4}
                            textAnchor="middle"
                            fill={p.active ? '#f4f8f5' : '#cdd6cf'}
                            fontSize="10"
                            fontFamily="'JetBrains Mono', monospace"
                            fontWeight="500"
                        >
                            {p.label}
                        </text>
                    </g>
                ))}

                {/* Match football with stitched geometric panels */}
                <ellipse cx="324" cy="306" rx="18" ry="5" fill="rgba(7, 11, 8, 0.55)" />
                <g clipPath="url(#match-ball-clip)">
                    <circle cx="322" cy="286" r="19" fill="#f1f4f1" />
                    {/* Seam lines */}
                    <g stroke="#222a24" strokeWidth="1.2" fill="none">
                        <line x1="322" y1="278" x2="322" y2="266" />
                        <line x1="330" y1="283" x2="342" y2="279" />
                        <line x1="327" y1="292" x2="335" y2="304" />
                        <line x1="317" y1="292" x2="309" y2="304" />
                        <line x1="314" y1="283" x2="302" y2="279" />
                    </g>
                    {/* Center and edge pentagons */}
                    <polygon points="322,278 330,283 327,292 317,292 314,283" fill="#171e19" />
                    <polygon points="315,267 329,267 322,272" fill="#171e19" />
                    <polygon points="341,277 339,289 334,282" fill="#171e19" />
                    <polygon points="303,277 305,289 310,282" fill="#171e19" />
                    <polygon points="331,303 322,306 337,298" fill="#171e19" />
                    <polygon points="313,303 322,306 307,298" fill="#171e19" />
                    <circle cx="316" cy="279" r="19" fill="none" stroke="rgba(11, 14, 12, 0.35)" strokeWidth="2" />
                </g>
                <circle cx="322" cy="286" r="19" fill="none" stroke="rgba(238, 243, 239, 0.55)" strokeWidth="1.2" />
            </svg>

            <div className="landing-pitch-meta">
                <span>4-3-3 build-up</span>
                <span>11 players · Passing lane</span>
            </div>
        </div>
    );
}

export default function LandingIndex() {
    const { isInstallable, isInstalled, isIOS, showInstallGuide, setShowInstallGuide, promptInstall } = usePWAInstall();

    return (
        <div className="landing-wrapper">
            <Head title="TacticBoard — Football Tactical Board" />

            {/* ── HEADER / NAVIGATION ── */}
            <header className="landing-nav">
                <div className="landing-nav-inner">
                    <Link href="/" className="landing-brand">
                        <img src="/logo.png" alt="TacticBoard" width={32} height={32} className="landing-brand-logo" />
                        <span className="landing-brand-name">TacticBoard</span>
                    </Link>

                    <nav className="landing-menu" aria-label="Main Navigation">
                        <a href="#features" className="landing-menu-link">Features</a>
                        <a href="#how-it-works" className="landing-menu-link">How it works</a>
                        <a href="#for-coaches" className="landing-menu-link">For coaches</a>
                        <a href="#offline-pwa" className="landing-menu-link">Offline app</a>
                    </nav>

                    <div className="landing-nav-actions">
                        <button
                            onClick={promptInstall}
                            className="landing-btn-install-nav"
                            id="btn-install-app-nav"
                            title="Install TacticBoard for offline use"
                        >
                            <i className={isInstalled ? 'ti ti-device-mobile-check' : 'ti ti-download'} aria-hidden="true"></i>
                            <span>{isInstalled ? 'App installed' : 'Install app'}</span>
                        </button>

                        <Link href="/board" className="landing-btn-primary" id="btn-open-trial-top">
                            Open trial tactical board
                        </Link>
                    </div>
                </div>
            </header>

            {/* ── HERO SECTION ── */}
            <section className="landing-hero" id="hero">
                <div className="landing-container landing-hero-grid">
                    <div className="landing-hero-content">
                        <p className="landing-hero-kicker">Football tactical workspace · 4-3-3, 4-2-3-1, 3-5-2</p>

                        <h1 className="landing-hero-title">
                            Think Tactics<br />
                            Build Your Match Plan
                        </h1>

                        <p className="landing-hero-desc">
                            Arrange 11 players on a full pitch, trace passing angles and pressing triggers, and keep match-day scenarios ready offline on the touchline
                        </p>

                        <div className="landing-hero-actions">
                            <Link href="/board" className="landing-hero-btn-primary" id="btn-start-building">
                                <span>Start building tactics</span>
                                <i className="ti ti-arrow-up-right" aria-hidden="true"></i>
                            </Link>

                            <button
                                onClick={promptInstall}
                                className="landing-hero-btn-install"
                                id="btn-install-hero"
                            >
                                <i className={isInstalled ? 'ti ti-device-mobile-check' : 'ti ti-download'} aria-hidden="true"></i>
                                <span>{isInstalled ? 'App already installed' : 'Install offline'}</span>
                            </button>
                        </div>
                    </div>

                    <div className="landing-hero-visual">
                        <FootballPitchVisual />
                    </div>
                </div>
            </section>

            {/* ── AUDIENCE BAR ── */}
            <section className="landing-audience-bar" id="for-coaches">
                <div className="landing-container">
                    <ul className="landing-audience-list">
                        <li className="landing-audience-item">Club coaches</li>
                        <li className="landing-audience-divider" aria-hidden="true"></li>
                        <li className="landing-audience-item">Match analysts</li>
                        <li className="landing-audience-divider" aria-hidden="true"></li>
                        <li className="landing-audience-item">Football academies</li>
                        <li className="landing-audience-divider" aria-hidden="true"></li>
                        <li className="landing-audience-item">Players and teams</li>
                    </ul>
                </div>
            </section>

            {/* ── FEATURES SECTION ── */}
            <section className="landing-section" id="features">
                <div className="landing-container">
                    <div className="landing-section-header">
                        <h2 className="landing-section-title">Everything you need to plan match day</h2>
                        <p className="landing-section-desc">
                            A tactical canvas built for shape, spacing, ball circulation, and clear team communication
                        </p>
                    </div>

                    <div className="landing-features-grid">
                        {FEATURES.map((item) => (
                            <div key={item.title} className="landing-feature-card">
                                <div className="landing-feature-icon-box" aria-hidden="true">
                                    <i className={`ti ${item.icon}`}></i>
                                </div>
                                <div>
                                    <h3 className="landing-feature-title">{item.title}</h3>
                                    <p className="landing-feature-desc">{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── SHOWCASE SECTION ── */}
            <section className="landing-section landing-section-compact-top" id="showcase">
                <div className="landing-container">
                    <div className="landing-section-header">
                        <h2 className="landing-section-title">Your game plan, at a glance</h2>
                        <p className="landing-section-desc">
                            Full-pitch editor with 45+ player roles, phase simulation, and freehand ball-movement drawings
                        </p>
                    </div>

                    <div className="landing-mockup-wrapper">
                        <Link href="/board" title="Click to open interactive tactical board" className="landing-mockup-link">
                            <img
                                src={mockupShowcase}
                                alt="TacticBoard interactive football tactical board preview"
                                className="landing-mockup-img"
                                width={1919}
                                height={908}
                                loading="lazy"
                            />
                        </Link>
                        <Link href="/board" className="landing-mockup-overlay-badge">
                            <span>Open Tactic Canvas</span>
                            <i className="ti ti-arrow-up-right" aria-hidden="true"></i>
                        </Link>
                    </div>
                </div>
            </section>

            {/* ── HOW IT WORKS (3 STEPS) ── */}
            <section className="landing-section landing-section-compact-top" id="how-it-works">
                <div className="landing-container">
                    <div className="landing-section-header">
                        <h2 className="landing-section-title">From training ground to kick-off in three steps</h2>
                    </div>

                    <div className="landing-steps-grid">
                        {STEPS.map((step) => (
                            <div key={step.num} className="landing-step-card">
                                <div className="landing-step-num">{step.num}</div>
                                <h3 className="landing-step-title">{step.title}</h3>
                                <p className="landing-step-desc">{step.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── PWA & OFFLINE SECTION ── */}
            <section className="landing-pwa-section" id="offline-pwa">
                <div className="landing-container landing-pwa-grid">
                    <div>
                        <p className="landing-hero-kicker">Offline ready · Progressive web app</p>
                        <h2 className="landing-section-title">Your tactics, ready on the touchline</h2>
                        <p className="landing-section-desc">
                            Install TacticBoard directly on Windows, macOS, Android, or iOS. Every formation, movement simulation, and tactical drawing works 100% offline without cellular signal
                        </p>

                        <div className="landing-pwa-cta-wrap">
                            <button
                                onClick={promptInstall}
                                className="landing-pwa-btn-cta"
                                id="btn-install-pwa-section"
                            >
                                <i className={isInstalled ? 'ti ti-device-mobile-check' : 'ti ti-download'} aria-hidden="true"></i>
                                <span>{isInstalled ? 'App already installed' : 'Install app now (offline ready)'}</span>
                            </button>
                        </div>
                    </div>

                    <ul className="landing-pwa-checklist">
                        <li className="landing-pwa-check-item">
                            <CheckIcon />
                            <span>Install from a supported browser (Chrome, Edge, Safari, Opera)</span>
                        </li>
                        <li className="landing-pwa-check-item">
                            <CheckIcon />
                            <span>Responsive across desktop, tablet, and mobile pitch views</span>
                        </li>
                        <li className="landing-pwa-check-item">
                            <CheckIcon />
                            <span>Local scenario saving and JSON export work offline on the pitch</span>
                        </li>
                    </ul>
                </div>
            </section>

            {/* ── FINAL CTA BANNER ── */}
            <section className="landing-section" id="about">
                <div className="landing-container">
                    <div className="landing-cta-card">
                        {/* Signature subtle chalk center circle in corner */}
                        <svg viewBox="0 0 240 240" className="landing-cta-chalk" aria-hidden="true">
                            <circle cx="180" cy="120" r="88" fill="none" stroke="currentColor" strokeWidth="1.2" />
                            <line x1="180" y1="0" x2="180" y2="240" stroke="currentColor" strokeWidth="1.2" />
                            <circle cx="180" cy="120" r="4" fill="currentColor" />
                        </svg>

                        <div className="landing-cta-inner">
                            <p className="landing-hero-kicker">Match-day preparation</p>
                            <h2 className="landing-cta-title">Make your next idea your clearest game plan</h2>
                            <p className="landing-cta-desc">
                                Bring clarity to every pass, pressing trigger, and player role before kick-off
                            </p>

                            <Link href="/board" className="landing-cta-btn" id="btn-open-tacticboard-bottom">
                                <span>Open TacticBoard</span>
                                <i className="ti ti-arrow-up-right" aria-hidden="true"></i>
                            </Link>
                        </div>
                    </div>
                </div>
            </section>

            {/* ── FOOTER ── */}
            <footer className="landing-footer">
                <div className="landing-footer-inner">
                    <div className="landing-footer-top">
                        <div className="landing-footer-brand-wrap">
                            <Link href="/" className="landing-brand">
                                <img src="/logo.png" alt="TacticBoard" width={28} height={28} className="landing-brand-logo" />
                                <span className="landing-brand-name">TacticBoard</span>
                            </Link>
                            <span className="landing-footer-slogan">Football tactical board for coaches and analysts</span>
                        </div>

                        <ul className="landing-footer-links">
                            <li><a href="#hero" className="landing-footer-link">Product</a></li>
                            <li><a href="#features" className="landing-footer-link">Features</a></li>
                            <li><Link href="/board" className="landing-footer-link">Tactical Board</Link></li>
                            <li>
                                <button onClick={promptInstall} className="landing-footer-link landing-footer-btn">
                                    Install Offline App
                                </button>
                            </li>
                        </ul>
                    </div>

                    <div className="landing-footer-bottom">
                        © 2026 TacticBoard. Built for football tactics and match preparation.
                    </div>
                </div>
            </footer>

            <PWAInstallModal
                isOpen={showInstallGuide}
                onClose={() => setShowInstallGuide(false)}
                isInstalled={isInstalled}
                isIOS={isIOS}
                isInstallable={isInstallable}
                onInstall={promptInstall}
            />
        </div>
    );
}
