import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PublicPreviewTeaser from './components/PublicPreviewTeaser';

describe('PublicPreviewTeaser', () => {
  it('renders real curriculum stats and landing read-only preview heading', () => {
    render(<PublicPreviewTeaser context="landing" />);

    expect(screen.getByTestId('public-preview-teaser')).toBeInTheDocument();
    expect(screen.getByText(/Take a quick look inside BD-Pharm/i)).toBeInTheDocument();
    expect(screen.getByText('151')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('200L–600L')).toBeInTheDocument();
    expect(screen.getByText('100% Free')).toBeInTheDocument();
    expect(screen.getByText('ENT 211')).toBeInTheDocument();
    expect(screen.getByText(/Showing 3 of 27 official 200L Pharm\. D\. courses/i)).toBeInTheDocument();
  });

  it('switches sample handbook courses when selecting another level', () => {
    render(<PublicPreviewTeaser context="landing" />);

    fireEvent.click(screen.getByTestId('teaser-level-400L'));
    expect(screen.getByText('SWS 499')).toBeInTheDocument();
    expect(screen.getByText(/Showing 3 of 28 official 400L Pharm\. D\. courses/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('teaser-level-600L'));
    expect(screen.getByText('CLI 601')).toBeInTheDocument();
    expect(screen.getByText(/Showing 3 of 20 official 600L Pharm\. D\. courses/i)).toBeInTheDocument();
  });

  it('switches between Handbook Sample, What\'s Inside, and Quick FAQ tabs', () => {
    render(<PublicPreviewTeaser context="waiting" />);

    expect(screen.getByText(/Explore what unlocks once you are verified/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('teaser-tab-features'));
    expect(screen.getByTestId('teaser-tab-features')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Class Discussions')).toBeInTheDocument();
    expect(screen.getByText('Official PANS Notices')).toBeInTheDocument();
    expect(screen.getByText(/No member names, posts, messages, or uploaded files are shown here/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('teaser-tab-faq'));
    expect(screen.getByTestId('teaser-tab-faq')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Why is verification required before entering\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How long does approval usually take\?/i)).toBeInTheDocument();
  });
});
