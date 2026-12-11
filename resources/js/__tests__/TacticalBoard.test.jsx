import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Index from '../Pages/TacticalBoard/Index';

// Mock @inertiajs/react
vi.mock('@inertiajs/react', () => ({
  Head: ({ title }) => <title>{title}</title>,
  Link: ({ href, children, ...props }) => (
    <a href={href} {...props}>{children}</a>
  ),
  usePage: vi.fn(() => ({
    props: {
      features: {
        aiAssistant: false,
      },
    },
  })),
  router: {
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('TacticalBoard Component & AI Feature Flag Isolation', () => {
  it('renders tactical pitch without crashing', () => {
    const { container } = render(<Index />);
    expect(container.querySelector('.app-container')).toBeInTheDocument();
    expect(container.querySelector('canvas')).toBeInTheDocument();
    expect(document.querySelector('title')).toHaveTextContent('Papan Taktik');
  });

  it('draws all 11 formation players in landscape orientation', () => {
    const origMatchMedia = window.matchMedia;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const arcCalls = [];
    const fillTextCalls = [];

    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(orientation: landscape)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    HTMLCanvasElement.prototype.getContext = vi.fn(function () {
      const isMain = this.id === 'mc';
      return {
        clearRect: () => {
          if (isMain) {
            arcCalls.length = 0;
            fillTextCalls.length = 0;
          }
        },
        save: vi.fn(),
        restore: vi.fn(),
        scale: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        arc: (...args) => { if (isMain) arcCalls.push(args); },
        stroke: vi.fn(),
        fill: vi.fn(),
        setLineDash: vi.fn(),
        fillText: (...args) => { if (isMain) fillTextCalls.push(args); },
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: '',
        textBaseline: '',
        globalAlpha: 1,
      };
    });

    try {
      render(<Index />);
      const playerArcs = arcCalls.filter(([, , r]) => r === 18);
      expect(playerArcs).toHaveLength(11);
      playerArcs.forEach(([cx, cy]) => {
        expect(cx).toBeGreaterThanOrEqual(18);
        expect(cx).toBeLessThanOrEqual(442);
        expect(cy).toBeGreaterThanOrEqual(14);
        expect(cy).toBeLessThanOrEqual(566);
      });
      expect(fillTextCalls.filter(([txt]) => txt === 'W')).toHaveLength(2);
      expect(fillTextCalls.filter(([txt, x]) => txt === 'CM' && x > 30)).toHaveLength(2);
    } finally {
      window.matchMedia = origMatchMedia;
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });

  it('isolates and hides AI Assistant when features.aiAssistant is false', () => {
    render(<Index />);
    // AI Chat modal must not be in the DOM
    expect(screen.queryByText(/Asisten Taktik AI/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Tanya AI seputar formasi/i)).not.toBeInTheDocument();
  });

  it('renders AI Assistant entry point when features.aiAssistant is enabled', async () => {
    const { usePage } = await import('@inertiajs/react');
    usePage.mockReturnValue({
      props: {
        features: {
          aiAssistant: true,
        },
      },
    });

    render(<Index />);
    // Settings button with AI chatbot menu item is present
    expect(screen.getByLabelText(/Menu pengaturan/i)).toBeInTheDocument();
  });
});
