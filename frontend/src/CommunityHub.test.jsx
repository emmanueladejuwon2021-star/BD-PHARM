import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CommunityHub from './components/CommunityHub';

describe('CommunityHub curated navigation', () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockImplementation((url) => {
      const urlStr = String(url);
      if (urlStr.includes('/polls')) {
        return Promise.resolve({ ok: true, json: async () => ({ polls: [] }) });
      }
      if (urlStr.includes('/reviews')) {
        return Promise.resolve({ ok: true, json: async () => ({ reviews: [] }) });
      }
      if (urlStr.includes('/moments')) {
        return Promise.resolve({ ok: true, json: async () => ({ moments: [] }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
  });

  it('shows core 3 tabs upfront and expands Reviews/Moments via More toggle', async () => {
    render(<CommunityHub user={{ _id: 'u1', level: '300L' }} token="tok-123" />);

    expect(screen.getByTestId('hub-tab-polls')).toBeInTheDocument();
    expect(screen.getByTestId('hub-tab-qa')).toBeInTheDocument();
    expect(screen.getByTestId('hub-tab-battle')).toBeInTheDocument();
    expect(screen.queryByTestId('hub-tab-reviews')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hub-tab-moments')).not.toBeInTheDocument();

    const moreBtn = screen.getByTestId('hub-tab-more');
    expect(moreBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(moreBtn);
    expect(moreBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('hub-tab-reviews')).toBeInTheDocument();
    expect(screen.getByTestId('hub-tab-moments')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('hub-tab-reviews'));
    await waitFor(() => {
      expect(screen.getByText('Tips on SIWES, hostels, food & study spots')).toBeInTheDocument();
    });
    expect(screen.getByTestId('hub-tab-more')).toHaveTextContent('Reviews');
  });

  it('auto-expands the Campus life strip when initialTab is moments', async () => {
    render(<CommunityHub user={{ _id: 'u1', level: '300L' }} token="tok-123" initialTab="moments" />);

    expect(screen.getByTestId('hub-tab-more')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('hub-tab-moments')).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => {
      expect(screen.getByText('Lab days, PANS events & campus snapshots')).toBeInTheDocument();
    });
  });
});
