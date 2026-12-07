import React from 'react';
import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { PrivacyVerificationClient } from '@/app/privacy/verify/PrivacyVerificationClient';
import { DataDeletionRequestForm } from '@/presentation/components/compliance/DataDeletionRequestForm';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams({ email: 'person@example.com', token: 'verification-token', type: 'DELETE_ALL_DATA' }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('does nothing on mount and executes only after explicit confirmation click', async () => {
  const fetch = vi.fn(async () => Response.json({ success: true, deletionReceiptId: 'del_real', recordsPurged: 2, message: 'Matching records erased.' }));
  vi.stubGlobal('fetch', fetch);
  render(<PrivacyVerificationClient />);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Confirm request/i }));
  await waitFor(() => expect(screen.getByText(/del_real/)).toBeDefined());
  expect(fetch).toHaveBeenCalledTimes(1);
  const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
  expect(JSON.parse(String(init.body))).toEqual({ email: 'person@example.com', requestType: 'DELETE_ALL_DATA', token: 'verification-token' });
});
it('shows check-inbox after initial request without presenting a deletion receipt', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, message: 'Check your email to confirm this request.' })));
  render(<DataDeletionRequestForm />);
  fireEvent.change(screen.getByLabelText(/Corporate Email Address/), { target: { value: 'person@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: /Submit/i }));
  await waitFor(() => expect(screen.getByText(/Check your inbox/i)).toBeDefined());
  expect(screen.queryByText(/RECEIPT ID/)).toBeNull();
  expect(screen.queryByText(/PURGE EXECUTED/)).toBeNull();
});
